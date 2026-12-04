param(
  [string]$Out = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\refs\floor_ref_sheet.png"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$tiles = @(
  "D:\sixgod\gitproject\test\Code\Demo\Assets\Data\Sprites\MapElem\Floor\1001.png",
  "D:\sixgod\gitproject\test\Code\Demo\Assets\Data\Sprites\MapElem\Floor\1002.png",
  "D:\sixgod\gitproject\test\Code\Demo\Assets\Data\Sprites\MapElem\Floor\1003.png",
  "D:\sixgod\gitproject\test\Code\Demo\Assets\Data\Sprites\MapElem\Floor\1008.png",
  "D:\sixgod\gitproject\test\Code\Demo\Assets\Data\Sprites\MapElem\Floor\1012.png",
  "D:\sixgod\gitproject\test\Code\Demo\Assets\Data\Sprites\MapElem\Floor\1035.png",
  "D:\sixgod\gitproject\test\Code\Demo\Assets\Data\Sprites\MapElem\Floor\1036.png",
  "D:\ai\git_tools\common\ai\sweet_res_material\参照-地板\可拼地板\上右开口.png"
)

$scale = 8
$pad = 28
$gap = 22
$cols = 4
$rows = 2
$cell = 40 * $scale
$w = $pad * 2 + $cols * $cell + ($cols - 1) * $gap
$h = $pad * 2 + $rows * $cell + ($rows - 1) * $gap

$bmp = [System.Drawing.Bitmap]::new($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255, 22, 32, 43))
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None

for ($i = 0; $i -lt $tiles.Count; $i++) {
  $col = $i % $cols
  $row = [math]::Floor($i / $cols)
  $x = $pad + $col * ($cell + $gap)
  $y = $pad + $row * ($cell + $gap)

  $img = [System.Drawing.Image]::FromFile($tiles[$i])
  $g.DrawImage($img, [System.Drawing.Rectangle]::new($x, $y, $cell, $cell))
  $img.Dispose()
}

$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output "OK $w x $h -> $Out"
