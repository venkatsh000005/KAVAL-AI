@echo off
cd /d "%~dp0"
echo === KAVAL AI Windows 11 Setup ===
if not exist ".venv\Scripts\python.exe" (
  py -3.11 -m venv .venv || python -m venv .venv || goto fail
)
".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto fail
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env from .env.example. Please set DATABASE_URL and SECRET_KEY in .env!
)
if exist "frontend\package.json" (
  cd frontend
  call npm.cmd install || goto fail
  call npm.cmd run build || goto fail
  cd ..
)
echo Setup complete. Run Start.cmd after configuring PostgreSQL in .env.
exit /b 0
:fail
echo Setup failed. Verify Python 3.11 and Node.js are installed.
pause
exit /b 1
