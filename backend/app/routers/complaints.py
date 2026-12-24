import csv
import hashlib
import io
import zipfile
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from openpyxl import load_workbook
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    AIAnalysis,
    AgentExecution,
    Complaint,
    ComplaintImport,
    ComplaintIndicator,
    DigitalIndicator,
    Evidence,
    OfficerReview,
    RiskAssessment,
    User,
)
from ..security import ROLE_ADMINISTRATOR, ROLE_OFFICER, get_current_user, log_audit, require_roles
from ..services.indicator_extractor import extract_indicators
from ..services.risk_engine import run_risk_assessments

router = APIRouter(prefix="/api/complaints", tags=["Complaints"])


class CreateComplaintRequest(BaseModel):
    complaint_ref: str = Field(min_length=2, max_length=80)
    title: str = Field(default="", max_length=255)
    raw_text: str = Field(min_length=3, max_length=5000)
    suspect_details: str = Field(default="", max_length=2000)
    reported_loss_amount: Optional[float] = Field(default=None, ge=0)
    reported_loss_currency: str = Field(default="INR", max_length=16)
    district: str = Field(default="", max_length=64)


def _persist_observed_indicators(db: Session, comp: Complaint) -> None:
    combined = f"{comp.raw_text} {comp.suspect_details}".strip()
    for item in extract_indicators(combined):
        ind = (
            db.query(DigitalIndicator)
            .filter(
                DigitalIndicator.indicator_type == item["type"],
                DigitalIndicator.normalized_value == item["normalized"],
            )
            .first()
        )
        if not ind:
            ind = DigitalIndicator(
                indicator_type=item["type"],
                value=item["value"],
                normalized_value=item["normalized"],
                source="observed",
                confidence=1.0,
            )
            db.add(ind)
            db.flush()
        exists = (
            db.query(ComplaintIndicator)
            .filter(
                ComplaintIndicator.complaint_id == comp.id,
                ComplaintIndicator.indicator_id == ind.id,
                ComplaintIndicator.origin == "observed",
            )
            .first()
        )
        if not exists:
            db.add(
                ComplaintIndicator(
                    complaint_id=comp.id,
                    indicator_id=ind.id,
                    origin="observed",
                    context_snippet=item["context"][:255],
                )
            )


def _complaint_summary_dto(db: Session, c: Complaint) -> dict:
    ind_links = (
        db.query(ComplaintIndicator, DigitalIndicator)
        .join(DigitalIndicator, DigitalIndicator.id == ComplaintIndicator.indicator_id)
        .filter(ComplaintIndicator.complaint_id == c.id)
        .all()
    )
    ind_ids = [ci.indicator_id for ci, _ in ind_links]
    linked_count = 0
    if ind_ids:
        linked_count = (
            db.query(ComplaintIndicator.complaint_id)
            .filter(ComplaintIndicator.indicator_id.in_(ind_ids), ComplaintIndicator.complaint_id != c.id)
            .distinct()
            .count()
        )
    return {
        "id": c.id,
        "complaint_ref": c.complaint_ref,
        "title": c.title,
        "raw_text": c.raw_text,
        "suspect_details": c.suspect_details,
        "district": c.district,
        "language_detected": c.language_detected,
        "fraud_category": c.fraud_category,
        "reported_loss_amount": c.reported_loss_amount,
        "reported_loss_currency": c.reported_loss_currency,
        "status": c.status,
        "review_priority": c.review_priority,
        "ai_status": c.ai_status,
        "indicator_count": len(ind_links),
        "linked_complaints": linked_count,
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
    }


