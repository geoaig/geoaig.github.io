// Baut alle HTML-Seiten aus den Inhalten in inhalt/*.json.
//   node tools/bauen.mjs        schreibt die Seiten und zeigt Warnungen
// Wird auch vom Editor verwendet (tools/editor/server.mjs).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, rmdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { schreibeAlbum, albumPfad, leseAlbum } from './lib/album.mjs';

export const WURZEL = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]+$/, '');
const MARKE = '<!-- Diese Seite wird aus inhalt/*.json erzeugt. Nicht von Hand ändern, sondern im Editor („Editor starten.cmd“). -->';
export const ID = /^[a-z0-9-]+$/;

// Dateiname mit Versionsnummer (Hash des Inhalts): Browser, vor allem am Handy, laden geänderte Dateien sofort neu
const mitVersion = (url) => {
  try {
    const hash = createHash('sha1').update(readFileSync(join(WURZEL, ...url.split('/').filter(Boolean)))).digest('hex').slice(0, 8);
    return url + '?v=' + hash;
  } catch { return url; }
};

// ---------------------------------------------------------------- Symbole
const S = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
export const SYMBOLE = {
  kamera: S('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>'),
  note: S('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  code: S('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>'),
  mail: S('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
  link: S('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  wlan: S('<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>'),
  horizont: S('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 14l18-3"/><circle cx="16" cy="8.5" r="1.3"/>'),
  partitur: S('<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 14h7M9 17h7"/>'),
  geld: S('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>'),
  kalender: S('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  wetter: S('<path d="M6.5 20h8.5a4 4 0 0 0 .4-8 5.2 5.2 0 0 0-10 1.1A3.5 3.5 0 0 0 6.5 20z"/><path d="M13.5 7.4a3.6 3.6 0 0 1 5.3 4.5M15.5 2v1.6M22 8.5h-1.6M20.1 3.9 19 5"/>'),
  globus: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
};

const NAV = [
  ['/', 'Start', 'start'],
  ['/fotos/', 'Fotos', 'fotos'],
  ['/musik/', 'Musik & Chor', 'musik'],
  ['/it/', 'IT', 'it'],
  ['/kontakt/', 'Kontakt', 'kontakt'],
];

// ---------------------------------------------------------------- Text
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escA = (s) => esc(s).replace(/"/g, '&quot;');

// Einfache Auszeichnung in Texten: [Text](Adresse) für Links, **fett**
export function inl(s) {
  let t = esc(s);
  t = t.replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|#|mailto:)[^)\s"]*)\)/g, (m, text, url) => {
    const extern = /^https?:\/\//.test(url) && !/^https:\/\/(www\.)?georgaigner\.net(\/|$)/.test(url);
    return `<a href="${url}"${extern ? ' rel="noopener"' : ''}>${text}</a>`;
  });
  return t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const teile = (iso) => { const [j, m, t] = iso.split('-').map(Number); return { j, m, t }; };
const tag = (d) => `${d.t}. ${MONATE[d.m - 1]}`;
export function datumText(von, bis) {
  const a = teile(von);
  if (!bis || bis === von) return `${tag(a)} ${a.j}`;
  const b = teile(bis);
  if (a.j === b.j && a.m === b.m) return b.t === a.t + 1 ? `${a.t}. und ${b.t}. ${MONATE[a.m - 1]} ${a.j}` : `${a.t}. bis ${b.t}. ${MONATE[a.m - 1]} ${a.j}`;
  return `${tag(a)} ${a.j} bis ${tag(b)} ${b.j}`;
}
export const heuteIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------------------------------------------------------------- Inhalte laden
export const DATEIEN = ['allgemein', 'start', 'fotos', 'musik', 'it', 'kontakt', 'offenlegung', 'datenschutz'];
export function laden() {
  const inhalt = {};
  for (const n of DATEIEN) inhalt[n] = JSON.parse(readFileSync(join(WURZEL, 'inhalt', n + '.json'), 'utf8'));
  return inhalt;
}

// Fehler, bei denen nicht gebaut werden darf (ungültige Namen würden Dateipfade verbiegen)
export function pruefeStruktur(inhalt) {
  const fehler = [];
  const doppelt = (liste, was) => { const s = new Set(); for (const id of liste) { if (!ID.test(id || '')) fehler.push(`${was}: „${id}“ ist ungültig (erlaubt: Kleinbuchstaben, Ziffern, Bindestrich).`); else if (s.has(id)) fehler.push(`${was}: „${id}“ kommt doppelt vor.`); s.add(id); } };
  doppelt(inhalt.fotos.alben.map((a) => a.id), 'Album');
  for (const a of inhalt.fotos.alben) if (!a.kommend) doppelt((a.themen || []).map((t) => t.id), `Thema in „${a.titel}“`);
  doppelt(inhalt.it.gruppen.flatMap((g) => g.projekte.map((p) => p.id)), 'IT-Projekt');
  for (const t of inhalt.musik.termine) if (!/^\d{4}-\d{2}-\d{2}$/.test(t.von || '') || (t.bis && !/^\d{4}-\d{2}-\d{2}$/.test(t.bis))) fehler.push(`Termin „${t.text}“: Datum fehlt oder ist ungültig.`);
  const zaehler = zaehlerName(inhalt);
  if (zaehler && !ID.test(zaehler)) fehler.push(`Besucherzähler: „${zaehler}“ ist kein gültiger GoatCounter-Name (erlaubt: Kleinbuchstaben, Ziffern, Bindestrich).`);
  return fehler;
}

// Alle Fotolisten im Repository, auch die von ausgeblendeten oder entfernten Alben (öffentlich sind sie trotzdem)
function alleFotolisten() {
  const basis = join(WURZEL, 'assets', 'fotos');
  const ordner = (p) => (existsSync(p) ? readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory() && ID.test(d.name)).map((d) => d.name) : []);
  return ordner(basis).flatMap((a) => ordner(join(basis, a)).filter((t) => existsSync(join(basis, a, t, 'album.js'))).map((t) => ({ album: a, thema: t })));
}

// Prüfung auf Privates und kaputte Verweise vor dem Veröffentlichen
export function pruefen(inhalt) {
  const fehler = [], warnungen = [];
  const strings = [];
  (function sammle(v, pfad) {
    if (typeof v === 'string') strings.push([pfad, v]);
    else if (Array.isArray(v)) v.forEach((x, i) => sammle(x, `${pfad}[${i + 1}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) sammle(x, pfad ? `${pfad}.${k}` : k);
  })(inhalt, '');
  // Bildtexte und Copyright stehen nicht in inhalt/, sondern in den album.js-Dateien
  const sichtbar = new Set(inhalt.fotos.alben.filter((a) => !a.kommend).flatMap((a) => (a.themen || []).map((t) => `${a.id}/${t.id}`)));
  for (const { album, thema } of alleFotolisten()) {
    const name = `${album}/${thema}`;
    let fotos;
    try { fotos = leseAlbum(WURZEL, name); } catch { fehler.push(`Fotoliste assets/fotos/${name}/album.js ist beschädigt und kann nicht geprüft werden.`); continue; }
    for (const f of fotos) {
      strings.push([`Foto ${name}/${f.datei}, Bildtext`, f.text]);
      strings.push([`Foto ${name}/${f.datei}, Copyright`, f.c]);
    }
    if (fotos.length && !sichtbar.has(name)) warnungen.push(`${name}: ${fotos.length} Foto(s) ohne sichtbare Seite. Sie werden trotzdem veröffentlicht und sind über die direkte Adresse abrufbar. Sollen sie weg, lösch den Ordner assets/fotos/${name}.`);
  }
  for (const [pfad, s] of strings) {
    if (/mailName|mailDomain/.test(pfad)) continue;
    if (/[\w.+-]+@[\w-]+(\.[\w-]+)+/.test(s)) fehler.push(`${pfad}: enthält eine E-Mail-Adresse im Klartext. Adress-Sammler lesen sie aus. ${pfad.startsWith('Foto ') ? 'Entferne sie unter „Fotos verwalten“.' : 'Trag sie im Feld „Name vor dem @“ der Kontaktseite ein.'}`);
    const ip = s.match(/\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/);
    if (ip && ip.slice(1).every((x) => Number(x) < 256)) {
      const [a, b] = [Number(ip[1]), Number(ip[2])];
      const privat = a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
      (privat ? fehler : warnungen).push(`${pfad}: enthält die IP-Adresse ${ip[0]}${privat ? ' (Heimnetz). Das gehört nicht auf eine öffentliche Seite.' : '. Ist das gewollt?'}`);
    }
    if (/localhost|\.myds\.me|synology|passwor[dt]/i.test(s)) warnungen.push(`${pfad}: enthält „${s.match(/localhost|\.myds\.me|synology|passwor[dt]/i)[0]}“. Ist das gewollt?`);
  }
  const datei = (pfad, wo) => { if (pfad && !existsSync(join(WURZEL, pfad))) fehler.push(`${wo}: Datei ${pfad} fehlt.`); };
  for (const g of inhalt.it.gruppen) for (const p of g.projekte) if (p.bild) { datei(p.bild.src, `Projekt „${p.name}“, Screenshot`); datei(p.bild.klein, `Projekt „${p.name}“, Screenshot (klein)`); }
  datei(inhalt.start.buehne.bild?.src, 'Startseite, Titelbild');
  datei(inhalt.start.buehne.bild?.klein, 'Startseite, Titelbild (klein)');
  for (const a of inhalt.fotos.alben) if (!a.kommend && a.titelbild) datei(`assets/fotos/${a.id}/${a.titelbild}`, `Album „${a.titel}“, Titelbild`);
  for (const g of inhalt.it.gruppen) for (const p of g.projekte) if (/\.svg$/.test(p.icon || '')) datei(p.icon.startsWith('/') ? p.icon.slice(1) : 'assets/icons/' + p.icon, `Projekt „${p.name}“, Symbol`);
  for (const a of inhalt.fotos.alben) if (!a.kommend) for (const t of a.themen || []) {
    const jsFile = join(albumPfad(WURZEL, `${a.id}/${t.id}`), 'album.js');
    if (existsSync(jsFile) && /fotos: \[\s*\]/.test(readFileSync(jsFile, 'utf8'))) warnungen.push(`Album „${a.titel}“, Thema „${t.name}“ hat noch keine Fotos.`);
  }
  return { fehler, warnungen };
}

// Besucherzähler: nur der Name aus NAME.goatcounter.com, auch die ganze Adresse wird angenommen
export const zaehlerName = (inhalt) => String(inhalt.allgemein.zaehler || '').trim().toLowerCase()
  .replace(/^https?:\/\//, '').replace(/\.goatcounter\.com(\/.*)?$/, '');

// ---------------------------------------------------------------- Seitenrahmen
function bauer(inhalt) {
  const NAME = esc(inhalt.allgemein.name);
  const zaehler = zaehlerName(inhalt);
  const zaehlerSkript = zaehler ? `\n  <script data-goatcounter="https://${zaehler}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>` : '';
  const geschrieben = [];
  const schreibe = (pfad, text) => {
    const datei = join(WURZEL, pfad);
    if (existsSync(datei) && readFileSync(datei, 'utf8') === text) return;
    mkdirSync(dirname(datei), { recursive: true });
    writeFileSync(datei, text, 'utf8');
    geschrieben.push(pfad);
  };

  function seite({ pfad, aktiv, titel, beschreibung, buehne, inhaltHtml, extraFuss = '', robots = '' }) {
    const nav = NAV.map(([href, text, id]) => `<li><a href="${href}"${id === aktiv ? ' aria-current="page"' : ''}>${esc(text)}</a></li>`).join('\n          ');
    const voll = titel ? `${esc(titel)} · ${NAME}` : `${NAME} · georgaigner.net`;
    schreibe(pfad, `<!DOCTYPE html>
${MARKE}
<html lang="de-AT" class="kein-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${voll}</title>
  <meta name="description" content="${escA(beschreibung)}">
  ${robots}<meta name="theme-color" content="#101B3D">
  <link rel="icon" href="/assets/marke/logo/geoaig-icon.svg" type="image/svg+xml">
  <link rel="icon" href="/assets/marke/logo/geoaig-icon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/assets/marke/logo/geoaig-icon-180.png">
  <link rel="preload" href="/assets/marke/fonts/Nunito-Variable.ttf" as="font" type="font/ttf" crossorigin>
  <link rel="stylesheet" href="${mitVersion('/assets/css/site.css')}">
</head>
<body>
  <a class="springen" href="#inhalt">Zum Inhalt springen</a>
  <header class="kopf">
    <div class="huelle">
      <a class="logo" href="/" aria-label="Startseite"><img src="/assets/marke/logo/geoaig-wordmark.svg" alt="GeoaiG" width="168" height="40"></a>
      <button class="nav-knopf" type="button" aria-expanded="false" aria-controls="hauptnav">Menü</button>
      <nav class="nav" id="hauptnav" aria-label="Hauptnavigation">
        <ul>
          ${nav}
        </ul>
      </nav>
    </div>
  </header>

  <main id="inhalt">
${buehne}
${inhaltHtml}
  </main>

  <footer class="fuss">
    <div class="huelle">
      <a href="/" aria-label="Startseite"><img src="/assets/marke/logo/geoaig-wordmark-dark.svg" alt="GeoaiG" width="110" height="26"></a>
      <ul>
        <li><a href="/kontakt/">Kontakt</a></li>
        <li><a href="/offenlegung/">Offenlegung</a></li>
        <li><a href="/datenschutz/">Datenschutz</a></li>
      </ul>
      <small>© <span data-jahr>${new Date().getFullYear()}</span> ${NAME}. ${inl(inhalt.allgemein.fusszeile)}</small>
    </div>
  </footer>
${extraFuss}  <script src="${mitVersion('/assets/js/site.js')}"></script>${zaehlerSkript}
</body>
</html>
`);
  }

  const buehne = ({ zeile, titel, text }, extra = '', klein = true, zeileRoh = false) => `    <section class="buehne${klein ? ' buehne--klein' : ''}">
      <img class="buehne-gg" src="/assets/marke/logo/geoaig-mark.svg" alt="" aria-hidden="true">
      <div class="huelle">
        <p class="zeile">${zeileRoh ? zeile : inl(zeile)}</p>
        <h1>${inl(titel)}</h1>
        <p>${inl(text)}</p>${extra}
      </div>
    </section>`;

  const absaetze = (liste, einzug) => (liste || []).filter((t) => String(t).trim()).map((t) => `${einzug}<p>${inl(t)}</p>`).join('\n');

  return { seite, schreibe, buehne, absaetze, geschrieben, NAME };
}

// ---------------------------------------------------------------- Seiten
// Copyright des Albumtitelbilds: kommt vom Foto selbst (Feld „Copyright“ in „Fotos verwalten“)
function titelCopyright(album) {
  const [thema, , datei] = String(album.titelbild || '').split('/');
  if (!thema || !datei) return '';
  try { return leseAlbum(WURZEL, `${album.id}/${thema}`).find((f) => f.datei === datei)?.c || ''; } catch { return ''; }
}

export function bauen() {
  const inhalt = laden();
  const struktur = pruefeStruktur(inhalt);
  if (struktur.length) throw new Error('Inhalte sind nicht baubar:\n- ' + struktur.join('\n- '));
  const { seite, schreibe, buehne, absaetze, geschrieben, NAME } = bauer(inhalt);

  // ---- Start
  const st = inhalt.start;
  const bb = st.buehne;
  const bild = bb.bild;
  const kleinBreite = bild.kb || 1200;
  seite({
    pfad: 'index.html', aktiv: 'start', titel: '', beschreibung: st.beschreibung,
    buehne: `    <section class="buehne buehne--foto">
      <div class="buehne-bild">
        <img class="buehne-foto" src="${escA(bild.src)}" srcset="${escA(bild.klein)} ${kleinBreite}w, ${escA(bild.src)} ${bild.b}w" sizes="100vw" alt="${escA(bb.bildAlt || '')}" width="${bild.b}" height="${bild.h}" fetchpriority="high">${bb.bildCopyright ? `
        <span class="foto-c">${esc(bb.bildCopyright)}</span>` : ''}
      </div>
      <div class="huelle">
        <div class="buehne-text">
          <p class="zeile">${inl(bb.zeile)}</p>
          <h1>${inl(bb.titel)}</h1>
          <p>${inl(bb.text)}</p>
          <div class="knoepfe">
            <a class="btn" href="${escA(bb.knopf1.href)}">${inl(bb.knopf1.text)}</a>
            <a class="btn btn-outline" href="${escA(bb.knopf2.href)}">${inl(bb.knopf2.text)}</a>
          </div>
        </div>
      </div>
    </section>`,
    inhaltHtml: `
    <section class="abschnitt">
      <div class="huelle">
        <h2>${inl(st.erwartetTitel)}</h2>
        <div class="kacheln">
${st.kacheln.map((k) => `          <a class="kachel" href="${escA(k.href)}">
            <span class="kachel-symbol">${SYMBOLE[k.symbol] || SYMBOLE.link}</span>
            <h3>${inl(k.titel)}</h3>
            <p>${inl(k.text)}</p>
            <span class="mehr">${inl(k.mehr)}</span>
          </a>`).join('\n')}
        </div>
      </div>
    </section>

    <section class="abschnitt abschnitt--weiss">
      <div class="huelle zweispaltig">
        <div class="lesetext">
          <h2>${inl(st.ueberTitel)}</h2>
${absaetze(st.ueber, '          ')}
        </div>
        <aside class="kasten" aria-label="${escA(st.kurzTitel)}">
          <h3>${inl(st.kurzTitel)}</h3>
          <ul class="liste">
${st.kurz.map((z) => `            <li><span class="datum">${inl(z.label)}</span>${inl(z.text)}</li>`).join('\n')}
          </ul>
        </aside>
      </div>
    </section>`,
  });

  // ---- Fotos: Übersicht
  const fo = inhalt.fotos;
  seite({
    pfad: 'fotos/index.html', aktiv: 'fotos', titel: 'Fotos', beschreibung: fo.beschreibung,
    buehne: buehne(fo.buehne),
    inhaltHtml: `
    <section class="abschnitt">
      <div class="huelle">
        <h2>${inl(fo.albenTitel)}</h2>
        <div class="alben">
${fo.alben.map((a) => a.kommend
    ? `          <div class="album-karte album-karte--bald">
            <div class="platzhalter">Folgt</div>
            <span class="album-text"><strong>${inl(a.titel)}</strong><span>${inl(a.untertitel || '')}</span></span>
          </div>`
    : `          <a class="album-karte" href="/fotos/${a.id}/">
            ${a.titelbild
      ? `<span class="album-bild"><img src="/assets/fotos/${a.id}/${escA(a.titelbild)}" alt="${escA(a.titelbildAlt || '')}" loading="lazy" width="640" height="427">${titelCopyright(a) ? `<span class="foto-c">${esc(titelCopyright(a))}</span>` : ''}</span>`
      : '<div class="platzhalter">Titelbild folgt</div>'}
            <span class="album-text"><strong>${inl(a.titel)}</strong><span>${inl(a.untertitel || '')}</span></span>
          </a>`).join('\n')}
        </div>
        ${fo.hinweis ? `<p class="lesetext" style="margin-top:28px">${inl(fo.hinweis)}</p>` : ''}
      </div>
    </section>`,
  });

  // ---- Fotos: je Album eine Seite
  const aktiveAlben = new Set();
  for (const a of fo.alben) {
    if (a.kommend) continue;
    aktiveAlben.add(a.id);
    const themen = a.themen || [];
    for (const t of themen) {
      const name = `${a.id}/${t.id}`;
      if (!existsSync(join(albumPfad(WURZEL, name), 'album.js'))) { schreibeAlbum(WURZEL, name, []); geschrieben.push(`assets/fotos/${name}/album.js`); }
    }
    seite({
      pfad: `fotos/${a.id}/index.html`, aktiv: 'fotos', titel: `${a.titel} · Fotos`, beschreibung: a.seitenBeschreibung || `Fotos: ${a.titel}`,
      buehne: buehne({ zeile: `<a href="/fotos/" style="color:inherit">Fotos</a>${a.zeile ? ' · ' + esc(a.zeile) : ''}`, titel: a.titel, text: a.einleitung || '' }, '', true, true),
      extraFuss: themen.map((t) => `  <script src="${mitVersion(`/assets/fotos/${a.id}/${t.id}/album.js`)}"></script>\n`).join(''),
      inhaltHtml: `
    <nav class="themen-nav" aria-label="Themen">
      <div class="huelle">
        <ul>
          ${themen.map((t) => `<li><a href="#${t.id}">${esc(t.name)}</a></li>`).join('\n          ')}
        </ul>
      </div>
    </nav>
    <section class="abschnitt">
      <div class="huelle">
${themen.map((t) => `        <section class="thema" id="${t.id}" aria-labelledby="${t.id}-titel">
          <div class="album-kopf">
            <h2 id="${t.id}-titel">${esc(t.name)}</h2>
            <p>${inl(t.text || '')}</p>
          </div>
          <div class="galerie" data-album="${a.id}/${t.id}" data-pfad="/assets/fotos/${a.id}/${t.id}/" data-platzhalter="5" aria-label="Fotos: ${escA(t.name)}"></div>
        </section>`).join('\n')}
        <noscript><p>Die Galerie braucht JavaScript.</p></noscript>
      </div>
    </section>`,
    });
  }
  // Seiten von Alben, die es nicht mehr gibt (oder die wieder auf „folgt“ stehen), entfernen
  const fotosDir = join(WURZEL, 'fotos');
  for (const d of readdirSync(fotosDir, { withFileTypes: true })) {
    if (!d.isDirectory() || aktiveAlben.has(d.name)) continue;
    const f = join(fotosDir, d.name, 'index.html');
    if (existsSync(f) && readFileSync(f, 'utf8').includes(MARKE)) {
      rmSync(f); try { rmdirSync(join(fotosDir, d.name)); } catch { /* nicht leer */ }
      geschrieben.push(`fotos/${d.name}/index.html (entfernt)`);
    }
  }

  // ---- Musik
  const mu = inhalt.musik;
  const heute = heuteIso();
  const kommende = mu.termine.filter((t) => (t.bis || t.von) >= heute).sort((x, y) => x.von.localeCompare(y.von));
  seite({
    pfad: 'musik/index.html', aktiv: 'musik', titel: 'Musik & Chor', beschreibung: mu.beschreibung,
    buehne: buehne(mu.buehne),
    inhaltHtml: `
    <section class="abschnitt">
      <div class="huelle zweispaltig">
        <div class="lesetext">
${mu.abschnitte.map((s) => `          <h2>${inl(s.titel)}</h2>\n${absaetze(s.absaetze, '          ')}`).join('\n')}
        </div>
        <aside class="kasten" aria-labelledby="termine">
          <h3 id="termine">${inl(mu.termineTitel)}</h3>
${kommende.length
    ? `          <ul class="liste" data-termine data-leer="${escA(mu.termineLeer || '')}">
${kommende.map((t) => `            <li data-bis="${t.bis || t.von}"><span class="datum">${esc(datumText(t.von, t.bis))}</span>${inl(t.text)}</li>`).join('\n')}
          </ul>`
    : `          <p>${inl(mu.termineLeer || '')}</p>`}
        </aside>
      </div>
    </section>`,
  });

  // ---- IT
  const it = inhalt.it;
  const projekt = (p) => {
    const icon = String(p.icon || '');
    const bildHtml = icon.endsWith('.svg')
      ? `<img class="kachel-icon" src="${escA(icon.startsWith('/') ? icon : '/assets/icons/' + icon)}" alt="" width="64" height="64">`
      : `<span class="kachel-symbol">${SYMBOLE[icon] || SYMBOLE.code}</span>`;
    return `          <article class="kachel" id="${p.id}">
            ${bildHtml}
            <h3>${inl(p.name)}</h3>
            <p>${inl(p.text)}</p>${p.linkUrl ? `\n            <p><a href="${escA(p.linkUrl)}">${inl(p.linkText || p.linkUrl)}</a></p>` : ''}${p.bild ? `
            <a class="kachel-bild" href="${escA(p.bild.src)}" data-bild="${escA(p.name)}"><img src="${escA(p.bild.klein)}" alt="Screenshot: ${escA(p.name)}" loading="lazy"></a>` : ''}
            <div class="tags">${(p.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          </article>`;
  };
  seite({
    pfad: 'it/index.html', aktiv: 'it', titel: 'IT', beschreibung: it.beschreibung,
    buehne: buehne(it.buehne),
    inhaltHtml: `
    <section class="abschnitt">
      <div class="huelle">
${it.gruppen.map((g) => `        <h2>${inl(g.titel)}</h2>
        <div class="kacheln">
${g.projekte.map(projekt).join('\n')}
        </div>`).join('\n\n')}
      </div>
    </section>

    <section class="abschnitt abschnitt--weiss">
      <div class="huelle lesetext">
        <h2>${inl(it.arbeitTitel)}</h2>
${absaetze(it.arbeit, '        ')}
      </div>
    </section>`,
  });

  // ---- Kontakt
  const ko = inhalt.kontakt;
  seite({
    pfad: 'kontakt/index.html', aktiv: 'kontakt', titel: 'Kontakt', beschreibung: ko.beschreibung,
    buehne: buehne(ko.buehne),
    inhaltHtml: `
    <section class="abschnitt">
      <div class="huelle zweispaltig">
        <div>
          <h2>${inl(ko.mailTitel)}</h2>
          <p><span class="kontakt-mail" data-mail-name="${escA(ko.mailName)}" data-mail-domain="${escA(ko.mailDomain)}">${esc(ko.mailName)} [at] ${esc(ko.mailDomain.replace(/\./g, ' [punkt] '))}</span></p>
          <p>${inl(ko.mailText)}</p>
        </div>
        <div>
          <h2>${inl(ko.netzTitel)}</h2>
          <ul class="profil-links">
${ko.links.map((l) => `            <li><a href="${escA(l.url)}" rel="me noopener">${SYMBOLE[l.symbol] || SYMBOLE.link}<span>${inl(l.text)}</span></a></li>`).join('\n')}
          </ul>
        </div>
      </div>
    </section>`,
  });

  // ---- Rechtstexte
  for (const [name, pfad, titel] of [['offenlegung', 'offenlegung/index.html', 'Offenlegung'], ['datenschutz', 'datenschutz/index.html', 'Datenschutz']]) {
    const r = inhalt[name];
    // Der Abschnitt zum Besucherzähler erscheint nur, wenn auch wirklich gezählt wird
    const abschnitte = [...r.abschnitte];
    if (zaehlerName(inhalt) && r.zaehler) {
      const nachHosting = abschnitte.findIndex((s) => /hosting/i.test(s.titel)) + 1;
      abschnitte.splice(nachHosting || abschnitte.length, 0, r.zaehler);
    }
    seite({
      pfad, aktiv: '', titel, beschreibung: r.beschreibung,
      buehne: buehne(r.buehne),
      inhaltHtml: `
    <section class="abschnitt">
      <div class="huelle lesetext rechtstext">
${abschnitte.map((s) => `        <h2>${inl(s.titel)}</h2>${s.daten && s.daten.length ? `
        <dl>
${s.daten.map((d) => `          <dt>${inl(d.label)}</dt><dd>${inl(d.text)}</dd>`).join('\n')}
        </dl>` : ''}${s.absaetze && s.absaetze.length ? '\n' + absaetze(s.absaetze, '        ') : ''}`).join('\n')}${r.stand ? `\n        <p><small>${inl(r.stand)}</small></p>` : ''}
      </div>
    </section>`,
    });
  }

  // ---- 404
  seite({
    pfad: '404.html', aktiv: '', titel: 'Seite nicht gefunden', beschreibung: 'Diese Seite gibt es nicht.',
    robots: '<meta name="robots" content="noindex">\n  ',
    buehne: buehne({ zeile: 'Fehler 404', titel: 'Hier ist nichts', text: 'Diese Seite gibt es nicht (mehr). Vielleicht hilft dir die Startseite weiter.' }, `
        <div class="knoepfe"><a class="btn" href="/">Zur Startseite</a></div>`, false),
    inhaltHtml: '',
  });

  return { geschrieben, pruefung: pruefen(inhalt) };
}

// ---------------------------------------------------------------- Kommandozeile
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const erg = bauen();
    console.log(erg.geschrieben.length ? 'Geändert:\n  ' + erg.geschrieben.join('\n  ') : 'Alle Seiten waren schon aktuell.');
    for (const w of erg.pruefung.warnungen) console.log('Warnung:', w);
    for (const f of erg.pruefung.fehler) console.log('FEHLER:', f);
    if (erg.pruefung.fehler.length) process.exitCode = 1;
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
