from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "KAVAL AI"
    APP_ENV: str = "development"
    HOST: str = "127.0.0.1"
    PORT: int = 8765

    # Default PostgreSQL URL; override in .env for local PostgreSQL credentials
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@127.0.0.1:5432/kavalai"

    SECRET_KEY: str = "dev-only-change-in-env-before-local-production-use"
    SESSION_EXPIRE_MINUTES: int = 480
    LOGIN_RATE_LIMIT_MAX_ATTEMPTS: int = 5
    LOGIN_RATE_LIMIT_WINDOW_MINUTES: int = 15
    ALLOWED_HOSTS: str = "127.0.0.1,localhost,testserver"
    CORS_ORIGINS: str = "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:8765,http://localhost:8765"

    OLLAMA_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5:1.5b"
    OLLAMA_TIMEOUT_SECONDS: int = 45
    OLLAMA_MAX_RETRIES: int = 2

    EVIDENCE_STORAGE_DIR: str = str(PROJECT_ROOT / "data" / "evidence")
    REPORTS_STORAGE_DIR: str = str(PROJECT_ROOT / "data" / "reports")
    BACKUP_STORAGE_DIR: str = str(PROJECT_ROOT / "data" / "backups")
    MAX_UPLOAD_BYTES: int = 10485760

    KAVAL_SCHEDULED_EMAILS: bool = False
    KAVAL_SCHEDULED_SINCE: str = "2099-01-01T00:00:00+00:00"
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 465
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM_NAME: str = "KAVAL AI"

    @property
    def allowed_hosts_list(self) -> List[str]:
        return [h.strip() for h in self.ALLOWED_HOSTS.split(",") if h.strip()]

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    def ensure_dirs(self) -> None:
        for p in (self.EVIDENCE_STORAGE_DIR, self.REPORTS_STORAGE_DIR, self.BACKUP_STORAGE_DIR):
            Path(p).mkdir(parents=True, exist_ok=True)


settings = Settings()
