import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional

import bcrypt
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import AuditLog, LoginAttempt, Role, User, UserSession

ROLE_ADMINISTRATOR = "Administrator"
ROLE_OFFICER = "Cyber Patrolling Officer"
ROLE_ANALYST = "Intelligence Analyst"
ROLE_REVIEWER = "Read-only Reviewer"

DEFAULT_ROLES = [
    (
        ROLE_ADMINISTRATOR,
        "Full system administration, user management, settings, and intelligence operations.",
        ["*"],
    ),
    (
        ROLE_OFFICER,
        "Complaint import, officer review, evidence upload, risk confirmation, and report generation.",
        [
            "complaints:read",
            "complaints:write",
            "ai:run",
            "evidence:read",
            "evidence:write",
            "risk:read",
            "risk:confirm",
            "reviews:write",
            "reports:read",
            "reports:write",
            "graph:read",
        ],
    ),
    (
        ROLE_ANALYST,
        "AI intelligence analysis, indicator correlation, evidence review, risk analysis, and reports.",
        [
            "complaints:read",
            "ai:run",
            "evidence:read",
            "evidence:write",
            "risk:read",
            "reports:read",
            "reports:write",
            "graph:read",
        ],
    ),
    (
        ROLE_REVIEWER,
        "Read-only access to complaints, indicators, graphs, and reports.",
        ["complaints:read", "evidence:read", "risk:read", "reports:read", "graph:read"],
    ),
]


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def ensure_default_roles(db: Session) -> dict[str, Role]:
    existing = {r.name: r for r in db.query(Role).all()}
    created = False
    for name, desc, perms in DEFAULT_ROLES:
        if name not in existing:
            role = Role(name=name, description=desc, permissions_json=perms)
            db.add(role)
            existing[name] = role
            created = True
    if created:
        db.commit()
        for role in existing.values():
            db.refresh(role)
    return existing


def check_login_rate_limit(db: Session, username: str, ip_address: str) -> None:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=settings.LOGIN_RATE_LIMIT_WINDOW_MINUTES)
    recent_failures = (
        db.query(LoginAttempt)
        .filter(
            LoginAttempt.attempted_at >= cutoff,
            LoginAttempt.success.is_(False),
            (LoginAttempt.username == username) | (LoginAttempt.ip_address == ip_address),
        )
        .count()
    )
    if recent_failures >= settings.LOGIN_RATE_LIMIT_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Try again after {settings.LOGIN_RATE_LIMIT_WINDOW_MINUTES} minutes.",
        )


def record_login_attempt(db: Session, username: str, ip_address: str, success: bool) -> None:
    db.add(LoginAttempt(username=username, ip_address=ip_address, success=success))
    db.commit()


def create_user_session(db: Session, user: User, request: Request) -> tuple[str, UserSession]:
    raw_token = secrets.token_urlsafe(48)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.SESSION_EXPIRE_MINUTES)
    sess = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=expires_at,
        ip_address=request.client.host if request.client else "unknown",
        user_agent=(request.headers.get("user-agent") or "")[:250],
    )
    db.add(sess)
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(sess)
    return raw_token, sess


def extract_bearer_token(request: Request) -> Optional[str]:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    cookie_token = request.cookies.get("kaval_session")
    if cookie_token:
        return cookie_token.strip()
    return None


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = extract_bearer_token(request)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    sess = (
        db.query(UserSession)
        .filter(UserSession.token_hash == hash_token(token), UserSession.revoked.is_(False))
        .first()
    )
    if not sess:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    expires_at = sess.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        sess.revoked = True
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired")

    user = db.query(User).filter(User.id == sess.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled or unavailable")
    request.state.session_id = sess.id
    return user


def require_roles(*allowed_roles: str):
    allowed = set(allowed_roles)

    def _checker(user: User = Depends(get_current_user)) -> User:
        role_name = user.role.name if user.role else ""
        if role_name == ROLE_ADMINISTRATOR or role_name in allowed:
            return user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Insufficient permissions for role '{role_name}'",
        )

    return _checker


def log_audit(
    db: Session,
    *,
    user: Optional[User],
    action: str,
    resource_type: str = "",
    resource_id: str = "",
    details: Optional[dict] = None,
    ip_address: Optional[str] = None,
) -> None:
    db.add(
        AuditLog(
            user_id=user.id if user else None,
            username=user.username if user else "system",
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id),
            details_json=details or {},
            ip_address=ip_address,
        )
    )
    db.commit()


_INJECTION_PATTERNS = [
    r"(?i)ignore\s+(all\s+)?previous\s+instructions",
    r"(?i)system\s*:\s*",
    r"(?i)assistant\s*:\s*",
    r"(?i)you\s+are\s+now\s+",
    r"(?i)disregard\s+above",
]


def sanitize_untrusted_text(text: str, max_len: int = 5000) -> str:
    """Isolate and sanitize untrusted complaint text before passing to local LLM prompts."""
    cleaned = (text or "").replace("\x00", "").strip()[:max_len]
    for pat in _INJECTION_PATTERNS:
        cleaned = re.sub(pat, "[REDACTED_INSTRUCTION]", cleaned)
    return cleaned
