# KAVAL AI — Agentic AI for Cyber Patrolling & Digital Intelligence

**Tamil Nadu Police Cyber Hackathon 2026 — Problem Statement 2**

KAVAL AI is a locally deployable digital intelligence and cyber-patrolling triage platform built with FastAPI, PostgreSQL (SQLAlchemy + Alembic), local Ollama (`qwen2.5:1.5b`), and a React + TypeScript + Tailwind CSS operations dashboard.

## Key Capabilities
- **Local Agentic AI (9-Agent Pipeline):** Multilingual (English, Tamil, Tanglish) complaint triage, indicator extraction, fraud classification, historical correlation, evidence summarization, risk explanation, and output verification via `http://localhost:11434` (`qwen2.5:1.5b`).
- **Role-Based Authentication:** First-run Administrator setup, `bcrypt` password hashing, session expiration, login rate limiting, and 4 roles (`Administrator`, `Cyber Patrolling Officer`, `Intelligence Analyst`, `Read-only Reviewer`).
- **Digital Evidence Vault:** Authorized evidence uploads with SHA-256 integrity verification, OCR extraction, and chain-of-custody audit logs.
- **Payment & Risk Intelligence:** Independent weighted assessments for Payment Risk, Website Risk, and Complaint Review Priority with officer confirmation and false-positive correction.
- **Relationship Graph:** Interactive React Flow visualization distinguishing observed vs. AI-inferred links.
- **Traceable Reports:** PDF, CSV, Excel (`.xlsx`), and JSON exports with unique Report IDs, source references, officer review status, and AI attribution.

> **Disclaimer:** Independent hackathon prototype for authorized/synthetic demonstrations only. Does not claim official government endorsement or perform automated enforcement.
