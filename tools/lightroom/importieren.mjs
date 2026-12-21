// Nimmt Fotos aus Lightroom in die Website auf. Wird vom Zusatzmodul georgaigner.lrplugin aufgerufen.
//   node tools/lightroom/importieren.mjs liste <ausgabe>              schreibt die möglichen Ziele (Album/Thema)
//   node tools/lightroom/importieren.mjs import <auftrag> <ergebnis>  verarbeitet die exportierten Fotos
// Auftrag (UTF-8): Zeile 1 Ziel „album/thema“, Zeile 2 Copyright, Zeile 3 ersetzen (1/0),
// danach je Foto: Pfad <Tab> Originaldateiname <Tab> Bildtext
// Veröffentlicht wird hier nichts, das bleibt dem Editor überlassen.
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { bauen, laden, WURZEL } from '../bauen.mjs';
import { leseAlbum, schreibeAlbum, albumPfad, saubereInfo } from '../lib/album.mjs';

// Wie Get-DateiName in FotoLib.ps1
const slug = (s) => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/ø/g, 'oe').replace(/å/g, 'aa').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const ziele = () => laden().fotos.alben.filter((a) => !a.kommend)
  .flatMap((a) => (a.themen || []).map((t) => ({ wert: `${a.id}/${t.id}`, titel: `${a.titel} – ${t.name}` })));

function importiere(auftrag) {
  const [ziel, copyright, ersetzen, ...zeilen] = readFileSync(auftrag, 'utf8').split(/\r?\n/);
  if (!ziele().some((z) => z.wert === ziel)) throw new Error('Dieses Album oder Thema gibt es nicht mehr: ' + ziel);
  const ordner = albumPfad(WURZEL, ziel);
  const geschrieben = new Set(); // in diesem Durchgang angelegt: nie gleich wieder ersetzen (virtuelle Kopien)
  const meldungen = [];
  let neu = 0, ersetzt = 0, fehler = 0;

  for (const zeile of zeilen.filter(Boolean)) {
    const [pfad, original, text = ''] = zeile.split('\t');
    try {
      const name = slug(basename(original, extname(original))) || 'foto';
      const aus = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(WURZEL, 'tools', 'Foto-Verarbeiten.ps1'),
        '-Datei', pfad, '-Album', ziel, '-Name', name], { encoding: 'utf8', timeout: 120000, windowsHide: true });
      const r = JSON.parse(aus.trim().split(/\r?\n/).pop());
      const info = saubereInfo(r.info);
      const liste = leseAlbum(WURZEL, ziel);
      // Dieselbe Aufnahme noch einmal (gleicher Name, gleiche Aufnahmezeit): Bild austauschen, Platz und Texte behalten
      const alt = ersetzen === '1' && info?.zeit && liste.find((f) => f.datei === `${name}.jpg` && !geschrieben.has(f.datei) && f.info?.zeit === info.zeit);
      if (alt) {
        for (const unter of ['', 'klein']) renameSync(join(ordner, unter, r.datei), join(ordner, unter, alt.datei));
        Object.assign(alt, { b: r.b, h: r.h, info, text: text.slice(0, 300) || alt.text, c: copyright.slice(0, 200) || alt.c });
        geschrieben.add(alt.datei);
        ersetzt++;
      } else {
        liste.push({ datei: r.datei, text: text.slice(0, 300), c: copyright.slice(0, 200), info, b: r.b, h: r.h });
        geschrieben.add(r.datei);
        neu++;
      }
      schreibeAlbum(WURZEL, ziel, liste);
    } catch (e) {
      fehler++;
      meldungen.push(`${original}: ${String(e.stderr || e.message).trim().split(/\r?\n/)[0]}`);
    }
  }

  const { pruefung } = bauen();
  const summe = [`${neu} neu`, ersetzt ? `${ersetzt} ersetzt` : '', fehler ? `${fehler} fehlgeschlagen` : ''].filter(Boolean).join(', ');
  return { fehler, text: [`Fertig: ${summe}.`, ...meldungen, ...pruefung.fehler.map((f) => 'Achtung: ' + f), '', 'Online geht es erst, wenn du im Editor auf „Veröffentlichen“ klickst.'].join('\n') };
}

const [befehl, a, b] = process.argv.slice(2);
if (befehl === 'liste') {
  writeFileSync(a, ziele().map((z) => `${z.wert}\t${z.titel}`).join('\n'), 'utf8');
} else if (befehl === 'import') {
  try {
    const erg = importiere(a);
    writeFileSync(b, erg.text, 'utf8');
    process.exitCode = erg.fehler ? 1 : 0;
  } catch (e) {
    writeFileSync(b, 'Der Import ist fehlgeschlagen: ' + e.message, 'utf8');
    process.exitCode = 1;
  }
} else {
  console.error('Aufruf: importieren.mjs liste <ausgabe> | import <auftrag> <ergebnis>');
  process.exitCode = 1;
}
