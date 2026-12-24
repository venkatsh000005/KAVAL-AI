# Changelog

## [0.2.0] - 2026-12-22
- Removed v0.1 demo mode from UI; isolated `sample.csv` into `tests/fixtures/sample.csv`.
- Implemented FastAPI modular backend with SQLAlchemy 2.0 + Alembic migrations (17 tables).
- Added `bcrypt` authentication, first-run admin setup, 4-role RBAC, session expiry, and login rate limiting.
- Integrated local Ollama (`qwen2.5:1.5b`) with 9-agent orchestration, retry/timeout, and offline fallback.
- Added Digital Evidence Vault (SHA-256, OCR, custody logs), Payment/Website/Priority Risk Engine, React Flow Relationship Graph, and PDF/CSV/XLSX/JSON Reports.
- Built 18-page React + Vite + TypeScript + Tailwind CSS v4 frontend.
- Added Dockerfile, docker-compose.yml, Windows 11 scripts, documentation, and clean source ZIP.

## [0.1.0] - 2026-12-22
- Initial prototype extracted and verified in Phase 1.
