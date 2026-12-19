<#
.SYNOPSIS
  Liest aus EINEM Originalfoto die Aufnahmedaten (für schon hochgeladene Fotos). Verändert nichts.
  Ausgabe: eine Zeile JSON mit dem Dateinamen, den das Foto auf der Website hat, und den Daten.
#>
param(
  [Parameter(Mandatory = $true)][string]$Datei,
  [string]$Name = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
. (Join-Path $PSScriptRoot 'FotoLib.ps1')

$quelle = Get-Item -LiteralPath $Datei
if ($Name) { $basis = Get-DateiName $Name } else { $basis = Get-DateiName $quelle.BaseName }
$ms = New-Object IO.MemoryStream (, [IO.File]::ReadAllBytes($quelle.FullName))
try {
  $bild = [System.Drawing.Image]::FromStream($ms)
  try { $info = Get-Aufnahmedaten $bild } finally { $bild.Dispose() }
} finally { $ms.Dispose() }

[pscustomobject]@{ name = "$basis.jpg"; info = $info } | ConvertTo-Json -Compress
