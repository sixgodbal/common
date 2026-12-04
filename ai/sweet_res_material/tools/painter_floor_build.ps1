param(
  [string]$Source = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\01_方舟源图_9宫格候选_v1.png",
  [string]$OutDir = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\候选_v1",
  [int]$Cols = 3,
  [int]$Rows = 3,
  [int]$Margin = 8,
  [int]$Gap = 10,
  [int]$TargetMean = 142,
  [int]$Levels = 0,
  [double]$Sharpen = 0,
  [string]$CropSpec = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$labels = @(
  "1 滚筒细纹",
  "2 宽刷痕",
  "3 泼溅滴落",
  "4 半涂斜边",
  "5 大理石纹",
  "6 模板印花",
  "7 裂墙掉漆",
  "8 木纹透色",
  "9 滚筒网格"
)

function New-TransparentBitmap([int]$w, [int]$h) {
  $bmp = [System.Drawing.Bitmap]::new($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.Dispose()
  return $bmp
}

function Sample-Area([System.Drawing.Bitmap]$img, [int]$n) {
  $out = [System.Drawing.Bitmap]::new($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $sw = $img.Width; $sh = $img.Height
  for ($y = 0; $y -lt $n; $y++) {
    $y0 = [int][math]::Floor($y * $sh / $n); $y1 = [int][math]::Floor(($y + 1) * $sh / $n)
    if ($y1 -le $y0) { $y1 = $y0 + 1 }
    for ($x = 0; $x -lt $n; $x++) {
      $x0 = [int][math]::Floor($x * $sw / $n); $x1 = [int][math]::Floor(($x + 1) * $sw / $n)
      if ($x1 -le $x0) { $x1 = $x0 + 1 }
      $sr = 0; $sg = 0; $sb = 0; $c = 0
      for ($sy = $y0; $sy -lt $y1; $sy++) {
        for ($sx = $x0; $sx -lt $x1; $sx++) {
          $p = $img.GetPixel($sx, $sy); $sr += $p.R; $sg += $p.G; $sb += $p.B; $c++
        }
      }
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, [int]($sr/$c), [int]($sg/$c), [int]($sb/$c)))
    }
  }
  return $out
}

function Blur3([System.Drawing.Bitmap]$img) {
  $n = $img.Width
  $out = [System.Drawing.Bitmap]::new($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt $n; $y++) {
    for ($x = 0; $x -lt $n; $x++) {
      $sum = 0; $c = 0
      for ($dy = -1; $dy -le 1; $dy++) {
        for ($dx = -1; $dx -le 1; $dx++) {
          $xx = [math]::Min($n - 1, [math]::Max(0, $x + $dx))
          $yy = [math]::Min($n - 1, [math]::Max(0, $y + $dy))
          $sum += $img.GetPixel($xx, $yy).R; $c++
        }
      }
      $v = [int]($sum / $c)
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, $v, $v, $v))
    }
  }
  return $out
}

function Unsharp([System.Drawing.Bitmap]$img, [double]$amount) {
  if ($amount -le 0) { return $img.Clone() }
  $n = $img.Width
  $blur = Blur3 $img
  $out = [System.Drawing.Bitmap]::new($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt $n; $y++) {
    for ($x = 0; $x -lt $n; $x++) {
      $b = $img.GetPixel($x, $y).R; $bl = $blur.GetPixel($x, $y).R
      $v = [int][math]::Round($b + $amount * ($b - $bl))
      $v = [math]::Min(255, [math]::Max(0, $v))
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, $v, $v, $v))
    }
  }
  $blur.Dispose()
  return $out
}

function Clamp-Border([System.Drawing.Bitmap]$img) {
  $n = $img.Width
  for ($y = 0; $y -lt $n; $y++) {
    $img.SetPixel(0, $y, $img.GetPixel(1, $y))
    $img.SetPixel($n - 1, $y, $img.GetPixel($n - 2, $y))
  }
  for ($x = 0; $x -lt $n; $x++) {
    $img.SetPixel($x, 0, $img.GetPixel($x, 1))
    $img.SetPixel($x, $n - 1, $img.GetPixel($x, $n - 2))
  }
}

