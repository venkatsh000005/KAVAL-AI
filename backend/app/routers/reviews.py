from ..notify3 import record

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Complaint, IntelligenceAlert, OfficerReview, User
from ..security import ROLE_ADMINISTRATOR, ROLE_OFFICER, get_current_user, log_audit, require_roles

router = APIRouter(prefix="/api/reviews", tags=["Officer Review"])


class SubmitReviewRequest(BaseModel):
    complaint_id: int
    decision: str = Field(pattern="^(Pending|Escalated|Dismissed|Verified)$")
    remarks: str = Field(default="", max_length=2000)


@router.get("")
def list_reviews(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = (
        db.query(OfficerReview, Complaint.complaint_ref, User.username)
        .join(Complaint, Complaint.id == OfficerReview.complaint_id)
        .outerjoin(User, User.id == OfficerReview.reviewer_id)
        .order_by(OfficerReview.created_at.desc())
        .limit(200)
        .all()
    )
    return [
        {
            "id": rv.id,
            "complaint_id": rv.complaint_id,
            "complaint_ref": cref,
            "reviewer": uname or "system",
            "decision": rv.decision,
            "remarks": rv.remarks,
            "created_at": rv.created_at.isoformat() if rv.created_at else None,
        }
        for rv, cref, uname in rows
    ]




@router.post("")
def submit_review(
    payload: SubmitReviewRequest,
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER)),
    db: Session = Depends(get_db),
):
    comp = db.query(Complaint).filter(Complaint.id == payload.complaint_id).with_for_update().first()
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found")
    existing = (
        db.query(OfficerReview)
        .filter(
            OfficerReview.complaint_id == comp.id,
            OfficerReview.reviewer_id == user.id,
            OfficerReview.decision == payload.decision,
            OfficerReview.remarks == payload.remarks.strip(),
        )
        .order_by(OfficerReview.created_at.desc())
        .first()
    )
    if existing:
        return {
            "saved": True,
            "review_id": existing.id,
            "complaint_ref": comp.complaint_ref,
            "status": comp.status,
            "duplicate": True,
        }
    comp.status = payload.decision
    rv = OfficerReview(
        complaint_id=comp.id,
        reviewer_id=user.id,
        decision=payload.decision,
        remarks=payload.remarks.strip(),
    )
    db.add(rv)
    db.flush()
    if payload.decision in ("Verified","Pending","Escalated"):
        escalated = payload.decision=="Escalated"
        record(db,comp,"escalation" if escalated else "review",
               "Officer review: "+payload.decision,"High" if escalated else "Medium",
               {"decision":payload.decision,"review_id":rv.id})
    db.commit()
    db.refresh(rv)
    log_audit(
        db,
        user=user,
        action="OFFICER_REVIEW_SUBMITTED",
        resource_type="complaint",
        resource_id=comp.complaint_ref,
        details={"decision": payload.decision},
    )
    return {"saved": True, "review_id": rv.id, "complaint_ref": comp.complaint_ref, "status": comp.status}
