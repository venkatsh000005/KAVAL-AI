# KAVAL AI — Final Project Report

**Project:** KAVAL AI — Agentic AI for Cyber Patrolling & Digital Intelligence  
**Hackathon:** Tamil Nadu Police Cyber Hackathon 2026 (Problem Statement 2)  
**Version:** 0.2.0  
**Date:** 2026-12-22

---

## 1. Completed Features
- **Phase 2 (Local AI):** Removed demo mode from UI; isolated `sample.csv` to `tests/fixtures/`; integrated Ollama (`http://localhost:11434`, `qwen2.5:1.5b`) with health checks, structured JSON output, retry/timeout handling, offline fallback, and English/Tamil/Tanglish support.
- **Phase 3 (Auth & RBAC):** First-run Administrator setup, `bcrypt` password hashing, session expiration, login rate limiting, password change, user enable/disable, activity history, and 4 roles (`Administrator`, `Cyber Patrolling Officer`, `Intelligence Analyst`, `Read-only Reviewer`).
- **Phase 4 (Database & Backend):** SQLAlchemy 2.0 + Alembic migrations across 17 relational tables, pagination, search/filtering, duplicate prevention, JSON backup, consistency check, v0.1 SQLite migration utility, and `.env.example`.
- **Phase 5 (Agentic AI Orchestration):** 9-agent pipeline (`Complaint Understanding`, `Language Understanding`, `Indicator Extraction`, `Fraud Classification`, `Historical Complaint Correlation`, `Evidence Summarization`, `Risk Explanation`, `Report Generation`, `Output Verification`) with execution trace, failure recovery, input sanitization, and human review checkpoints.
- **Phase 6 (Evidence Management):** Authorized uploads (`.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`, `.txt`, `.csv`, `.xlsx`), SHA-256 integrity verification, OCR extraction (`pytesseract` + `pypdf`), chain-of-custody logs, controlled downloads, and authorized blacklist management.
- **Phase 7 (Payment & Risk Assessment):** Extraction of UPI IDs, payment links, bank IFSC/UTR refs, QR refs, gateways, crypto addresses, and gift cards; independent Payment, Website, and Priority weighted scoring; officer confirmation and false-positive override; configurable thresholds.
- **Phase 8 (Relationship Graph):** Interactive `@xyflow/react` graph with zoom/pan, search, observed vs. AI-inferred edge styling, repeated indicator highlighting, and JSON export.
- **Phase 9 (Reports):** PDF (`fpdf2`), CSV, Excel (`.xlsx`), JSON, and print-friendly layouts across 9 report types with unique Report ID, timestamp, complaint/evidence refs, officer review status, and AI attribution.
- **Phase 10 (Frontend UI/UX):** 18-page React + Vite + TypeScript + Tailwind CSS v4 dashboard with Deep Navy/Midnight Blue/Teal palette, light/dark theme, collapsible sidebar, Recharts analytics, and toast notifications.
- **Phase 11 (Release & Docs):** `Dockerfile`, `docker-compose.yml`, Windows 11 `Setup.cmd`/`Start.cmd`/`Stop.cmd`, full documentation suite, and clean source ZIP.

## 2. Partially Completed Features
- **Live PostgreSQL Schema Execution:** Alembic migrations and PostgreSQL (`psycopg3`) models are implemented and verified against SQLite; live connection to local PostgreSQL 18 on `127.0.0.1:5432` awaits operator-supplied `DATABASE_URL` credentials in `.env`.
- **Image OCR:** `pytesseract` integration is implemented with graceful fallback when the Tesseract Windows binary is not installed in `PATH`.

## 3. Unimplemented Features (Out of Scope / Future Work)
- Automated external NCRP portal integration or automated enforcement/notice dispatch (intentionally excluded per human-in-the-loop safety requirements).
- Standalone browser-driven Playwright E2E suite (backend `TestClient` integration tests and Vite TypeScript build checks were executed instead).

