import io
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.config import settings
from app.database import Base, engine, reconfigure_engine
from app.main import app
from app.services.indicator_extractor import extract_indicators


@pytest.fixture()
def client(tmp_path):
    db_path = tmp_path / "test_kaval.db"
    reconfigure_engine(f"sqlite:///{db_path}")
    settings.EVIDENCE_STORAGE_DIR = str(tmp_path / "evidence")
    settings.REPORTS_STORAGE_DIR = str(tmp_path / "reports")
    settings.BACKUP_STORAGE_DIR = str(tmp_path / "backups")
    settings.OLLAMA_URL = "http://127.0.0.1:59999"  # Offline by default for deterministic unit tests
    settings.ensure_dirs()

    from app import database
    Base.metadata.create_all(bind=database.engine)

    with TestClient(app) as c:
        yield c


def _setup_and_login_admin(client: TestClient) -> str:
    st = client.get("/api/auth/status")
    assert st.status_code == 200 and st.json()["needs_initial_setup"] is True

    setup = client.post(
        "/api/auth/setup",
        json={"username": "admin1", "full_name": "System Admin", "email": "admin@kaval.local", "password": "StrongPassword!123"},
    )
    assert setup.status_code == 201
    assert client.post("/api/auth/setup", json={"username": "admin2", "full_name": "Dup", "password": "StrongPassword!123"}).status_code == 409

    login = client.post("/api/auth/login", json={"username": "admin1", "password": "StrongPassword!123"})
    assert login.status_code == 200
    return login.json()["access_token"]


def test_auth_rbac_and_rate_limit(client: TestClient):
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}

    # Create Read-only Reviewer
    cu = client.post(
        "/api/auth/users",
        headers=hdr,
        json={"username": "reviewer1", "full_name": "Read Only", "password": "ReviewerPass!123", "role_name": "Read-only Reviewer"},
    )
    assert cu.status_code == 201

    rev_login = client.post("/api/auth/login", json={"username": "reviewer1", "password": "ReviewerPass!123"})
    assert rev_login.status_code == 200
    rev_hdr = {"Authorization": f"Bearer {rev_login.json()['access_token']}"}

    # Reviewer cannot create complaints
    res = client.post("/api/complaints", headers=rev_hdr, json={"complaint_ref": "C-1", "raw_text": "test complaint"})
    assert res.status_code == 403

    # Rate limiting after 5 bad logins
    for _ in range(5):
        client.post("/api/auth/login", json={"username": "reviewer1", "password": "WrongPassword"})
    blocked = client.post("/api/auth/login", json={"username": "reviewer1", "password": "ReviewerPass!123"})
    assert blocked.status_code == 429


