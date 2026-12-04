param(
  [string]$Source = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\01_方舟源图_9宫格候选_v1.png",
  [int]$X = 706, [int]$Y = 33, [int]$W = 634, [int]$H = 635,
  [string]$Out = "D:\ai\git_tools\common\ai\sweet_res_material\产出\粉刷匠地板\候选_v1\_锐化测试.png"
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Bitmap]::new($Source)
$crop = $src.Clone([System.Drawing.Rectangle]::new($X, $Y, $W, $H), $src.PixelFormat)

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
  for ($y=0; $y -lt $n; $y++) {
    for ($x=0; $x -lt $n; $x++) {
      $sum=0; $c=0
      for ($dy=-1; $dy -le 1; $dy++) {
        for ($dx=-1; $dx -le 1; $dx++) {
          $xx=[math]::Min($n-1,[math]::Max(0,$x+$dx)); $yy=[math]::Min($n-1,[math]::Max(0,$y+$dy))
          $sum += $img.GetPixel($xx,$yy).R; $c++
        }
      }
      $v=[int]($sum/$c)
      $out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb(255,$v,$v,$v))
    }
  }
  return $out
}

function Unsharp([System.Drawing.Bitmap]$img, [double]$amount) {
  $n=$img.Width
  $blur=Blur3 $img
  $out=[System.Drawing.Bitmap]::new($n,$n,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y=0; $y -lt $n; $y++) {
    for ($x=0; $x -lt $n; $x++) {
      $b=$img.GetPixel($x,$y).R; $bl=$blur.GetPixel($x,$y).R
      $v=[int][math]::Round($b + $amount*($b-$bl))
      $v=[math]::Min(255,[math]::Max(0,$v))
      $out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb(255,$v,$v,$v))
    }
  }
  $blur.Dispose()
  return $out
}

function Posterize([System.Drawing.Bitmap]$img, [int]$levels, [double]$lo, [double]$hi) {
  $n=$img.Width
  $out=[System.Drawing.Bitmap]::new($n,$n,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $step=($hi-$lo)/($levels-1)
  for ($y=0; $y -lt $n; $y++) {
    for ($x=0; $x -lt $n; $x++) {
      $t=$img.GetPixel($x,$y).R/255.0
      $idx=[int][math]::Round(($t-$lo)/$step)
      $idx=[math]::Min($levels-1,[math]::Max(0,$idx))
      $o=[int][math]::Round(($lo+$idx*$step)*255)
      $out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb(255,$o,$o,$o))
    }
  }
  return $out
}

function Normalize-Mean([System.Drawing.Bitmap]$img, [int]$target) {
  $n=$img.Width; $sum=0
  for ($y=0;$y -lt $n;$y++){for($x=0;$x -lt $n;$x++){$sum += $img.GetPixel($x,$y).R}}
  $mean=$sum/($n*$n); $scale=$target/[math]::Max($mean,1)
  $out=[System.Drawing.Bitmap]::new($n,$n,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y=0;$y -lt $n;$y++){for($x=0;$x -lt $n;$x++){$v=[int][math]::Round($img.GetPixel($x,$y).R*$scale);$v=[math]::Min(255,[math]::Max(0,$v));$out.SetPixel($x,$y,[System.Drawing.Color]::FromArgb(255,$v,$v,$v))}}
  return $out
}

$area = Sample-Area $crop 40
$u10 = Normalize-Mean (Posterize (Unsharp $area 1.0) 8 0.12 0.92) 142
$u18 = Normalize-Mean (Posterize (Unsharp $area 1.8) 8 0.12 0.92) 142
$u26 = Normalize-Mean (Posterize (Unsharp $area 2.6) 8 0.12 0.92) 142
$u18b = Normalize-Mean (Posterize (Unsharp $area 1.8) 5 0.12 0.92) 142

$variants = @(
  @{ Name = "area"; Img = $area },
  @{ Name = "unsharp1.0 p8"; Img = $u10 },
  @{ Name = "unsharp1.8 p8"; Img = $u18 },
  @{ Name = "unsharp2.6 p8"; Img = $u26 },
  @{ Name = "unsharp1.8 p5"; Img = $u18b }
)

$scale=16; $cell=40*$scale; $pad=16; $gap=10; $labelH=28
$w=$pad*2+$variants.Count*$cell+($variants.Count-1)*$gap
$h=$pad*2+$cell+$labelH
$bmp=[System.Drawing.Bitmap]::new($w,$h)
$g=[System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(255,22,32,43))
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode=[System.Drawing.Drawing2D.PixelOffsetMode]::Half
$font=[System.Drawing.Font]::new("Consolas",10,[System.Drawing.FontStyle]::Bold)
$brush=[System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255,235,235,225))
for ($i=0;$i -lt $variants.Count;$i++){
  $x=$pad+$i*($cell+$gap)
  $g.DrawImage($variants[$i].Img,[System.Drawing.Rectangle]::new($x,$pad,$cell,$cell))
  $g.DrawString($variants[$i].Name,$font,$brush,[single]$x,[single]($pad+$cell+4))
}
$dir=Split-Path -Parent $Out
if(-not(Test-Path $dir)){New-Item -ItemType Directory -Path $dir -Force | Out-Null}
$bmp.Save($Out,[System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose();$bmp.Dispose();$src.Dispose();$crop.Dispose()
Write-Output "OK -> $Out"
