import sqlite3
from pathlib import Path
from typing import Dict
from sqlalchemy.orm import Session

from ..models import Complaint, ComplaintIndicator, DigitalIndicator, OfficerReview
from .indicator_extractor import extract_indicators


def migrate_v01_sqlite(sqlite_path: Path, db: Session) -> Dict[str, int]:
    """
    Non-destructive migration utility from KAVAL AI v0.1 local.sqlite
    into the relational SQLAlchemy database.
    """
    if not sqlite_path.exists():
        raise FileNotFoundError(f"SQLite file not found: {sqlite_path}")

    src = sqlite3.connect(sqlite_path)
    migrated_cases = 0
    migrated_reviews = 0
    try:
        rows = src.execute("SELECT id, body, state, note FROM cases").fetchall()
        for cid, body, state, note in rows:
            existing = db.query(Complaint).filter(Complaint.complaint_ref == str(cid)).first()
            if existing:
                continue
            comp = Complaint(
                complaint_ref=str(cid),
                title=f"Migrated {cid}",
                raw_text=str(body or ""),
                status=str(state or "Pending"),
                ai_status="Not Analyzed",
            )
            db.add(comp)
            db.flush()
            for ind_item in extract_indicators(comp.raw_text):
                ind = (
                    db.query(DigitalIndicator)
                    .filter(
                        DigitalIndicator.indicator_type == ind_item["type"],
                        DigitalIndicator.normalized_value == ind_item["normalized"],
                    )
                    .first()
                )
                if not ind:
                    ind = DigitalIndicator(
                        indicator_type=ind_item["type"],
                        value=ind_item["value"],
                        normalized_value=ind_item["normalized"],
                        source="observed",
                    )
                    db.add(ind)
                    db.flush()
                db.add(
                    ComplaintIndicator(
                        complaint_id=comp.id,
                        indicator_id=ind.id,
                        origin="observed",
                        context_snippet=ind_item["context"][:255],
                    )
                )
            if note or state != "Pending":
                db.add(OfficerReview(complaint_id=comp.id, decision=str(state or "Pending"), remarks=str(note or "")))
                migrated_reviews += 1
            migrated_cases += 1
        db.commit()
    finally:
        src.close()

    return {"migrated_cases": migrated_cases, "migrated_reviews": migrated_reviews}