def test_full_intelligence_workflow(client: TestClient):
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}

    # 1. CSV Import from synthetic fixture
    sample_bytes = (ROOT / "tests" / "fixtures" / "sample.csv").read_bytes()
    imp = client.post("/api/complaints/import", headers=hdr, files={"file": ("sample.csv", sample_bytes, "text/csv")})
    assert imp.status_code == 200 and imp.json()["added"] == 10

    # Idempotent re-import
    imp2 = client.post("/api/complaints/import", headers=hdr, files={"file": ("sample.csv", sample_bytes, "text/csv")})
    assert imp2.status_code == 200 and imp2.json()["added"] == 0

    # Changed content -> 409
    imp_bad = client.post("/api/complaints/import", headers=hdr, files={"file": ("sample.csv", sample_bytes.replace(b"Offered", b"Changed"), "text/csv")})
    assert imp_bad.status_code == 409

    # 2. XLSX Import with payment indicators
    wb = Workbook()
    wb.active.append(["Complaint ID", "Crime Additional Information", "Suspect Details"])
    wb.active.append(["XLSX-901", "Pay via https://workdesk.example/pay or upi@okicici phone +91 98765 43210 IFSC HDFC0001234", "desk@demo"])
    buf = io.BytesIO()
    wb.save(buf)
    imp_xlsx = client.post(
        "/api/complaints/import",
        headers=hdr,
        files={"file": ("batch.xlsx", buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert imp_xlsx.status_code == 200 and imp_xlsx.json()["added"] == 1

    # 3. Pagination & search
    listing = client.get("/api/complaints?q=XLSX-901&page=1&page_size=10", headers=hdr)
    assert listing.status_code == 200 and listing.json()["total"] == 1
    cid = listing.json()["items"][0]["id"]

    # 4. Evidence upload & SHA-256 verification
    ev_up = client.post(
        "/api/evidence/upload",
        headers=hdr,
        data={"complaint_id": str(cid), "notes": "Synthetic chat log"},
        files={"file": ("chat.txt", b"Suspect asked for Rs 5000 via upi@okicici", "text/plain")},
    )
    assert ev_up.status_code == 201
    ev_id = ev_up.json()["id"]
    ver = client.get(f"/api/evidence/{ev_id}/verify", headers=hdr)
    assert ver.status_code == 200 and ver.json()["valid"] is True

    # 5. 9-Agent AI Orchestration (offline fallback mode verified)
    ai_res = client.post(f"/api/ai/analyze/{cid}", headers=hdr)
    assert ai_res.status_code == 200
    assert len(ai_res.json()["trace"]) == 9

    # 6. Risk assessment & officer confirmation
    risks = client.get("/api/risk", headers=hdr).json()
    assert len(risks) >= 3
    conf = client.patch(f"/api/risk/{risks[0]['id']}/confirm", headers=hdr, json={"officer_confirmed": True, "false_positive": False})
    assert conf.status_code == 200 and conf.json()["officer_confirmed"] is True

    # 7. Relationship graph
    graph = client.get("/api/graph", headers=hdr).json()
    assert graph["summary"]["total_nodes"] > 0 and graph["summary"]["total_edges"] > 0

    # 8. Officer review
    rev = client.post("/api/reviews", headers=hdr, json={"complaint_id": cid, "decision": "Escalated", "remarks": "Verified synthetic test"})
    assert rev.status_code == 200 and rev.json()["saved"] is True

    # 9. Reports (PDF, CSV, XLSX)
    for fmt in ("pdf", "csv", "xlsx"):
        rpt = client.post("/api/reports/generate", headers=hdr, json={"report_type": "individual_complaint", "format": fmt, "complaint_id": cid})
        assert rpt.status_code == 201
        dl = client.get(f"/api/reports/{rpt.json()['id']}/download", headers=hdr)
        assert dl.status_code == 200 and len(dl.content) > 0

    # 10. Consistency check & backup
    assert client.get("/api/admin/consistency-check", headers=hdr).json()["healthy"] is True
    assert client.post("/api/admin/backup", headers=hdr).json()["complaints_exported"] == 11


def test_indicator_deduplication_and_upi_classification():
    items = extract_indicators(
        "Pay via https://Workdesk.Example/pay?utm_source=email#receipt "
        "and https://workdesk.example/pay?utm_source=sms "
        "UPI upi@okicici and email analyst@example.com"
    )
    by_type_value = {(item["type"], item["normalized"]) for item in items}

    assert ("UPI ID", "upi@okicici") in by_type_value
    assert not any(item["type"] == "Email" and item["normalized"] == "upi@okicici" for item in items)
    assert ("Email", "analyst@example.com") in by_type_value
    url_values = [item["normalized"] for item in items if item["type"] == "URL"]
    assert len(url_values) == 1


def test_individual_report_scoping_and_duplicate_review_regression(client: TestClient):
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}

    first = client.post(
        "/api/complaints",
        headers=hdr,
        json={"complaint_ref": "REG-A", "raw_text": "Synthetic payment complaint", "suspect_details": ""},
    )
    second = client.post(
        "/api/complaints",
        headers=hdr,
        json={"complaint_ref": "REG-B", "raw_text": "Synthetic unrelated complaint", "suspect_details": ""},
    )
    assert first.status_code == 201
    assert second.status_code == 201
    first_id = first.json()["id"]

    review_one = client.post(
        "/api/reviews",
        headers=hdr,
        json={"complaint_id": first_id, "decision": "Escalated", "remarks": "Synthetic duplicate check"},
    )
    review_two = client.post(
        "/api/reviews",
        headers=hdr,
        json={"complaint_id": first_id, "decision": "Escalated", "remarks": "Synthetic duplicate check"},
    )
    assert review_one.status_code == 200
    assert review_two.status_code == 200
    assert review_two.json()["duplicate"] is True
    assert review_one.json()["review_id"] == review_two.json()["review_id"]

    report = client.post(
        "/api/reports/generate",
        headers=hdr,
        json={"report_type": "individual_complaint", "format": "json", "complaint_id": first_id},
    )
    assert report.status_code == 201
    download = client.get(f"/api/reports/{report.json()['id']}/download", headers=hdr)
    assert download.status_code == 200
    payload = download.json()
    assert payload["source_complaint_references"] == ["REG-A"]
    assert all(row["Complaint Ref"] == "REG-A" for row in payload["rows"])

    missing_scope = client.post(
        "/api/reports/generate",
        headers=hdr,
        json={"report_type": "individual_complaint", "format": "csv"},
    )
    assert missing_scope.status_code == 400


def test_error_detail_is_never_object_notation(client: TestClient):
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}
    response = client.post(
        "/api/reports/generate",
        headers=hdr,
        json={"report_type": "individual_complaint", "format": "csv"},
    )
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert isinstance(detail, str)
    assert "[object Object]" not in detail


def test_live_synthetic_9_agent_ollama_pipeline(client: TestClient):
    from app.services.ollama_client import OllamaClient

    settings.OLLAMA_URL = "http://localhost:11434"
    settings.OLLAMA_MODEL = "qwen2.5:1.5b"
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}

    probe = __import__("asyncio").run(OllamaClient().health())
    if probe["status"] != "online" or not probe["model_available"]:
        pytest.skip("qwen2.5:1.5b is not available locally")

    created = client.post(
        "/api/complaints",
        headers=hdr,
        json={
            "complaint_ref": "LIVE-SYNTH-PIPELINE",
            "raw_text": "Synthetic scam scenario: a fake broker promised guaranteed profit and requested payment to upi@okicici.",
            "suspect_details": "Synthetic test entity",
        },
    )
    assert created.status_code == 201
    analysis = client.post(f"/api/ai/analyze/{created.json()['id']}", headers=hdr)
    assert analysis.status_code == 200
    body = analysis.json()
    assert body["model_name"] == "qwen2.5:1.5b"
    assert body["status"] in {"completed", "offline_fallback"}
    assert len(body["trace"]) == 9


