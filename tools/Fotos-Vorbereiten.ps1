<#
.SYNOPSIS
  Bereitet Fotos für die Website vor: dreht sie richtig, verkleinert sie,
  entfernt ALLE Metadaten (EXIF, GPS, Kamera, Seriennummer) und schreibt das Album.

.BESCHREIBUNG
  Die Bilder werden neu gezeichnet und als JPEG gespeichert. Dabei werden keine
  Metadaten übernommen. Danach prüft das Skript jede erzeugte Datei: Ist noch ein
  EXIF- oder GPS-Eintrag vorhanden, bricht es mit einem Fehler ab.

  Ergebnis in assets\fotos\<Album>\:
    <name>.jpg        große Ansicht (längste Kante -MaxKante)
    klein\<name>.jpg  Vorschaubild  (längste Kante -KleinKante)
    album.js          Liste für die Galerie, Reihenfolge nach Aufnahmedatum

  Bildunterschrift:
    - mit -Text: dieser Text für alle Fotos (z. B. "Nuuk")
    - sonst der Dateiname ohne Endung, "_" wird zu Leerzeichen
      ("Eisberg_bei_Ilulissat.jpg" -> "Eisberg bei Ilulissat")
    - Kamera-Dateinamen (GGA…, PXL…, IMG…, DSC…, LRM…) ergeben keine Bildunterschrift

  Das Album wird jedes Mal komplett neu erzeugt: Fotos, die nicht mehr im
  Quellordner liegen, verschwinden auch von der Website.

  Die Originale bleiben unverändert. Lege sie NICHT ins Website-Repository
  (der Ordner fotos-original\ ist in .gitignore ausgeschlossen).

.BEISPIEL
  .\tools\Fotos-Vorbereiten.ps1 -Quelle "D:\Bilder\Grönland-Auswahl\Nuuk" -Album groenland/nuuk -Text "Nuuk"
