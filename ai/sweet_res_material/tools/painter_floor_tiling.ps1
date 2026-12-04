param(
  [string]$InDir = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\候选_v1",
  [string]$Out = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\候选_v1\04_候选_平铺预览_9款.png"
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

function Overlay([double]$a, [double]$b) {
  if ($a -le 0.5) { return (2.0 * $a * $b) }
  return (1.0 - 2.0 * (1.0 - $a) * (1.0 - $b))
}

$labels = @(
  "1 滚筒细纹", "2 宽刷痕", "3 泼溅滴落",
  "4 半涂斜边", "5 大理石纹", "6 模板印花",
  "7 裂墙掉漆", "8 木纹透色", "9 滚筒网格"
)

$tiles = @()
for ($i = 1; $i -le 9; $i++) {
  $p = Join-Path $InDir ("cand_{0:D2}.png" -f $i)
  $tiles += ,([System.Drawing.Bitmap]::new($p))
}

$tint = [System.Drawing.Color]::FromArgb(255, 255, 40, 40)
$tr = $tint.R / 255.0; $tg = $tint.G / 255.0; $tb = $tint.B / 255.0
$tinted = @()
foreach ($t in $tiles) {
  $o = [System.Drawing.Bitmap]::new(40, 40, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt 40; $y++) {
    for ($x = 0; $x -lt 40; $x++) {
      $c = $t.GetPixel($x, $y)
      $r = [int][math]::Round((Overlay ($c.R / 255.0) $tr) * 255)
      $g = [int][math]::Round((Overlay ($c.G / 255.0) $tg) * 255)
      $b = [int][math]::Round((Overlay ($c.B / 255.0) $tb) * 255)
      $o.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($c.A, $r, $g, $b))
    }
  }
  $tinted += ,$o
}

$repeat = 4
$scale = 4
$cell = 40 * $repeat * $scale
$cols = 3; $rows = 3
$pad = 22; $gap = 14; $labelH = 30; $titleH = 56
$w = $pad * 2 + $cols * $cell + ($cols - 1) * $gap
$h = $titleH + $pad + $rows * ($cell + $labelH + $gap) + $pad
$bmp = [System.Drawing.Bitmap]::new($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255, 22, 32, 43))
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
$fontTitle = [System.Drawing.Font]::new("Microsoft YaHei", 18, [System.Drawing.FontStyle]::Bold)
$fontLabel = [System.Drawing.Font]::new("Microsoft YaHei", 11, [System.Drawing.FontStyle]::Bold)
$title = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 245, 245, 235))
$labelBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 220, 225, 230))
$g.DrawString("粉刷匠地板 · 4×4 平铺效果（红队色，检查接缝与可读性）", $fontTitle, $title, [single]$pad, [single]16)

for ($i = 0; $i -lt $tinted.Count; $i++) {
  $col = $i % $cols
  $row = [math]::Floor($i / $cols)
  $x = $pad + $col * ($cell + $gap)
  $y = $titleH + $row * ($cell + $labelH + $gap)
  $tw = 40 * $scale
  $tiled = [System.Drawing.Bitmap]::new(40 * $repeat, 40 * $repeat, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($ty = 0; $ty -lt 40 * $repeat; $ty++) {
    for ($tx = 0; $tx -lt 40 * $repeat; $tx++) {
      $tiled.SetPixel($tx, $ty, $tinted[$i].GetPixel($tx % 40, $ty % 40))
    }
  }
  $g.DrawImage($tiled, [System.Drawing.Rectangle]::new($x, $y, $tw * $repeat, $tw * $repeat))
  $tiled.Dispose()
  $g.DrawString($labels[$i], $fontLabel, $labelBrush, [single]$x, [single]($y + $cell + 5))
}

$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
foreach ($t in $tiles) { $t.Dispose() }
foreach ($t in $tinted) { $t.Dispose() }
Write-Output "OK $w x $h -> $Out"
