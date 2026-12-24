import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..config import settings
from ..database import check_db_connection, get_db
from ..models import AppSetting, AuditLog, Complaint, DigitalIndicator, Evidence, OfficerReview, User
from ..security import ROLE_ADMINISTRATOR, get_current_user, log_audit, require_roles
from ..services.sqlite_migrator import migrate_v01_sqlite

router = APIRouter(prefix="/api/admin", tags=["Administration"])


class SystemSettingUpdate(BaseModel):
    key: str
    value: Dict[str, Any]
    description: str = ""


class SqliteMigrationRequest(BaseModel):
    sqlite_path: str


@router.get("/audit-logs")
def list_audit_logs(
    action: str = "",
    limit: int = 150,
    _: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action == action)
    rows = query.order_by(AuditLog.created_at.desc()).limit(min(limit, 500)).all()
    return [
        {
            "id": a.id,
            "username": a.username,
            "action": a.action,
            "resource_type": a.resource_type,
            "resource_id": a.resource_id,
            "details": a.details_json,
            "ip_address": a.ip_address,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]


@router.get("/settings")
def get_system_settings(_: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    rows = db.query(AppSetting).all()
    return {
        "db_status": check_db_connection(),
        "settings": [
            {
                "key": r.key,
                "value": r.value_json,
                "description": r.description,
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows
        ],
    }


@router.put("/settings")
def upsert_system_setting(
    payload: SystemSettingUpdate,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    row = db.query(AppSetting).filter(AppSetting.key == payload.key).first()
    if not row:
        row = AppSetting(key=payload.key, value_json=payload.value, description=payload.description, updated_by=admin.id)
        db.add(row)
    else:
        row.value_json = payload.value
        if payload.description:
            row.description = payload.description
        row.updated_by = admin.id
    db.commit()
    log_audit(db, user=admin, action="SYSTEM_SETTING_UPDATED", resource_type="setting", resource_id=payload.key)
    return {"key": row.key, "value": row.value_json}


@router.get("/consistency-check")
def consistency_check(_: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    db_health = check_db_connection()
    complaints_count = db.query(Complaint).count()
    indicators_count = db.query(DigitalIndicator).count()
    evidence_count = db.query(Evidence).count()
    reviews_count = db.query(OfficerReview).count()
    missing_evidence_files = [
        e.reference_number for e in db.query(Evidence).all() if not Path(e.storage_path).exists()
    ]
    return {
        "database": db_health,
        "counts": {
            "complaints": complaints_count,
            "indicators": indicators_count,
            "evidence": evidence_count,
            "reviews": reviews_count,
        },
        "missing_evidence_files": missing_evidence_files,
        "healthy": db_health["connected"] and len(missing_evidence_files) == 0,
    }


@router.post("/backup")
def create_json_backup(admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)), db: Session = Depends(get_db)):
    settings.ensure_dirs()
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    out = Path(settings.BACKUP_STORAGE_DIR) / f"kaval_backup_{ts}.json"
    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "complaints": [
            {
                "complaint_ref": c.complaint_ref,
                "title": c.title,
                "raw_text": c.raw_text,
                "suspect_details": c.suspect_details,
                "status": c.status,
                "review_priority": c.review_priority,
                "fraud_category": c.fraud_category,
            }
            for c in db.query(Complaint).all()
        ],
    }
    out.write_text(json.dumps(data, indent=2), encoding="utf-8")
    log_audit(db, user=admin, action="BACKUP_CREATED", resource_type="backup", resource_id=out.name)
    return {"backup_file": str(out), "complaints_exported": len(data["complaints"])}


@router.post("/migrate-sqlite")
def run_sqlite_migration(
    payload: SqliteMigrationRequest,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    try:
        res = migrate_v01_sqlite(Path(payload.sqlite_path), db)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    log_audit(db, user=admin, action="SQLITE_MIGRATED", resource_type="database", resource_id="sqlite", details=res)
    return res


# KAVAL EMAIL CONTROL CENTER

@router.get("/email/status")
def email_control_status(
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR))
):
    return {
        "provider": "Gmail SMTP",
        "host": settings.SMTP_HOST,
        "port": settings.SMTP_PORT,
        "configured": bool(
            settings.SMTP_USERNAME
            and settings.SMTP_PASSWORD
            and settings.SMTP_FROM_EMAIL
        ),
        "scheduled_emails": settings.KAVAL_SCHEDULED_EMAILS,
        "administrator_email": admin.email
    }


@router.post("/email/test")
def email_control_test(
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db)
):
    from ..email_service import send_template
    from datetime import timedelta

    if not admin.email:
        raise HTTPException(400, "Administrator email is required")

    cutoff = datetime.now(timezone.utc) - timedelta(minutes=5)

    recent = db.query(AuditLog).filter(
        AuditLog.action == "EMAIL_TEST_REQUESTED",
        AuditLog.user_id == admin.id,
        AuditLog.created_at >= cutoff
    ).first()

    if recent:
        raise HTTPException(429, "Wait five minutes before retrying")

    log_audit(
        db,
        user=admin,
        action="EMAIL_TEST_REQUESTED",
        resource_type="email"
    )

    try:
        send_template(
            admin.email,
            "welcome",
            {
                "message": "KAVAL AI email control center test.",
                "status": "SMTP delivery test"
            }
        )
    except Exception:
        log_audit(
            db,
            user=admin,
            action="EMAIL_TEST_FAILED",
            resource_type="email"
        )
        raise HTTPException(502, "Email delivery failed")

    log_audit(
        db,
        user=admin,
        action="EMAIL_TEST_SENT",
        resource_type="email"
    )

    return {"status": "accepted_by_smtp"}


