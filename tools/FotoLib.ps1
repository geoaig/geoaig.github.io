# Gemeinsame Funktionen der Foto-Werkzeuge (wird per Punkt-Aufruf geladen, nicht direkt starten).
# Wer dieses Skript lädt, setzt vorher $jpegCodec und $encParams (JPEG-Encoder mit Qualität).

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
