param()
$ErrorActionPreference = 'Stop'
$envFile = Join-Path $PSScriptRoot '.env'
$user = Read-Host 'Gmail address (SMTP username)'
$secure = Read-Host 'Google app password' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
if (-not (Test-Path $envFile)) { throw '.env is missing; copy .env.example to .env first.' }
$lines = @(Get-Content $envFile | Where-Object { $_ -notmatch '^SMTP_(USERNAME|PASSWORD|FROM_EMAIL)=' })
$lines += "SMTP_USERNAME=$user", "SMTP_PASSWORD=$password", "SMTP_FROM_EMAIL=$user"
Set-Content -Path $envFile -Value $lines -Encoding utf8
$password = $null
Write-Host 'SMTP settings saved to .env.'
