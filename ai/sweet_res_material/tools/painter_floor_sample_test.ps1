param(
  [string]$Source = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\01_方舟源图_9宫格候选_v1.png",
  [int]$X = 33, [int]$Y = 33, [int]$W = 637, [int]$H = 635,
  [string]$Out = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\候选_v1\_采样测试.png"
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Bitmap]::new($Source)
$crop = $src.Clone([System.Drawing.Rectangle]::new($X, $Y, $W, $H), $src.PixelFormat)

function Sample-Nearest([System.Drawing.Bitmap]$img, [int]$n) {
  $out = [System.Drawing.Bitmap]::new($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $sw = $img.Width; $sh = $img.Height
  for ($y = 0; $y -lt $n; $y++) {
    for ($x = 0; $x -lt $n; $x++) {
      $sx = [int][math]::Floor(($x + 0.5) * $sw / $n)
      $sy = [int][math]::Floor(($y + 0.5) * $sh / $n)
      if ($sx -ge $sw) { $sx = $sw - 1 }
      if ($sy -ge $sh) { $sy = $sh - 1 }
      $out.SetPixel($x, $y, $img.GetPixel($sx, $sy))
    }
  }
  return $out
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

function Median3([System.Drawing.Bitmap]$img) {
  $n = $img.Width
  $out = [System.Drawing.Bitmap]::new($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt $n; $y++) {
    for ($x = 0; $x -lt $n; $x++) {
      $vals = New-Object 'int[]' 9
      $k = 0
      for ($dy = -1; $dy -le 1; $dy++) {
        for ($dx = -1; $dx -le 1; $dx++) {
          $xx = [math]::Min($n-1, [math]::Max(0, $x+$dx))
          $yy = [math]::Min($n-1, [math]::Max(0, $y+$dy))
          $vals[$k] = $img.GetPixel($xx, $yy).R; $k++
        }
      }
      [array]::Sort($vals)
      $v = $vals[4]
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, $v, $v, $v))
    }
  }
  return $out
}

function Contrast-Stretch([System.Drawing.Bitmap]$img, [double]$loPct, [double]$hiPct, [double]$outLo, [double]$outHi) {
  $n = $img.Width
  $vals = New-Object 'int[]' ($n*$n)
  $k = 0
  for ($y=0; $y -lt $n; $y++) { for ($x=0; $x -lt $n; $x++) { $vals[$k] = $img.GetPixel($x,$y).R; $k++ } }
  [array]::Sort($vals)
  $lo = $vals[[int][math]::Floor(($n*$n-1)*$loPct)]
  $hi = $vals[[int][math]::Floor(($n*$n-1)*$hiPct)]
  if ($hi -le $lo) { $hi = $lo + 1 }
  $out = [System.Drawing.Bitmap]::new($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y=0; $y -lt $n; $y++) {
    for ($x=0; $x -lt $n; $x++) {
      $v = $img.GetPixel($x,$y).R
      $t = ($v - $lo) / ($hi - $lo)
      $t = [math]::Min(1.0, [math]::Max(0.0, $t))
      $o = [int][math]::Round(($outLo + $t * ($outHi - $outLo)) * 255)
      $out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb(255,$o,$o,$o))
    }
  }
  return $out
}

function Posterize([System.Drawing.Bitmap]$img, [int]$levels) {
  $n = $img.Width
  $out = [System.Drawing.Bitmap]::new($n, $n, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $step = 1.0 / ($levels - 1)
  for ($y=0; $y -lt $n; $y++) {
    for ($x=0; $x -lt $n; $x++) {
      $t = $img.GetPixel($x,$y).R / 255.0
      $idx = [int][math]::Round($t / $step)
      $idx = [math]::Min($levels-1, [math]::Max(0,$idx))
      $o = [int][math]::Round(($idx * $step) * 255)
      $out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb(255,$o,$o,$o))
    }
  }
  return $out
}

$area = Sample-Area $crop 40
$near = Sample-Nearest $crop 40
$med = Median3 $near
$medArea = Median3 $area
$nearS = Posterize (Contrast-Stretch $med 0.05 0.95 0.12 0.92) 5
$areaS = Posterize (Contrast-Stretch $medArea 0.05 0.95 0.12 0.92) 5
$areaC = Posterize (Contrast-Stretch $area 0.10 0.90 0.12 0.92) 5

$variants = @(
  @{ Name = "area"; Img = $area },
  @{ Name = "nearest"; Img = $near },
  @{ Name = "near+median"; Img = $med },
  @{ Name = "near+med+contrast"; Img = $nearS },
  @{ Name = "area+median+contrast"; Img = $areaS },
  @{ Name = "area+contrast"; Img = $areaC }
)

$scale = 16; $cell = 40*$scale; $pad = 16; $gap = 10; $labelH = 28
$w = $pad*2 + $variants.Count*$cell + ($variants.Count-1)*$gap
$h = $pad*2 + $cell + $labelH
$bmp = [System.Drawing.Bitmap]::new($w,$h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255,22,32,43))
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$font = [System.Drawing.Font]::new("Consolas", 10, [System.Drawing.FontStyle]::Bold)
$brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255,235,235,225))
for ($i=0; $i -lt $variants.Count; $i++) {
  $x = $pad + $i*($cell+$gap)
  $g.DrawImage($variants[$i].Img, [System.Drawing.Rectangle]::new($x, $pad, $cell, $cell))
  $g.DrawString($variants[$i].Name, $font, $brush, [single]$x, [single]($pad+$cell+4))
}
$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
$src.Dispose(); $crop.Dispose()
Write-Output "OK -> $Out"
