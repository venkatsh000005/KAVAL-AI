# KAVAL AI — Project Handoff

1. **Workspace:** `c:\Users\rosim\Downloads\3d-portfolio-main\KavalAI` (v0.1 backup preserved at `c:\Users\rosim\Downloads\3d-portfolio-main\KavalAI_v0.1_backup`).
2. **Clean Source Archive:** `c:\Users\rosim\Downloads\3d-portfolio-main\KavalAI-v0.2-source.zip` (69 files, excludes `node_modules`, `.venv`, caches, secrets, local DBs).
3. **Next Step for Operator:** Copy `.env.example` to `.env`, set `DATABASE_URL` with your local PostgreSQL 18 credentials and `SECRET_KEY`, create database `kavalai`, run `alembic upgrade head` inside `backend/`, and open `http://127.0.0.1:8765` to complete the First-Run Administrator Setup.
