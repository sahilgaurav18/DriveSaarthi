"""DriveSaarthi FastAPI application entrypoint."""

from __future__ import annotations

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError, SQLAlchemyError

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.database import check_database_health, db_manager, handle_integrity_error

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Manage application startup and shutdown cleanly (never calls create_all)."""
    cfg = get_settings()
    logger.info("Starting %s v%s [%s]", cfg.PROJECT_NAME, cfg.PROJECT_VERSION, cfg.ENVIRONMENT)
    yield
    db_manager.dispose()
    logger.info("Shutdown complete: database engine disposed.")


def create_app() -> FastAPI:
    cfg = get_settings()

    application = FastAPI(
        title=cfg.PROJECT_NAME,
        version=cfg.PROJECT_VERSION,
        description=(
            "Driving School Management System backend built with "
            "FastAPI, SQLAlchemy 2.0, Pydantic v2, Alembic, and Supabase."
        ),
        openapi_url=None if cfg.is_production else f"{cfg.API_PREFIX}/openapi.json",
        docs_url=None if cfg.is_production else "/docs",
        redoc_url=None if cfg.is_production else "/redoc",
        lifespan=lifespan,
    )

    # CORS middleware
    origins = cfg.cors_origins
    if origins:
        application.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    # Security response headers
    @application.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        return response

    # Global database exception handlers (never leak raw SQL/connection details)
    @application.exception_handler(IntegrityError)
    async def integrity_error_handler(_request: Request, exc: IntegrityError) -> JSONResponse:
        logger.warning("Database integrity error: %s", exc.orig)
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": handle_integrity_error(exc)},
        )

    @application.exception_handler(OperationalError)
    async def operational_error_handler(_request: Request, exc: OperationalError) -> JSONResponse:
        logger.error("Database operational error: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": "Database is temporarily unavailable. Please try again."},
        )

    @application.exception_handler(ProgrammingError)
    async def programming_error_handler(_request: Request, exc: ProgrammingError) -> JSONResponse:
        orig = exc.orig
        pgcode = getattr(orig, "sqlstate", None) or getattr(orig, "pgcode", None)
        orig_name = type(orig).__name__ if orig is not None else ""
        msg = str(orig).lower() if orig is not None else str(exc).lower()
        is_schema_mismatch = (
            pgcode in ("42703", "42P01")
            or orig_name in ("UndefinedColumn", "UndefinedTable")
            or "does not exist" in msg
            or "no such column" in msg
            or "no such table" in msg
        )
        if is_schema_mismatch:
            logger.error("Database schema mismatch (%s / %s): %s", pgcode, orig_name, exc)
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content={
                    "detail": (
                        "Database schema is out of sync with the running API version. "
                        "Please apply pending database migrations."
                    )
                },
            )
        logger.exception("Database programming error: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "A database error occurred while processing the request."},
        )

    @application.exception_handler(SQLAlchemyError)
    async def sqlalchemy_error_handler(_request: Request, exc: SQLAlchemyError) -> JSONResponse:
        logger.exception("Unhandled database error: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "A database error occurred while processing the request."},
        )

    # Health endpoints
    @application.get("/health", tags=["Health"], summary="Service liveness probe")
    def health() -> dict[str, str]:
        return {
            "status": "ok",
            "service": cfg.PROJECT_NAME,
            "version": cfg.PROJECT_VERSION,
            "environment": cfg.ENVIRONMENT,
        }

    @application.get("/health/db", tags=["Health"], summary="Database connectivity probe")
    def health_db() -> JSONResponse:
        ok, message = check_database_health()
        code = status.HTTP_200_OK if ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return JSONResponse(
            status_code=code,
            content={"status": "ok" if ok else "degraded", "database": message},
        )

    # Mount versioned API routes
    application.include_router(api_v1_router, prefix=cfg.API_PREFIX)
    return application


app = create_app()
