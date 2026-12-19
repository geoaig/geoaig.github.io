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

function Get-ExifText($bild, [int]$id) {
  if (-not ($bild.PropertyIdList -contains $id)) { return '' }
  return ([System.Text.Encoding]::ASCII.GetString($bild.GetPropertyItem($id).Value) -split "`0")[0].Trim()
}

function Get-ExifBruch($bild, [int]$id) {
  if (-not ($bild.PropertyIdList -contains $id)) { return $null }
  $v = $bild.GetPropertyItem($id).Value
  $n = [BitConverter]::ToUInt32($v, 4)
  if ($n -eq 0) { return $null }
  return [BitConverter]::ToUInt32($v, 0) / [double]$n
}

# Aufnahmedaten für die Info-Anzeige auf der Website. Nur diese Felder werden gelesen,
# GPS, Seriennummern und Namen nie. Die Bilddateien selbst bleiben ohne Metadaten.
function Get-Aufnahmedaten($bild) {
  $de = [Globalization.CultureInfo]::GetCultureInfo('de-AT')
  $info = [ordered]@{}
  $d = [datetime]::MinValue
  if ([datetime]::TryParseExact((Get-ExifText $bild 0x9003), 'yyyy:MM:dd HH:mm:ss', $null, 'None', [ref]$d)) { $info.zeit = $d.ToString('s') }
  $hersteller = Get-ExifText $bild 0x010F
  $modell = Get-ExifText $bild 0x0110
  if ($modell) {
    if ($hersteller -and -not $modell.StartsWith(($hersteller -split ' ')[0], [StringComparison]::OrdinalIgnoreCase)) { $modell = "$hersteller $modell" }
    $info.kamera = $modell
  }
  $objektiv = Get-ExifText $bild 0xA434
  if ($objektiv) { $info.objektiv = $objektiv }
  # Brennweite; weicht der Kleinbildwert ab (Handy, APS-C), steht er dabei
  $echt = Get-ExifBruch $bild 0x920A
  $kb = if ($bild.PropertyIdList -contains 0xA405) { [int][BitConverter]::ToUInt16($bild.GetPropertyItem(0xA405).Value, 0) } else { 0 }
  if ($echt) {
    $info.brennweite = $echt.ToString('0.#', $de) + ' mm'
    if ($kb -and [Math]::Abs($kb - $echt) -gt 1) { $info.brennweite += " (Kleinbild: $kb mm)" }
  } elseif ($kb) { $info.brennweite = "$kb mm (Kleinbild)" }
  if ($bild.PropertyIdList -contains 0x8827) { $info.iso = [int][BitConverter]::ToUInt16($bild.GetPropertyItem(0x8827).Value, 0) }
  $blende = Get-ExifBruch $bild 0x829D
  if ($blende) { $info.blende = 'f/' + $blende.ToString('0.#', [Globalization.CultureInfo]::InvariantCulture) }
  $zeit = Get-ExifBruch $bild 0x829A
  if ($zeit) {
    if ($zeit -lt 0.3) { $info.verschluss = '1/' + [Math]::Round(1 / $zeit) + ' s' }
    else { $info.verschluss = $zeit.ToString('0.#', $de) + ' s' }
  }
  if ($bild.PropertyIdList -contains 0x9209) { $info.blitz = [bool]([BitConverter]::ToUInt16($bild.GetPropertyItem(0x9209).Value, 0) -band 1) }
  return $info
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
