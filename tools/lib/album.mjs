// Lesen und Schreiben der album.js-Dateien (Fotoliste je Thema).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { runInNewContext } from 'node:vm';

export const ALBUM_NAME = /^[a-z0-9-]+\/[a-z0-9-]+$/;
export const DATEI_NAME = /^[a-z0-9-]+\.jpg$/;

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
  return Array.isArray(eintrag?.fotos) ? eintrag.fotos.map((f) => ({ datei: f.datei, text: f.text || '', c: f.c || '', b: f.b, h: f.h })) : [];
}

const jsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');

export function albumJs(name, fotos) {
  const zeilen = fotos.map((f) => `    { datei: '${jsText(f.datei)}', text: '${jsText(f.text)}', ${f.c ? `c: '${jsText(f.c)}', ` : ''}b: ${Number(f.b) || 0}, h: ${Number(f.h) || 0} }`);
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
