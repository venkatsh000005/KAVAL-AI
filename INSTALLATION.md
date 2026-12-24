# KAVAL AI — Installation Guide (Windows 11)

## Prerequisites
- **Python 3.11**
- **Node.js 20+** (with `npm.cmd`)
- **PostgreSQL 16–18** running locally on `127.0.0.1:5432`
- **Ollama** running locally on `http://localhost:11434` with `qwen2.5:1.5b` (`ollama pull qwen2.5:1.5b`)
- *(Optional)* Tesseract OCR for image text extraction

## Quick Setup (Windows 11)
1. Run `Setup.cmd` (creates `.venv`, installs Python dependencies, builds `frontend/dist`, copies `.env.example` to `.env`).
2. Create a PostgreSQL database (e.g. `CREATE DATABASE kavalai;`) and update `DATABASE_URL` and `SECRET_KEY` in `.env`.
3. Run database migrations:
   ```powershell
   cd backend
   ..\.venv\Scripts\python.exe -m alembic upgrade head
   ```
4. Launch the application via `Start.cmd` and open `http://127.0.0.1:8765`.
5. Complete the **First-Run Administrator Setup** on the login screen.

## Docker Compose Option
```powershell
docker compose up --build
```
