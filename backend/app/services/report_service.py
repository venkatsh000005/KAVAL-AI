import csv
import io
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fpdf import FPDF
from openpyxl import Workbook
from sqlalchemy.orm import Session

from ..config import settings
from ..models import (
    AIAnalysis,
    AuditLog,
    Complaint,
    Evidence,
    OfficerReview,
    ReportRecord,
    RiskAssessment,
    User,
)


def _gather_report_payload(db: Session, report_type: str, complaint_id: Optional[int]) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    report_uid = f"RPT-{now.strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}"

    complaints = (
        db.query(Complaint).filter(Complaint.id == complaint_id).all()
        if complaint_id is not None
        else db.query(Complaint).order_by(Complaint.created_at.desc()).all()
    )
    if report_type in {"individual_complaint", "ai_analysis", "evidence_inventory", "risk_assessment", "officer_review", "draft_notice"} and complaint_id is not None:
        complaints = db.query(Complaint).filter(Complaint.id == complaint_id).all()
    complaint_refs = [c.complaint_ref for c in complaints]
    ev_list = (
        db.query(Evidence).filter(Evidence.complaint_id == complaint_id).all()
        if complaint_id is not None
        else db.query(Evidence).all()
    )
    evidence_refs = [e.reference_number for e in ev_list]
    reviews = (
        db.query(OfficerReview).filter(OfficerReview.complaint_id == complaint_id).all()
        if complaint_id is not None
        else db.query(OfficerReview).all()
    )
    analyses = (
        db.query(AIAnalysis).filter(AIAnalysis.complaint_id == complaint_id).all()
        if complaint_id is not None
        else db.query(AIAnalysis).all()
    )
    risks = (
        db.query(RiskAssessment).filter(RiskAssessment.complaint_id == complaint_id).all()
        if complaint_id is not None
        else db.query(RiskAssessment).all()
    )
    audits = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(200).all()

    rows: List[Dict[str, Any]] = []
    if report_type in {"individual_complaint", "ai_analysis", "daily_intelligence", "weekly_statistical", "draft_notice"}:
        for c in complaints:
            latest_ai = next((a for a in analyses if a.complaint_id == c.id), None)
            rows.append(
                {
                    "Complaint Ref": c.complaint_ref,
                    "Status": c.status,
                    "Priority": c.review_priority,
                    "Language": c.language_detected,
                    "Category": c.fraud_category,
                    "Reported Loss": f"{c.reported_loss_amount or 'N/A'} {c.reported_loss_currency}",
                    "AI Summary": (latest_ai.summary if latest_ai else "")[:300],
                }
            )
    elif report_type == "evidence_inventory":
        for e in ev_list:
            rows.append(
                {
                    "Evidence Ref": e.reference_number,
                    "Filename": e.filename,
                    "MIME": e.mime_type,
                    "Size (B)": e.file_size,
                    "SHA-256": e.sha256_hash,
                    "Uploaded": e.created_at.isoformat() if e.created_at else "",
                }
            )
    elif report_type == "risk_assessment":
        for r in risks:
            rows.append(
                {
                    "Complaint ID": r.complaint_id,
                    "Type": r.assessment_type,
                    "Score": f"{r.score}/{r.max_score}",
                    "Level": r.level,
                    "Confirmed": r.officer_confirmed,
                    "False Positive": r.false_positive,
                    "Explanation": r.explanation[:250],
                }
            )
    elif report_type == "officer_review":
        for rev in reviews:
            rows.append(
                {
                    "Complaint ID": rev.complaint_id,
                    "Decision": rev.decision,
                    "Remarks": rev.remarks[:300],
                    "Timestamp": rev.created_at.isoformat() if rev.created_at else "",
                }
            )
    elif report_type == "audit_history":
        for au in audits:
            rows.append(
                {
                    "Time": au.created_at.isoformat() if au.created_at else "",
                    "User": au.username,
                    "Action": au.action,
                    "Resource": f"{au.resource_type}:{au.resource_id}",
                }
            )

    review_status = complaints[0].status if len(complaints) == 1 else f"{len(complaints)} complaint(s)"
    return {
        "report_uid": report_uid,
        "report_type": report_type,
        "generated_at": now.isoformat(),
        "source_complaint_references": complaint_refs,
        "evidence_references": evidence_refs,
        "officer_review_status": review_status,
        "ai_generated_content_notice": "Portions of summaries/classifications were generated by local AI (Ollama) and require human officer verification.",
        "limitations": "Review indicators and automated extractions do not constitute legal proof or automated enforcement.",
        "rows": rows,
    }


def _safe_pdf_text(text: str) -> str:
    return str(text or "").encode("latin-1", errors="replace").decode("latin-1")