function Normalize-Tile([System.Drawing.Bitmap]$src, [int]$targetMean) {
  $w = $src.Width
  $h = $src.Height
  $sum = 0.0
  $count = 0
  $lums = New-Object 'double[]' ($w * $h)
  for ($y = 0; $y -lt $h; $y++) {
    for ($x = 0; $x -lt $w; $x++) {
      $c = $src.GetPixel($x, $y)
      $a = $c.A / 255.0
      $lum = (0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B) / 255.0
      $lums[$y * $w + $x] = $lum
      if ($a -gt 0.5) { $sum += $lum; $count++ }
    }
  }
  if ($count -eq 0) { return $src.Clone() }
  $mean = $sum / $count
  $scale = ($targetMean / 255.0) / [math]::Max($mean, 0.02)

  $out = [System.Drawing.Bitmap]::new($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt $h; $y++) {
    for ($x = 0; $x -lt $w; $x++) {
      $c = $src.GetPixel($x, $y)
      $lum = [math]::Min(1.0, [math]::Max(0.0, $lums[$y * $w + $x] * $scale))
      if ($Levels -ge 2) {
        $lo = 0.14
        $hi = 0.96
        $step = ($hi - $lo) / ($Levels - 1)
        $idx = [int][math]::Round(($lum - $lo) / $step)
        $idx = [math]::Min($Levels - 1, [math]::Max(0, $idx))
        $lum = $lo + $idx * $step
      }
      $v = [int][math]::Round($lum * 255)
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($c.A, $v, $v, $v))
    }
  }
  return $out
}

function Overlay([double]$a, [double]$b) {
  if ($a -le 0.5) { return (2.0 * $a * $b) }
  return (1.0 - 2.0 * (1.0 - $a) * (1.0 - $b))
}

function Tint-Tile([System.Drawing.Bitmap]$src, [System.Drawing.Color]$tint) {
  $w = $src.Width
  $h = $src.Height
  $out = [System.Drawing.Bitmap]::new($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $tr = $tint.R / 255.0
  $tg = $tint.G / 255.0
  $tb = $tint.B / 255.0
  for ($y = 0; $y -lt $h; $y++) {
    for ($x = 0; $x -lt $w; $x++) {
      $c = $src.GetPixel($x, $y)
      $r = [int][math]::Round((Overlay ($c.R / 255.0) $tr) * 255)
      $g = [int][math]::Round((Overlay ($c.G / 255.0) $tg) * 255)
      $b = [int][math]::Round((Overlay ($c.B / 255.0) $tb) * 255)
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($c.A, $r, $g, $b))
    }
  }
  return $out
}

function Draw-Nearest([System.Drawing.Graphics]$g, [System.Drawing.Image]$img, [int]$x, [int]$y, [int]$w, [int]$h) {
  $g.DrawImage($img, [System.Drawing.Rectangle]::new($x, $y, $w, $h))
}

$src = [System.Drawing.Bitmap]::new($Source)
$cellW = [int][math]::Floor(($src.Width - 2 * $Margin - ($Cols - 1) * $Gap) / $Cols)
$cellH = [int][math]::Floor(($src.Height - 2 * $Margin - ($Rows - 1) * $Gap) / $Rows)

$rects = @()
if ($CropSpec.Trim().Length -gt 0) {
  foreach ($part in ($CropSpec -split ';')) {
    $v = $part.Trim() -split ','
    if ($v.Count -ne 4) { throw "bad crop rect: $part" }
    $rects += ,([System.Drawing.Rectangle]::new([int]$v[0], [int]$v[1], [int]$v[2], [int]$v[3]))
  }
  $Cols = 3
  $Rows = [math]::Ceiling($rects.Count / 3)
} else {
  for ($row = 0; $row -lt $Rows; $row++) {
    for ($col = 0; $col -lt $Cols; $col++) {
      $x = $Margin + $col * ($cellW + $Gap)
      $y = $Margin + $row * ($cellH + $Gap)
      $rects += ,([System.Drawing.Rectangle]::new($x, $y, $cellW, $cellH))
    }
  }
}

if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir -Force | Out-Null }

