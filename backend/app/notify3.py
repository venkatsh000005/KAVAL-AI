"""KAVAL notifications. Only empty Web Push messages leave the application."""
import asyncio, os, logging, re, time, base64
from pathlib import Path
from datetime import datetime, timezone
from typing import Literal
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import Column, Integer, String, ForeignKey, JSON, Text
from pydantic import BaseModel
from py_vapid import Vapid
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from .database import Base, SessionLocal, get_db
from .models import IntelligenceAlert, User, UserSession
from .security import get_current_user, hash_token, extract_bearer_token

router=APIRouter(prefix="/api/notifications")
home=Path(os.getenv("LOCALAPPDATA") or Path.home())/"KavalNotify"
logger=logging.getLogger("kaval.notify")
class Device(Base):
    __tablename__="kaval_push_devices"
    id=Column(Integer,primary_key=True)
    sid=Column(Integer,ForeignKey("user_sessions.id",ondelete="CASCADE"),nullable=False,index=True)
    endpoint=Column(Text,unique=True,nullable=False)
    categories=Column(JSON,nullable=False)
class Job(Base):
    __tablename__="kaval_delivery_queue"
    id=Column(Integer,primary_key=True)
    channel=Column(String(12),nullable=False)
    device=Column(Integer)
    sid=Column(Integer)
    category=Column(String(20))
    created=Column(Integer,default=lambda:int(time.time()))
    due=Column(Integer,default=0,index=True)
    attempts=Column(Integer,default=0)

def config():
    contact=os.getenv("KAVAL_PUSH_CONTACT") or os.getenv("KAVAL_FROM") or ""
    if not contact and (home/"contact.txt").exists():
        contact=(home/"contact.txt").read_text(encoding="utf8").strip()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+",contact) or not (home/"private.pem").exists():
        raise HTTPException(503,"Configure a notification contact and key first")
    return Vapid.from_file(str(home/"private.pem")), "mailto:"+contact

def session(request:Request,db=Depends(get_db),user=Depends(get_current_user)):
    token=extract_bearer_token(request)
    if not token: raise HTTPException(401,"Sign in again")
    s=db.query(UserSession).filter_by(user_id=user.id,token_hash=hash_token(token),revoked=False).first()
    if not s or not active(db,s.id): raise HTTPException(401,"Sign in again")
    return s.id

def active(db,sid):
    s=db.get(UserSession,sid)
    if not s or s.revoked: return False
    exp=s.expires_at
    if exp.tzinfo is None: exp=exp.replace(tzinfo=timezone.utc)
    return exp>datetime.now(timezone.utc) and bool(s.user and s.user.is_active)

def valid(endpoint):
    return len(endpoint)<=1800 and bool(re.fullmatch(
        r"https://(?:fcm\.googleapis\.com/(?:fcm/send|wp)/|updates\.push\.services\.mozilla\.com/wpush/v[12]/|web\.push\.apple\.com/)[A-Za-z0-9_:.=~-]+",endpoint))

class Subscription(BaseModel):
    endpoint:str
    categories:list[Literal["risk","review","escalation"]]
    test:bool=False

@router.get("/key")
def key(sid=Depends(session)):
    v,_=config()
    return {"key":base64.urlsafe_b64encode(v.public_key.public_bytes(Encoding.X962,PublicFormat.UncompressedPoint)).decode().rstrip("=")}

@router.post("/device")
def subscribe(p:Subscription,sid=Depends(session),db=Depends(get_db)):
    if not valid(p.endpoint): raise HTTPException(400,"Unsupported push endpoint")
    config()
    d=db.query(Device).filter_by(endpoint=p.endpoint).first()
    if not d:
        if db.query(Device).filter_by(sid=sid).count()>=5: raise HTTPException(429,"Device limit")
        d=Device(endpoint=p.endpoint)
        db.add(d)
    d.sid=sid
    d.categories=p.categories
    db.flush()
    if p.test:
        # One pending test per session.
        if not db.query(Job).filter_by(sid=sid,category="test").first():
            db.add(Job(channel="push",device=d.id,sid=sid,category="test"))
    db.commit()
    return {"enabled":True}

@router.post("/remove")
def remove(p:Subscription,sid=Depends(session),db=Depends(get_db)):
    db.query(Device).filter_by(sid=sid,endpoint=p.endpoint).delete()
    db.commit()
    return {"enabled":False}

def record(db,comp,kind,title,severity,details):
    code={"risk":"HIGH_RISK","review":"OFFICER_PENDING_REVIEW","escalation":"OFFICER_ESCALATED"}[kind]
    db.add(IntelligenceAlert(alert_type=code,title=title,severity=severity,complaint_id=comp.id,
        message=f"Complaint {comp.complaint_ref} requires officer review.",details_json=details))
    db.add(Job(channel="live",category=kind))
    from .services.review_mail import mail_enabled
    if mail_enabled(kind):
        db.add(Job(channel="mail",category=kind))
    for d in db.query(Device).all():
        if kind in d.categories and active(db,d.sid):
            db.add(Job(channel="push",category=kind,device=d.id,sid=d.sid))

def priority(db,comp,level):
    old=db.query(type(comp).review_priority).filter_by(id=comp.id).with_for_update().scalar()
    comp.review_priority=level
    if level in ("High","Critical") and (old not in ("High","Critical") or (old=="High" and level=="Critical")):
        record(db,comp,"risk",level+" priority complaint",level,{"priority":level})

def send(db,j):
    if j.channel=="mail":
        from .services.review_mail import send_review_mail, mail_enabled
        if not mail_enabled(j.category): return 204
        return send_review_mail(j.category)
    d=db.get(Device,j.device)
    if not d or d.sid!=j.sid: return 204
    if not active(db,d.sid):
        db.delete(d)
        return 204
    if j.category!="test" and j.category not in d.categories: return 204
    if not valid(d.endpoint): return 400
    v,sub=config()
    headers=v.sign({"aud":d.endpoint.split("/",3)[0]+"//"+d.endpoint.split("/")[2],"sub":sub})
    headers["TTL"]="300"
    r=httpx.post(d.endpoint,headers=headers,content=b"",timeout=6,follow_redirects=False,trust_env=False)
    if r.status_code in (404,410): db.delete(d)
    return r.status_code

def process():
    now=int(time.time())
    with SessionLocal() as db:
        j=db.query(Job).filter(Job.due<=now).order_by(Job.id).with_for_update(skip_locked=True).first()
        if not j: return "idle"
        channel=j.channel
        code=204
        if now-j.created>900:
            channel="expired"
        elif channel!="live":
            try: code=send(db,j)
            except Exception: code=503
        if code==429 or code>=500:
            j.attempts+=1
            if j.attempts<4:
                j.due=now+15*2**j.attempts
            else: db.delete(j)
        else: db.delete(j)
        db.commit()
        if code>=300: logger.warning("Delivery %s HTTP %s",channel,code)
        return channel

async def worker():
    from .routers.advanced import ws_manager
    while True:
        try:
            status=await asyncio.to_thread(process)
            if status=="live": await ws_manager.broadcast({"type":"alert","title":"KAVAL AI","message":"Refresh alert history."})
            if status=="idle": await asyncio.sleep(2)
        except Exception as exc:
            logger.warning("Alert worker unavailable (%s)",type(exc).__name__)
            await asyncio.sleep(20)
