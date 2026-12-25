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



# KAVAL_EMAIL_THEME_V2
_original_render_email = render_email

def render_email(kind, data):
    from html import escape
    from urllib.parse import urlsplit
    title, plain, old_html = _original_render_email(kind, data)
    tamil = {"welcome":"காவல் அறிவுத்திறன் உங்களை வரவேற்கிறது", "email_verification":"மின்னஞ்சல் முகவரியை உறுதிப்படுத்தவும்", "password_reset":"கடவுச்சொல் மீட்டமைப்பு", "password_changed":"கடவுச்சொல் மாற்றப்பட்டது", "cybercrime_alert":"இணையக் குற்ற எச்சரிக்கை", "suspicious_login":"சந்தேகத்திற்குரிய உள்நுழைவு", "officer_assignment":"வழக்கு ஒதுக்கீடு", "daily_digest":"தினசரி தகவல் சுருக்கம்", "weekly_report":"வாராந்திர அறிக்கை", "pending_review":"நிலுவையில் உள்ள ஆய்வு", "investigation_escalation":"விசாரணை அறிவிப்பு", "backup_success":"காப்புப்பிரதி நிறைவடைந்தது", "backup_failed":"காப்புப்பிரதி தோல்வியடைந்தது", "ai_offline":"செயற்கை நுண்ணறிவு சேவை கிடைக்கவில்லை", "ai_restored":"செயற்கை நுண்ணறிவு சேவை மீட்டமைக்கப்பட்டது", "account_disabled":"கணக்கு முடக்கப்பட்டது", "account_enabled":"கணக்கு மீண்டும் செயல்படுத்தப்பட்டது", "report_ready":"அறிக்கை தயாராக உள்ளது", "system_maintenance":"பராமரிப்பு அறிவிப்பு", "test_email":"மின்னஞ்சல் இணைப்பு சோதனை"}.get(kind,"பாதுகாப்பு அறிவிப்பு")
    critical = kind in ("cybercrime_alert","suspicious_login","investigation_escalation")
    label = "OFFICER REVIEW REQUIRED" if critical else "ACCOUNT NOTIFICATION" if kind in ("welcome","email_verification","password_reset","password_changed","account_enabled","account_disabled") else "SECURE NOTIFICATION"
    rows = ''.join(f'<tr><td style="padding:12px;color:#590014;font-weight:bold;border-bottom:1px solid #eadfc7">{escape(str(k).replace("_"," ").title())}</td><td style="padding:12px;color:#21171B;overflow-wrap:anywhere;border-bottom:1px solid #eadfc7">{escape(str(v))}</td></tr>' for k,v in data.items() if k not in ("action_url","action_label"))
    url = str(data.get("action_url") or "https://kaval-ai.vercel.app")
    parsed = urlsplit(url)
    button = ''
    if parsed.scheme == 'https' and parsed.hostname and not parsed.username and not parsed.password:
        button = f'<p style="margin:24px 0"><a href="{escape(url,quote=True)}" style="display:inline-block;background:#FFD700;color:#590014;padding:14px 24px;border-radius:8px;text-decoration:none;font-weight:bold">{escape(str(data.get("action_label") or "Access KAVAL AI"))}</a></p>'
    warning = '<p style="color:#A50021;font-weight:bold">AI findings require human officer verification.</p>' if critical else ''
    body = f"""<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#100B0D"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#100B0D;font-family:Arial,sans-serif"><tr><td align="center" style="padding:24px 8px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFF8E7;border-radius:12px;overflow:hidden"><tr><td align="center" style="border-top:4px solid #FFD700;background:#590014;padding:28px;color:#FFF8E7"><img src="cid:kaval-logo" width="60" alt="KAVAL AI"><h1 style="font-size:26px;letter-spacing:4px;margin:12px 0">KAVAL AI</h1><p lang="ta" style="color:#FFD700;font-size:18px;margin:8px 0">காவல் அறிவுத்திறன்</p><p style="font-size:11px;letter-spacing:1px">INTELLIGENCE · SECURITY · JUSTICE</p></td></tr><tr><td style="padding:26px;color:#21171B"><p style="color:#590014;font-size:12px;font-weight:bold">{label}</p><h2 style="color:#590014;font-size:25px">{escape(title)}</h2><p lang="ta" style="color:#A50021;font-weight:bold">{tamil}</p><table role="presentation" width="100%" cellspacing="0" style="background:#ffffff;border:1px solid #eadfc7;border-radius:8px">{rows}</table>{warning}{button}<p style="font-size:12px;color:#590014">Confidential: intended only for the addressed recipient. Handle case information within approved KAVAL AI channels.</p><p lang="ta" style="font-size:12px;color:#590014">ரகசிய தகவல் தொடர்பு</p></td></tr><tr><td align="center" style="background:#21171B;padding:22px;color:#FFF8E7;font-size:12px"><p style="color:#FFD700">KAVAL AI · SECURE INTELLIGENCE PLATFORM</p><p>Automated notification · Please do not reply</p></td></tr></table></td></tr></table></body></html>"""
    return title, plain + "\n\n" + tamil + "\nகாவல் அறிவுத்திறன்", body