def generate_report(
    db: Session,
    *,
    report_type: str,
    fmt: str,
    user: User,
    complaint_id: Optional[int] = None,
    title: Optional[str] = None,
) -> ReportRecord:
    settings.ensure_dirs()
    payload = _gather_report_payload(db, report_type, complaint_id)
    report_uid = payload["report_uid"]
    rpt_title = title or f"KAVAL AI - {report_type.replace('_', ' ').title()}"
    out_dir = Path(settings.REPORTS_STORAGE_DIR)
    fmt = fmt.lower()

    if fmt == "csv":
        dest = out_dir / f"{report_uid}.csv"
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["Report ID", report_uid])
        writer.writerow(["Generated At", payload["generated_at"]])
        writer.writerow(["Complaints", ", ".join(payload["source_complaint_references"])])
        writer.writerow(["Evidence Refs", ", ".join(payload["evidence_references"])])
        writer.writerow(["Officer Review Status", payload["officer_review_status"]])
        writer.writerow(["AI Notice", payload["ai_generated_content_notice"]])
        writer.writerow(["Limitations", payload["limitations"]])
        writer.writerow([])
        if payload["rows"]:
            headers = list(payload["rows"][0].keys())
            writer.writerow(headers)
            for r in payload["rows"]:
                writer.writerow([r.get(h, "") for h in headers])
        dest.write_text(buf.getvalue(), encoding="utf-8-sig")

    elif fmt == "xlsx":
        dest = out_dir / f"{report_uid}.xlsx"
        wb = Workbook()
        ws = wb.active
        ws.title = "Report"
        ws.append(["Report ID", report_uid])
        ws.append(["Generated At", payload["generated_at"]])
        ws.append(["Source Complaints", ", ".join(payload["source_complaint_references"])])
        ws.append(["Evidence References", ", ".join(payload["evidence_references"])])
        ws.append(["Officer Review Status", payload["officer_review_status"]])
        ws.append(["AI Content Notice", payload["ai_generated_content_notice"]])
        ws.append(["Limitations", payload["limitations"]])
        ws.append([])
        if payload["rows"]:
            headers = list(payload["rows"][0].keys())
            ws.append(headers)
            for r in payload["rows"]:
                ws.append([str(r.get(h, "")) for h in headers])
        wb.save(dest)

    elif fmt == "pdf":
        dest = out_dir / f"{report_uid}.pdf"
        pdf = FPDF()
        pdf.set_auto_page_break(auto=True, margin=15)
        pdf.add_page()
        pdf.set_font("Helvetica", "B", 14)
        pdf.cell(0, 10, _safe_pdf_text(rpt_title), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", size=9)
        meta_lines = [
            f"Report ID: {report_uid}",
            f"Generated At: {payload['generated_at']}",
            f"Source Complaints: {', '.join(payload['source_complaint_references'][:20]) or 'None'}",
            f"Evidence References: {', '.join(payload['evidence_references'][:20]) or 'None'}",
            f"Officer Review Status: {payload['officer_review_status']}",
            f"AI Attribution: {payload['ai_generated_content_notice']}",
            f"Limitations: {payload['limitations']}",
        ]
        for line in meta_lines:
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(pdf.epw, 5, _safe_pdf_text(line), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(4)
        for idx, r in enumerate(payload["rows"][:100], 1):
            pdf.set_font("Helvetica", "B", 9)
            pdf.set_x(pdf.l_margin)
            pdf.cell(pdf.epw, 6, _safe_pdf_text(f"Record #{idx}"), new_x="LMARGIN", new_y="NEXT")
            pdf.set_font("Helvetica", size=8)
            for k, v in r.items():
                pdf.set_x(pdf.l_margin)
                pdf.multi_cell(pdf.epw, 4.5, _safe_pdf_text(f"  {k}: {v}"), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(2)
        pdf.output(str(dest))

    else:
        fmt = "json"
        dest = out_dir / f"{report_uid}.json"
        dest.write_text(json.dumps({"title": rpt_title, **payload}, indent=2), encoding="utf-8")

    rec = ReportRecord(
        report_uid=report_uid,
        report_type=report_type,
        title=rpt_title,
        complaint_id=complaint_id,
        generated_by=user.id,
        format=fmt,
        file_path=str(dest),
        metadata_json={
            "generated_at": payload["generated_at"],
            "source_complaint_references": payload["source_complaint_references"],
            "evidence_references": payload["evidence_references"],
            "officer_review_status": payload["officer_review_status"],
            "ai_generated_content_notice": payload["ai_generated_content_notice"],
            "limitations": payload["limitations"],
            "row_count": len(payload["rows"]),
        },
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec
