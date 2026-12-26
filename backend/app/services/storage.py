"""Supabase Storage integration (private bucket, tenant-scoped paths, signed URLs)."""

from __future__ import annotations

import logging
import re
import uuid
from pathlib import PurePosixPath

import httpx

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

ALLOWED_CONTENT_TYPES: frozenset[str] = frozenset(
    {
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf",
    }
)

ALLOWED_CATEGORIES: frozenset[str] = frozenset(
    {
        "student_photos",
        "id_proofs",
        "licences",
        "vehicle_docs",
        "instructor_docs",
        "school_assets",
        "signatures",
    }
)

_FILENAME_SAFE_RE = re.compile(r"[^a-zA-Z0-9._-]+")


class StorageServiceError(Exception):
    """Raised when a Supabase Storage operation fails or violates constraints."""

    def __init__(self, detail: str, status_code: int = 400) -> None:
        self.detail = detail
        self.status_code = status_code
        super().__init__(detail)


def sanitize_filename(filename: str) -> str:
    """Strip directory traversal characters and restrict to safe ASCII chars."""
    base = PurePosixPath(filename.replace("\\", "/")).name
    cleaned = _FILENAME_SAFE_RE.sub("_", base).strip("._")
    return cleaned[:100] or "document"


def build_tenant_object_path(school_id: uuid.UUID, category: str, filename: str) -> str:
    """Construct a tenant-isolated object path: `{school_id}/{category}/{uuid}_{name}`."""
    if category not in ALLOWED_CATEGORIES:
        raise StorageServiceError(f"Unsupported upload category: {category!r}.", 400)
    safe_name = sanitize_filename(filename)
    return f"{school_id}/{category}/{uuid.uuid4().hex}_{safe_name}"


def assert_path_belongs_to_school(school_id: uuid.UUID, object_path: str) -> None:
    """Prevent cross-tenant storage access and path traversal."""
    normalized = object_path.lstrip("/")
    if ".." in PurePosixPath(normalized).parts:
        raise StorageServiceError("Invalid storage object path.", 400)
    expected_prefix = f"{school_id}/"
    if not normalized.startswith(expected_prefix):
        raise StorageServiceError("Access denied to the requested storage object.", 403)


class SupabaseStorageService:
    """Backend-only client for Supabase Storage REST API using the service-role key.

    NEVER return the service-role key to clients; expose only short-lived signed URLs.
    """

    def __init__(
        self,
        settings: Settings | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._transport = transport

    def _ensure_configured(self) -> tuple[str, str, str]:
        url = self._settings.SUPABASE_URL
        service_key = self._settings.SUPABASE_SERVICE_ROLE_KEY
        bucket = self._settings.SUPABASE_STORAGE_BUCKET
        if not url or not service_key or not bucket:
            raise StorageServiceError(
                "Supabase Storage is not configured on the server.",
                status_code=503,
            )
        return url, service_key, bucket

    def _auth_headers(self, service_key: str) -> dict[str, str]:
        """Build Supabase Storage auth headers supporting modern `sb_secret_` and legacy JWT keys.

        Modern Supabase secret/publishable keys (`sb_secret_...`, `sb_publishable_...`)
        are NOT JWTs and must ONLY be passed in the `apikey` header. Legacy `service_role`
        JWT keys (starting with `eyJ`) require both `apikey` and `Authorization: Bearer`.
        """
        headers = {"apikey": service_key}
        if not service_key.startswith("sb_"):
            headers["Authorization"] = f"Bearer {service_key}"
        return headers

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            timeout=self._settings.SUPABASE_HTTP_TIMEOUT,
            transport=self._transport,
        )

    @property
    def bucket(self) -> str:
        return self._settings.SUPABASE_STORAGE_BUCKET

    async def upload_bytes(
        self,
        *,
        school_id: uuid.UUID,
        category: str,
        filename: str,
        content_type: str,
        data: bytes,
    ) -> str:
        """Validate and upload file bytes to the private tenant-scoped path."""
        if content_type not in ALLOWED_CONTENT_TYPES:
            raise StorageServiceError(
                f"Unsupported file type {content_type!r}. Allowed: JPEG, PNG, WEBP, PDF.",
                status_code=415,
            )
        if not data:
            raise StorageServiceError("Uploaded file is empty.", status_code=400)
        if len(data) > self._settings.MAX_UPLOAD_SIZE_BYTES:
            max_mb = self._settings.MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)
            raise StorageServiceError(
                f"File exceeds maximum allowed size of {max_mb} MB.",
                status_code=413,
            )

        base_url, service_key, bucket = self._ensure_configured()
        object_path = build_tenant_object_path(school_id, category, filename)
        headers = {
            **self._auth_headers(service_key),
            "Content-Type": content_type,
            "x-upsert": "false",
        }
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/storage/v1/object/{bucket}/{object_path}",
                    content=data,
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase Storage upload network error: %s", exc)
                raise StorageServiceError("Storage service unavailable.", 503) from exc

        if resp.status_code >= 400:
            logger.error("Supabase Storage upload failed (%s): %s", resp.status_code, resp.text)
            raise StorageServiceError("Failed to upload file to storage.", 502)
        return object_path

    async def create_signed_url(
        self,
        *,
        school_id: uuid.UUID,
        object_path: str,
        expires_in: int = 300,
    ) -> str:
        """Generate a short-lived signed download URL for a tenant-owned object."""
        assert_path_belongs_to_school(school_id, object_path)
        base_url, service_key, bucket = self._ensure_configured()
        normalized = object_path.lstrip("/")
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/storage/v1/object/sign/{bucket}/{normalized}",
                    json={"expiresIn": expires_in},
                    headers={**self._auth_headers(service_key), "Content-Type": "application/json"},
                )
            except httpx.RequestError as exc:
                logger.error("Supabase Storage signed URL network error: %s", exc)
                raise StorageServiceError("Storage service unavailable.", 503) from exc

        if resp.status_code == 404:
            raise StorageServiceError("Requested file not found.", 404)
        if resp.status_code >= 400:
            logger.error("Supabase Storage sign failed (%s): %s", resp.status_code, resp.text)
            raise StorageServiceError("Failed to create signed download URL.", 502)

        body = resp.json()
        signed_path = body.get("signedURL") or body.get("signedUrl") or ""
        if not signed_path:
            raise StorageServiceError("Storage service returned an empty signed URL.", 502)
        if signed_path.startswith("http"):
            return signed_path
        if not signed_path.startswith("/storage/v1"):
            signed_path = f"/storage/v1{signed_path}"
        return f"{base_url}{signed_path}"

    async def delete_object(self, *, school_id: uuid.UUID, object_path: str) -> None:
        """Delete a tenant-owned object from Supabase Storage."""
        assert_path_belongs_to_school(school_id, object_path)
        base_url, service_key, bucket = self._ensure_configured()
        normalized = object_path.lstrip("/")
        async with self._client() as client:
            try:
                resp = await client.delete(
                    f"{base_url}/storage/v1/object/{bucket}/{normalized}",
                    headers=self._auth_headers(service_key),
                )
            except httpx.RequestError as exc:
                logger.error("Supabase Storage delete network error: %s", exc)
                raise StorageServiceError("Storage service unavailable.", 503) from exc

        if resp.status_code >= 400 and resp.status_code != 404:
            logger.error("Supabase Storage delete failed (%s): %s", resp.status_code, resp.text)
            raise StorageServiceError("Failed to delete file from storage.", 502)


def get_storage_service() -> SupabaseStorageService:
    """FastAPI dependency factory for SupabaseStorageService."""
    return SupabaseStorageService()
