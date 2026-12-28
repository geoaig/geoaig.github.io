# georgaigner.net

Persönliche Website von Georg Aigner. Statisches HTML, CSS und JavaScript, gehostet auf GitHub Pages.
Keine Cookies, keine Werbung. Die Schrift wird lokal ausgeliefert. Einziger externer Dienst ist auf Wunsch der Besucherzähler [GoatCounter](https://www.goatcounter.com): Im Editor unter „Allgemein“ den Namen eintragen, mit dem du dort angemeldet bist (aus `NAME.goatcounter.com`). Bleibt das Feld leer, wird nichts eingebunden. Mit Namen kommt auch der passende Abschnitt in die Datenschutzerklärung.

Zu jedem IT-Projekt kann man im Editor einen Screenshot hochladen. Er wird verkleinert, ohne Metadaten in `assets/apps/` gespeichert und ist wie alles im Repository öffentlich.

Unter „Zugriffe“ zeigt der Editor die Zahlen an. Dafür braucht er einmalig einen API-Schlüssel aus dem GoatCounter-Konto (nur Leserecht für die Statistik). Er wird in `.georgaigner/goatcounter.token` im Benutzerordner gespeichert, nicht im Projekt.

## Inhalte ändern: der Editor

Doppelklick auf **`Editor starten.cmd`** (Node.js ab Version 18 muss installiert sein, getestet mit Version 26). Es öffnet sich
http://127.0.0.1:8090 im Browser, nur von diesem Rechner aus erreichbar.

- **Seiten** (Start, Fotos & Alben, Musik & Chor, IT, Kontakt, Rechtliches): Texte, Kacheln, Termine, Projekte
  als Formular bearbeiten. Mit „Speichern“ werden die Seiten neu erzeugt und rechts in der Vorschau gezeigt.
- **Fotos verwalten**: Fotos per Drag & Drop hochladen (werden automatisch gedreht, verkleinert und von allen
  Metadaten wie GPS befreit), Bildtexte ändern, Reihenfolge festlegen, löschen, Albumtitelbild wählen.
  Fotos in ein anderes Thema verschiebst du durch Ziehen oder mit der rechten Maustaste (mehrere vorher anklicken).
  Aufnahmezeit, Kamera, Objektiv, Brennweite, ISO, Blende, Verschlusszeit und Blitz werden beim Hochladen getrennt gemerkt und
  auf der Website unter „i“ angezeigt. Für ältere Fotos: „Aufnahmedaten nachtragen“ mit den Originalen.
  Neue Alben und Themen legst du unter „Fotos & Alben“ an. Alben, die noch auf „folgt“ stehen, schaltest du
  in „Fotos verwalten“ mit einem Klick frei. Für Fotos, die nicht von dir sind, gibt es ein Feld „Copyright“:
  Der Text erscheint klein unten rechts auf dem Foto (Vorschau und Großansicht).
- **Veröffentlichen**: zeigt, was sich geändert hat, prüft auf Privates (E-Mail-Adressen im Klartext, IP-Adressen
  aus dem Heimnetz, auch in Bildtexten und Copyright-Angaben) und lädt nach deiner Bestätigung zu GitHub hoch. Ein bis zwei Minuten später ist es online.

### Direkt aus Lightroom Classic

Einmalig: *Datei → Zusatzmodul-Manager → Hinzufügen* und den Ordner `tools/lightroom/georgaigner.lrplugin` wählen.
Danach Fotos markieren, *Datei → Exportieren*, oben bei „Exportieren auf“ **georgaigner.net** wählen, Album und Thema
einstellen und exportieren. Standardmäßig gibt es keinen Bildtext; wahlweise kommt er aus Titel oder Bildunterschrift. Wird eine Aufnahme noch einmal
exportiert (z. B. nach neuer Bearbeitung), ersetzt sie die alte Fassung. Veröffentlicht wird weiterhin im Editor.

Termine auf der Musik-Seite verschwinden von selbst am Tag nach dem letzten Datum.
Auszeichnung in Texten: `[Linktext](https://adresse)` und `**fett**`.

## Aufbau

```
inhalt/*.json           alle Texte (hier steht die Wahrheit, die HTML-Seiten werden daraus erzeugt)
index.html, fotos/, musik/, it/, kontakt/, offenlegung/, datenschutz/, 404.html
                        ERZEUGTE Seiten, nicht von Hand ändern (Hinweis steht im Quelltext)
assets/css/site.css     Layout auf Basis der GeoaiG-Tokens
assets/js/site.js       Menü, E-Mail-Schutz, Termine, Galerie
assets/marke/           Logo, Schrift (Nunito, OFL) und Tokens aus dem GeoaiG-Branding
assets/icons/           App-Icons der IT-Projekte
assets/fotos/<album>/<thema>/   vorbereitete Fotos und album.js (Fotoliste)
tools/bauen.mjs         erzeugt die Seiten aus inhalt/   (node tools/bauen.mjs)
tools/editor/           der Editor (Server + Oberfläche, ohne Abhängigkeiten)
tools/Foto-Verarbeiten.ps1   ein Foto vorbereiten (vom Editor benutzt)
tools/Fotos-Vorbereiten.ps1  ganzen Ordner als Album vorbereiten (von Hand)
tools/vorschau.mjs      nur die Vorschau ohne Editor
CNAME                   eigene Domain für GitHub Pages
```

Navigation, Kopf und Fußzeile stehen in `tools/bauen.mjs`. Änderungen daran: Datei anpassen und
`node tools/bauen.mjs` ausführen, dann sind alle Seiten aktuell.

## Fotos von Hand

Wenn du ohne Editor arbeiten willst: Originale bleiben außerhalb des Repositorys (oder im ausgeschlossenen
Ordner `fotos-original/`).

```powershell
.\tools\Fotos-Vorbereiten.ps1 -Quelle "D:\Bilder\Auswahl\Nuuk" -Album groenland/nuuk -Text "Nuuk"
```

Das Skript dreht die Bilder, verkleinert sie (2000 px groß, 640 px Vorschau), entfernt alle Metadaten
inklusive GPS, prüft das Ergebnis und schreibt `album.js`. Das Album wird dabei komplett neu erzeugt.
HEIC-Dateien vorher als JPG exportieren. Das Thema muss vorher im Editor unter „Fotos & Alben“ angelegt sein.

## Regeln für das öffentliche Repository

- Alles unter `assets/fotos/` ist öffentlich, auch die Fotos ausgeblendeter oder entfernter Alben.
- Keine privaten Daten, Passwörter, Zugangsdaten oder Infos zum Heimnetz einchecken. Private Notizen gehören
  in den ausgeschlossenen Ordner `_privat/`.
- E-Mail-Adressen nie im Klartext in Texte schreiben (der Editor weist darauf hin), sondern im Kontaktformular
  „Name vor dem @“ und „Domain“ getrennt eintragen.
- Fotos nur über den Editor oder die Foto-Skripte einfügen, damit GPS- und andere Metadaten entfernt werden.
