from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..config import settings
from ..database import SessionLocal, get_db
from ..models import AIAnalysis, AgentExecution, AppSetting, Complaint, User
from ..security import ROLE_ADMINISTRATOR, ROLE_ANALYST, ROLE_OFFICER, get_current_user, log_audit, require_roles
from ..services.agent_orchestrator import AgentOrchestrator
from ..services.ollama_client import OllamaClient

router = APIRouter(prefix="/api/ai", tags=["AI Intelligence"])


class AISettingsUpdate(BaseModel):
    ollama_url: str = Field(min_length=5, max_length=255)
    ollama_model: str = Field(default="qwen2.5:1.5b", pattern="^qwen2\\.5:1\\.5b$")
    timeout_seconds: int = Field(ge=5, le=300)


def _get_runtime_ollama(db: Session) -> OllamaClient:
    row = db.query(AppSetting).filter(AppSetting.key == "ai_settings").first()
    if row and isinstance(row.value_json, dict):
        return OllamaClient(
            base_url=row.value_json.get("ollama_url", settings.OLLAMA_URL),
            model="qwen2.5:1.5b",
            timeout_seconds=row.value_json.get("timeout_seconds", settings.OLLAMA_TIMEOUT_SECONDS),
        )
    return OllamaClient()


@router.get("/health")
async def ai_health(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    client = _get_runtime_ollama(db)
    return await client.health()


@router.post("/analyze/{complaint_id}")
async def analyze_single(
    complaint_id: int,
    background: bool = False,
    background_tasks: BackgroundTasks = None,
    user: User = Depends(require_roles(ROLE_ADMINISTRATOR, ROLE_OFFICER, ROLE_ANALYST)),
    db: Session = Depends(get_db),
):
    comp = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found")

    client = _get_runtime_ollama(db)
    if background and background_tasks is not None:
        async def _bg_job(cid: int):
            bg_db = SessionLocal()
            try:
                c = bg_db.query(Complaint).filter(Complaint.id == cid).first()
                if c:
                    orch = AgentOrchestrator(ollama=_get_runtime_ollama(bg_db))
                    await orch.analyze_complaint(bg_db, c)
            finally:
                bg_db.close()

        comp.ai_status = "Queued"
        db.commit()
        background_tasks.add_task(_bg_job, comp.id)
        log_audit(db, user=user, action="AI_ANALYSIS_QUEUED", resource_type="complaint", resource_id=comp.complaint_ref)
        return {"queued": True, "complaint_id": comp.id}

    orch = AgentOrchestrator(ollama=client)
    analysis = await orch.analyze_complaint(db, comp)
    log_audit(db, user=user, action="AI_ANALYSIS_RUN", resource_type="complaint", resource_id=comp.complaint_ref, details={"status": analysis.status})
    return {
        "id": analysis.id,
        "complaint_id": comp.id,
        "model_name": analysis.model_name,
        "language": analysis.language,
        "summary": analysis.summary,
        "fraud_category": analysis.fraud_category,
        "reported_loss": analysis.reported_loss,
        "status": analysis.status,
        "error_message": analysis.error_message,
        "duration_ms": analysis.duration_ms,
        "trace": analysis.agent_trace_json,
    }


@router.get("/analyses")
def list_analyses(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.query(AIAnalysis).order_by(AIAnalysis.created_at.desc()).limit(100).all()
    return [
        {
            "id": a.id,
            "complaint_id": a.complaint_id,
            "model_name": a.model_name,
            "language": a.language,
            "summary": a.summary,
            "fraud_category": a.fraud_category,
            "status": a.status,
            "duration_ms": a.duration_ms,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]


@router.get("/executions/{complaint_id}")
def list_executions(complaint_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = (
        db.query(AgentExecution)
        .filter(AgentExecution.complaint_id == complaint_id)
        .order_by(AgentExecution.id.desc())
        .limit(45)
        .all()
    )
    return [
        {
            "id": e.id,
            "agent_name": e.agent_name,
            "step_order": e.step_order,
            "status": e.status,
            "output": e.output_json,
            "error_message": e.error_message,
            "duration_ms": e.duration_ms,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in rows
    ]


@router.get("/settings")
def get_ai_settings(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    row = db.query(AppSetting).filter(AppSetting.key == "ai_settings").first()
    if row and isinstance(row.value_json, dict):
        return row.value_json
    return {
        "ollama_url": settings.OLLAMA_URL,
        "ollama_model": settings.OLLAMA_MODEL,
        "timeout_seconds": settings.OLLAMA_TIMEOUT_SECONDS,
    }


@router.put("/settings")
def update_ai_settings(
    payload: AISettingsUpdate,
    admin: User = Depends(require_roles(ROLE_ADMINISTRATOR)),
    db: Session = Depends(get_db),
):
    row = db.query(AppSetting).filter(AppSetting.key == "ai_settings").first()
    val = payload.model_dump()
    val["ollama_model"] = "qwen2.5:1.5b"
    if not row:
        row = AppSetting(key="ai_settings", value_json=val, description="Local Ollama AI configuration", updated_by=admin.id)
        db.add(row)
    else:
        row.value_json = val
        row.updated_by = admin.id
    db.commit()
    log_audit(db, user=admin, action="AI_SETTINGS_UPDATED", resource_type="setting", resource_id="ai_settings", details=val)
    return val
