from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Complaint, Evidence, EvidenceCustodyLog, User
from ..security import ROLE_ADMINISTRATOR, ROLE_ANALYST, ROLE_OFFICER, get_current_user, log_audit, require_roles
from ..services.evidence_service import store_evidence_file, verify_evidence_integrity

router = APIRouter(prefix="/api/evidence", tags=["Digital Evidence"])


@router.get("")
def list_evidence(
    q: str = "",
    complaint_id: int | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = db.query(Evidence)
    if complaint_id:
        query = query.filter(Evidence.complaint_id == complaint_id)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            Evidence.reference_number.ilike(like)
            | Evidence.filename.ilike(like)
            | Evidence.ocr_text.ilike(like)
            | Evidence.notes.ilike(like)
        )
    items = query.order_by(Evidence.created_at.desc()).limit(200).all()
    return [
        {
            "id": e.id,
            "reference_number": e.reference_number,
            "complaint_id": e.complaint_id,
            "filename": e.filename,
            "mime_type": e.mime_type,
            "file_size": e.file_size,
            "sha256_hash": e.sha256_hash,
            "ocr_text": e.ocr_text,
            "notes": e.notes,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in items
    ]


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_evidence(
    complaint_id: int = Form(...),
    notes: str = Form(""),
    file: UploadFile = File(...),
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER, ROLE_ANALYST)),
    db: Session = Depends(get_db),
):
    comp = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found")
    ev = await store_evidence_file(db, complaint=comp, file=file, notes=notes, user=user)
    log_audit(db, user=user, action="EVIDENCE_UPLOADED", resource_type="evidence", resource_id=ev.reference_number)
    return {
        "id": ev.id,
        "reference_number": ev.reference_number,
        "filename": ev.filename,
        "sha256_hash": ev.sha256_hash,
        "ocr_text": ev.ocr_text,
    }


@router.get("/{evidence_id}/verify")
def verify_evidence(evidence_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")
    ok, detail = verify_evidence_integrity(ev)
    db.add(EvidenceCustodyLog(evidence_id=ev.id, action="INTEGRITY_CHECK", actor_id=user.id, details=f"valid={ok}: {detail}"))
    db.commit()
    log_audit(
        db,
        user=user,
        action="EVIDENCE_INTEGRITY_CHECK",
        resource_type="evidence",
        resource_id=ev.reference_number,
        details={"valid": ok, "sha256": detail if ok else ev.sha256_hash},
    )
    return {"reference_number": ev.reference_number, "valid": ok, "sha256": detail}


@router.get("/{evidence_id}/custody")
def custody_history(evidence_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")
    logs = db.query(EvidenceCustodyLog).filter(EvidenceCustodyLog.evidence_id == ev.id).order_by(EvidenceCustodyLog.created_at.desc()).all()
    return [
        {"id": l.id, "action": l.action, "details": l.details, "created_at": l.created_at.isoformat() if l.created_at else None}
        for l in logs
    ]


@router.get("/{evidence_id}/download")
def download_evidence(evidence_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ev = db.query(Evidence).filter(Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")
    p = Path(ev.storage_path)
    if not p.exists():
        raise HTTPException(status_code=404, detail="Stored evidence file missing")
    db.add(EvidenceCustodyLog(evidence_id=ev.id, action="DOWNLOADED", actor_id=user.id, details=f"Downloaded by {user.username}"))
    db.commit()
    log_audit(db, user=user, action="EVIDENCE_DOWNLOADED", resource_type="evidence", resource_id=ev.reference_number)
    return FileResponse(p, filename=ev.filename, media_type=ev.mime_type)
