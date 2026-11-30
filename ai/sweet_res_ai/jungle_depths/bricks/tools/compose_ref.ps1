param(
  [string]$Out = ".\refs\style_ref_jungle_bricks.png"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$styleRef = "D:\ai\git_tools\common\ai\sweet_res_ai\jungle_depths\out\ref_l2.png"
$brickRef = "D:\ai\git_tools\common\ai\sweet_res_ai\conglin\ark_elements\sheets\conglin_bricks.png"

$W      = 1024
$gap    = 20
$margin = 0
$bg     = [System.Drawing.ColorTranslator]::FromHtml("#F7F1E3")

$items = @(
  @{ file = $styleRef; w = $W; h = [int]($W * 1024 / 1024) },
  @{ file = $brickRef; w = $W; h = [int]($W * 768 / 1280) }
)

$H = 2 * $margin + ($items | ForEach-Object { $_.h } | Measure-Object -Sum).Sum + $gap * ($items.Count - 1)

$bmp = [System.Drawing.Bitmap]::new($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear($bg)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode   = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g.CompositingMode   = [System.Drawing.Drawing2D.CompositingMode]::SourceOver

$y = $margin
foreach ($it in $items) {
  $img = [System.Drawing.Image]::FromFile($it.file)
  $g.DrawImage($img, [System.Drawing.Rectangle]::new(0, [int]$y, [int]$it.w, [int]$it.h))
  $img.Dispose()
  $y += $it.h + $gap
}

$dir = Split-Path -Parent $Out
if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
$bmp.Save((Join-Path (Get-Location).Path $Out.TrimStart(".\")), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output "OK ${W}x${H} -> $Out"
