// Editor für georgaigner.net: läuft nur auf diesem Rechner, ohne Abhängigkeiten.
//   node tools/editor/server.mjs      (oder Doppelklick auf „Editor starten.cmd“)
//   Editor:   http://127.0.0.1:8090
//   Vorschau: http://127.0.0.1:8080   (die gebaute Website, wie sie online aussehen wird)
import { createServer } from 'node:http';
import { readFile, stat, writeFile, rm, mkdir, rename } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, extname, normalize, sep } from 'node:path';
import { execFile, exec } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { bauen, laden, pruefen, pruefeStruktur, WURZEL, DATEIEN, SYMBOLE, ID } from '../bauen.mjs';
import { leseAlbum, schreibeAlbum, albumPfad, saubereInfo, DATEI_NAME } from '../lib/album.mjs';
import { SEITEN } from './schema.mjs';
import { zugriffe, schluesselSpeichern, schluesselLoeschen } from './zugriffe.mjs';

const EDITOR_PORT = Number(process.env.EDITOR_PORT) || 8090;
const VORSCHAU_PORT = Number(process.env.VORSCHAU_PORT) || 8080;
const TOKEN = randomBytes(24).toString('hex');
const HIER = join(WURZEL, 'tools', 'editor');
const TYPEN = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ttf': 'font/ttf', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.ics': 'text/calendar; charset=utf-8' };
const MAX_UPLOAD = 60 * 1024 * 1024;

class Fehler extends Error { constructor(msg, status = 400, extra = {}) { super(msg); this.status = status; this.extra = extra; } }

