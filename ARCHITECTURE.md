# KAVAL AI — System Architecture

## Components
1. **Frontend (`frontend/`):** React 18, Vite 6, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts, React Flow (`@xyflow/react`). Served statically from `frontend/dist` by FastAPI in production or via Vite dev server on `:5173`.
2. **Backend (`backend/app/`):** FastAPI 0.141.1 with modular routers (`auth`, `complaints`, `ai`, `indicators`, `evidence`, `risk`, `graph`, `reviews`, `reports`, `admin`).
3. **Database (`backend/app/models.py` + `backend/alembic/`):** PostgreSQL relational schema managed with SQLAlchemy 2.0 and Alembic migrations across 17 tables.
4. **Local AI (`backend/app/services/agent_orchestrator.py`):** 9-agent sequential state-graph orchestrator calling local Ollama (`qwen2.5:1.5b`) with strict JSON output, prompt-injection isolation, retry/timeout handling, and deterministic offline fallback.
5. **Local Storage (`data/`):** Evidence files, generated reports, and JSON backups stored outside the webroot.
