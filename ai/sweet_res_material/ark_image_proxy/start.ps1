param([int]$Port = 8790)

$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$logDir = Join-Path $dir 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Get-ProxyHealth([int]$p) {
  try {
    return Invoke-RestMethod -Uri "http://127.0.0.1:$p/health" -TimeoutSec 2
  } catch {
    return $null
  }
}

$health = Get-ProxyHealth $Port
if ($health) {
  Write-Host "ark image proxy is already running on port $Port (pid $($health.pid))"
  exit 0
}

$node = (Get-Command node -ErrorAction Stop).Source
$env:ARK_PROXY_PORT = "$Port"

$outLog = Join-Path $logDir 'proxy.out.log'
$errLog = Join-Path $logDir 'proxy.err.log'
$proc = Start-Process -FilePath $node `
  -ArgumentList @("`"$(Join-Path $dir 'proxy.js')`"") `
  -WorkingDirectory $dir `
  -WindowStyle Hidden `
  -RedirectStandardOutput $outLog `
  -RedirectStandardError $errLog `
  -PassThru

$proc.Id | Set-Content -Path (Join-Path $logDir 'proxy.pid') -Encoding ascii

for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 250
  $health = Get-ProxyHealth $Port
  if ($health) {
    Write-Host "ark image proxy started: http://127.0.0.1:$Port (pid $($health.pid))"
    exit 0
  }
  if ($proc.HasExited) { break }
}

Write-Host "ark image proxy failed to start. See $errLog"
if (Test-Path $errLog) { Get-Content $errLog -Tail 20 }
exit 1
