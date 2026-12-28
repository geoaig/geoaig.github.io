// Besucherzahlen für den Editor: liest (nur lesend) die Statistik bei GoatCounter.
// Der Schlüssel liegt außerhalb des Projektordners, damit er nie im öffentlichen Repository landet.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { laden, zaehlerName, ID } from '../bauen.mjs';

const DATEI = process.env.GOATCOUNTER_TOKEN_DATEI || join(homedir(), '.georgaigner', 'goatcounter.token');
const ZEITRAEUME = [7, 30, 90, 365];
const merker = new Map(); // Antworten kurz merken, GoatCounter erlaubt nur wenige Abfragen

const fehler = (text, status = 400) => Object.assign(new Error(text), { status });
const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
const zaehler = () => { const n = zaehlerName(laden()); return ID.test(n) ? n : ''; };
const schluessel = async () => { try { return (await readFile(DATEI, 'utf8')).trim(); } catch { return ''; } };

async function abfragen(name, token, pfad, parameter, nochmal = true) {
  const basis = process.env.GOATCOUNTER_BASIS || `https://${name}.goatcounter.com`;
  let r;
  try {
    r = await fetch(`${basis}/api/v0/stats/${pfad}?${new URLSearchParams(parameter)}`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000),
    });
  } catch { throw fehler('GoatCounter ist gerade nicht erreichbar. Bist du online?', 502); }
  if (r.status === 429 && nochmal) { await warte(1000 * Math.min(10, Number(r.headers.get('x-rate-limit-reset')) || 1)); return abfragen(name, token, pfad, parameter, false); }
  // GoatCounter antwortet beim ersten Aufruf mit einem Schlüssel und danach einmal am Tag manchmal mit 404,
  // beim zweiten Versuch klappt es (github.com/arp242/goatcounter/issues/948)
  if ((r.status === 404 || r.status >= 500) && nochmal) { await warte(500); return abfragen(name, token, pfad, parameter, false); }
  if (r.status === 401) throw fehler('GoatCounter nimmt den Schlüssel nicht an. Bitte neu eintragen.', 401);
  if (r.status === 403) throw fehler('Dem Schlüssel fehlt das Recht, Statistiken zu lesen.', 401);
  if (!r.ok) {
    const grund = await r.json().then((j) => j.error || j.Error, () => '');
    throw fehler(`GoatCounter antwortet mit Fehler ${r.status}${grund ? ` (${String(grund).slice(0, 200)})` : ''}.`, 502);
  }
  try { return await r.json(); } catch { throw fehler('GoatCounter hat unlesbar geantwortet.', 502); }
}

function zeitraum(tage) {
  const von = new Date(); von.setHours(0, 0, 0, 0); von.setDate(von.getDate() - (tage - 1));
  const bis = new Date(); bis.setHours(bis.getHours() + 1, 0, 0, 0);
  const iso = (d) => d.toISOString().replace('.000Z', 'Z');
  return { start: iso(von), end: iso(bis) };
}

const zahl = (x) => Number(x) || 0;
const liste = (x) => (Array.isArray(x) ? x : []);

export async function zugriffe(tageWunsch) {
  const tage = ZEITRAEUME.includes(Number(tageWunsch)) ? Number(tageWunsch) : 30;
  const name = zaehler();
  if (!name) return { fehlt: 'name' };
  const token = await schluessel();
  if (!token) return { fehlt: 'schluessel', name };

  const alt = merker.get(`${name}/${tage}`);
  if (alt && Date.now() - alt.zeit < 60000) return alt.daten;

  const z = zeitraum(tage);
  const hole = async (pfad, mehr = {}) => { await warte(260); return abfragen(name, token, pfad, { ...z, ...mehr }); };
  const gesamt = await hole('total');
  const seiten = await hole('hits', { limit: 30 });
  const rangliste = async (pfad) => liste((await hole(pfad, { limit: 10 })).stats).map((s) => ({ name: String(s.name || ''), zahl: zahl(s.count) }));

  const daten = {
    name, tage,
    gesamt: zahl(gesamt.total),
    verlauf: liste(gesamt.stats).map((s) => ({ tag: String(s.day || ''), zahl: zahl(s.daily) })),
    seiten: liste(seiten.hits).filter((h) => !h.event).map((h) => ({ pfad: String(h.path || ''), titel: String(h.title || ''), zahl: zahl(h.count) })),
    herkunft: await rangliste('toprefs'),
    laender: await rangliste('locations'),
    systeme: await rangliste('systems'),
    browser: await rangliste('browsers'),
  };
  merker.set(`${name}/${tage}`, { zeit: Date.now(), daten });
  return daten;
}

export async function schluesselSpeichern(wert) {
  const name = zaehler();
  if (!name) throw fehler('Erst unter „Allgemein“ den GoatCounter-Namen eintragen und speichern.');
  const token = String(wert || '').trim();
  if (!/^[\x21-\x7e]{10,300}$/.test(token)) throw fehler('Das sieht nicht nach einem Schlüssel aus.');
  await abfragen(name, token, 'total', zeitraum(7)); // nur speichern, was auch funktioniert
  await mkdir(dirname(DATEI), { recursive: true });
  await writeFile(DATEI, token + '\n', { encoding: 'utf8', mode: 0o600 });
  merker.clear();
  return { ok: true };
}

export async function schluesselLoeschen() {
  await rm(DATEI, { force: true });
  merker.clear();
  return { ok: true };
}
