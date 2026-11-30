$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$startScript = Join-Path $dir 'start.ps1'
if (-not (Test-Path $startScript)) { throw "start.ps1 not found: $startScript" }

$startup = [Environment]::GetFolderPath('Startup')
$cmdPath = Join-Path $startup 'ark_image_proxy.cmd'
$content = "@echo off`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$startScript`"`r`n"
Set-Content -Path $cmdPath -Value $content -Encoding ascii

Write-Host "installed autostart: $cmdPath"
Write-Host "the proxy will start automatically at the next logon"
