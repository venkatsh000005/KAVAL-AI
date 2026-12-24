import hashlib
import uuid
from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile
from PIL import Image
from pypdf import PdfReader
import pytesseract
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Complaint, Evidence, EvidenceCustodyLog, User

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".pdf", ".txt", ".csv", ".xlsx"}

for _tesseract_path in (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
):
    if Path(_tesseract_path).exists():
        pytesseract.pytesseract.tesseract_cmd = _tesseract_path
        break


def extract_text_from_file(path: Path, ext: str) -> str:
    try:
        if ext in {".txt", ".csv"}:
            return path.read_text(encoding="utf-8", errors="ignore")[:20000]
        if ext == ".pdf":
            reader = PdfReader(str(path))
            chunks = [page.extract_text() or "" for page in reader.pages[:15]]
            return "\n".join(chunks).strip()[:20000]
        if ext in {".png", ".jpg", ".jpeg", ".webp"}:
            try:
                img = Image.open(path)
                return pytesseract.image_to_string(img).strip()[:20000]
            except Exception:
                return ""
    except Exception:
        return ""
    return ""


async def store_evidence_file(
    db: Session,
    *,
    complaint: Complaint,
    file: UploadFile,
    notes: str,
    user: User,
) -> Evidence:
    settings.ensure_dirs()
    orig_name = Path(file.filename or "evidence.bin").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded evidence file is empty")
    if len(raw) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"Evidence file exceeds {settings.MAX_UPLOAD_BYTES} bytes limit")

    sha256_hex = hashlib.sha256(raw).hexdigest()
    ref_num = f"EVD-{uuid.uuid4().hex[:10].upper()}"
    safe_disk_name = f"{ref_num}{ext}"
    dest = Path(settings.EVIDENCE_STORAGE_DIR) / safe_disk_name
    dest.write_bytes(raw)

    ocr_text = extract_text_from_file(dest, ext)

    ev = Evidence(
        reference_number=ref_num,
        complaint_id=complaint.id,
        filename=orig_name[:255],
        mime_type=(file.content_type or "application/octet-stream")[:128],
        file_size=len(raw),
        sha256_hash=sha256_hex,
        storage_path=str(dest),
        ocr_text=ocr_text,
        notes=notes[:1000],
        uploaded_by=user.id,
    )
    db.add(ev)
    db.flush()

    db.add(
        EvidenceCustodyLog(
            evidence_id=ev.id,
            action="UPLOADED",
            actor_id=user.id,
            details=f"Stored {orig_name} ({len(raw)} bytes), SHA-256={sha256_hex}",
        )
    )
    db.commit()
    db.refresh(ev)
    return ev


def verify_evidence_integrity(ev: Evidence) -> Tuple[bool, str]:
    p = Path(ev.storage_path)
    if not p.exists():
        return False, "File missing on disk"
    current_hash = hashlib.sha256(p.read_bytes()).hexdigest()
    if current_hash != ev.sha256_hash:
        return False, f"SHA-256 mismatch (expected {ev.sha256_hash}, got {current_hash})"
    return True, current_hash
