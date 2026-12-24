from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import BlacklistRecord, Complaint, ComplaintIndicator, DigitalIndicator, User
from ..security import ROLE_ADMINISTRATOR, ROLE_ANALYST, ROLE_OFFICER, get_current_user, log_audit, require_roles

router = APIRouter(prefix="/api/indicators", tags=["Digital Indicators"])


class BlacklistCreateRequest(BaseModel):
    indicator_type: str = Field(min_length=2, max_length=48)
    value: str = Field(min_length=2, max_length=512)
    source_name: str = Field(default="Authorized Intelligence", max_length=128)
    severity: str = Field(default="High", max_length=32)
    notes: str = Field(default="", max_length=1000)


@router.get("")
def list_indicators(
    q: str = "",
    indicator_type: str = "",
    payment_only: bool = False,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = db.query(DigitalIndicator)
    if indicator_type:
        query = query.filter(DigitalIndicator.indicator_type == indicator_type)
    if payment_only:
        query = query.filter(
            DigitalIndicator.indicator_type.in_(
                ["UPI ID", "Payment Link", "Bank Transfer Ref", "Bank IFSC", "QR Payment Ref", "Payment Gateway", "Crypto Address", "Gift Card Ref"]
            )
        )
    if q.strip():
        query = query.filter(DigitalIndicator.value.ilike(f"%{q.strip()}%"))

    items = query.order_by(DigitalIndicator.created_at.desc()).limit(300).all()
    result = []
    for ind in items:
        comp_rows = (
            db.query(Complaint.id, Complaint.complaint_ref, Complaint.status)
            .join(ComplaintIndicator, ComplaintIndicator.complaint_id == Complaint.id)
            .filter(ComplaintIndicator.indicator_id == ind.id)
            .distinct()
            .all()
        )
        result.append(
            {
                "id": ind.id,
                "type": ind.indicator_type,
                "value": ind.value,
                "source": ind.source,
                "is_blacklisted": ind.is_blacklisted,
                "confidence": ind.confidence,
                "complaint_count": len(comp_rows),
                "complaints": [{"id": cid, "complaint_ref": cref, "status": st} for cid, cref, st in comp_rows],
            }
        )
    return result


@router.get("/blacklist")
def list_blacklist(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.query(BlacklistRecord).order_by(BlacklistRecord.created_at.desc()).all()
    return [
        {
            "id": b.id,
            "indicator_type": b.indicator_type,
            "value": b.value,
            "source_name": b.source_name,
            "severity": b.severity,
            "notes": b.notes,
            "created_at": b.created_at.isoformat() if b.created_at else None,
        }
        for b in rows
    ]


@router.post("/blacklist", status_code=status.HTTP_201_CREATED)
def add_blacklist_record(
    payload: BlacklistCreateRequest,
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER, ROLE_ANALYST)),
    db: Session = Depends(get_db),
):
    val_norm = payload.value.strip().lower()
    existing = (
        db.query(BlacklistRecord)
        .filter(BlacklistRecord.indicator_type == payload.indicator_type.strip(), BlacklistRecord.value == val_norm)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Blacklist record already exists")
    rec = BlacklistRecord(
        indicator_type=payload.indicator_type.strip(),
        value=val_norm,
        source_name=payload.source_name.strip(),
        severity=payload.severity.strip(),
        notes=payload.notes.strip(),
        added_by=user.id,
    )
    db.add(rec)
    db.query(DigitalIndicator).filter(DigitalIndicator.normalized_value == val_norm).update({"is_blacklisted": True})
    db.commit()
    db.refresh(rec)
    log_audit(db, user=user, action="BLACKLIST_ADDED", resource_type="blacklist", resource_id=str(rec.id), details={"value": val_norm})
    return {"id": rec.id, "indicator_type": rec.indicator_type, "value": rec.value, "severity": rec.severity}
