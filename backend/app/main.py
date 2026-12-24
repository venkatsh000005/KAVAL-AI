import asyncio
from contextlib import suppress
from . import notify3
from contextlib import asynccontextmanager
import json
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .config import PROJECT_ROOT, settings
from .database import Base, check_db_connection, engine
from .routers import admin, advanced, ai, auth, complaints, evidence, graph, indicators, reports, reviews, risk


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.ensure_dirs()
    try:
        Base.metadata.create_all(bind=engine)
    except Exception:
        # Allow app startup even if DB needs initial migration/credentials; /api/health reports status
        pass
    task = asyncio.create_task(notify3.worker())
    from .services import scheduled_mail
    scheduled_task = asyncio.create_task(scheduled_mail.worker())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
        scheduled_task.cancel()
        with suppress(asyncio.CancelledError):
            await scheduled_task


app = FastAPI(
    title="KAVAL AI",
    description="Agentic AI for Cyber Patrolling & Digital Intelligence",
    version="0.2.0",
    lifespan=lifespan,
)


def _safe_error_detail(detail):
    if isinstance(detail, str):
        return detail
    if isinstance(detail, list):
        return "; ".join(
            str(item.get("msg") or item.get("detail") or item)
            if isinstance(item, dict)
            else str(item)
            for item in detail
        )
    if isinstance(detail, dict):
        message = detail.get("message") or detail.get("detail")
        if message:
            return str(message)
        try:
            return json.dumps(detail, ensure_ascii=False)
        except Exception:
            return "Request failed"
    return str(detail) if detail is not None else "Request failed"


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_: Request, exc: StarletteHTTPException):
    return JSONResponse(status_code=exc.status_code, content={"detail": _safe_error_detail(exc.detail)})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError):
    return JSONResponse(status_code=422, content={"detail": _safe_error_detail(exc.errors())})

app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts_list)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers_middleware(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/health")
def health():
    return {
        "app": settings.APP_NAME,
        "version": "0.2.0",
        "database": check_db_connection(),
        "ollama_url": settings.OLLAMA_URL,
        "ollama_model": settings.OLLAMA_MODEL,
    }


app.include_router(auth.router)
app.include_router(complaints.router)
app.include_router(ai.router)
app.include_router(indicators.router)
app.include_router(evidence.router)
app.include_router(risk.router)
app.include_router(graph.router)
app.include_router(reviews.router)
app.include_router(reports.router)
app.include_router(admin.router)
app.include_router(advanced.router)
app.include_router(notify3.router)

FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = (FRONTEND_DIST / full_path).resolve()
        if not candidate.is_relative_to(FRONTEND_DIST.resolve()) or full_path.startswith("api/"):
            from fastapi import HTTPException
            raise HTTPException(404, "Not found")
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
