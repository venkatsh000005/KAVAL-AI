# KAVAL AI — API Documentation

Base URL: `http://127.0.0.1:8765` (Interactive OpenAPI docs available at `/docs` when running in development).

## Authentication (`/api/auth`)
- `GET /api/auth/status` — Check whether initial administrator setup is required.
- `POST /api/auth/setup` — One-time creation of initial Administrator account.
- `POST /api/auth/login` — Authenticate and receive bearer session token + cookie.
- `POST /api/auth/logout` — Revoke active session.
- `GET /api/auth/me` — Current user profile.
- `POST /api/auth/change-password` — Update current user's password.
- `GET /api/auth/users`, `POST /api/auth/users`, `PATCH /api/auth/users/{id}/status` — Admin user management.

## Complaints (`/api/complaints`)
- `GET /api/complaints/stats` — Real-time DB metrics and distributions.
- `GET /api/complaints` — Paginated, searchable, filterable complaint list.
- `POST /api/complaints` — Register a single complaint.
- `GET /api/complaints/{id}` — Full complaint dossier (indicators, AI analyses, 9-agent executions, evidence, risks, reviews).
- `POST /api/complaints/import` — Upload CSV/XLSX batch.

## AI Intelligence (`/api/ai`)
- `GET /api/ai/health` — Ollama connectivity and model availability.
- `POST /api/ai/analyze/{complaint_id}?background=false` — Execute 9-agent workflow.
- `GET /api/ai/analyses`, `GET /api/ai/executions/{complaint_id}` — Analysis history & agent step traces.
- `GET /api/ai/settings`, `PUT /api/ai/settings` — Configure Ollama URL/model/timeout.

## Indicators, Evidence, Risk, Graph, Reviews, Reports, Admin
- `GET /api/indicators`, `GET /api/indicators/blacklist`, `POST /api/indicators/blacklist`
- `GET /api/evidence`, `POST /api/evidence/upload`, `GET /api/evidence/{id}/verify`, `GET /api/evidence/{id}/custody`, `GET /api/evidence/{id}/download`
- `GET /api/risk`, `POST /api/risk/evaluate/{id}`, `PATCH /api/risk/{id}/confirm`, `GET/PUT /api/risk/thresholds`
- `GET /api/graph` — Relationship graph nodes & edges (`observed` vs `ai_inferred`).
- `GET /api/reviews`, `POST /api/reviews` — Officer review queue and submissions.
- `GET /api/reports`, `POST /api/reports/generate`, `GET /api/reports/{id}/download`
- `GET /api/admin/audit-logs`, `GET /api/admin/consistency-check`, `POST /api/admin/backup`, `POST /api/admin/migrate-sqlite`