@router.get("/stats")
def dashboard_stats(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    total = db.query(Complaint).count()
    pending = db.query(Complaint).filter(Complaint.status == "Pending").count()
    escalated = db.query(Complaint).filter(Complaint.status == "Escalated").count()
    dismissed = db.query(Complaint).filter(Complaint.status == "Dismissed").count()
    verified = db.query(Complaint).filter(Complaint.status == "Verified").count()
    unique_indicators = db.query(DigitalIndicator).count()
    evidence_count = db.query(Evidence).count()
    high_critical = db.query(Complaint).filter(Complaint.review_priority.in_(["High", "Critical"])).count()

    by_category = [
        {"name": cat or "Unclassified", "count": cnt}
        for cat, cnt in db.query(Complaint.fraud_category, func.count(Complaint.id)).group_by(Complaint.fraud_category).all()
    ]
    by_priority = [
        {"name": pr or "Low", "count": cnt}
        for pr, cnt in db.query(Complaint.review_priority, func.count(Complaint.id)).group_by(Complaint.review_priority).all()
    ]
    by_language = [
        {"name": lang or "Unknown", "count": cnt}
        for lang, cnt in db.query(Complaint.language_detected, func.count(Complaint.id)).group_by(Complaint.language_detected).all()
    ]
    return {
        "total_complaints": total,
        "pending_review": pending,
        "escalated": escalated,
        "dismissed": dismissed,
        "verified": verified,
        "unique_indicators": unique_indicators,
        "evidence_count": evidence_count,
        "high_critical_priority": high_critical,
        "by_category": by_category,
        "by_priority": by_priority,
        "by_language": by_language,
    }


@router.get("")
def list_complaints(
    q: str = "",
    status_filter: str = "",
    priority: str = "",
    category: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = db.query(Complaint)
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    if priority:
        query = query.filter(Complaint.review_priority == priority)
    if category:
        query = query.filter(Complaint.fraud_category == category)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            Complaint.complaint_ref.ilike(like)
            | Complaint.raw_text.ilike(like)
            | Complaint.suspect_details.ilike(like)
            | Complaint.fraud_category.ilike(like)
        )

    total = query.count()
    items = (
        query.order_by(Complaint.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [_complaint_summary_dto(db, c) for c in items],
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_complaint(
    payload: CreateComplaintRequest,
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER)),
    db: Session = Depends(get_db),
):
    ref = payload.complaint_ref.strip()
    if db.query(Complaint).filter(Complaint.complaint_ref == ref).first():
        raise HTTPException(status_code=409, detail=f"Complaint '{ref}' already exists")
    comp = Complaint(
        complaint_ref=ref,
        title=payload.title.strip() or f"Complaint {ref}",
        raw_text=payload.raw_text.strip(),
        suspect_details=payload.suspect_details.strip(),
        district=payload.district.strip() or None,
        reported_loss_amount=payload.reported_loss_amount,
        reported_loss_currency=payload.reported_loss_currency,
    )
    db.add(comp)
    db.flush()
    _persist_observed_indicators(db, comp)
    db.commit()
    run_risk_assessments(db, comp)
    db.refresh(comp)
    log_audit(db, user=user, action="COMPLAINT_CREATED", resource_type="complaint", resource_id=comp.complaint_ref)
    return _complaint_summary_dto(db, comp)


@router.get("/{complaint_id}")
def get_complaint_detail(
    complaint_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    comp = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found")

    ind_rows = (
        db.query(ComplaintIndicator, DigitalIndicator)
        .join(DigitalIndicator, DigitalIndicator.id == ComplaintIndicator.indicator_id)
        .filter(ComplaintIndicator.complaint_id == comp.id)
        .all()
    )
    indicators = []
    for ci, ind in ind_rows:
        other_cnt = (
            db.query(ComplaintIndicator.complaint_id)
            .filter(ComplaintIndicator.indicator_id == ind.id, ComplaintIndicator.complaint_id != comp.id)
            .distinct()
            .count()
        )
        indicators.append(
            {
                "id": ind.id,
                "type": ind.indicator_type,
                "value": ind.value,
                "origin": ci.origin,
                "is_blacklisted": ind.is_blacklisted,
                "other_complaints": other_cnt,
                "context": ci.context_snippet,
            }
        )

    analyses = db.query(AIAnalysis).filter(AIAnalysis.complaint_id == comp.id).order_by(AIAnalysis.created_at.desc()).all()
    executions = db.query(AgentExecution).filter(AgentExecution.complaint_id == comp.id).order_by(AgentExecution.id.desc()).limit(27).all()
    evidences = db.query(Evidence).filter(Evidence.complaint_id == comp.id).order_by(Evidence.created_at.desc()).all()
    risks = db.query(RiskAssessment).filter(RiskAssessment.complaint_id == comp.id).order_by(RiskAssessment.id.desc()).all()
    reviews = db.query(OfficerReview).filter(OfficerReview.complaint_id == comp.id).order_by(OfficerReview.created_at.desc()).all()

    return {
        **_complaint_summary_dto(db, comp),
        "indicators": indicators,
        "analyses": [
            {
                "id": a.id,
                "model_name": a.model_name,
                "language": a.language,
                "summary": a.summary,
                "fraud_category": a.fraud_category,
                "reported_loss": a.reported_loss,
                "status": a.status,
                "error_message": a.error_message,
                "duration_ms": a.duration_ms,
                "trace": a.agent_trace_json,
                "raw_json": a.raw_json,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in analyses
        ],
        "agent_executions": [
            {
                "id": ex.id,
                "agent_name": ex.agent_name,
                "step_order": ex.step_order,
                "status": ex.status,
                "output": ex.output_json,
                "error_message": ex.error_message,
                "duration_ms": ex.duration_ms,
            }
            for ex in executions
        ],
        "evidence": [
            {
                "id": e.id,
                "reference_number": e.reference_number,
                "filename": e.filename,
                "mime_type": e.mime_type,
                "file_size": e.file_size,
                "sha256_hash": e.sha256_hash,
                "ocr_text": e.ocr_text,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in evidences
        ],
        "risk_assessments": [
            {
                "id": r.id,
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
            }
            for r in risks
        ],
        "reviews": [
            {
                "id": rv.id,
                "decision": rv.decision,
                "remarks": rv.remarks,
                "created_at": rv.created_at.isoformat() if rv.created_at else None,
            }
            for rv in reviews
        ],
    }


def _parse_import_rows(raw: bytes, is_excel: bool) -> list[dict]:
    if is_excel:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            if sum(i.file_size for i in z.infolist()) > 12_000_000:
                raise ValueError("Decompressed Excel archive exceeds safety limit")
        book = load_workbook(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
        try:
            sheet = book.worksheets[0]
            if (sheet.max_column or 0) > 60 or (sheet.max_row or 0) > 2001:
                raise ValueError("Sheet exceeds column/row limit")
            rows = list(sheet.iter_rows(values_only=True, max_row=2002, max_col=60))
        finally:
            book.close()
    else:
        rows = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))

    if not rows or len(rows) < 2:
        raise ValueError("File has no data rows")
    headers = [str(x or "").strip().lower() for x in rows[0]]
    if "complaint id" not in headers or "crime additional information" not in headers:
        raise ValueError("Missing required headers: 'Complaint ID' and 'Crime Additional Information'")

    parsed = []
    seen_ids = set()
    for row in rows[1:]:
        if not any(v is not None and str(v).strip() for v in row):
            continue
        obj = dict(zip(headers, [str(v).strip() if v is not None else "" for v in row]))
        cid = obj.get("complaint id", "")
        info = obj.get("crime additional information", "")
        suspect = obj.get("suspect details", "")
        if not cid or not info or cid in seen_ids or len(cid) > 80 or len(info) > 5000:
            raise ValueError(f"Invalid or duplicate row for ID '{cid}'")
        seen_ids.add(cid)
        district = obj.get("district", "")
        parsed.append({"complaint_ref": cid, "raw_text": info, "suspect_details": suspect, "district": district[:64]})

    if not 1 <= len(parsed) <= 2000:
        raise ValueError("Row count must be between 1 and 2000")
    return parsed


@router.post("/import")
async def import_complaints(
    file: UploadFile = File(...),
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER)),
    db: Session = Depends(get_db),
):
    raw = await file.read()
    if len(raw) > 3_000_000:
        raise HTTPException(status_code=413, detail="Import file exceeds 3 MB limit")

    fname = (file.filename or "import.csv").strip()
    is_excel = fname.lower().endswith(".xlsx")
    try:
        rows = _parse_import_rows(raw, is_excel)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    file_hash = hashlib.sha256(raw).hexdigest()
    imp = ComplaintImport(
        filename=fname[:255],
        file_type="xlsx" if is_excel else "csv",
        file_hash=file_hash,
        total_rows=len(rows),
        imported_by=user.id,
    )
    db.add(imp)
    db.flush()

    added = 0
    skipped = 0
    new_complaints = []
    for item in rows:
        existing = db.query(Complaint).filter(Complaint.complaint_ref == item["complaint_ref"]).first()
        if existing:
            if existing.raw_text != item["raw_text"]:
                db.rollback()
                raise HTTPException(
                    status_code=409,
                    detail=f"Changed content for existing ID '{item['complaint_ref']}'. Batch rejected.",
                )
            skipped += 1
            continue
        comp = Complaint(
            complaint_ref=item["complaint_ref"],
            title=f"Complaint {item['complaint_ref']}",
            raw_text=item["raw_text"],
            suspect_details=item["suspect_details"],
            district=item.get("district") or None,
            import_id=imp.id,
        )
        db.add(comp)
        db.flush()
        _persist_observed_indicators(db, comp)
        new_complaints.append(comp)
        added += 1

    imp.added_rows = added
    imp.skipped_rows = skipped
    db.commit()

    for comp in new_complaints:
        run_risk_assessments(db, comp)

    log_audit(
        db,
        user=user,
        action="COMPLAINTS_IMPORTED",
        resource_type="complaint_import",
        resource_id=str(imp.id),
        details={"filename": fname, "added": added, "skipped": skipped},
    )
    return {"import_id": imp.id, "total_rows": len(rows), "added": added, "skipped": skipped}