## 4. Technology Stack
- **Backend:** Python 3.11.9, FastAPI 0.141.1, Uvicorn 0.52.1, SQLAlchemy 2.0.36, Alembic 1.14.0, `psycopg[binary]` 3.2.3, `bcrypt` 4.2.1, `httpx` 0.29.0, `openpyxl` 3.1.5, `defusedxml` 0.7.1, `fpdf2` 2.8.1, `pillow` 11.0.0, `pypdf` 5.1.0, `pytesseract` 0.3.13.
- **Frontend:** React 18.3, Vite 6.4, TypeScript 5.7, Tailwind CSS 4.0, `lucide-react`, `recharts`, `@xyflow/react`.
- **Local AI:** Ollama (`http://localhost:11434`, `qwen2.5:1.5b`).

## 5. Complete Folder Structure
- `KavalAI/backend/app/` (`main.py`, `config.py`, `database.py`, `models.py`, `security.py`, `routers/*`, `services/*`)
- `KavalAI/backend/alembic/` (`env.py`, `versions/55209e283fb2_initial_schema.py`)
- `KavalAI/frontend/` (`src/App.tsx`, `src/api.ts`, `src/types.ts`, `src/pages/*`, `dist/`)
- `KavalAI/tests/` (`test_kaval_backend.py`, `fixtures/sample.csv`)
- `KavalAI/` (tracking docs, `Dockerfile`, `docker-compose.yml`, `Setup.cmd`, `Start.cmd`, `Stop.cmd`, `.env.example`, documentation `.md` files)

## 6. Database Architecture
17 relational tables: `roles`, `users`, `user_sessions`, `login_attempts`, `complaint_imports`, `complaints`, `digital_indicators`, `complaint_indicators`, `ai_analyses`, `agent_executions`, `evidence`, `evidence_custody_logs`, `blacklist_records`, `risk_assessments`, `officer_reviews`, `reports`, `audit_logs`, `app_settings`.

## 7. API Endpoints
See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for the complete endpoint reference across `/api/auth`, `/api/complaints`, `/api/ai`, `/api/indicators`, `/api/evidence`, `/api/risk`, `/api/graph`, `/api/reviews`, `/api/reports`, and `/api/admin`.

## 8. AI Workflow Architecture
9-agent sequential state-graph orchestrator (`AgentOrchestrator`) with input sanitization (`<complaint>` isolation), structured JSON Ollama calls, deterministic regex fallback when offline, execution trace logging (`agent_executions`), and mandatory human review checkpoints.

## 9. Testing Results
- `pytest tests/test_kaval_backend.py -v`: **2 passed** in 11.18s.
- `pip check`: **No broken requirements**.
- Live Ollama `qwen2.5:1.5b` multilingual test: **3/3 languages (English, Tamil, Tanglish) passed**.
- Frontend `tsc -b && vite build`: **Passed** (0 errors).
- Live HTTP server (`http://127.0.0.1:8765`): `GET /` (`200 OK`), `GET /api/health` (`200 OK`).

## 10. Known Limitations
- Local PostgreSQL 18 requires `.env` configuration (`DATABASE_URL`) and `alembic upgrade head` before persistent login/storage.
- Small local LLM (`qwen2.5:1.5b`) may occasionally misclassify Tamil/Tanglish language labels; heuristic fallback (`_detect_language_heuristic`) mitigates this.
- Not production-hardened; requires independent security review before any non-local deployment.

## 11. Installation Commands
See [INSTALLATION.md](INSTALLATION.md) (`Setup.cmd`, `alembic upgrade head`, `Start.cmd`, or `docker compose up --build`).

## 12. Application URLs
- Application & API: `http://127.0.0.1:8765`
- Local Ollama: `http://localhost:11434`

## 13. Security Considerations
`bcrypt` hashing, rate-limited login, RBAC on every protected endpoint, prompt-injection sanitization, zip-bomb/extension checks, SHA-256 evidence hashing, and no hardcoded secrets or committed `.env`.

## 14. Remaining Hackathon Requirements
Configure local `.env` with your PostgreSQL 18 password, run `alembic upgrade head`, and complete the First-Run Administrator Setup at `http://127.0.0.1:8765` before your live hackathon demonstration.
