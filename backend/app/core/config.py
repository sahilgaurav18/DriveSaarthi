"""Application configuration powered by Pydantic Settings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized, validated environment configuration for DriveSaarthi."""

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    PROJECT_NAME: str = "DriveSaarthi API"
    PROJECT_VERSION: str = "1.0.0"
    API_PREFIX: str = "/api/v1"
    ENVIRONMENT: Literal["development", "staging", "production", "test"] = "development"
    DEBUG: bool = False

    # Database (Supabase PostgreSQL via SQLAlchemy 2.0)
    DATABASE_URL: str = ""
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_TIMEOUT: int = 30
    DB_POOL_RECYCLE: int = 1800
    DB_ECHO: bool = False

    # Supabase Auth & Storage
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_JWT_ISSUER: str = ""
    SUPABASE_JWKS_URL: str = ""
    SUPABASE_JWT_AUDIENCE: str = "authenticated"
    SUPABASE_STORAGE_BUCKET: str = "drivesaarthi-documents"
    SUPABASE_HTTP_TIMEOUT: float = 15.0

    # JWT Verification Settings
    JWT_ALLOWED_ALGORITHMS: tuple[str, ...] = ("RS256", "ES256", "EdDSA")
    JWT_LEEWAY_SECONDS: int = 10
    JWKS_CACHE_TTL_SECONDS: int = 3600

    # File Upload Limits
    MAX_UPLOAD_SIZE_BYTES: int = 10 * 1024 * 1024  # 10 MB

    # CORS
    ALLOWED_ORIGINS: str | list[str] = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001"

    @field_validator("API_PREFIX")
    @classmethod
    def normalize_api_prefix(cls, value: str) -> str:
        prefix = (value or "/api/v1").strip()
        if not prefix.startswith("/"):
            prefix = f"/{prefix}"
        return prefix.rstrip("/")

    @field_validator("SUPABASE_URL", "SUPABASE_JWT_ISSUER", "SUPABASE_JWKS_URL")
    @classmethod
    def strip_trailing_slash(cls, value: str) -> str:
        return (value or "").strip().rstrip("/")

    @property
    def cors_origins(self) -> list[str]:
        """Return ALLOWED_ORIGINS as a clean list of strings."""
        if isinstance(self.ALLOWED_ORIGINS, list):
            return [origin.strip() for origin in self.ALLOWED_ORIGINS if origin.strip()]
        raw = self.ALLOWED_ORIGINS.strip()
        if not raw:
            return []
        if raw.startswith("["):
            import json

            parsed = json.loads(raw)
            return [str(o).strip() for o in parsed if str(o).strip()]
        return [origin.strip() for origin in raw.split(",") if origin.strip()]

    @property
    def effective_jwt_issuer(self) -> str:
        """Resolve Supabase JWT issuer from explicit env or SUPABASE_URL."""
        if self.SUPABASE_JWT_ISSUER:
            return self.SUPABASE_JWT_ISSUER
        if self.SUPABASE_URL:
            return f"{self.SUPABASE_URL}/auth/v1"
        return ""

    @property
    def effective_jwks_url(self) -> str:
        """Resolve Supabase JWKS URL from explicit env or SUPABASE_URL."""
        if self.SUPABASE_JWKS_URL:
            return self.SUPABASE_JWKS_URL
        if self.SUPABASE_URL:
            return f"{self.SUPABASE_URL}/auth/v1/.well-known/jwks.json"
        return ""

    @property
    def normalized_database_url(self) -> str:
        """Normalize Postgres connection URLs to SQLAlchemy 2.0 + psycopg3."""
        url = (self.DATABASE_URL or "").strip()
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://") :]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://") :]
        # Enforce TLS for hosted Supabase PostgreSQL connections if sslmode wasn't specified.
        if (
            url.startswith("postgresql+psycopg://")
            and "supabase." in url
            and "sslmode=" not in url
        ):
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
        return url

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    @property
    def uses_transaction_pooler(self) -> bool:
        """Detect Supabase PgBouncer transaction pooler (port 6543)."""
        return ":6543/" in self.normalized_database_url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance (use get_settings.cache_clear() in tests)."""
    return Settings()


settings = get_settings()
