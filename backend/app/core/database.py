"""SQLAlchemy 2.0 database engine, session factory, and FastAPI dependency."""

from __future__ import annotations

import logging
import time as _time
from collections.abc import Generator
from typing import Any

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.exc import DisconnectionError, IntegrityError, OperationalError, SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)
# Avoid burning a ~250ms cross-region `SELECT 1` ping on hot pooled connections;
# only ping connections that have been idle longer than this threshold.
_IDLE_PING_SECONDS = 30.0


def build_engine(app_settings: Settings | None = None) -> Engine:
    """Create a properly configured SQLAlchemy 2.0 Engine for PostgreSQL or SQLite."""
    cfg = app_settings or get_settings()
    url = cfg.normalized_database_url
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set DATABASE_URL in your environment or .env file."
        )
    if ("[" in url or "]" in url) and "supabase." in url:
        raise RuntimeError(
            "DATABASE_URL appears to contain literal '[' or ']' brackets around the password. "
            "Remove the brackets and URL-encode any special characters in your database password."
        )

    engine_kwargs: dict[str, Any] = {
        "echo": cfg.DB_ECHO,
        "future": True,
        # Replaced with idle-aware checkout ping below for Postgres so hot
        # connections skip redundant cross-region `SELECT 1` round-trips.
        "pool_pre_ping": False,
    }

    if url.startswith("sqlite"):
        connect_args: dict[str, Any] = {"check_same_thread": False}
        engine_kwargs["connect_args"] = connect_args
        if ":memory:" in url:
            engine_kwargs["poolclass"] = StaticPool
    else:
        connect_args = {}
        # Supabase Transaction Pooler (PgBouncer on port 6543) does not support
        # server-side prepared statements in transaction pooling mode.
        if cfg.uses_transaction_pooler and "psycopg" in url and "psycopg2" not in url:
            connect_args["prepare_threshold"] = None
        if connect_args:
            engine_kwargs["connect_args"] = connect_args
        engine_kwargs.update(
            {
                "pool_size": cfg.DB_POOL_SIZE,
                "max_overflow": cfg.DB_MAX_OVERFLOW,
                "pool_timeout": cfg.DB_POOL_TIMEOUT,
                "pool_recycle": cfg.DB_POOL_RECYCLE,
            }
        )

    eng = create_engine(url, **engine_kwargs)

    # Enforce foreign key constraints when running on SQLite (local tests).
    if url.startswith("sqlite"):

        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    else:
        @event.listens_for(eng, "checkin")
        def _stamp_checkin(_dbapi_connection: Any, connection_record: Any) -> None:
            connection_record.info["last_checkin_ts"] = _time.monotonic()

        @event.listens_for(eng, "checkout")
        def _idle_aware_ping(dbapi_connection: Any, connection_record: Any, _proxy: Any) -> None:
            last_ts = connection_record.info.get("last_checkin_ts")
            if last_ts is None or (_time.monotonic() - last_ts) < _IDLE_PING_SECONDS:
                return
            try:
                cursor = dbapi_connection.cursor()
                cursor.execute("SELECT 1")
                cursor.close()
            except Exception as exc:  # pragma: no cover - stale socket recycle
                logger.warning("Stale PostgreSQL connection detected after idle; recycling: %s", exc)
                raise DisconnectionError() from exc

    return eng


class DatabaseManager:
    """Lazy wrapper so importing app modules doesn't fail before env is populated."""

    def __init__(self) -> None:
        self._engine: Engine | None = None
        self._session_factory: sessionmaker[Session] | None = None

    def configure(self, engine: Engine) -> None:
        """Bind a custom engine (useful for integration tests)."""
        self._engine = engine
        self._session_factory = sessionmaker(
            bind=engine,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
            class_=Session,
        )

    @property
    def engine(self) -> Engine:
        if self._engine is None:
            self.configure(build_engine())
        assert self._engine is not None
        return self._engine

    @property
    def session_factory(self) -> sessionmaker[Session]:
        if self._session_factory is None:
            self.configure(build_engine())
        assert self._session_factory is not None
        return self._session_factory

    def dispose(self) -> None:
        if self._engine is not None:
            self._engine.dispose()
            self._engine = None
            self._session_factory = None


db_manager = DatabaseManager()


def get_db() -> Generator[Session, None, None]:
    """Reusable FastAPI dependency yielding a scoped SQLAlchemy 2.0 Session."""
    session = db_manager.session_factory()
    try:
        yield session
    except SQLAlchemyError:
        session.rollback()
        raise
    finally:
        session.close()


def check_database_health() -> tuple[bool, str]:
    """Execute a lightweight connectivity probe against the configured database."""
    try:
        with db_manager.engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, "ok"
    except OperationalError as exc:
        logger.error("Database connectivity error: %s", exc)
        return False, "database_unreachable"
    except Exception as exc:  # pragma: no cover - defensive logging
        logger.exception("Unexpected database healthcheck failure: %s", exc)
        return False, "database_error"


def handle_integrity_error(exc: IntegrityError) -> str:
    """Extract a safe, client-friendly error detail without leaking schema internals."""
    raw = str(exc.orig).lower() if exc.orig else str(exc).lower()
    if "unique" in raw or "duplicate key" in raw:
        return "A record with the same unique value already exists."
    if "foreign key" in raw:
        return "Referenced record does not exist or is still in use."
    if "not null" in raw:
        return "A required field is missing."
    if "check constraint" in raw:
        return "One or more field values violate validation constraints."
    return "Database integrity constraint violated."


__all__ = [
    "DatabaseManager",
    "DeclarativeBase",
    "build_engine",
    "check_database_health",
    "db_manager",
    "get_db",
    "handle_integrity_error",
]
