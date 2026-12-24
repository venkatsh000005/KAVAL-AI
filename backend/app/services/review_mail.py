import os, logging, httpx

def send_brevo_mail():
    key = os.getenv('KAVAL_BREVO_KEY')
    sender = os.getenv('KAVAL_FROM')
    recipient = os.getenv('KAVAL_TO')

    if not all((key, sender, recipient)):
        return 400

    try:
        r = httpx.post(
            'https://api.brevo.com/v3/smtp/email',
            headers={'api-key':key},
            timeout=6,
            json={
                'sender':{
                    'name':'KAVAL AI',
                    'email':sender
                },
                'to':[{'email':recipient}],
                'subject':'KAVAL AI | Review notification',
                'textContent':'A new alert requires attention. Sign in to KAVAL AI to review it.'
            }
        )

        return r.status_code

    except Exception as e:
        logging.warning(
            'Review email failed: %s',
            type(e).__name__
        )

        return 503
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr
from html import escape
from ..config import settings

TITLES = {
    "risk": "High priority intelligence alert",
    "review": "Officer review notification",
    "escalation": "Investigation escalation",
    "test": "Email connection test",
}

def gmail_ready():
    return bool(settings.SMTP_USERNAME and settings.SMTP_PASSWORD)

def mail_enabled(kind):
    if gmail_ready():
        return os.getenv("KAVAL_GMAIL_ALERTS", "0") == "1" and kind in ("risk", "review", "escalation")
    return all(os.getenv(k) for k in ("KAVAL_BREVO_KEY","KAVAL_FROM","KAVAL_TO")) and os.getenv("KAVAL_ALERT_MAIL","1")=="1" and (kind!="risk" or os.getenv("KAVAL_RISK_MAIL")=="1")

def build_message(kind):
    title = TITLES[kind]
    body = "A notification requires your attention. Open KAVAL AI on your authorized device. AI findings are advisory and require human verification."
    if kind == "test":
        body = "This is a synthetic test notification. No case data is included."
    color = "#A50021" if kind in ("risk","escalation") else "#590014"
    msg = EmailMessage()
    msg["Subject"] = "KAVAL AI | " + title
    msg["From"] = formataddr(("KAVAL AI", settings.SMTP_USERNAME))
    msg["To"] = settings.SMTP_USERNAME
    msg.set_content(body)
    msg.add_alternative(f"""<html><body style="margin:0;background:#100B0D;color:#FFF8E7;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 8px">
<table role="presentation" width="100%" style="max-width:560px;background:#21171B" cellspacing="0" cellpadding="0">
<tr><td align="center" style="background:#590014;padding:28px;color:#FFD700"><h1 style="margin:0">K A V A L &nbsp; A I</h1><p>காவல் அறிவுத்திறன்</p><small>INTELLIGENCE · SECURITY · JUSTICE</small></td></tr>
<tr><td style="background:{color};padding:20px;color:#FFFFFF"><h2 style="margin:0">{escape(title)}</h2></td></tr>
<tr><td style="padding:28px;color:#FFF8E7"><p>{escape(body)}</p><p style="background:#FFD700;color:#590014;padding:14px;text-align:center;font-weight:bold">OPEN YOUR KAVAL AI DASHBOARD</p><p style="font-size:12px">No sensitive case information is included in this message.</p></td></tr>
<tr><td align="center" style="background:#590014;color:#FFD700;padding:18px;font-size:12px">KAVAL AI · PRIVATE NOTIFICATION</td></tr>
</table></td></tr></table></body></html>""", subtype="html")
    return msg

def send_review_mail(kind="review"):
    if not gmail_ready():
        return send_brevo_mail() if kind != "test" else 400
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30, context=ssl.create_default_context()) as server:
            server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            server.send_message(build_message(kind))
        return 200
    except smtplib.SMTPAuthenticationError:
        return 401
    except Exception as exc:
        logging.warning("Gmail delivery failed: %s", type(exc).__name__)
        return 503

