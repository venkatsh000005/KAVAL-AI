from html import escape

BRAND = {"red":"#A50021", "gold":"#FFD700", "maroon":"#590014", "black":"#100B0D", "dark":"#21171B", "ivory":"#FFF8E7"}

def render_email(kind, data):
    titles = {"welcome":"Welcome to KAVAL AI", "cybercrime_alert":"Critical cybercrime alert", "suspicious_login":"Suspicious login detected", "officer_assignment":"Case assignment notice", "password_reset":"Password reset request"}
    # KAVAL EXTENDED EMAIL TEMPLATES
    titles.update({
        "email_verification": "Verify your email address",
        "password_changed": "Password changed successfully",
        "daily_digest": "Daily intelligence summary",
        "weekly_report": "Weekly intelligence report",
        "pending_review": "Pending officer review reminder",
        "investigation_escalation": "Investigation escalation notice",
        "backup_success": "System backup completed",
        "backup_failed": "System backup failed",
        "ai_offline": "AI service unavailable",
        "ai_restored": "AI service restored",
        "account_disabled": "Account access disabled",
        "account_enabled": "Account access restored",
        "report_ready": "Intelligence report available",
        "system_maintenance": "System maintenance notification",
        "test_email": "KAVAL AI email connection test"
    })
    if kind not in titles: raise ValueError(f"Unknown email template: {kind}")
    title = titles[kind]
    safe = {str(k): escape(str(v)) for k,v in data.items()}
    review = kind in ("cybercrime_alert", "suspicious_login")
    rows = "".join(f'<tr><td style="padding:10px;border-bottom:1px solid #ddd;color:#590014;font-weight:bold">{k.replace("_"," ").title()}</td><td style="padding:10px;border-bottom:1px solid #ddd;color:#21171B">{v}</td></tr>' for k,v in safe.items())
    action = safe.get("action_url", "#")
    body = f'''<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#100B0D;padding:24px;font-family:Arial,sans-serif"><tr><td align="center"><table role="presentation" width="600" style="max-width:600px;background:#FFF8E7;border-radius:12px;overflow:hidden"><tr><td style="background:#590014;padding:24px;color:#FFF8E7"><img src="cid:kaval-logo" width="54" alt="KAVAL AI shield" style="vertical-align:middle;margin-right:12px"><span style="font-size:22px;font-weight:bold">KAVAL AI</span><div style="color:#FFD700;margin-top:8px">????? ??????? ?????????</div></td></tr><tr><td style="padding:28px"><div style="display:inline-block;background:{'#A50021' if review else '#FFD700'};color:{'#FFF8E7' if review else '#100B0D'};padding:7px 12px;border-radius:20px;font-weight:bold">{'CRITICAL - OFFICER REVIEW REQUIRED' if review else 'SECURE NOTIFICATION'}</div><h1 style="color:#590014;font-size:25px">{title}</h1><table role="presentation" width="100%" style="background:#fff;border:1px solid #eadfc7;border-radius:8px">{rows}</table><p style="margin:24px 0"><a href="{action}" style="background:#FFD700;color:#100B0D;padding:13px 22px;border-radius:6px;text-decoration:none;font-weight:bold">{safe.get('action_label','Open KAVAL AI')}</a></p><p style="font-size:12px;color:#590014">Confidential: intended only for the addressed recipient. Handle case information within approved KAVAL AI channels.</p></td></tr><tr><td style="background:#21171B;color:#FFF8E7;padding:16px;text-align:center;font-size:12px">KAVAL AI · Confidential law-enforcement communication</td></tr></table></td></tr></table>'''
    plain = title + "\n\n" + "\n".join(f"{k}: {v}" for k,v in safe.items()) + ("\n\nAI generated alert — requires officer review." if review else "") + "\n\nConfidential KAVAL AI communication."
    return title, plain, body

