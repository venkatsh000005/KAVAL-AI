from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AuditLog, Role, User, UserSession
from ..security import (
    ROLE_ADMINISTRATOR,
    check_login_rate_limit,
    create_user_session,
    ensure_default_roles,
    get_current_user,
    hash_password,
    log_audit,
    record_login_attempt,
    require_roles,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class SetupAdminRequest(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    full_name: str = Field(min_length=2, max_length=128)
    email: Optional[str] = Field(default=None, max_length=128)
    password: str = Field(min_length=10, max_length=128)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class CreateUserRequest(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    full_name: str = Field(min_length=2, max_length=128)
    email: Optional[str] = Field(default=None, max_length=128)
    password: str = Field(min_length=10, max_length=128)
    role_name: str = Field(min_length=2, max_length=64)


class ToggleUserRequest(BaseModel):
    is_active: bool


def _user_dto(u: User) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "full_name": u.full_name,
        "email": u.email,
        "role": u.role.name if u.role else "",
        "permissions": u.role.permissions_json if u.role else [],
        "is_active": u.is_active,
        "must_change_password": u.must_change_password,
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
    }


@router.get("/status")
def auth_status(db: Session = Depends(get_db)):
    ensure_default_roles(db)
    has_admin = db.query(User).join(Role).filter(Role.name == ROLE_ADMINISTRATOR).count() > 0
    return {"needs_initial_setup": not has_admin}


@router.post("/setup", status_code=status.HTTP_201_CREATED)
def setup_initial_admin(payload: SetupAdminRequest, request: Request, db: Session = Depends(get_db)):
    roles = ensure_default_roles(db)
    has_admin = db.query(User).join(Role).filter(Role.name == ROLE_ADMINISTRATOR).count() > 0
    if has_admin:
        raise HTTPException(status_code=409, detail="Initial administrator already configured")

    admin = User(
        username=payload.username.strip().lower(),
        full_name=payload.full_name.strip(),
        email=payload.email.strip() if payload.email else None,
        password_hash=hash_password(payload.password),
        role_id=roles[ROLE_ADMINISTRATOR].id,
        is_active=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    log_audit(
        db,
        user=admin,
        action="INITIAL_ADMIN_SETUP",
        resource_type="user",
        resource_id=str(admin.id),
        ip_address=request.client.host if request.client else None,
    )
    return {"created": True, "user": _user_dto(admin)}


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    ensure_default_roles(db)
    uname = payload.username.strip().lower()
    ip = request.client.host if request.client else "unknown"
    check_login_rate_limit(db, uname, ip)

    user = db.query(User).filter(User.username == uname).first()
    if not user or not verify_password(payload.password, user.password_hash):
        record_login_attempt(db, uname, ip, False)
        raise HTTPException(status_code=401, detail="Invalid username or password")

    if not user.is_active:
        record_login_attempt(db, uname, ip, False)
        raise HTTPException(status_code=403, detail="Account is disabled. Contact Administrator.")

    record_login_attempt(db, uname, ip, True)
    token, sess = create_user_session(db, user, request)
    response.set_cookie("kaval_session", token, httponly=True, samesite="lax", max_age=28800)
    log_audit(db, user=user, action="LOGIN", resource_type="session", resource_id=str(sess.id), ip_address=ip)
    return {"access_token": token, "token_type": "bearer", "expires_at": sess.expires_at.isoformat(), "user": _user_dto(user)}


@router.post("/logout")
def logout(request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sess_id = getattr(request.state, "session_id", None)
    if sess_id:
        sess = db.query(UserSession).filter(UserSession.id == sess_id).first()
        if sess:
            sess.revoked = True
            db.commit()
    response.delete_cookie("kaval_session")
    log_audit(db, user=user, action="LOGOUT", resource_type="session", resource_id=str(sess_id or ""))
    return {"logged_out": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return _user_dto(user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    db.commit()
    log_audit(db, user=user, action="PASSWORD_CHANGED", resource_type="user", resource_id=str(user.id))
    _notify_password_change(db, user)
    return {"changed": True}


@router.get("/activity")
def my_activity(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.user_id == user.id)
        .order_by(AuditLog.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": a.id,
            "action": a.action,
            "resource_type": a.resource_type,
            "resource_id": a.resource_id,
            "details": a.details_json,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in logs
    ]


@router.get("/roles")
def list_roles(_: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    ensure_default_roles(db)
    return [{"id": r.id, "name": r.name, "description": r.description, "permissions": r.permissions_json} for r in db.query(Role).all()]


@router.get("/users")
def list_users(_: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    return [_user_dto(u) for u in db.query(User).order_by(User.id.asc()).all()]


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    roles = ensure_default_roles(db)
    role = roles.get(payload.role_name)
    if not role:
        raise HTTPException(status_code=400, detail=f"Invalid role '{payload.role_name}'")
    uname = payload.username.strip().lower()
    if db.query(User).filter(User.username == uname).first():
        raise HTTPException(status_code=409, detail="Username already exists")
    u = User(
        username=uname,
        full_name=payload.full_name.strip(),
        email=payload.email.strip() if payload.email else None,
        password_hash=hash_password(payload.password),
        role_id=role.id,
        is_active=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    log_audit(db, user=admin, action="USER_CREATED", resource_type="user", resource_id=str(u.id), details={"username": uname, "role": role.name})
    return _user_dto(u)


@router.patch("/users/{user_id}/status")
def toggle_user_status(
    user_id: int,
    payload: ToggleUserRequest,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    if user_id == admin.id and not payload.is_active:
        raise HTTPException(status_code=400, detail="Administrator cannot disable their own active account")
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    previous_status = target.is_active
    target.is_active = payload.is_active
    if not payload.is_active:
        db.query(UserSession).filter(UserSession.user_id == target.id).update({"revoked": True})
    db.commit()
    log_audit(db, user=admin, action="USER_STATUS_CHANGED", resource_type="user", resource_id=str(target.id), details={"is_active": payload.is_active})
    if previous_status != target.is_active:
        _notify_account_status(db, target)
    return _user_dto(target)


# KAVAL RECOVERY API

import secrets
import logging
from datetime import datetime, timedelta, timezone
from html import escape
from sqlalchemy import or_, text
from ..models import (
    EmailVerification,
    AccountRecoveryToken,
    AccountRecoveryAttempt,
)
from ..security import hash_token
from ..email_service import send_email

_recovery_logger = logging.getLogger("kaval.recovery")


class RecoveryRequest(BaseModel):
    email: str = Field(min_length=3, max_length=128)


class RecoveryTokenRequest(BaseModel):
    token: str = Field(min_length=32, max_length=128)


class ResetPasswordRequest(RecoveryTokenRequest):
    new_password: str = Field(min_length=12, max_length=72)


def _recovery_limit(db, request, identifier, purpose):
    ip = (request.client.host if request.client else "unknown")[:64]
    digest = hash_token(identifier)
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=15)

    if db.get_bind().dialect.name != "postgresql":
        raise HTTPException(503, "Account recovery requires PostgreSQL")

    db.execute(text("SELECT pg_advisory_xact_lock(714829103)"))

    attempts = db.query(AccountRecoveryAttempt).filter(
        AccountRecoveryAttempt.created_at >= cutoff,
        AccountRecoveryAttempt.purpose == purpose,
        or_(
            AccountRecoveryAttempt.identifier_hash == digest,
            AccountRecoveryAttempt.ip_address == ip,
        ),
    ).count()

    if attempts >= 5:
        raise HTTPException(429, "Too many requests. Try again later.")

    db.add(AccountRecoveryAttempt(
        identifier_hash=digest,
        ip_address=ip,
        purpose=purpose,
    ))
    db.commit()


def _issue_recovery_token(db, user, purpose):
    now = datetime.now(timezone.utc)
    raw = secrets.token_urlsafe(48)

    db.query(AccountRecoveryToken).filter(
        AccountRecoveryToken.user_id == user.id,
        AccountRecoveryToken.purpose == purpose,
        AccountRecoveryToken.used_at.is_(None),
    ).update({"used_at": now})

    db.add(AccountRecoveryToken(
        user_id=user.id,
        email=user.email,
        purpose=purpose,
        token_hash=hash_token(raw),
        expires_at=now + timedelta(minutes=15),
    ))
    db.commit()
    return raw


def _send_recovery_code(email, token, purpose):
    title = (
        "Email Verification"
        if purpose == "verify"
        else "Password Reset"
    )

    body = (
        f"KAVAL AI - {title}\n\n"
        f"Your secure code: {token}\n"
        "Expires in 15 minutes. Do not share this code."
    )

    html = f"""
    <div style="font-family:Arial;background:#FFF8E7;padding:24px">
      <div style="background:#590014;color:#FFD700;padding:24px">
        <h2>K A V A L  A I</h2>
        INTELLIGENCE - SECURITY - JUSTICE
      </div>
      <div style="padding:24px;color:#100B0D">
        <h2>{escape(title)}</h2>
        <p>Your secure verification code:</p>
        <p style="word-break:break-all;font-family:monospace">
          {escape(token)}
        </p>
        <p>This code expires in 15 minutes.</p>
        <p>Do not share this code with anyone.</p>
        <p>If you did not request this, ignore this email.</p>
      </div>
    </div>
    """

    send_email(email, "KAVAL AI | " + title, body, html)


def _consume_recovery_token(db, raw, purpose):
    now = datetime.now(timezone.utc)

    candidate = db.query(AccountRecoveryToken).filter(
        AccountRecoveryToken.token_hash == hash_token(raw),
        AccountRecoveryToken.purpose == purpose,
    ).first()

    if not candidate:
        raise HTTPException(400, "Invalid or expired code")

    user = db.query(User).filter(
        User.id == candidate.user_id,
    ).with_for_update().first()

    row = db.query(AccountRecoveryToken).filter(
        AccountRecoveryToken.id == candidate.id,
        AccountRecoveryToken.used_at.is_(None),
        AccountRecoveryToken.expires_at > now,
    ).populate_existing().with_for_update().first()

    if not row or not user or not user.is_active or user.email != row.email:
        raise HTTPException(400, "Invalid or expired code")

    row.used_at = now
    return user


@router.get("/email-verification/status")
def verification_status(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verified = db.get(EmailVerification, user.id)

    return {
        "email": user.email,
        "verified": bool(
            verified and user.email and verified.email == user.email
        ),
    }


@router.post("/email-verification/request")
def request_verification(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not user.email:
        raise HTTPException(400, "No registered email address")

    _recovery_limit(db, request, user.email.lower(), "verify")

    user = db.query(User).filter(
        User.id == user.id,
    ).populate_existing().with_for_update().first()

    if not user or not user.is_active or not user.email:
        raise HTTPException(400, "Account unavailable")

    token = _issue_recovery_token(db, user, "verify")

    try:
        _send_recovery_code(user.email, token, "verify")
    except Exception:
        raise HTTPException(503, "Email delivery unavailable")

    return {"status": "accepted_by_smtp"}


@router.post("/email-verification/confirm")
def confirm_verification(
    payload: RecoveryTokenRequest,
    request: Request,
    current: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _recovery_limit(db, request, str(current.id), "confirm")

    user = _consume_recovery_token(db, payload.token, "verify")

    if user.id != current.id:
        raise HTTPException(400, "Invalid verification code")

    verified = db.get(EmailVerification, user.id)
    first_verification = verified is None

    if verified:
        verified.email = user.email
        verified.verified_at = datetime.now(timezone.utc)
    else:
        db.add(EmailVerification(
            user_id=user.id,
            email=user.email,
        ))

    log_audit(
        db,
        user=user,
        action="EMAIL_VERIFIED",
        resource_type="user",
        resource_id=str(user.id),
    )

    if first_verification:
        _send_verified_welcome(user.email)
    return {"verified": True}


@router.post("/forgot-password")
def forgot_password(
    payload: RecoveryRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    email = payload.email.strip()
    _recovery_limit(db, request, email.lower(), "reset")

    response = {
        "message": "If an eligible account exists, a recovery code will be sent."
    }

    user = db.query(User).filter(
        User.email == email,
        User.is_active.is_(True),
    ).with_for_update().first()

    if not user:
        return response

    verified = db.get(EmailVerification, user.id)

    if not verified or verified.email != user.email:
        return response

    token = _issue_recovery_token(db, user, "reset")

    try:
        _send_recovery_code(user.email, token, "reset")
    except Exception:
        _recovery_logger.warning("Recovery email delivery failed")

    return response


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    _recovery_limit(db, request, hash_token(payload.token), "redeem")

    if len(payload.new_password.encode("utf-8")) > 72:
        raise HTTPException(400, "Password exceeds supported byte length")

    user = _consume_recovery_token(db, payload.token, "reset")

    verified = db.get(EmailVerification, user.id)

    if not verified or verified.email != user.email:
        raise HTTPException(400, "Invalid or expired code")

    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False

    db.query(UserSession).filter(
        UserSession.user_id == user.id,
    ).update({"revoked": True})

    db.query(AccountRecoveryToken).filter(
        AccountRecoveryToken.user_id == user.id,
        AccountRecoveryToken.used_at.is_(None),
    ).update({"used_at": datetime.now(timezone.utc)})

    log_audit(
        db,
        user=user,
        action="PASSWORD_RESET",
        resource_type="user",
        resource_id=str(user.id),
    )

    _notify_password_change(db, user, reset=True)
    return {"reset": True}


# KAVAL SECURITY EMAIL NOTIFICATIONS

def _notify_password_change(db, user, reset=False):
    try:
        verified = db.get(EmailVerification, user.id)

        if not verified or verified.email != user.email:
            return

        title = "Password Reset" if reset else "Password Changed"

        message = (
            "Your KAVAL AI account password was successfully updated. "
            "If you did not authorize this action, contact your administrator immediately."
        )

        html = f"""
        <div style="background:#FFF8E7;padding:24px;font-family:Arial">
          <div style="background:#590014;color:#FFD700;padding:24px">
            <h2>K A V A L  A I</h2>
            INTELLIGENCE - SECURITY - JUSTICE
          </div>
          <div style="padding:24px;color:#100B0D">
            <h2>{escape(title)}</h2>
            <p>{escape(message)}</p>
            <p>This is an automated account security notification.</p>
          </div>
        </div>
        """

        send_email(
            user.email,
            "KAVAL AI | " + title,
            message,
            html
        )

    except Exception:
        _recovery_logger.warning("Security notification unavailable")


# KAVAL ACCOUNT STATUS EMAILS

def _notify_account_status(db, user):
    try:
        verified = db.get(EmailVerification, user.id)

        if not verified or verified.email != user.email:
            return

        title = (
            "Account Activated"
            if user.is_active
            else "Account Deactivated"
        )

        message = (
            "Your KAVAL AI account has been activated by an administrator."
            if user.is_active
            else "Your KAVAL AI account has been deactivated by an administrator."
        )

        html = f"""
        <div style="background:#FFF8E7;padding:24px;font-family:Arial">
          <div style="background:#590014;color:#FFD700;padding:24px">
            <h2>K A V A L  A I</h2>
            INTELLIGENCE - SECURITY - JUSTICE
          </div>
          <div style="padding:24px;color:#100B0D">
            <h2>{escape(title)}</h2>
            <p>{escape(message)}</p>
            <p>Contact your administrator for assistance.</p>
            <p>This is an automated security notification.</p>
          </div>
        </div>
        """

        send_email(
            user.email,
            "KAVAL AI | " + title,
            message,
            html
        )

    except Exception:
        _recovery_logger.warning(
            "Account status notification unavailable"
        )


# KAVAL AUTOMATIC WELCOME EMAIL

def _send_verified_welcome(email):
    from ..email_service import send_template

    try:
        send_template(
            email,
            "welcome",
            {
                "message": (
                    "Welcome to KAVAL AI. "
                    "Your registered email has been verified."
                ),
                "status": "Email Verified",
            }
        )
    except Exception:
        _recovery_logger.warning("Welcome email delivery failed")