def test_role_matrix_and_audit_logging(client: TestClient):
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}

    reviewer = client.post(
        "/api/auth/users",
        headers=hdr,
        json={"username": "matrix_reviewer", "full_name": "Synthetic Reviewer", "password": "ReviewerPass!123", "role_name": "Read-only Reviewer"},
    )
    analyst = client.post(
        "/api/auth/users",
        headers=hdr,
        json={"username": "matrix_analyst", "full_name": "Synthetic Analyst", "password": "AnalystPass!123", "role_name": "Intelligence Analyst"},
    )
    officer = client.post(
        "/api/auth/users",
        headers=hdr,
        json={"username": "matrix_officer", "full_name": "Synthetic Officer", "password": "OfficerPass!123", "role_name": "Cyber Patrolling Officer"},
    )
    assert reviewer.status_code == 201
    assert analyst.status_code == 201
    assert officer.status_code == 201

    reviewer_login = client.post("/api/auth/login", json={"username": "matrix_reviewer", "password": "ReviewerPass!123"})
    analyst_login = client.post("/api/auth/login", json={"username": "matrix_analyst", "password": "AnalystPass!123"})
    officer_login = client.post("/api/auth/login", json={"username": "matrix_officer", "password": "OfficerPass!123"})
    reviewer_hdr = {"Authorization": f"Bearer {reviewer_login.json()['access_token']}"}
    analyst_hdr = {"Authorization": f"Bearer {analyst_login.json()['access_token']}"}
    officer_hdr = {"Authorization": f"Bearer {officer_login.json()['access_token']}"}

    assert client.get("/api/admin/audit-logs", headers=reviewer_hdr).status_code == 403
    assert client.post("/api/complaints", headers=analyst_hdr, json={"complaint_ref": "RBAC-X", "raw_text": "Synthetic analyst create attempt"}).status_code == 403
    assert client.get("/api/complaints", headers=reviewer_hdr).status_code == 200
    assert client.put("/api/admin/settings", headers=officer_hdr, json={"key": "rbac_test", "value": {"ok": True}}).status_code == 403

    created = client.post(
        "/api/complaints",
        headers=officer_hdr,
        json={"complaint_ref": "RBAC-OFFICER", "raw_text": "Synthetic officer complaint"},
    )
    assert created.status_code == 201
    logs = client.get("/api/admin/audit-logs", headers=hdr).json()
    assert any(log["action"] == "COMPLAINT_CREATED" and log["resource_id"] == "RBAC-OFFICER" for log in logs)


