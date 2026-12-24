$ErrorActionPreference = 'Stop'
$to = Read-Host 'Recipient email for the manual test'
$env:PYTHONPATH = Join-Path $PSScriptRoot 'backend'
python -c "from app.email_service import send_template; from pathlib import Path; send_template(r'$to','welcome',{'name':'KAVAL AI test recipient'},Path(r'$PSScriptRoot')/'branding'/'kaval-logo.png'); print('Test email sent.')"