// ---------------------------------------------------------------- Hilfen
const json = (res, status, obj) => { res.writeHead(status, { 'Content-Type': TYPEN['.json'], 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
let sperre = Promise.resolve();
const nacheinander = (fn) => { const lauf = sperre.then(fn, fn); sperre = lauf.catch(() => {}); return lauf; };

function lesen(req, limit = 2 * 1024 * 1024) {
  return new Promise((ok, nein) => {
    const teile = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { nein(new Fehler('Datei zu groß.', 413)); req.destroy(); } else teile.push(c); });
    req.on('end', () => ok(Buffer.concat(teile)));
    req.on('error', nein);
  });
}

const lauf = (cmd, args, opt = {}) => new Promise((ok, nein) => {
  execFile(cmd, args, { cwd: WURZEL, windowsHide: true, maxBuffer: 20 * 1024 * 1024, timeout: opt.timeout || 60000, env: { ...process.env, ...(opt.env || {}) } }, (err, stdout, stderr) => {
    if (err) { const e = new Error((stderr || stdout || err.message).trim()); e.stdout = stdout; e.stderr = stderr; nein(e); } else ok({ stdout, stderr });
  });
});
const git = (...args) => lauf('git', args, { timeout: 120000 });

async function statisch(res, wurzel, pfad, { verbergen = [] } = {}) {
  let rel;
  try { rel = decodeURIComponent(pfad); } catch { res.writeHead(400); return res.end(); }
  if (rel.includes('\0') || rel.split(/[\\/]/).some((t) => t.startsWith('.') && t !== '' ) || verbergen.some((v) => rel === '/' + v || rel.startsWith('/' + v + '/'))) { res.writeHead(403); return res.end(); }
  let datei = join(wurzel, normalize(rel));
  if (datei !== wurzel && !datei.startsWith(wurzel + sep)) { res.writeHead(403); return res.end(); }
  try {
    if ((await stat(datei)).isDirectory()) datei = join(datei, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPEN[extname(datei).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(datei));
  } catch {
    return false;
  }
}

const aktenzeichen = (s) => String(s || '').replace(/[^\w.\- äöüÄÖÜß]/g, '_').slice(0, 80);

// ---------------------------------------------------------------- Inhalte
async function inhaltSpeichern(name, neu) {
  if (!DATEIEN.includes(name)) throw new Fehler('Unbekannte Seite.', 404);
  if (!neu || typeof neu !== 'object' || Array.isArray(neu)) throw new Fehler('Ungültige Daten.');
  const datei = join(WURZEL, 'inhalt', name + '.json');
  const vorher = await readFile(datei, 'utf8');
  await writeFile(datei, JSON.stringify(neu, null, 2) + '\n', 'utf8');
  try {
    const erg = bauen();
    if (name === 'start') await bannerAufraeumen(neu);
    if (name === 'it') await screenshotsAufraeumen();
    return erg;
  } catch (e) {
    await writeFile(datei, vorher, 'utf8');
    try { bauen(); } catch { /* alter Stand baut wie zuvor */ }
    throw new Fehler(e.message, 400);
  }
}

// Alte, nicht mehr verwendete Titelbilder der Startseite löschen
async function bannerAufraeumen(start) {
  const b = start.buehne?.bild; if (!b) return;
  const behalten = new Set([b.src, b.klein].map((p) => String(p || '').split('/').pop()));
  for (const unter of ['', 'klein']) {
    const ordner = join(WURZEL, 'assets', 'fotos', 'start', unter);
    if (!existsSync(ordner)) continue;
    for (const d of readdirSync(ordner, { withFileTypes: true })) if (d.isFile() && d.name.endsWith('.jpg') && !behalten.has(d.name)) await rm(join(ordner, d.name), { force: true });
  }
}

// ---------------------------------------------------------------- Fotos
function fotoUebersicht() {
  const inhalt = laden();
  return inhalt.fotos.alben.filter((a) => !a.kommend).map((a) => ({
    id: a.id, titel: a.titel, titelbild: a.titelbild || '',
    themen: (a.themen || []).map((t) => ({ id: t.id, name: t.name, fotos: leseAlbum(WURZEL, `${a.id}/${t.id}`) })),
  }));
}
function pruefeAlbumThema(album, thema) {
  if (!ID.test(album || '') || !ID.test(thema || '')) throw new Fehler('Ungültiges Album oder Thema.');
  const a = laden().fotos.alben.find((x) => x.id === album && !x.kommend);
  if (!a || !(a.themen || []).some((t) => t.id === thema)) throw new Fehler('Dieses Thema gibt es nicht. Erst unter „Fotos & Alben“ anlegen und speichern.', 404);
  return `${album}/${thema}`;
}

async function fotosSpeichern(album, thema, body) {
  const name = pruefeAlbumThema(album, thema);
  if (!Array.isArray(body?.fotos)) throw new Fehler('Ungültige Daten.');
  const alt = leseAlbum(WURZEL, name);
  const vorhanden = new Map(alt.map((f) => [f.datei, f]));
  const neu = [];
  for (const f of body.fotos) {
    const o = vorhanden.get(f?.datei);
    if (!o) throw new Fehler('Unbekanntes Foto: ' + f?.datei);
    neu.push({ ...o, text: String(f.text ?? '').slice(0, 300), c: String(f.c ?? o.c ?? '').slice(0, 200) });
  }
  // Gelöscht wird nur, was ausdrücklich zum Löschen markiert ist. Fotos, die die Editor-Seite noch nicht
  // kennt (z. B. inzwischen aus Lightroom importiert), bleiben erhalten und kommen ans Ende.
  const weg = new Set(Array.isArray(body.geloescht) ? body.geloescht : []);
  const gemeldet = new Set(neu.map((f) => f.datei));
  neu.push(...alt.filter((f) => !gemeldet.has(f.datei) && !weg.has(f.datei)));
  const bleiben = new Set(neu.map((f) => f.datei));
  const ordner = albumPfad(WURZEL, name);
  for (const f of alt) if (!bleiben.has(f.datei)) for (const unter of ['', 'klein']) await rm(join(ordner, unter, f.datei), { force: true });
  schreibeAlbum(WURZEL, name, neu);
  // Titelbild des Albums entfernt? Dann Verweis löschen
  const inhalt = laden(); const a = inhalt.fotos.alben.find((x) => x.id === album);
  if (a?.titelbild) {
    const [t, , datei] = a.titelbild.split('/');
    if (t === thema && !bleiben.has(datei)) { delete a.titelbild; await writeFile(join(WURZEL, 'inhalt', 'fotos.json'), JSON.stringify(inhalt.fotos, null, 2) + '\n', 'utf8'); }
  }
  bauen();
  return { fotos: leseAlbum(WURZEL, name) };
}

// Hochgeladene Datei kurz zwischenspeichern, ein Foto-Skript darauf anwenden, danach löschen
async function mitUpload(req, url, skript, argumente) {
  const roh = await lesen(req, MAX_UPLOAD);
  if (!roh.length) throw new Fehler('Leere Datei.');
  const dateiname = String(url.searchParams.get('dateiname') || 'foto.jpg');
  const endung = extname(dateiname).toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.bmp'].includes(endung)) throw new Fehler(`Dateityp ${endung || '(ohne)'} wird nicht unterstützt. Erlaubt: jpg, png, tif, bmp. HEIC bitte vorher als JPG exportieren.`);
  const tmp = join(tmpdir(), `georgaigner-upload-${randomBytes(6).toString('hex')}${endung}`);
  await writeFile(tmp, roh);
  try {
    const basis = dateiname.slice(0, dateiname.length - endung.length);
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(WURZEL, 'tools', skript), '-Datei', tmp, ...argumente(basis)];
    const { stdout } = await lauf('powershell.exe', args, { timeout: 120000 });
    const zeile = stdout.trim().split(/\r?\n/).pop();
    return JSON.parse(zeile);
  } catch (e) {
    const grund = /FromStream|Parameter ist ung|Parameter is not valid|out of memory/i.test(e.message) ? 'Die Datei ist kein gültiges Bild (oder beschädigt).' : String(e.message).split(/\r?\n/)[0];
    throw new Fehler('Das Foto konnte nicht verarbeitet werden: ' + grund, 400);
  } finally { await rm(tmp, { force: true }); }
}

const fotoVerarbeiten = (req, url, { album, banner }) => mitUpload(req, url, 'Foto-Verarbeiten.ps1',
  (basis) => ['-Album', album, '-Name', banner ? 'titelbild-' + randomBytes(3).toString('hex') : basis, ...(banner ? ['-KleinKante', '1200'] : [])]);

// Fotos in ein anderes Thema (auch eines anderen Albums) verschieben
async function fotosVerschieben(body) {
  const von = pruefeAlbumThema(body?.von?.album, body?.von?.thema);
  const nach = pruefeAlbumThema(body?.nach?.album, body?.nach?.thema);
  if (von === nach) throw new Fehler('Die Fotos sind schon in diesem Thema.');
  const dateien = [...new Set(Array.isArray(body?.dateien) ? body.dateien : [])];
  if (!dateien.length || !dateien.every((d) => DATEI_NAME.test(d))) throw new Fehler('Ungültige Daten.');

  const quelle = leseAlbum(WURZEL, von), ziel = leseAlbum(WURZEL, nach);
  const fotos = dateien.map((d) => { const f = quelle.find((x) => x.datei === d); if (!f) throw new Fehler('Unbekanntes Foto: ' + d); return f; });
  const quellOrdner = albumPfad(WURZEL, von), zielOrdner = albumPfad(WURZEL, nach);
  await mkdir(join(zielOrdner, 'klein'), { recursive: true });

  const verschoben = [];
  for (const f of fotos) {
    // Vorhandene Datei im Ziel nie überschreiben
    const basis = f.datei.replace(/\.jpg$/, '');
    let name = f.datei, n = 2;
    while (ziel.some((x) => x.datei === name) || existsSync(join(zielOrdner, name)) || existsSync(join(zielOrdner, 'klein', name))) name = `${basis}-${n++}.jpg`;
    for (const unter of ['', 'klein']) await rename(join(quellOrdner, unter, f.datei), join(zielOrdner, unter, name));
    const foto = { ...f, datei: name };
    ziel.push(foto);
    verschoben.push({ alt: f.datei, foto });
    // Nach jedem Foto speichern, damit Listen und Dateien auch bei einem Fehler zusammenpassen
    schreibeAlbum(WURZEL, nach, ziel);
    schreibeAlbum(WURZEL, von, quelle.filter((x) => !verschoben.some((v) => v.alt === x.datei)));
  }

  // Zeigte das Albumtitelbild auf eines der Fotos?
  const inhalt = laden();
  const [vonAlbum, vonThema] = von.split('/'), [nachAlbum, nachThema] = nach.split('/');
  const a = inhalt.fotos.alben.find((x) => x.id === vonAlbum);
  const [t, , datei] = String(a?.titelbild || '').split('/');
  const treffer = t === vonThema && verschoben.find((v) => v.alt === datei);
  if (treffer) {
    if (vonAlbum === nachAlbum) a.titelbild = `${nachThema}/klein/${treffer.foto.datei}`; else delete a.titelbild;
    await writeFile(join(WURZEL, 'inhalt', 'fotos.json'), JSON.stringify(inhalt.fotos, null, 2) + '\n', 'utf8');
  }
  bauen();
  return { verschoben };
}

// Aufnahmedaten aus einem Originalfoto lesen und beim gleichnamigen Foto des Albums eintragen
async function fotoInfoNachtragen(req, url) {
  const album = url.searchParams.get('album');
  const a = laden().fotos.alben.find((x) => x.id === album && !x.kommend);
  if (!a) throw new Fehler('Dieses Album gibt es nicht.', 404);
  return nacheinander(async () => {
    const r = await mitUpload(req, url, 'Foto-Info.ps1', (basis) => ['-Name', basis]);
    const info = saubereInfo(r.info);
    const treffer = [];
    let gefunden = 0;
    for (const t of a.themen || []) {
      const name = `${a.id}/${t.id}`;
      const liste = leseAlbum(WURZEL, name);
      const f = liste.find((x) => x.datei === r.name);
      if (!f) continue;
      gefunden++;
      if (!info) continue;
      f.info = info;
      schreibeAlbum(WURZEL, name, liste);
      treffer.push({ thema: t.id, datei: f.datei, info });
    }
    if (treffer.length) bauen();
    return { gefunden, hatDaten: !!info, treffer };
  });
}

async function fotoHochladen(req, url) {
  const album = url.searchParams.get('album'), thema = url.searchParams.get('thema');
  const name = pruefeAlbumThema(album, thema);
  const text = String(url.searchParams.get('text') || '').slice(0, 300);
  const c = String(url.searchParams.get('copyright') || '').slice(0, 200);
  return nacheinander(async () => {
    const r = await fotoVerarbeiten(req, url, { album: name });
    const liste = leseAlbum(WURZEL, name);
    liste.push({ datei: r.datei, text, c, info: saubereInfo(r.info) || undefined, b: r.b, h: r.h });
    schreibeAlbum(WURZEL, name, liste);
    bauen();
    return { fotos: liste };
  });
}

async function screenshotHochladen(req, url) {
  const name = String(url.searchParams.get('name') || 'app').replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'app';
  return nacheinander(async () => {
    const r = await mitUpload(req, url, 'Foto-Verarbeiten.ps1', () => ['-Album', 'apps', '-Screenshot', '-Name', `${name}-${randomBytes(3).toString('hex')}`]);
    return { src: `/assets/apps/${r.datei}`, klein: `/assets/apps/klein/${r.datei}`, b: r.b, h: r.h };
  });
}

// Screenshots löschen, die kein Projekt mehr verwendet (auch verworfene Uploads dürfen nie online gehen)
async function screenshotsAufraeumen() {
  const behalten = new Set(laden().it.gruppen.flatMap((g) => g.projekte).flatMap((p) => [p.bild?.src, p.bild?.klein]).filter(Boolean));
  for (const unter of ['', 'klein/']) {
    const ordner = join(WURZEL, 'assets', 'apps', unter);
    if (!existsSync(ordner)) continue;
    for (const d of readdirSync(ordner, { withFileTypes: true })) if (d.isFile() && d.name.endsWith('.jpg') && !behalten.has(`/assets/apps/${unter}${d.name}`)) await rm(join(ordner, d.name), { force: true });
  }
}

async function bannerHochladen(req, url) {
  return nacheinander(async () => {
    const r = await fotoVerarbeiten(req, url, { album: 'start', banner: true });
    const f = Math.min(1, 1200 / Math.max(r.b, r.h));
    return { src: `/assets/fotos/start/${r.datei}`, klein: `/assets/fotos/start/klein/${r.datei}`, b: r.b, h: r.h, kb: Math.round(r.b * f) };
  });
}

// ---------------------------------------------------------------- Git
async function gitStand() {
  const [{ stdout: s }, { stdout: z }] = await Promise.all([git('status', '--porcelain=v1', '-uall'), git('rev-parse', '--abbrev-ref', 'HEAD')]);
  const geaendert = s.split(/\r?\n/).filter(Boolean).map((l) => ({ status: l.slice(0, 2).trim() || '?', datei: l.slice(3).replace(/^"|"$/g, '') }));
  let voraus = 0;
  try { voraus = Number((await git('rev-list', '--count', '@{u}..HEAD')).stdout.trim()) || 0; } catch { /* kein Upstream */ }
  return { zweig: z.trim(), geaendert, voraus };
}

async function veroeffentlichen(body) {
  const nachricht = String(body?.nachricht || 'Inhalte aktualisiert').replace(/[\r\n]+/g, ' ').trim().slice(0, 200) || 'Inhalte aktualisiert';
  return nacheinander(async () => {
    await screenshotsAufraeumen();
    bauen();
    const pr = pruefen(laden());
    if (pr.fehler.length) throw new Fehler('Veröffentlichen gestoppt:\n- ' + pr.fehler.join('\n- '), 400, { pruefung: pr });
    const vorher = await gitStand();
    if (!vorher.geaendert.length && !vorher.voraus) return { nichts: true, protokoll: 'Es gibt nichts Neues zu veröffentlichen.' };
    let protokoll = '';
    if (vorher.geaendert.length) {
      await git('add', '-A');
      const c = await git('commit', '-m', nachricht);
      protokoll += c.stdout.trim().split(/\r?\n/)[0] + '\n';
    }
    try {
      const p = await git('push');
      protokoll += (p.stderr || p.stdout).trim();
    } catch (e) {
      throw new Fehler('Die Änderungen sind gespeichert (Commit), aber das Hochladen zu GitHub hat nicht geklappt. Du kannst es später mit „Veröffentlichen“ erneut versuchen.\n\n' + e.message, 502);
    }
    return { nichts: false, protokoll };
  });
}

// ---------------------------------------------------------------- Editor-Server
function hostOk(req) { return /^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host || ''); }

