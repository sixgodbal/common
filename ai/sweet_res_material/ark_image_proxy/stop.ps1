param([int]$Port = 8790)

$ErrorActionPreference = 'SilentlyContinue'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$pidFile = Join-Path $dir 'logs\proxy.pid'
$stopped = $false

if (Test-Path $pidFile) {
  $proxyPid = 0
  [void][int]::TryParse((Get-Content $pidFile -Raw).Trim(), [ref]$proxyPid)
  if ($proxyPid -gt 0) {
    $proc = Get-Process -Id $proxyPid -ErrorAction SilentlyContinue
    if ($proc) {
      Stop-Process -Id $proxyPid -Force
      Write-Host "stopped ark image proxy (pid $proxyPid)"
      $stopped = $true
    }
  }
}

if (-not $stopped) {
  $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($conn) {
    Stop-Process -Id $conn.OwningProcess -Force
    Write-Host "stopped process listening on port $Port (pid $($conn.OwningProcess))"
    $stopped = $true
  }
}

if (-not $stopped) { Write-Host "ark image proxy is not running on port $Port" }
Remove-Item $pidFile -ErrorAction SilentlyContinue
