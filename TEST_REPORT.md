# KAVAL AI — Test Report

## Backend Functional Validation — 2026-12-22

### Completed fixes
- **Indicator extraction:** Added canonical URL normalization, tracking parameter removal, fragment removal, trailing-slash normalization, URL deduplication, and UPI-aware email classification.
- **Individual complaint reports:** Individual report types now require and validate `complaint_id`; report payload gathering is scoped to that exact complaint.
- **Officer reviews:** Added backend duplicate-submission reuse and frontend submit locking to prevent rapid repeated posts.
- **Error handling:** FastAPI HTTP and validation errors now return normalized string details; the frontend safely formats string, array, and object details instead of displaying `[object Object]`.
- **Evidence integrity:** Integrity verification now creates both custody and audit records.
- **RBAC:** Role enforcement remains intact for Administrator, Officer, Analyst, and Read-only Reviewer; mutating routes are role-gated and audit logging is tested.
- **Ollama model:** Runtime and settings paths are enforced to `qwen2.5:1.5b`.

### Final automated suite
- `python -m pytest -q tests/test_kaval_backend.py`
- **Result:** `7 passed in 43.85s`
- Coverage includes authentication, RBAC, rate limiting, synthetic imports, evidence SHA-256, offline 9-agent fallback, live Ollama `qwen2.5:1.5b`, duplicate reviews, individual report scoping, UPI/email classification, URL deduplication, audit logging, and role matrix checks.

### Build verification
- `npm.cmd run build`
- **Result:** PASSED (`tsc -b && vite build`)
- Result includes a non-failing bundle-size warning only.

## Automated Backend Suite (`pytest tests/test_kaval_backend.py -v`)
- `test_auth_rbac_and_rate_limit`: **PASSED** (first-run admin setup, duplicate rejection, RBAC 403 for Read-only Reviewer, 429 rate-limit lockout after 5 failed attempts)
- `test_full_intelligence_workflow`: **PASSED** (CSV & XLSX import, idempotency, 409 conflict rejection, pagination/search, evidence upload & SHA-256 verification, 9-agent AI orchestration, risk confirmation, relationship graph, officer review, PDF/CSV/XLSX report generation & download, consistency check, JSON backup)
- Dependency check (`pip check`): **PASSED** (no broken requirements)

## Live Ollama Multilingual Inference (`qwen2.5:1.5b` @ `http://localhost:11434`)
- Health check: **ONLINE** (`model_available: True`)
- English complaint structured JSON: **PASSED** (13,248 ms)
- Tamil complaint structured JSON: **PASSED** (7,812 ms)
- Tanglish complaint structured JSON: **PASSED** (5,243 ms)

## Frontend Build & Live Serving
- `npm.cmd run build` (`tsc -b && vite build`): **PASSED** (0 TypeScript errors, bundle built in 8.64s)
- Live server (`http://127.0.0.1:8765`): `GET /` returned `200 OK` serving React SPA; `GET /api/health` returned `200 OK`.

## Remaining Environment-Specific Check
- **PostgreSQL 18 live connection:** Service `postgresql-x64-18` is running on `127.0.0.1:5432`, but requires the user's local `postgres` password in `.env` (`DATABASE_URL`) and `CREATE DATABASE kavalai;` + `alembic upgrade head` before live DB writes.