const editor = createServer(async (req, res) => {
  try {
    if (!hostOk(req)) { res.writeHead(403); return res.end('Nur von diesem Rechner aus.'); }
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    if (p.startsWith('/api/')) {
      if (req.headers['x-token'] !== TOKEN) return json(res, 403, { fehler: 'Ungültige Sitzung. Bitte die Seite neu laden.' });
      const m = req.method;
      if (p === '/api/schema' && m === 'GET') {
        const icons = readdirSync(join(WURZEL, 'assets', 'icons')).filter((f) => f.endsWith('.svg')).map((f) => f);
        return json(res, 200, { seiten: SEITEN, symbole: Object.keys(SYMBOLE), icons });
      }
      let t = p.match(/^\/api\/inhalt\/([a-z]+)$/);
      if (t && m === 'GET') { if (!DATEIEN.includes(t[1])) throw new Fehler('Unbekannt.', 404); return json(res, 200, JSON.parse(readFileSync(join(WURZEL, 'inhalt', t[1] + '.json'), 'utf8'))); }
      if (t && m === 'PUT') { const daten = JSON.parse((await lesen(req)).toString('utf8')); return json(res, 200, await nacheinander(() => inhaltSpeichern(t[1], daten))); }
      if (p === '/api/fotos' && m === 'GET') return json(res, 200, { alben: fotoUebersicht() });
      t = p.match(/^\/api\/fotos\/([a-z0-9-]+)\/([a-z0-9-]+)$/);
      if (t && m === 'PUT') { const daten = JSON.parse((await lesen(req)).toString('utf8')); return json(res, 200, await nacheinander(() => fotosSpeichern(t[1], t[2], daten))); }
      if (p === '/api/foto' && m === 'POST') return json(res, 200, await fotoHochladen(req, url));
      if (p === '/api/foto-info' && m === 'POST') return json(res, 200, await fotoInfoNachtragen(req, url));
      if (p === '/api/foto-verschieben' && m === 'POST') { const daten = JSON.parse((await lesen(req)).toString('utf8')); return json(res, 200, await nacheinander(() => fotosVerschieben(daten))); }
      if (p === '/api/screenshot' && m === 'POST') return json(res, 200, await screenshotHochladen(req, url));
      if (p === '/api/titelbild' && m === 'POST') return json(res, 200, await bannerHochladen(req, url));
      if (p === '/api/pruefung' && m === 'GET') { const inhalt = laden(); const f = pruefeStruktur(inhalt); const pr = pruefen(inhalt); return json(res, 200, { fehler: [...f, ...pr.fehler], warnungen: pr.warnungen }); }
      if (p === '/api/git' && m === 'GET') return json(res, 200, await gitStand());
      if (p === '/api/veroeffentlichen' && m === 'POST') return json(res, 200, await veroeffentlichen(JSON.parse((await lesen(req)).toString('utf8') || '{}')));
      if (p === '/api/zugriffe' && m === 'GET') return json(res, 200, await zugriffe(url.searchParams.get('tage')));
      if (p === '/api/zugriffe/schluessel' && m === 'PUT') return json(res, 200, await schluesselSpeichern(JSON.parse((await lesen(req)).toString('utf8')).schluessel));
      if (p === '/api/zugriffe/schluessel' && m === 'DELETE') return json(res, 200, await schluesselLoeschen());
      return json(res, 404, { fehler: 'Unbekannte Adresse.' });
    }

    if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
    if (p === '/' || p === '/index.html') {
      const html = (await readFile(join(HIER, 'index.html'), 'utf8')).replace('__TOKEN__', TOKEN).replaceAll('__VORSCHAU__', `http://127.0.0.1:${VORSCHAU_PORT}`);
      res.writeHead(200, { 'Content-Type': TYPEN['.html'], 'Cache-Control': 'no-store',
        'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src http://127.0.0.1:${VORSCHAU_PORT}; base-uri 'none'; form-action 'none'` });
      return res.end(html);
    }
    if (p === '/editor.js' || p === '/editor.css') { if ((await statisch(res, HIER, p)) === false) { res.writeHead(404); res.end(); } return; }
    if (p.startsWith('/site/')) { if ((await statisch(res, WURZEL, p.slice(5), { verbergen: ['_privat', 'tools', 'fotos-original', 'inhalt'] })) === false) { res.writeHead(404); res.end(); } return; }
    res.writeHead(404); res.end();
  } catch (e) {
    const status = e.status || (e instanceof SyntaxError ? 400 : 500);
    json(res, status, { fehler: e.message, ...(e.extra || {}) });
  }
});

// ---------------------------------------------------------------- Vorschau-Server (nur lesen)
const vorschau = createServer(async (req, res) => {
  if (!hostOk(req) || req.method !== 'GET') { res.writeHead(403); return res.end(); }
  const pfad = new URL(req.url, 'http://x').pathname;
  if ((await statisch(res, WURZEL, pfad, { verbergen: ['_privat', 'tools', 'fotos-original', 'inhalt'] })) === false) {
    res.writeHead(404, { 'Content-Type': TYPEN['.html'] });
    res.end(await readFile(join(WURZEL, '404.html')));
  }
});

const adresse = `http://127.0.0.1:${EDITOR_PORT}`;
const mitBrowser = !process.argv.includes('--kein-browser');

// Antwortet auf dem Editor-Port schon unser Editor (z. B. nach einem Browser-Absturz)?
async function editorLaeuft() {
  try {
    const r = await fetch(adresse, { signal: AbortSignal.timeout(2000) });
    return (await r.text()).includes('<title>Editor · georgaigner.net</title>');
  } catch { return false; }
}

function starten(server, port, name) {
  return new Promise((ok) => {
    server.once('error', async (e) => {
      if (e.code === 'EADDRINUSE' && await editorLaeuft()) {
        console.log(`Der Editor läuft schon: ${adresse}`);
        if (mitBrowser) exec(`start "" "${adresse}"`, () => process.exit(0)); else process.exit(0);
        return;
      }
      console.error(e.code === 'EADDRINUSE' ? `${name}: Port ${port} ist von einem anderen Programm belegt.` : e.message);
      process.exit(1);
    });
    server.listen(port, '127.0.0.1', ok);
  });
}
await starten(vorschau, VORSCHAU_PORT, 'Vorschau');
await starten(editor, EDITOR_PORT, 'Editor');
console.log(`Editor läuft: ${adresse}\nVorschau:     http://127.0.0.1:${VORSCHAU_PORT}\n\nDieses Fenster offen lassen. Zum Beenden: Strg+C oder Fenster schließen.`);
if (mitBrowser) exec(`start "" "${adresse}"`);
