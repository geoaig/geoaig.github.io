<#
.SYNOPSIS
  Verarbeitet EIN Foto für die Website (wird vom Editor aufgerufen, geht aber auch von Hand).

.BESCHREIBUNG
  Dreht das Bild richtig, verkleinert es, entfernt ALLE Metadaten (EXIF, GPS, Kamera) und
  legt es in assets\fotos\<Album>\ ab (große Ansicht + klein\ Vorschau). Danach prüft das
  Skript beide Dateien und bricht ab, falls noch EXIF- oder GPS-Einträge vorhanden sind.
  Aufnahmezeit, Kamera, Objektiv und Belichtung werden vorher ausgelesen und getrennt
  zurückgegeben (für die Info-Anzeige auf der Website).
  Andere Fotos und album.js bleiben unberührt. Ausgabe: eine Zeile JSON mit Dateiname,
  Breite, Höhe und Aufnahmedatum.

.BEISPIEL
  .\tools\Foto-Verarbeiten.ps1 -Datei "D:\Bilder\IMG_1234.jpg" -Album groenland/nuuk
#>
param(
  [Parameter(Mandatory = $true)][string]$Datei,
  [Parameter(Mandatory = $true)][ValidatePattern('^[a-z0-9-]+(/[a-z0-9-]+)?$')][string]$Album,
  [string]$Name = '',
  [int]$MaxKante = 2000,
  [int]$KleinKante = 640,
  [ValidateRange(50, 95)][int]$Qualitaet = 82,
  [switch]$Screenshot   # App-Screenshot: nach assets\apps statt zu den Fotos, mit schärferer Kompression
)

$ErrorActionPreference = 'Stop'
if ($Screenshot) { $MaxKante = 1600; $Qualitaet = 92 }
Add-Type -AssemblyName System.Drawing

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters 1
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$Qualitaet)
. (Join-Path $PSScriptRoot 'FotoLib.ps1')

$wurzel = Split-Path -Parent $PSScriptRoot
$ziel = if ($Screenshot) { Join-Path $wurzel 'assets\apps' } else { Join-Path $wurzel ("assets\fotos\" + ($Album -replace '/', '\')) }
$zielKlein = Join-Path $ziel 'klein'
New-Item -ItemType Directory -Force -Path $zielKlein | Out-Null

$quelle = Get-Item -LiteralPath $Datei
if ($quelle.Extension -notmatch '^\.(jpe?g|png|tiff?|bmp)$') {
  throw "Dateityp $($quelle.Extension) wird nicht unterstützt. Erlaubt: jpg, png, tif, bmp. HEIC bitte vorher als JPG exportieren."
}
if ($Name) { $basis = Get-DateiName $Name } else { $basis = Get-DateiName $quelle.BaseName }
if (-not $basis) { $basis = 'foto' }
# Vorhandene Datei nie überschreiben: bei Namensgleichheit -2, -3 ... anhängen
$name = "$basis.jpg"; $n = 2
while ((Test-Path -LiteralPath (Join-Path $ziel $name)) -or (Test-Path -LiteralPath (Join-Path $zielKlein $name))) { $name = "$basis-$n.jpg"; $n++ }

$bytes = [IO.File]::ReadAllBytes($quelle.FullName)
$ms = New-Object IO.MemoryStream (, $bytes)
try {
  $bild = [System.Drawing.Image]::FromStream($ms)
  try {
    $datum = Get-Aufnahmedatum $bild $quelle.FullName
    $info = Get-Aufnahmedaten $bild
    Set-Ausrichtung $bild
    $gross = Save-Verkleinert $bild $MaxKante (Join-Path $ziel $name)
    $null = Save-Verkleinert $bild $KleinKante (Join-Path $zielKlein $name)
  } finally { $bild.Dispose() }
} finally { $ms.Dispose() }

try {
  Test-OhneMetadaten (Join-Path $ziel $name)
  Test-OhneMetadaten (Join-Path $zielKlein $name)
} catch {
  Remove-Item -LiteralPath (Join-Path $ziel $name), (Join-Path $zielKlein $name) -Force -ErrorAction SilentlyContinue
  throw
}

[pscustomobject]@{ datei = $name; b = $gross[0]; h = $gross[1]; datum = $datum.ToString('s'); info = $info } | ConvertTo-Json -Compress
