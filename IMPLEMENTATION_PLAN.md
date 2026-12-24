# KAVAL AI — Implementation Plan

**Project:** KAVAL AI — Agentic AI for Cyber Patrolling & Digital Intelligence  
**Hackathon:** Tamil Nadu Police Cyber Hackathon 2026 (Problem Statement 2)  
**Target Environment:** Windows 11 local workstation (Intel UHD Graphics, Python 3.11, PostgreSQL 18, Ollama `qwen2.5:1.5b`, Node.js 26)

## Architecture Overview
- **Backend:** FastAPI + SQLAlchemy 2.0 + Alembic + PostgreSQL (`psycopg` v3) + Ollama REST API (`http://localhost:11434`, `qwen2.5:1.5b`)
- **Agentic AI:** 9-agent modular state-graph orchestrator with input isolation, structured JSON validation, execution tracing, failure recovery, and human review checkpoints.
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + Lucide Icons + Recharts + React Flow (`@xyflow/react`)
- **Security:** `bcrypt` password hashing, HTTP-only/bearer session tokens with expiry, login rate limiting, RBAC (Administrator, Cyber Patrolling Officer, Intelligence Analyst, Read-only Reviewer), CSRF protection, strict CSP, safe file uploads with SHA-256 chain-of-custody.

## Phase Roadmap
- **Phase 1 (Complete):** Project setup, v0.1 verification, baseline report.
- **Phase 2:** Remove demo UI mode, isolate synthetic data for tests, integrate Ollama (`qwen2.5:1.5b`) with health monitoring, multilingual (English/Tamil/Tanglish) structured analysis, retry/timeout, offline status.
- **Phase 3:** Authentication, first-run admin setup, RBAC (4 roles), session expiry, rate limiting, user management, activity history.
- **Phase 4:** PostgreSQL relational schema via SQLAlchemy & Alembic, migrations, pagination, search/filter, backup/restore, non-destructive SQLite migration utility, `.env.example`.
- **Phase 5:** 9-agent Agentic AI orchestration with execution history, progress tracking, failure recovery, and output verification.
- **Phase 6:** Digital Evidence Management (screenshots, PDF, images, text, CSV/XLSX), OCR extraction, SHA-256 integrity, chain-of-custody, authorized domain/blacklist import.
- **Phase 7:** Payment & Risk Assessment (UPI, payment links, bank refs, QR, gateways, crypto, gift cards; independent Payment, Website, Priority scores; configurable thresholds, officer confirmation, false-positive correction).
- **Phase 8:** Intelligence Relationship Graph (React Flow) with observed vs AI-inferred edges, zoom/pan, filtering, timeline, export.
- **Phase 9:** Reports & Document Generation (PDF, CSV, Excel, print-friendly) with unique report ID, timestamps, evidence/complaint refs, AI attribution, and draft notices.
- **Phase 10:** Enterprise React/Vite/Tailwind UI (18 pages, light/dark theme, Deep Navy/Midnight Blue/Teal palette, Sora/Inter typography, real DB stats).
- **Phase 11:** Comprehensive testing, security hardening, Docker/Windows 11 scripts, documentation, `FINAL_PROJECT_REPORT.md`, and clean source ZIP.
