param(
  [string]$Config = ".\refs\layout.json",
  [string]$Out    = ".\refs\style_ref_jungle_wall.png"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$cfg = [IO.File]::ReadAllText((Resolve-Path $Config).Path, [Text.Encoding]::UTF8) | ConvertFrom-Json
$gap    = [int]$cfg.gap
$margin = [int]$cfg.margin
$bg     = [System.Drawing.ColorTranslator]::FromHtml($cfg.background)

$rows = @()
foreach ($row in $cfg.rows) {
  $items = @()
  foreach ($it in $row) {
    $p = [string]$it.file
    if (-not (Test-Path $p)) { throw "missing: $p" }
    $img = [System.Drawing.Image]::FromFile($p)
    $s = [int]$it.scale
    $items += ,([pscustomobject]@{
      img = $img
      w   = $img.Width * $s
      h   = $img.Height * $s
    })
  }
  $rows += ,$items
}

$rowW = @()
$rowH = @()
foreach ($items in $rows) {
  $w = 0; $h = 0
  for ($i = 0; $i -lt $items.Count; $i++) {
    $w += $items[$i].w
    if ($i -lt $items.Count - 1) { $w += $gap }
    if ($items[$i].h -gt $h) { $h = $items[$i].h }
  }
  $rowW += $w
  $rowH += $h
}

$canvasW = ($rowW | Measure-Object -Maximum).Maximum + 2 * $margin
$canvasH = 2 * $margin
for ($r = 0; $r -lt $rows.Count; $r++) {
  $canvasH += $rowH[$r]
  if ($r -lt $rows.Count - 1) { $canvasH += $gap }
}

$bmp = [System.Drawing.Bitmap]::new([int]$canvasW, [int]$canvasH)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear($bg)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g.CompositingMode   = [System.Drawing.Drawing2D.CompositingMode]::SourceOver

$y = $margin
for ($r = 0; $r -lt $rows.Count; $r++) {
  $items = $rows[$r]
  $x = $margin
  foreach ($it in $items) {
    $destY = $y + ($rowH[$r] - $it.h)
    $g.DrawImage($it.img, [System.Drawing.Rectangle]::new([int]$x, [int]$destY, [int]$it.w, [int]$it.h))
    $x += $it.w + $gap
  }
  $y += $rowH[$r] + $gap
}

$outDir = Split-Path -Parent $Out
if ($outDir -and -not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
$bmp.Save((Join-Path (Resolve-Path ".").Path $Out.TrimStart(".\")), [System.Drawing.Imaging.ImageFormat]::Png)

$g.Dispose(); $bmp.Dispose()
foreach ($items in $rows) { foreach ($it in $items) { $it.img.Dispose() } }
Write-Output "OK $canvasW x $canvasH -> $Out"
