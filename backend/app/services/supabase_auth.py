"""Supabase Auth REST API integration using HTTPX."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)


class SupabaseAuthError(Exception):
    """Raised when Supabase Auth returns an error or is misconfigured."""

    def __init__(self, detail: str, status_code: int = 400) -> None:
        self.detail = detail
        self.status_code = status_code
        super().__init__(detail)


class SupabaseAuthService:
    """Thin async client for Supabase GoTrue Auth REST API.

    Security notes:
      - Public auth flows use SUPABASE_ANON_KEY.
      - Never pass client-supplied `role` or `school_id` into `app_metadata`.
    """

    def __init__(
        self,
        settings: Settings | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._transport = transport

    def _ensure_configured(self) -> tuple[str, str]:
        url = self._settings.SUPABASE_URL
        anon_key = self._settings.SUPABASE_ANON_KEY
        if not url or not anon_key:
            raise SupabaseAuthError(
                "Supabase Auth is not configured on the server.",
                status_code=503,
            )
        return url, anon_key

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            timeout=self._settings.SUPABASE_HTTP_TIMEOUT,
            transport=self._transport,
        )

    @staticmethod
    def _extract_error(response: httpx.Response, fallback: str) -> str:
        try:
            body = response.json()
        except ValueError:
            return fallback
        if isinstance(body, dict):
            return (
                body.get("error_description")
                or body.get("msg")
                or body.get("message")
                or body.get("error")
                or fallback
            )
        return fallback

    async def sign_up(
        self,
        *,
        email: str,
        password: str,
        full_name: str,
        phone: str | None = None,
        redirect_to: str | None = None,
    ) -> dict[str, Any]:
        """Register a new Supabase Auth user (user_metadata holds profile display info only)."""
        base_url, anon_key = self._ensure_configured()
        payload: dict[str, Any] = {
            "email": email,
            "password": password,
            "data": {"full_name": full_name},
        }
        if phone:
            payload["data"]["phone"] = phone

        headers = {"apikey": anon_key, "Content-Type": "application/json"}
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/auth/v1/signup",
                    params={"redirect_to": redirect_to} if redirect_to else None,
                    json=payload,
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase signup network error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            raise SupabaseAuthError(
                self._extract_error(resp, "Unable to register user."),
                status_code=resp.status_code if resp.status_code < 500 else 502,
            )
        return resp.json()

    async def sign_in_with_password(self, *, email: str, password: str) -> dict[str, Any]:
        """Authenticate a user with email + password via Supabase Auth."""
        base_url, anon_key = self._ensure_configured()
        headers = {"apikey": anon_key, "Content-Type": "application/json"}
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/auth/v1/token",
                    params={"grant_type": "password"},
                    json={"email": email, "password": password},
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase login network error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            status = 401 if resp.status_code in (400, 401, 403) else 502
            raise SupabaseAuthError(
                self._extract_error(resp, "Invalid email or password."),
                status_code=status,
            )
        return resp.json()

    async def refresh_session(self, *, refresh_token: str) -> dict[str, Any]:
        """Exchange a refresh token for a fresh Supabase session."""
        base_url, anon_key = self._ensure_configured()
        headers = {"apikey": anon_key, "Content-Type": "application/json"}
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/auth/v1/token",
                    params={"grant_type": "refresh_token"},
                    json={"refresh_token": refresh_token},
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase token refresh network error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            status = 401 if resp.status_code in (400, 401, 403) else 502
            raise SupabaseAuthError(
                self._extract_error(resp, "Invalid or expired refresh token."),
                status_code=status,
            )
        return resp.json()

    async def sign_out(self, *, access_token: str) -> None:
        """Revoke the user's current session in Supabase Auth."""
        base_url, anon_key = self._ensure_configured()
        headers = {
            "apikey": anon_key,
            "Authorization": f"Bearer {access_token}",
        }
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/auth/v1/logout",
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase logout network error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400 and resp.status_code != 401:
            raise SupabaseAuthError(
                self._extract_error(resp, "Unable to sign out session."),
                status_code=502,
            )


    def _ensure_admin_configured(self) -> tuple[str, str]:
        url = self._settings.SUPABASE_URL
        service_key = self._settings.SUPABASE_SERVICE_ROLE_KEY
        if not url or not service_key:
            raise SupabaseAuthError(
                "Supabase Admin API is not configured on the server (SUPABASE_SERVICE_ROLE_KEY missing).",
                status_code=503,
            )
        return url, service_key

    async def admin_find_user_by_email(self, *, email: str) -> dict[str, Any] | None:
        """Locate an existing Supabase Auth user by email (server-side only)."""
        base_url, service_key = self._ensure_admin_configured()
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
        }
        target = email.strip().lower()
        async with self._client() as client:
            try:
                resp = await client.get(
                    f"{base_url}/auth/v1/admin/users",
                    params={"per_page": 200},
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase admin list users error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            raise SupabaseAuthError(
                self._extract_error(resp, "Unable to verify existing auth accounts."),
                status_code=502,
            )
        data = resp.json()
        users = data.get("users", []) if isinstance(data, dict) else []
        for u in users:
            if isinstance(u, dict) and str(u.get("email", "")).lower() == target:
                return u
        return None

    async def admin_get_user(self, *, auth_user_id: str) -> dict[str, Any]:
        """Fetch authoritative Supabase Auth state for a locally known user."""
        base_url, service_key = self._ensure_admin_configured()
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
        }
        async with self._client() as client:
            try:
                resp = await client.get(
                    f"{base_url}/auth/v1/admin/users/{auth_user_id}",
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase admin get user error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            raise SupabaseAuthError(
                self._extract_error(resp, "Unable to verify this account's email address."),
                status_code=resp.status_code if resp.status_code < 500 else 502,
            )
        user = resp.json()
        if not isinstance(user, dict) or not user.get("id"):
            raise SupabaseAuthError("Supabase Auth returned an invalid user profile.", 502)
        return user

    async def admin_create_user(
        self,
        *,
        email: str,
        password: str,
        full_name: str,
        phone: str | None = None,
    ) -> dict[str, Any]:
        """Provision a confirmed Supabase Auth user with a bcrypt-hashed password (server-side only).

        Never passes client-supplied roles into app_metadata; roles are enforced solely
        via the local PostgreSQL `school_members` table.
        """
        base_url, service_key = self._ensure_admin_configured()
        payload: dict[str, Any] = {
            "email": email.strip().lower(),
            "password": password,
            "email_confirm": True,
            "user_metadata": {"full_name": full_name},
        }
        if phone:
            payload["user_metadata"]["phone"] = phone

        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        }
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/auth/v1/admin/users",
                    json=payload,
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase admin create user error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            msg = self._extract_error(resp, "Unable to create login account.")
            status_code = 409 if resp.status_code in (409, 422) and "already" in msg.lower() else (
                resp.status_code if resp.status_code < 500 else 502
            )
            raise SupabaseAuthError(msg, status_code=status_code)
        return resp.json()

    async def admin_update_user_password(
        self,
        *,
        auth_user_id: str,
        password: str,
    ) -> dict[str, Any]:
        """Update a user's password via Supabase Admin API (never logs or stores plaintext)."""
        base_url, service_key = self._ensure_admin_configured()
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        }
        async with self._client() as client:
            try:
                resp = await client.put(
                    f"{base_url}/auth/v1/admin/users/{auth_user_id}",
                    json={"password": password, "email_confirm": True},
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase admin update password error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            raise SupabaseAuthError(
                self._extract_error(resp, "Unable to update login password."),
                status_code=resp.status_code if resp.status_code < 500 else 502,
            )
        return resp.json()

    async def admin_delete_user(self, *, auth_user_id: str) -> None:
        """Delete a Supabase Auth user (used to roll back failed provisioning)."""
        base_url, service_key = self._ensure_admin_configured()
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
        }
        async with self._client() as client:
            try:
                await client.delete(
                    f"{base_url}/auth/v1/admin/users/{auth_user_id}",
                    headers=headers,
                )
            except httpx.RequestError:
                logger.warning("Failed to roll back Supabase Auth user %s", auth_user_id)

    async def recover_password(
        self,
        *,
        email: str,
        redirect_to: str | None = None,
    ) -> None:
        """Send a password recovery email via Supabase Auth."""
        base_url, anon_key = self._ensure_configured()
        headers = {"apikey": anon_key, "Content-Type": "application/json"}
        params: dict[str, str] = {}
        if redirect_to:
            params["redirect_to"] = redirect_to
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/auth/v1/recover",
                    params=params or None,
                    json={"email": email.strip().lower()},
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase password recovery network error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            raise SupabaseAuthError(
                self._extract_error(resp, "Unable to initiate password recovery."),
                status_code=resp.status_code if resp.status_code < 500 else 502,
            )

    async def resend_verification(
        self,
        *,
        email: str,
        redirect_to: str | None = None,
    ) -> None:
        base_url, anon_key = self._ensure_configured()
        headers = {"apikey": anon_key, "Content-Type": "application/json"}
        params: dict[str, str] = {}
        if redirect_to:
            params["redirect_to"] = redirect_to
        async with self._client() as client:
            try:
                resp = await client.post(
                    f"{base_url}/auth/v1/resend",
                    params=params or None,
                    json={"type": "signup", "email": email.strip().lower()},
                    headers=headers,
                )
            except httpx.RequestError as exc:
                logger.error("Supabase verification resend network error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc
        if resp.status_code >= 400:
            raise SupabaseAuthError(
                self._extract_error(resp, "Unable to resend verification email."),
                status_code=resp.status_code if resp.status_code < 500 else 502,
            )

    async def get_user_from_access_token(self, *, access_token: str) -> dict[str, Any]:
        """Validate a recovery/session access token against Supabase Auth /auth/v1/user."""
        base_url, anon_key = self._ensure_configured()
        headers = {
            "apikey": anon_key,
            "Authorization": f"Bearer {access_token}",
        }
        async with self._client() as client:
            try:
                resp = await client.get(f"{base_url}/auth/v1/user", headers=headers)
            except httpx.RequestError as exc:
                logger.error("Supabase get user network error: %s", exc)
                raise SupabaseAuthError("Authentication service unavailable.", 503) from exc

        if resp.status_code >= 400:
            raise SupabaseAuthError(
                "Recovery link is invalid or has expired. Please request a new reset link.",
                status_code=401,
            )
        return resp.json()


def get_supabase_auth_service() -> SupabaseAuthService:
    """FastAPI dependency factory for SupabaseAuthService."""
    return SupabaseAuthService()
