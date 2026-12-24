"""Opt-in scheduled generic email notices; no case data leaves KAVAL."""
import asyncio, logging, time, os
from datetime import datetime, timezone, timedelta
from html import escape
from sqlalchemy import text
from .. import database
from ..config import settings
from ..models import Complaint, AuditLog
from ..email_service import send_email
import httpx

IST=timezone(timedelta(hours=5,minutes=30))
LOG=logging.getLogger(__name__)

def slots(now):
    day=now.date().isoformat()
    if now.hour>=8:
        yield 'daily:'+day, 'Daily intelligence summary'
        yield 'review:'+day, 'Pending review reminder'
    if now.weekday()==0 and now.hour>=9:
        yield 'weekly:'+day, 'Weekly intelligence summary'

def deliver(key,title):
    # Claim before SMTP: avoids automatic duplicates, including ambiguous SMTP failures.
    with database.engine.begin() as conn:
        conn.execute(text('CREATE TABLE IF NOT EXISTS kaval_phase4_delivery (event_key VARCHAR(180) PRIMARY KEY, status VARCHAR(24) NOT NULL, created_at VARCHAR(40) NOT NULL)'))
        result=conn.execute(text('INSERT INTO kaval_phase4_delivery (event_key,status,created_at) VALUES (:k, :s, :t) ON CONFLICT (event_key) DO NOTHING'),dict(k=key,s='claimed',t=datetime.now(timezone.utc).isoformat()))
        if result.rowcount!=1: return
    body='Open KAVAL AI on your authorized device to review this update. No case information is included. AI findings require officer verification.'
    html=f'<table role="presentation" width="100%" style="background:#100B0D;font-family:Arial"><tr><td align="center" style="padding:24px"><table role="presentation" width="100%" style="max-width:560px;background:#FFF8E7"><tr><td style="background:#590014;color:#FFD700;padding:24px;text-align:center"><h1>K A V A L A I</h1>INTELLIGENCE · SECURITY · JUSTICE</td></tr><tr><td style="padding:24px;color:#590014"><h2>{escape(title)}</h2><p>{escape(body)}</p></td></tr></table></td></tr></table>'
    status='sent'
    try:
        send_email(settings.SMTP_USERNAME,'KAVAL AI | '+title,body,html)
    except Exception as exc:
        status='failed_or_uncertain'
        LOG.warning('Scheduled email failed: %s',type(exc).__name__)
    with database.engine.begin() as conn:
        conn.execute(text('UPDATE kaval_phase4_delivery SET status=:s WHERE event_key=:k'),dict(s=status,k=key))

def tick():
    if not settings.KAVAL_SCHEDULED_EMAILS or not all((settings.SMTP_USERNAME,settings.SMTP_PASSWORD,settings.SMTP_FROM_EMAIL)): return
    now=datetime.now(IST)
    with database.SessionLocal() as db:
        pending=db.query(Complaint.id).filter(Complaint.status=='Pending').first() is not None
        for key,title in slots(now):
            if key.startswith('review:') and not pending: continue
            deliver(key,title)
        # Only backups after explicit activation, not historical backups.
        since=datetime.fromisoformat(settings.KAVAL_SCHEDULED_SINCE)
        for row in db.query(AuditLog.id).filter(AuditLog.action=='BACKUP_CREATED',AuditLog.created_at>=since).all():
            deliver('backup:'+str(row.id),'Backup completed')
    try:
        with httpx.Client(timeout=4,trust_env=False) as client:
            r=client.get(settings.OLLAMA_URL.rstrip('/')+'/api/tags')
            r.raise_for_status()
    except Exception:
        deliver('ollama:'+now.date().isoformat(),'Local AI service requires attention')

async def worker():
    while True:
        try: await asyncio.to_thread(tick)
        except Exception as exc: LOG.warning('Scheduled notices unavailable: %s',type(exc).__name__)
        await asyncio.sleep(900)
