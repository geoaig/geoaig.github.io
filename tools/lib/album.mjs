// Lesen und Schreiben der album.js-Dateien (Fotoliste je Thema).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { runInNewContext } from 'node:vm';

export const ALBUM_NAME = /^[a-z0-9-]+\/[a-z0-9-]+$/;
export const DATEI_NAME = /^[a-z0-9-]+\.jpg$/;

// Aufnahmedaten für die Info-Anzeige: nur diese Felder kommen in die album.js
const INFO_FELDER = ['zeit', 'kamera', 'objektiv', 'brennweite', 'iso', 'blende', 'verschluss', 'blitz'];
export function saubereInfo(info) {
  const o = {};
  for (const k of INFO_FELDER) {
    const v = info?.[k];
    if (typeof v === 'boolean' || typeof v === 'number') o[k] = v;
    else if (typeof v === 'string' && v) o[k] = v.slice(0, 80);
  }
  return Object.keys(o).length ? o : null;
}

export function albumPfad(wurzel, name) {
  if (!ALBUM_NAME.test(name)) throw new Error('Ungültiger Albumname: ' + name);
  return join(wurzel, 'assets', 'fotos', ...name.split('/'));
}

export function leseAlbum(wurzel, name) {
  const datei = join(albumPfad(wurzel, name), 'album.js');
  if (!existsSync(datei)) return [];
  const fenster = {};
  runInNewContext(readFileSync(datei, 'utf8'), { window: fenster }, { timeout: 1000 });
  const eintrag = fenster.GALERIE && fenster.GALERIE[name];
  if (!Array.isArray(eintrag?.fotos)) return [];
  return eintrag.fotos.map((f) => {
    const info = saubereInfo(f.info);
    return { datei: f.datei, text: f.text || '', c: f.c || '', ...(info ? { info } : {}), b: f.b, h: f.h };
  });
}

const jsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');

const infoJs = (info) => `{ ${Object.entries(info).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${jsText(v)}'` : v}`).join(', ')} }`;

export function albumJs(name, fotos) {
  const zeilen = fotos.map((f) => {
    const info = saubereInfo(f.info);
    return `    { datei: '${jsText(f.datei)}', text: '${jsText(f.text)}', ${f.c ? `c: '${jsText(f.c)}', ` : ''}${info ? `info: ${infoJs(info)}, ` : ''}b: ${Number(f.b) || 0}, h: ${Number(f.h) || 0} }`;
  });
  return `/* Erzeugt vom Editor (tools/editor). Bildtexte und Reihenfolge änderst du dort. */
window.GALERIE = window.GALERIE || {};
window.GALERIE['${name}'] = {
  fotos: [
${zeilen.join(',\n')}
  ]
};
`;
}

export function schreibeAlbum(wurzel, name, fotos) {
  const datei = join(albumPfad(wurzel, name), 'album.js');
  mkdirSync(dirname(datei), { recursive: true });
  const neu = albumJs(name, fotos);
  writeFileSync(datei, neu, 'utf8');
}
