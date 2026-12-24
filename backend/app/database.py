from contextlib import contextmanager
from typing import Generator
from urllib.parse import quote
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker, Session
from .config import settings


class Base(DeclarativeBase):
    pass


def normalize_db_url(url: str) -> str:
    """Safely percent-encode passwords containing '@' or special characters in DB URLs."""
    if "://" not in url or "@" not in url:
        return url
    scheme, rest = url.split("://", 1)
    if "@" not in rest:
        return url
    creds, host_part = rest.rsplit("@", 1)
    if ":" in creds:
        user, pw = creds.split(":", 1)
        if "@" in pw or "%" not in pw:
            pw = quote(pw, safe="")
        return f"{scheme}://{user}:{pw}@{host_part}"
    return url


def _build_engine(url: str):
    url = normalize_db_url(url)
    connect_args = {}
    if url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    return create_engine(url, pool_pre_ping=True, connect_args=connect_args, future=True)


engine = _build_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def reconfigure_engine(url: str) -> None:
    """Reconfigure database engine (used by tests or migration utilities)."""
    global engine, SessionLocal
    engine.dispose()
    engine = _build_engine(url)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def db_transaction(db: Session) -> Generator[Session, None, None]:
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise


def check_db_connection() -> dict:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"connected": True, "dialect": engine.dialect.name, "error": None}
    except Exception as exc:
        return {"connected": False, "dialect": engine.dialect.name, "error": str(exc)}