def test_advanced_intelligence_features(client: TestClient):
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}

    first = client.post(
        "/api/complaints",
        headers=hdr,
        json={"complaint_ref": "ADV-A", "raw_text": "Synthetic scam text with upi@okicici and https://example.test/pay", "suspect_details": "Synthetic suspect"},
    )
    second = client.post(
        "/api/complaints",
        headers=hdr,
        json={"complaint_ref": "ADV-B", "raw_text": "Synthetic related case with upi@okicici", "suspect_details": ""},
    )
    assert first.status_code == 201
    assert second.status_code == 201
    first_id = first.json()["id"]

    copilot = client.post(
        "/api/advanced/copilot",
        headers=hdr,
        json={"complaint_id": first_id, "question": "Summarize the observed synthetic payment indicators."},
    )
    assert copilot.status_code == 200
    assert copilot.json()["human_review_required"] is True
    assert copilot.json()["model"] == "qwen2.5:1.5b"
    assert isinstance(copilot.json()["sources"], list)

    evidence = client.post(
        "/api/evidence/upload",
        headers=hdr,
        data={"complaint_id": str(first_id), "notes": "Synthetic OCR text"},
        files={"file": ("ocr.txt", b"UPI upi@okicici URL https://example.test/pay phone +91 98765 43210 UTR ABCD1234567890", "text/plain")},
    )
    assert evidence.status_code == 201
    evidence_id = evidence.json()["id"]
    ocr = client.post(f"/api/advanced/ocr/{evidence_id}/scan", headers=hdr)
    assert ocr.status_code == 200
    assert ocr.json()["human_verification_required"] is True
    assert ocr.json()["indicators"]
    verify_ocr = client.post(
        f"/api/advanced/ocr/{ocr.json()['id']}/verify",
        headers=hdr,
        json={"verified": True, "officer_notes": "Synthetic officer verification"},
    )
    assert verify_ocr.status_code == 200
    assert verify_ocr.json()["officer_verified"] is True

    image = Image.new("RGB", (900, 180), "white")
    draw = ImageDraw.Draw(image)
    draw.text((20, 60), "UPI upi@okicici https://example.test/pay", fill="black")
    image_bytes = io.BytesIO()
    image.save(image_bytes, format="PNG")
    image_evidence = client.post(
        "/api/evidence/upload",
        headers=hdr,
        data={"complaint_id": str(first_id), "notes": "Synthetic OCR image"},
        files={"file": ("ocr.png", image_bytes.getvalue(), "image/png")},
    )
    assert image_evidence.status_code == 201
    image_ocr = client.post(f"/api/advanced/ocr/{image_evidence.json()['id']}/scan", headers=hdr)
    assert image_ocr.status_code == 200
    assert isinstance(image_ocr.json()["indicators"], dict)

    campaigns = client.get("/api/advanced/campaigns", headers=hdr)
    assert campaigns.status_code == 200
    assert "matches" in campaigns.json()

    semantic = client.post(
        "/api/advanced/semantic-search",
        headers=hdr,
        json={"query": "synthetic payment scam", "limit": 10},
    )
    assert semantic.status_code == 200
    assert len(semantic.json()["results"]) >= 2
    assert semantic.json()["mode"] in {"semantic_nomic_embed_text", "local_keyword_fallback"}
    for multilingual_query in ("மோசடி செலுத்து வேண்டுகோள்", "paisa return scam ketanga"):
        multilingual = client.post(
            "/api/advanced/semantic-search",
            headers=hdr,
            json={"query": multilingual_query, "limit": 10},
        )
        assert multilingual.status_code == 200
        assert "mode" in multilingual.json()

    timeline = client.get(f"/api/advanced/timeline/{first_id}", headers=hdr)
    assert timeline.status_code == 200
    assert timeline.json()["complaint_ref"] == "ADV-A"
    assert timeline.json()["events"]

    timeline_csv = client.get(f"/api/advanced/timeline/{first_id}?format=csv", headers=hdr)
    assert timeline_csv.status_code == 200
    assert "text/csv" in timeline_csv.headers["content-type"]

    phishing = client.post(
        "/api/advanced/phishing/analyze",
        headers=hdr,
        json={"url": "http://secure-login-example.test/bonus"},
    )
    assert phishing.status_code == 200
    assert phishing.json()["visited"] is False
    assert phishing.json()["confidential_data_transmitted"] is False

    heatmap = client.get("/api/advanced/heatmap/tamil-nadu", headers=hdr)
    assert heatmap.status_code == 200
    assert heatmap.json()["synthetic_demo"] is True
    assert len(heatmap.json()["features"]) >= 8

    alerts = client.get("/api/advanced/alerts", headers=hdr)
    assert alerts.status_code == 200

    report = client.post(
        "/api/reports/generate",
        headers=hdr,
        json={"report_type": "individual_complaint", "format": "json", "complaint_id": first_id},
    )
    assert report.status_code == 201
    verification = client.post(f"/api/advanced/reports/{report.json()['id']}/verification", headers=hdr)
    assert verification.status_code == 200
    code = verification.json()["verification_code"]
    public_verify = client.get(f"/api/advanced/verify/{code}")
    assert public_verify.status_code == 200
    assert public_verify.json()["valid"] is True


def test_unauthorized_websocket_and_heatmap_filters(client: TestClient):
    token = _setup_and_login_admin(client)
    hdr = {"Authorization": f"Bearer {token}"}

    created = client.post(
        "/api/complaints",
        headers=hdr,
        json={
            "complaint_ref": "DISTRICT-SYNTH-1",
            "raw_text": "Synthetic district-filtered complaint",
            "suspect_details": "",
            "district": "Chennai",
        },
    )
    assert created.status_code == 201

    heatmap = client.get("/api/advanced/heatmap/tamil-nadu?district=Chennai", headers=hdr)
    assert heatmap.status_code == 200
    assert heatmap.json()["district_filter"] == "Chennai"
    assert heatmap.json()["synthetic_demo"] is False

    with pytest.raises(Exception):
        with client.websocket_connect("/api/advanced/ws/alerts"):
            pass