$tiles = @()
$index = 0
foreach ($rect in $rects) {
    $index++
    $crop = $src.Clone($rect, $src.PixelFormat)

    $small = Sample-Area $crop 40
    $crop.Dispose()

    $sharpened = Unsharp $small $Sharpen
    $small.Dispose()
    $norm = Normalize-Tile $sharpened $TargetMean
    $sharpened.Dispose()
    Clamp-Border $norm
    $norm.Save((Join-Path $OutDir ("cand_{0:D2}.png" -f $index)), [System.Drawing.Imaging.ImageFormat]::Png)
    $tiles += ,$norm
}

$previewScale = 8
$cell = 40 * $previewScale
$pad = 24
$labelH = 34
$titleH = 64
$gap = 14
$sheetW = $pad * 2 + $Cols * $cell + ($Cols - 1) * $gap
$sheetH = $titleH + $pad + $Rows * ($cell + $labelH + $gap) + $pad

# 02 grayscale sheet
$bmp = [System.Drawing.Bitmap]::new($sheetW, $sheetH)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255, 22, 32, 43))
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
$fontTitle = [System.Drawing.Font]::new("Microsoft YaHei", 20, [System.Drawing.FontStyle]::Bold)
$fontLabel = [System.Drawing.Font]::new("Microsoft YaHei", 12, [System.Drawing.FontStyle]::Bold)
$brushTitle = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 245, 245, 235))
$brushLabel = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 220, 225, 230))
$g.DrawString("粉刷匠地板 · 9 款候选（灰阶原图，实际按队伍色叠加）", $fontTitle, $brushTitle, [single]$pad, [single]18)

for ($i = 0; $i -lt $tiles.Count; $i++) {
  $col = $i % $Cols
  $row = [math]::Floor($i / $Cols)
  $x = $pad + $col * ($cell + $gap)
  $y = $titleH + $row * ($cell + $labelH + $gap)
  Draw-Nearest $g $tiles[$i] $x $y $cell $cell
  $g.DrawString($labels[$i], $fontLabel, $brushLabel, [single]$x, [single]($y + $cell + 6))
}
$bmp.Save((Join-Path $OutDir "02_候选_灰阶_9款.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

# 03 team tint sheet: each cell is 2x2 tint quadrants
$teamColors = @(
  [System.Drawing.Color]::FromArgb(255, 255, 40, 40),
  [System.Drawing.Color]::FromArgb(255, 68, 116, 237),
  [System.Drawing.Color]::FromArgb(255, 255, 193, 0),
  [System.Drawing.Color]::FromArgb(255, 29, 177, 64)
)
$bmp2 = [System.Drawing.Bitmap]::new($sheetW, $sheetH)
$g2 = [System.Drawing.Graphics]::FromImage($bmp2)
$g2.Clear([System.Drawing.Color]::FromArgb(255, 22, 32, 43))
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g2.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g2.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
$g2.DrawString("粉刷匠地板 · 9 款候选（队伍色叠加预览：红 / 蓝 / 黄 / 绿）", $fontTitle, $brushTitle, [single]$pad, [single]18)

$half = [int]($cell / 2)
for ($i = 0; $i -lt $tiles.Count; $i++) {
  $col = $i % $Cols
  $row = [math]::Floor($i / $Cols)
  $x = $pad + $col * ($cell + $gap)
  $y = $titleH + $row * ($cell + $labelH + $gap)
  for ($q = 0; $q -lt 4; $q++) {
    $qx = $x + ($q % 2) * $half
    $qy = $y + [math]::Floor($q / 2) * $half
    $tinted = Tint-Tile $tiles[$i] $teamColors[$q]
    Draw-Nearest $g2 $tinted $qx $qy $half $half
    $tinted.Dispose()
  }
  $g2.DrawString($labels[$i], $fontLabel, $brushLabel, [single]$x, [single]($y + $cell + 6))
}
$bmp2.Save((Join-Path $OutDir "03_候选_队伍色_9款.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$g2.Dispose(); $bmp2.Dispose()

foreach ($t in $tiles) { $t.Dispose() }
$src.Dispose()
$fontTitle.Dispose(); $fontLabel.Dispose(); $brushTitle.Dispose(); $brushLabel.Dispose()

Write-Output "OK cell ${cellW}x${cellH} -> $OutDir"
