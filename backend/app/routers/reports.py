from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Complaint, ReportRecord, User
from ..security import ROLE_ADMINISTRATOR, ROLE_ANALYST, ROLE_OFFICER, get_current_user, log_audit, require_roles
from ..services.report_service import generate_report

router = APIRouter(prefix="/api/reports", tags=["Reports"])

VALID_REPORT_TYPES = {
    "individual_complaint",
    "ai_analysis",
    "evidence_inventory",
    "risk_assessment",
    "daily_intelligence",
    "weekly_statistical",
    "officer_review",
    "audit_history",
    "draft_notice",
}


class GenerateReportRequest(BaseModel):
    report_type: str = Field(min_length=3, max_length=64)
    format: str = Field(pattern="^(pdf|csv|xlsx|json)$")
    complaint_id: Optional[int] = None
    title: Optional[str] = Field(default=None, max_length=255)


@router.get("")
def list_reports(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.query(ReportRecord).order_by(ReportRecord.created_at.desc()).limit(100).all()
    return [
        {
            "id": r.id,
            "report_uid": r.report_uid,
            "report_type": r.report_type,
            "title": r.title,
            "complaint_id": r.complaint_id,
            "format": r.format,
            "metadata": r.metadata_json,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/generate", status_code=status.HTTP_201_CREATED)
def create_report(
    payload: GenerateReportRequest,
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER, ROLE_ANALYST)),
    db: Session = Depends(get_db),
):
    if payload.report_type not in VALID_REPORT_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid report_type. Allowed: {', '.join(sorted(VALID_REPORT_TYPES))}")
    if payload.report_type in {"individual_complaint", "ai_analysis", "evidence_inventory", "risk_assessment", "officer_review"} and payload.complaint_id is None:
        raise HTTPException(status_code=400, detail=f"{payload.report_type.replace('_', ' ').title()} requires complaint_id")
    if payload.complaint_id is not None:
        complaint = db.query(Complaint).filter(Complaint.id == payload.complaint_id).first()
        if not complaint:
            raise HTTPException(status_code=404, detail="Complaint not found")
    rec = generate_report(
        db,
        report_type=payload.report_type,
        fmt=payload.format,
        user=user,
        complaint_id=payload.complaint_id,
        title=payload.title,
    )
    log_audit(db, user=user, action="REPORT_GENERATED", resource_type="report", resource_id=rec.report_uid, details={"format": rec.format, "type": rec.report_type})
    _notify_report_ready(db, user)
    return {
        "id": rec.id,
        "report_uid": rec.report_uid,
        "report_type": rec.report_type,
        "title": rec.title,
        "format": rec.format,
        "metadata": rec.metadata_json,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
    }


@router.get("/{report_id}/download")
def download_report(report_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rec = db.query(ReportRecord).filter(ReportRecord.id == report_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Report not found")
    p = Path(rec.file_path)
    if not p.exists():
        raise HTTPException(status_code=404, detail="Report file missing")
    log_audit(db, user=user, action="REPORT_DOWNLOADED", resource_type="report", resource_id=rec.report_uid)
    return FileResponse(p, filename=p.name)


# KAVAL REPORT READY EMAIL

def _notify_report_ready(db, user):
    import logging
    from ..models import EmailVerification
    from ..email_service import send_email

    try:
        verified = db.get(EmailVerification, user.id)

        if not user.is_active or not verified:
            return

        if not user.email or verified.email != user.email:
            return

        message = (
            "Your requested report is ready. "
            "Sign in to KAVAL AI to access it securely."
        )

        html = """
        <div style="background:#FFF8E7;padding:24px;font-family:Arial">
          <div style="background:#590014;color:#FFD700;padding:24px">
            <h2>K A V A L  A I</h2>
            INTELLIGENCE - SECURITY - JUSTICE
          </div>
          <div style="padding:24px;color:#100B0D">
            <h2>Report Ready</h2>
            <p>Your requested report is ready.</p>
            <p>Sign in to KAVAL AI to access it securely.</p>
            <p>No confidential report data is included in this email.</p>
          </div>
        </div>
        """

        send_email(
            user.email,
            "KAVAL AI | Report Ready",
            message,
            html
        )

    except Exception:
        logging.getLogger("kaval.email").warning(
            "Report notification unavailable"
        )
