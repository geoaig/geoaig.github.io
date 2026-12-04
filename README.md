# georgaigner.net

Persönliche Website von Georg Aigner. Statisches HTML, CSS und JavaScript, gehostet auf GitHub Pages.
Keine Cookies, kein Tracking, keine externen Dienste. Die Schrift wird lokal ausgeliefert.

## Aufbau

```
index.html              Start / Über mich
fotos/                  Fotos (Alben)
musik/                  Musik & Chor
it/                     IT-Projekte
kontakt/                Kontakt
offenlegung/            Offenlegung nach § 25 MedienG
datenschutz/            Datenschutzerklärung
404.html                Fehlerseite
assets/css/site.css     Layout auf Basis der GeoaiG-Tokens
assets/js/site.js       Menü, E-Mail-Schutz, Galerie
assets/marke/           Logo, Schrift (Nunito, OFL) und Tokens aus dem GeoaiG-Branding
assets/icons/           App-Icons der IT-Projekte
assets/fotos/<album>/   vorbereitete Fotos und album.js
tools/                  Foto-Skript und lokale Vorschau
CNAME                   eigene Domain für GitHub Pages
```

Kopf und Fußzeile stehen in jeder Seite. Bei Änderungen an der Navigation alle Seiten anpassen.

## Lokale Vorschau

```powershell
node tools/vorschau.mjs
```

Dann http://localhost:8080 öffnen.

## Fotos hinzufügen

Originale bleiben außerhalb des Repositorys (oder im ausgeschlossenen Ordner `fotos-original/`).

Aufbau: `/fotos/` ist die Übersicht (eine Karte je Reiseziel), jedes Reiseziel hat eine eigene
Seite wie `/fotos/groenland/` mit Abschnitten je Thema. Die Fotos liegen in
`assets/fotos/<reiseziel>/<thema>/`.

```powershell
.\tools\Fotos-Vorbereiten.ps1 -Quelle "D:\Bilder\Auswahl\Nuuk" -Album groenland/nuuk -Text "Nuuk"
```

Das Skript dreht die Bilder richtig, verkleinert sie (2000 px groß, 640 px Vorschau), entfernt alle
Metadaten inklusive GPS, prüft das Ergebnis und schreibt `album.js`. Das Album wird dabei komplett
neu erzeugt, es enthält danach genau die Fotos aus dem Quellordner.
Bildunterschrift: `-Text`, sonst der Dateiname (`Eisberg_bei_Ilulissat.jpg` → „Eisberg bei Ilulissat“);
Kamera-Dateinamen wie `GGA04148.jpg` bleiben ohne Text. Änderbar in `album.js`.
HEIC-Dateien vorher als JPG exportieren.

Neues Thema: in der Seite des Reiseziels einen `<section class="thema">` mit
`data-album="<reiseziel>/<thema>"` und `<script src="/assets/fotos/<reiseziel>/<thema>/album.js">`
ergänzen (Vorlage: `fotos/groenland/index.html`), plus einen Eintrag in der Themen-Leiste.

Neues Reiseziel (z. B. Graz, Caorle): `fotos/groenland/` als Vorlage kopieren und in
`fotos/index.html` die Karte von „Folgt“ auf einen Link mit Titelbild umstellen.

## Vor dem Veröffentlichen

- Alle Platzhalter (`class="todo"`, gestrichelt umrandet) ersetzen.
- Den Entwurfs-Hinweis (`entwurf-hinweis`) aus allen Seiten entfernen.
- Keine privaten Daten, Passwörter oder Infos zum Heimnetz einchecken.
