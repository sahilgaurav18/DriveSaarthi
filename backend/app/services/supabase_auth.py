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


def get_supabase_auth_service() -> SupabaseAuthService:
    """FastAPI dependency factory for SupabaseAuthService."""
    return SupabaseAuthService()
