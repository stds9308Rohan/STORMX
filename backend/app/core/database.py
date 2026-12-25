import os
from collections.abc import Generator
from pathlib import Path

from dotenv import load_dotenv
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session, sessionmaker

# Load backend environment variables from local .env when present.
BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_NAME = os.getenv("DB_NAME", "stormx_db")
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD")
RAW_DATABASE_URL = os.getenv("DATABASE_URL")


def _normalize_database_url(raw_url: str) -> URL:
    """Normalize postgres:// or postgresql:// URLs to use the psycopg v3 driver."""
    normalized = raw_url.strip()
    if normalized.startswith("postgres://"):
        normalized = "postgresql+psycopg://" + normalized[len("postgres://"):]
    elif normalized.startswith("postgresql://"):
        normalized = "postgresql+psycopg://" + normalized[len("postgresql://"):]

    parsed = make_url(normalized)
    if parsed.drivername == "postgresql":
        parsed = parsed.set(drivername="postgresql+psycopg")
    return parsed


def build_database_url() -> URL | None:
    """
    Prefer DATABASE_URL (used by Render and managed PostgreSQL providers).
    Fall back to discrete DB_* variables for local development.
    """
    if RAW_DATABASE_URL and RAW_DATABASE_URL.strip():
        return _normalize_database_url(RAW_DATABASE_URL)

    if DB_PASSWORD:
        return URL.create(
            drivername="postgresql+psycopg",
            username=DB_USER,
            password=DB_PASSWORD,
            host=DB_HOST,
            port=DB_PORT,
            database=DB_NAME,
        )

    return None


# The live weather API can run without PostgreSQL. Database-backed routes
# return HTTP 503 until database credentials are configured.
database_url = build_database_url()
engine = None
SessionLocal = None

if database_url is not None:
    engine = create_engine(
        database_url,
        pool_pre_ping=True,
        pool_recycle=300,
        echo=False,
    )

    SessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
    )


def get_db() -> Generator[Session, None, None]:
    if SessionLocal is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "PostgreSQL is not configured. Set DATABASE_URL "
                "(or DB_PASSWORD for local dev)."
            ),
        )

    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()
