$ErrorActionPreference = 'SilentlyContinue'
$startup = [Environment]::GetFolderPath('Startup')
$cmdPath = Join-Path $startup 'ark_image_proxy.cmd'
if (Test-Path $cmdPath) {
  Remove-Item $cmdPath -Force
  Write-Host "removed autostart: $cmdPath"
} else {
  Write-Host "autostart entry not found"
}