@router.get("/email/history")
def email_control_history(
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db)
):
    rows = db.query(AuditLog).filter(
        AuditLog.action.in_([
            "EMAIL_TEST_REQUESTED",
            "EMAIL_TEST_SENT",
            "EMAIL_TEST_FAILED",
            "EMAIL_DELIVERY_ATTEMPTED",
            "EMAIL_DELIVERY_ACCEPTED",
            "EMAIL_DELIVERY_FAILED"
        ])
    ).order_by(AuditLog.created_at.desc()).limit(100).all()

    return [
        {
            "id": row.id,
            "action": row.action,
            "username": row.username,
            "created_at": row.created_at.isoformat()
        }
        for row in rows
    ]


# KAVAL SCHEDULING CONTROLS

class EmailScheduleRequest(BaseModel):
    enabled: bool


@router.put("/email/schedule")
def update_email_schedule(
    payload: EmailScheduleRequest,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    from ..config import PROJECT_ROOT
    from pathlib import Path
    import re
    import os
    import tempfile

    p = Path(PROJECT_ROOT) / ".env"

    if not p.is_file():
        raise HTTPException(500, "Configuration file unavailable")

    source = p.read_text(encoding="utf-8-sig")

    def set_config(content, key, value):
        pattern = rf"(?m)^[ \t]*{re.escape(key)}[ \t]*=.*$"
        content = re.sub(pattern, "", content)
        return content.rstrip() + f"\n{key}={value}\n"

    updated = set_config(
        source,
        "KAVAL_SCHEDULED_EMAILS",
        "true" if payload.enabled else "false"
    )

    if payload.enabled:
        updated = set_config(
            updated,
            "KAVAL_SCHEDULED_SINCE",
            datetime.now(timezone.utc).isoformat()
        )

    fd, temp = tempfile.mkstemp(
        prefix=".schedule-",
        dir=str(p.parent)
    )

    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(updated)
        os.replace(temp, p)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)

    log_audit(
        db,
        user=admin,
        action="EMAIL_SCHEDULE_UPDATED",
        resource_type="email",
        details={"enabled": payload.enabled}
    )

    return {
        "enabled": payload.enabled,
        "restart_required": True
    }


# KAVAL EMAIL STATISTICS

@router.get("/email/statistics")
def email_statistics(
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    from sqlalchemy import func
    from datetime import timedelta

    cutoff = datetime.now(timezone.utc) - timedelta(days=30)

    rows = db.query(
        AuditLog.action,
        func.count(AuditLog.id)
    ).filter(
        AuditLog.created_at >= cutoff,
        AuditLog.action.in_([
            "EMAIL_DELIVERY_ATTEMPTED",
            "EMAIL_DELIVERY_ACCEPTED",
            "EMAIL_DELIVERY_FAILED",
        ])
    ).group_by(AuditLog.action).all()

    counts = dict(rows)

    attempted = counts.get("EMAIL_DELIVERY_ATTEMPTED", 0)
    accepted = counts.get("EMAIL_DELIVERY_ACCEPTED", 0)
    failed = counts.get("EMAIL_DELIVERY_FAILED", 0)

    return {
        "period_days": 30,
        "attempted": attempted,
        "accepted_by_smtp": accepted,
        "failed": failed,
        "acceptance_rate": round(
            accepted / (accepted + failed) * 100, 2
        ) if accepted + failed else None
    }


@router.post("/email/cleanup-recovery")
def cleanup_recovery_records(
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    from datetime import timedelta
    from ..models import (
        AccountRecoveryToken,
        AccountRecoveryAttempt,
    )

    cutoff = datetime.now(timezone.utc) - timedelta(days=30)

    tokens = db.query(AccountRecoveryToken).filter(
        AccountRecoveryToken.expires_at < cutoff
    ).delete(synchronize_session=False)

    attempts = db.query(AccountRecoveryAttempt).filter(
        AccountRecoveryAttempt.created_at < cutoff
    ).delete(synchronize_session=False)

    log_audit(
        db,
        user=admin,
        action="RECOVERY_RECORDS_CLEANED",
        resource_type="email",
        details={
            "expired_tokens": tokens,
            "old_attempts": attempts,
        }
    )

    return {
        "expired_tokens_removed": tokens,
        "old_attempts_removed": attempts,
    }
