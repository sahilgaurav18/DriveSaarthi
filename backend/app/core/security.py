"""JWT verification against Supabase JWKS and security utility helpers."""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import jwt
from jwt import PyJWKClient
from jwt.exceptions import (
    ExpiredSignatureError,
    InvalidAlgorithmError,
    InvalidAudienceError,
    InvalidIssuerError,
    InvalidKeyError,
    InvalidSignatureError,
    InvalidTokenError,
    PyJWKClientError,
)

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)


class AuthenticationError(Exception):
    """Raised when a JWT or bearer credential cannot be verified."""

    def __init__(self, detail: str = "Could not validate credentials.") -> None:
        self.detail = detail
        super().__init__(detail)


@dataclass(frozen=True, slots=True)
class AuthenticatedClaims:
    """Verified identity claims extracted from a Supabase Auth JWT.

    NOTE: Per Supabase security guidelines, `user_metadata` is user-editable
    and MUST NEVER be trusted for authorization decisions (roles / school_id).
    Authorization is always verified server-side against the database.
    """

    sub: uuid.UUID
    email: str | None
    role: str | None
    session_id: str | None
    app_metadata: dict[str, Any]
    raw_claims: dict[str, Any]


@lru_cache(maxsize=4)
def _build_jwks_client(jwks_url: str, cache_ttl: int) -> PyJWKClient:
    """Create a cached PyJWKClient instance for Supabase asymmetric key verification."""
    return PyJWKClient(
        uri=jwks_url,
        cache_keys=True,
        cache_jwk_set=True,
        lifespan=cache_ttl,
        timeout=10,
    )


def clear_jwks_cache() -> None:
    """Clear cached JWKS clients (useful after key rotation or in tests)."""
    _build_jwks_client.cache_clear()


class SupabaseJWTVerifier:
    """Verifies Supabase Auth JWTs locally using JWKS public keys.

    Validates:
      - Cryptographic signature (RS256 / ES256 / EdDSA only; no `none`, no HS* confusion)
      - Expiration (`exp`) and issued-at (`iat`)
      - Issuer (`iss` == SUPABASE_JWT_ISSUER or {SUPABASE_URL}/auth/v1)
      - Audience (`aud` == SUPABASE_JWT_AUDIENCE, default "authenticated")
      - Subject (`sub` must be a valid UUID)
    """

    def __init__(
        self,
        settings: Settings | None = None,
        jwks_client: Any | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._custom_jwks_client = jwks_client

    def _get_jwks_client(self) -> Any:
        if self._custom_jwks_client is not None:
            return self._custom_jwks_client
        jwks_url = self._settings.effective_jwks_url
        if not jwks_url:
            raise AuthenticationError(
                "Authentication server JWKS URL is not configured."
            )
        return _build_jwks_client(jwks_url, self._settings.JWKS_CACHE_TTL_SECONDS)

    def verify(self, token: str) -> AuthenticatedClaims:
        """Verify a bearer JWT and return validated AuthenticatedClaims."""
        if not token or not token.strip():
            raise AuthenticationError("Missing authentication token.")

        issuer = self._settings.effective_jwt_issuer
        if not issuer:
            raise AuthenticationError("JWT issuer is not configured.")

        allowed_algs = list(self._settings.JWT_ALLOWED_ALGORITHMS)

        try:
            header = jwt.get_unverified_header(token)
        except InvalidTokenError as exc:
            raise AuthenticationError("Malformed authentication token header.") from exc

        alg = header.get("alg")
        if not alg or alg not in allowed_algs:
            raise AuthenticationError("Unsupported token signing algorithm.")

        try:
            jwks_client = self._get_jwks_client()
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            key = signing_key.key
        except PyJWKClientError as exc:
            logger.warning("JWKS key lookup failed: %s", exc)
            raise AuthenticationError("Unable to verify token signing key.") from exc
        except InvalidKeyError as exc:
            raise AuthenticationError("Invalid token signing key.") from exc

        try:
            payload = jwt.decode(
                token,
                key=key,
                algorithms=allowed_algs,
                audience=self._settings.SUPABASE_JWT_AUDIENCE,
                issuer=issuer,
                leeway=self._settings.JWT_LEEWAY_SECONDS,
                options={
                    "require": ["sub", "exp", "iat", "iss", "aud"],
                    "verify_signature": True,
                    "verify_exp": True,
                    "verify_iat": True,
                    "verify_iss": True,
                    "verify_aud": True,
                },
            )
        except ExpiredSignatureError as exc:
            raise AuthenticationError("Authentication token has expired.") from exc
        except InvalidIssuerError as exc:
            raise AuthenticationError("Invalid authentication token issuer.") from exc
        except InvalidAudienceError as exc:
            raise AuthenticationError("Invalid authentication token audience.") from exc
        except (InvalidSignatureError, InvalidAlgorithmError) as exc:
            raise AuthenticationError("Invalid authentication token signature.") from exc
        except InvalidTokenError as exc:
            raise AuthenticationError("Invalid authentication token.") from exc

        sub_raw = payload.get("sub")
        try:
            sub_uuid = uuid.UUID(str(sub_raw))
        except (ValueError, TypeError) as exc:
            raise AuthenticationError("Token subject claim is not a valid UUID.") from exc

        app_metadata = payload.get("app_metadata")
        if not isinstance(app_metadata, dict):
            app_metadata = {}

        return AuthenticatedClaims(
            sub=sub_uuid,
            email=payload.get("email"),
            role=payload.get("role"),
            session_id=payload.get("session_id"),
            app_metadata=app_metadata,
            raw_claims=payload,
        )


def get_jwt_verifier() -> SupabaseJWTVerifier:
    """Factory function (easy to override in FastAPI dependency_overrides)."""
    return SupabaseJWTVerifier()