#>
param(
  [Parameter(Mandatory = $true)][string]$Quelle,
  [Parameter(Mandatory = $true)][ValidatePattern('^[a-z0-9-]+(/[a-z0-9-]+)?$')][string]$Album,
  [string]$Text = '',
  [int]$MaxKante = 2000,
  [int]$KleinKante = 640,
  [ValidateRange(50, 95)][int]$Qualitaet = 82
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$wurzel = Split-Path -Parent $PSScriptRoot
$ziel = Join-Path $wurzel ("assets\fotos\" + ($Album -replace '/', '\'))
$zielKlein = Join-Path $ziel 'klein'
New-Item -ItemType Directory -Force -Path $zielKlein | Out-Null
# Alte Fotos dieses Albums entfernen, damit es genau dem Quellordner entspricht
Get-ChildItem -LiteralPath $ziel, $zielKlein -File -Filter *.jpg | Remove-Item -Force

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$encParams = New-Object System.Drawing.Imaging.EncoderParameters 1
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$Qualitaet)

function Get-DateiName([string]$name) {
  $s = $name.ToLowerInvariant()
  $s = $s -replace 'ä', 'ae' -replace 'ö', 'oe' -replace 'ü', 'ue' -replace 'ß', 'ss' -replace 'ø', 'oe' -replace 'å', 'aa' -replace 'æ', 'ae'
  $s = $s -replace '[^a-z0-9]+', '-'
  return $s.Trim('-')
}

function Get-Aufnahmedatum($bild, [string]$pfad) {
  if ($bild.PropertyIdList -contains 0x9003) {
    $txt = [System.Text.Encoding]::ASCII.GetString($bild.GetPropertyItem(0x9003).Value).Trim([char]0)
    $d = [datetime]::MinValue
    if ([datetime]::TryParseExact($txt, 'yyyy:MM:dd HH:mm:ss', $null, 'None', [ref]$d)) { return $d }
  }
  return (Get-Item -LiteralPath $pfad).LastWriteTime
}

function Set-Ausrichtung($bild) {
  if (-not ($bild.PropertyIdList -contains 0x0112)) { return }
  $o = [BitConverter]::ToUInt16($bild.GetPropertyItem(0x0112).Value, 0)
  $dreh = switch ($o) {
    2 { 'RotateNoneFlipX' } 3 { 'Rotate180FlipNone' } 4 { 'Rotate180FlipX' }
    5 { 'Rotate90FlipX' }   6 { 'Rotate90FlipNone' }  7 { 'Rotate270FlipX' }
    8 { 'Rotate270FlipNone' } default { $null }
  }
  if ($dreh) { $bild.RotateFlip([System.Drawing.RotateFlipType]::$dreh) }
}

function Save-Verkleinert($bild, [int]$kante, [string]$datei) {
  $f = [Math]::Min(1.0, $kante / [double][Math]::Max($bild.Width, $bild.Height))
  $b = [int][Math]::Round($bild.Width * $f); $h = [int][Math]::Round($bild.Height * $f)
  # Neues, leeres Bitmap: enthält keinerlei Metadaten des Originals
  $neu = New-Object System.Drawing.Bitmap $b, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  try {
    $g = [System.Drawing.Graphics]::FromImage($neu)
    try {
      $g.InterpolationMode = 'HighQualityBicubic'
      $g.PixelOffsetMode = 'HighQuality'
      $g.SmoothingMode = 'HighQuality'
      $g.Clear([System.Drawing.Color]::White)
      $g.DrawImage($bild, 0, 0, $b, $h)
    } finally { $g.Dispose() }
    $neu.Save($datei, $jpegCodec, $encParams)
  } finally { $neu.Dispose() }
  return @($b, $h)
}

function Test-OhneMetadaten([string]$datei) {
  $bytes = [IO.File]::ReadAllBytes($datei)
  $ms = New-Object IO.MemoryStream (, $bytes)
  try {
    $bild = [System.Drawing.Image]::FromStream($ms)
    try {
      $gps = $bild.PropertyIdList | Where-Object { $_ -le 0x001F -or $_ -eq 0x8825 }
      $exif = $bild.PropertyIdList | Where-Object { $_ -in 0x010F, 0x0110, 0x9003, 0xA431, 0x8769 }
      if ($gps) { throw "GPS-Daten in $datei gefunden. Abbruch." }
      if ($exif) { throw "EXIF-Daten (Kamera/Datum) in $datei gefunden. Abbruch." }
    } finally { $bild.Dispose() }
  } finally { $ms.Dispose() }
}

$dateien = Get-ChildItem -LiteralPath $Quelle -File | Where-Object { $_.Extension -match '^\.(jpe?g|png|tiff?|bmp)$' }
if (-not $dateien) { throw "Keine Bilder (jpg, png, tif, bmp) in $Quelle gefunden. HEIC bitte vorher als JPG exportieren." }

$liste = @()
foreach ($d in $dateien) {
  $bytes = [IO.File]::ReadAllBytes($d.FullName)
  $ms = New-Object IO.MemoryStream (, $bytes)
  try {
    $bild = [System.Drawing.Image]::FromStream($ms)
    try {
      $datum = Get-Aufnahmedatum $bild $d.FullName
      Set-Ausrichtung $bild
      $name = (Get-DateiName $d.BaseName) + '.jpg'
      $gross = Save-Verkleinert $bild $MaxKante (Join-Path $ziel $name)
      $null = Save-Verkleinert $bild $KleinKante (Join-Path $zielKlein $name)
    } finally { $bild.Dispose() }
  } finally { $ms.Dispose() }

  Test-OhneMetadaten (Join-Path $ziel $name)
  Test-OhneMetadaten (Join-Path $zielKlein $name)

  if ($Text) { $text = $Text }
  elseif ($d.BaseName -match '^(GGA|PXL|IMG|DSC|LRM|MVIMG|P\d|\d)') { $text = '' }
  else { $text = ($d.BaseName -replace '_', ' ').Trim() }
  $liste += [pscustomobject]@{ datei = $name; text = $text; b = $gross[0]; h = $gross[1]; datum = $datum }
  Write-Host ("OK  {0,-40} {1}x{2}  ohne Metadaten" -f $name, $gross[0], $gross[1])
}

$liste = $liste | Sort-Object datum
$eintraege = $liste | ForEach-Object {
  $t = $_.text -replace '\\', '\\' -replace "'", "\'"
  "    { datei: '$($_.datei)', text: '$t', b: $($_.b), h: $($_.h) }"
}
$js = @"
/* Erzeugt von tools/Fotos-Vorbereiten.ps1 am $(Get-Date -Format 'yyyy-MM-dd HH:mm'). Bildtexte darfst du hier direkt anpassen. */
window.GALERIE = window.GALERIE || {};
window.GALERIE['$Album'] = {
  fotos: [
$($eintraege -join ",`n")
  ]
};
"@
[IO.File]::WriteAllText((Join-Path $ziel 'album.js'), $js, (New-Object System.Text.UTF8Encoding $false))

$groesse = (Get-ChildItem -LiteralPath $ziel -Recurse -File | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("`n{0} Fotos fertig in {1} ({2:N1} MB). Metadaten geprüft: keine EXIF- oder GPS-Daten." -f $liste.Count, $ziel, $groesse)
