from __future__ import annotations

import logging
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from config.settings import get_settings

logger = logging.getLogger(__name__)

settings = get_settings()

# Ensure the URL uses psycopg2 driver and has sslmode=require for Supabase.
_db_url = settings.supabase_db_url

# Normalise dialect to psycopg2 (Supabase recommended driver)
if _db_url.startswith("postgresql+psycopg://"):
    _db_url = _db_url.replace("postgresql+psycopg://", "postgresql+psycopg2://", 1)
elif _db_url.startswith("postgresql://"):
    _db_url = _db_url.replace("postgresql://", "postgresql+psycopg2://", 1)

# Append sslmode=require for Supabase Postgres if not already present
if not _db_url.startswith("sqlite") and "sslmode" not in _db_url:
    separator = "&" if "?" in _db_url else "?"
    _db_url += f"{separator}sslmode=require"

logger.info("Using DB dialect: %s", _db_url.split("://")[0])

engine_kwargs = {"future": True, "pool_pre_ping": True}
if _db_url.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(_db_url, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, class_=Session, future=True)


def get_db_session() -> Generator[Session, None, None]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
