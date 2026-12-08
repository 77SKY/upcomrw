$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$logs = Join-Path $env:TEMP 'menya'
$node = (Get-Command node).Source

New-Item -ItemType Directory -Path $logs -Force | Out-Null

if (-not (Test-Path (Join-Path $backend 'node_modules'))) {
  Push-Location $backend
  npm install
  Pop-Location
}

if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
  Push-Location $frontend
  npm install
  Pop-Location
}

$env:DB_HOST = '127.0.0.1'
$env:DB_USER = 'postgres'
$env:DB_PASSWORD = 'menya_local_2026'
$env:DB_NAME = 'tutoring_db'
$env:DB_PORT = '5432'
$env:PORT = '5000'
$env:DB_INIT_RETRIES = '120'
$env:JWT_SECRET = 'local-dev-secret-change-me'
$env:ADMIN_EMAIL = 'admin@menya.local'
$env:ADMIN_PASSWORD = 'Admin123!'
$env:FRONTEND_URL = 'http://127.0.0.1:5173'

function Test-Port {
  param([int]$Port)
  $result = Test-NetConnection -ComputerName 127.0.0.1 -Port $Port -InformationLevel Quiet -WarningAction SilentlyContinue
  return [bool]$result
}

function Wait-Port {
  param([int]$Port, [int]$Seconds = 90)
  for ($i = 0; $i -lt $Seconds; $i++) {
    if (Test-Port $Port) { return $true }
    Start-Sleep -Seconds 1
  }
  return $false
}

function Start-Detached {
  param([string]$FilePath, [string[]]$Arguments, [string]$WorkingDirectory, [string]$Name)
  Start-Process -FilePath $FilePath -ArgumentList $Arguments -WorkingDirectory $WorkingDirectory -RedirectStandardOutput (Join-Path $logs "$Name-out.log") -RedirectStandardError (Join-Path $logs "$Name-err.log") -WindowStyle Hidden | Out-Null
}

if (-not (Test-Port 5432)) {
  Start-Detached -FilePath 'npm.cmd' -Arguments @('run', 'db:local') -WorkingDirectory $backend -Name 'postgres'
  if (-not (Wait-Port 5432 150)) { throw "PostgreSQL failed to start; see $logs\postgres-out.log" }
}

Push-Location $backend
node scripts/ensure-local-db.mjs
Pop-Location

if (-not (Test-Port 5000)) {
  Start-Detached -FilePath $node -Arguments @('server.js') -WorkingDirectory $backend -Name 'api'
  if (-not (Wait-Port 5000 30)) { throw "API failed to start; see $logs\api-err.log" }
}

if (-not (Test-Port 5173)) {
  Start-Detached -FilePath 'npm.cmd' -Arguments @('run', 'dev', '--', '--host', '127.0.0.1', '--port', '5173') -WorkingDirectory $frontend -Name 'frontend'
  if (-not (Wait-Port 5173 60)) { throw "Frontend failed to start; see $logs\frontend-err.log" }
}

"App:      http://127.0.0.1:5173"
"API:      http://127.0.0.1:5000"
"Health:   http://127.0.0.1:5000/health"
"Admin:    admin@menya.local / Admin123!"
