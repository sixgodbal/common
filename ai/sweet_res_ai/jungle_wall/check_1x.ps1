param(
  [string]$In  = ".\out\jungle_wall_set_v1.png",
  [string]$Out = ".\out\_check_1x_v1.png",
  [int]$Div = 8
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Image]::FromFile((Resolve-Path $In).Path)
$w = [int]($src.Width / $Div)
$h = [int]($src.Height / $Div)
$bmp = [System.Drawing.Bitmap]::new($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.DrawImage($src, 0, 0, $w, $h)
$bmp.Save((Join-Path (Resolve-Path ".").Path $Out.TrimStart(".\")), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose(); $src.Dispose()
Write-Output "OK $w x $h -> $Out"
