from datetime import datetime, timezone
from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AppSetting, Complaint, RiskAssessment, User
from ..security import ROLE_ADMINISTRATOR, ROLE_OFFICER, get_current_user, log_audit, require_roles
from ..services.risk_engine import get_risk_config, run_risk_assessments

router = APIRouter(prefix="/api/risk", tags=["Risk Assessment"])


class ConfirmRiskRequest(BaseModel):
    officer_confirmed: bool = True
    false_positive: bool = False


class UpdateRiskThresholdsRequest(BaseModel):
    thresholds: Dict[str, Any]


@router.get("")
def list_risks(
    assessment_type: str = "",
    level: str = "",
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = db.query(RiskAssessment, Complaint.complaint_ref).join(Complaint, Complaint.id == RiskAssessment.complaint_id)
    if assessment_type:
        query = query.filter(RiskAssessment.assessment_type == assessment_type)
    if level:
        query = query.filter(RiskAssessment.level == level)
    rows = query.order_by(RiskAssessment.created_at.desc()).limit(300).all()
    return [
        {
            "id": r.id,
            "complaint_id": r.complaint_id,
            "complaint_ref": cref,
            "assessment_type": r.assessment_type,
            "score": r.score,
            "max_score": r.max_score,
            "level": r.level,
            "applicable_criteria_count": r.applicable_criteria_count,
            "red_flags": r.red_flags_json,
            "supporting_evidence": r.supporting_evidence_json,
            "missing_info": r.missing_info_json,
            "explanation": r.explanation,
            "officer_confirmed": r.officer_confirmed,
            "false_positive": r.false_positive,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r, cref in rows
    ]


@router.post("/evaluate/{complaint_id}")
def evaluate_complaint_risk(
    complaint_id: int,
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER)),
    db: Session = Depends(get_db),
):
    comp = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found")
    created = run_risk_assessments(db, comp)
    log_audit(db, user=user, action="RISK_EVALUATED", resource_type="complaint", resource_id=comp.complaint_ref)
    return [
        {
            "id": r.id,
            "assessment_type": r.assessment_type,
            "score": r.score,
            "level": r.level,
            "red_flags": r.red_flags_json,
        }
        for r in created
    ]


@router.patch("/{risk_id}/confirm")
def confirm_risk(
    risk_id: int,
    payload: ConfirmRiskRequest,
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER)),
    db: Session = Depends(get_db),
):
    r = db.query(RiskAssessment).filter(RiskAssessment.id == risk_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Risk assessment not found")
    r.officer_confirmed = payload.officer_confirmed
    r.false_positive = payload.false_positive
    r.confirmed_by = user.id
    r.confirmed_at = datetime.now(timezone.utc)
    db.commit()
    log_audit(
        db,
        user=user,
        action="RISK_CONFIRMED",
        resource_type="risk_assessment",
        resource_id=str(r.id),
        details={"confirmed": payload.officer_confirmed, "false_positive": payload.false_positive},
    )
    return {"id": r.id, "officer_confirmed": r.officer_confirmed, "false_positive": r.false_positive}


@router.get("/thresholds")
def get_thresholds(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return get_risk_config(db)


@router.put("/thresholds")
def update_thresholds(
    payload: UpdateRiskThresholdsRequest,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    row = db.query(AppSetting).filter(AppSetting.key == "risk_thresholds").first()
    if not row:
        row = AppSetting(key="risk_thresholds", value_json=payload.thresholds, description="Configurable risk scoring thresholds", updated_by=admin.id)
        db.add(row)
    else:
        row.value_json = payload.thresholds
        row.updated_by = admin.id
    db.commit()
    log_audit(db, user=admin, action="RISK_THRESHOLDS_UPDATED", resource_type="setting", resource_id="risk_thresholds")
    return payload.thresholds
