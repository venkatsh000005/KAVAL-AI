"""KAVAL AI SMTP delivery and branded email templates."""
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path
import smtplib
import ssl
from typing import Mapping

from .config import settings
from .email_templates import render_email


def send_email(to_email: str, subject: str, text_body: str, html_body: str, logo_path: str | Path | None = None) -> None:
    """Send a multipart email over Gmail SMTP SSL. Raises on configuration or transport errors."""
    if not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD or not settings.SMTP_FROM_EMAIL:
        raise RuntimeError("SMTP credentials and sender email are not configured")
    message = EmailMessage()
    message["Subject"] = subject + " | Ref: " + __import__("uuid").uuid4().hex[:12].upper()
    message["Message-ID"] = __import__("email.utils", fromlist=["make_msgid"]).make_msgid()  # KAVAL_UNIQUE_EMAIL_ID
    message["From"] = formataddr((settings.SMTP_FROM_NAME, settings.SMTP_FROM_EMAIL))
    message["To"] = to_email
    message.set_content(text_body)
    message.add_alternative(html_body, subtype="html")
    if logo_path and Path(logo_path).is_file():
        import mimetypes
        path = Path(logo_path)
        mime, _ = mimetypes.guess_type(path.name)
        maintype, subtype = (mime or "image/png").split("/", 1)
        message.get_payload()[-1].add_related(path.read_bytes(), maintype=maintype, subtype=subtype, cid="kaval-logo", disposition="inline", filename=path.name)
    with smtplib.SMTP(settings.SMTP_HOST, 587, timeout=30) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        smtp.user = settings.SMTP_USERNAME.strip().lower()
        smtp.password = ''.join(settings.SMTP_PASSWORD.split())
        smtp.auth('LOGIN', smtp.auth_login, initial_response_ok=False)
        smtp.send_message(message)


def send_template(to_email: str, template: str, context: Mapping, logo_path: str | Path | None = None) -> None:
    subject, text_body, html_body = render_email(template, context)
    send_email(to_email, subject, text_body, html_body, logo_path)


# KAVAL PERSISTENT EMAIL HISTORY

import logging
from functools import wraps
from uuid import uuid4

_email_logger = logging.getLogger("kaval.email")
_original_send_email = send_email


def _record_delivery(event_id, status):
    from .database import SessionLocal
    from .models import AuditLog

    try:
        with SessionLocal() as db:
            db.add(AuditLog(
                username="system",
                action="EMAIL_DELIVERY_" + status,
                resource_type="email",
                resource_id=event_id,
                details_json={"provider": "SMTP"}
            ))
            db.commit()
    except Exception:
        _email_logger.warning("Email history recording unavailable")


@wraps(_original_send_email)
def send_email(*args, **kwargs):
    event_id = uuid4().hex
    _record_delivery(event_id, "ATTEMPTED")

    try:
        result = _original_send_email(*args, **kwargs)
    except Exception:
        _record_delivery(event_id, "FAILED")
        raise

    _record_delivery(event_id, "ACCEPTED")
    return result
