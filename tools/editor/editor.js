(() => {
  'use strict';
  const TOKEN = document.querySelector('meta[name=token]').content;
  const VORSCHAU = document.querySelector('meta[name=vorschau]').content;
  const $ = (s, el = document) => el.querySelector(s);

  // ------------------------------------------------------------ kleine Helfer
  function h(tag, attrs, ...kinder) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const kind of kinder.flat()) if (kind != null && kind !== false) el.append(kind.nodeType ? kind : document.createTextNode(kind));
    return el;
  }

  async function api(method, url, body, roh) {
    const opt = { method, headers: { 'X-Token': TOKEN } };
    if (roh) { opt.body = body; opt.headers['Content-Type'] = 'application/octet-stream'; }
    else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
    const r = await fetch(url, opt);
    let daten = null;
    try { daten = await r.json(); } catch { /* leer */ }
    if (!r.ok) { const e = new Error(daten?.fehler || `Fehler ${r.status}`); e.daten = daten; throw e; }
    return daten;
  }

  const fuelle = (el, ...k) => el.replaceChildren(...k.flat().filter((x) => x != null && x !== false));

  const toast = (text, fehler) => {
    const el = h('div', { class: fehler ? 'fehler' : '' }, text);
    $('#meldungen').append(el);
    setTimeout(() => el.remove(), fehler ? 12000 : 3500);
  };
  const status = (text, fehler) => { const s = $('#status'); s.textContent = text || ''; s.classList.toggle('fehler', !!fehler); };

  const slug = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  // ------------------------------------------------------------ Zustand
  const zustand = { schema: null, seite: null, daten: null, geaendert: false, offen: new Set(), neu: new WeakSet(), fotos: null, speichern: null };

  function aenderung() {
    zustand.geaendert = true;
    $('#knopf-speichern').disabled = false;
    status('Ungespeicherte Änderungen');
  }
  function sauber() {
    zustand.geaendert = false;
    $('#knopf-speichern').disabled = true;
    status('');
  }
  window.addEventListener('beforeunload', (e) => { if (zustand.geaendert) { e.preventDefault(); e.returnValue = ''; } });

  // ------------------------------------------------------------ Navigation
  function navZeichnen() {
    const nav = $('#nav'); nav.replaceChildren();
    const gruppen = [['Seiten', ['start', 'fotos', 'musik', 'it', 'kontakt']], ['Fotos', ['fotos-verwalten']], ['Rechtliches', ['offenlegung', 'datenschutz', 'allgemein']], ['Online stellen', ['veroeffentlichen']]];
    for (const [titel, ids] of gruppen) {
      nav.append(h('h2', { text: titel }));
      for (const id of ids) {
        const s = zustand.schema.seiten.find((x) => x.id === id);
        nav.append(h('button', { type: 'button', 'aria-current': zustand.seite?.id === id ? 'page' : null, onclick: () => oeffne(id) }, s.titel));
      }
    }
  }

  // Zahl der noch nicht veröffentlichten Änderungen am Knopf oben
  async function onlineZahl() {
    try {
      const g = await api('GET', '/api/git');
      const n = g.geaendert.filter((c) => !c.datei.includes('/klein/') && !/album\.js$/.test(c.datei)).length + g.voraus;
      const z = $('#online-zahl');
      z.hidden = !(n || g.geaendert.length);
      z.textContent = n || '•';
    } catch { /* Editor gerade beschäftigt */ }
  }

  async function oeffne(id) {
    if (zustand.geaendert && !confirm('Du hast ungespeicherte Änderungen. Trotzdem wechseln und die Änderungen verwerfen?')) return;
    sauber();
    zustand.seite = zustand.schema.seiten.find((x) => x.id === id);
    zustand.offen = new Set();
    navZeichnen();
    history.replaceState(null, '', '#' + id);
    $('#inhalt').scrollTop = 0;
    try {
      if (zustand.seite.spezial === 'fotos') await fotosAnsicht();
      else if (zustand.seite.spezial === 'git') await gitAnsicht();
      else await formularAnsicht();
    } catch (e) { $('#inhalt').replaceChildren(h('div', { class: 'meldung-fehler' }, e.message)); }
    onlineZahl();
  }

  // Die Vorschau liegt auf einer anderen Adresse (Port 8080), daher neu laden über src statt über contentWindow
  function vorschauNeu() { const f = $('#vorschau-rahmen'); const u = new URL(f.src); u.searchParams.set('t', Date.now()); f.src = u.href; }

  function vorschauLaden(pfad) {
    const url = VORSCHAU + (pfad || '/');
    $('#vorschau-rahmen').src = url;
    $('#knopf-vorschau-neu').href = url;
  }

  // ------------------------------------------------------------ Formulare
  async function formularAnsicht() {
    const s = zustand.seite;
    const [daten, fotos] = await Promise.all([api('GET', '/api/inhalt/' + s.datei), api('GET', '/api/fotos')]);
    zustand.daten = daten; zustand.fotos = fotos.alben;
    zustand.speichern = formularSpeichern;
    vorschauLaden(s.vorschau);
    formularZeichnen();
  }

  function formularZeichnen() {
    const wurzel = $('#inhalt'); const scroll = wurzel.scrollTop;
    fuelle(wurzel,
      h('h1', { text: zustand.seite.titel }),
      h('p', { class: 'untertitel' }, 'Änderungen erscheinen in der Vorschau rechts, sobald du auf „Speichern“ klickst. Online geht es erst unter „Veröffentlichen“.'),
      h('details', { class: 'hinweis' }, h('summary', { text: 'Schreibweise für Links und fetten Text' }),
        h('p', {}, h('b', {}, 'Link: '), '[Text, der angeklickt wird](https://adresse.at) oder intern [Fotos](/fotos/). ', h('b', {}, 'Fett: '), '**wichtiges Wort**. Mehr gibt es nicht, und das ist Absicht.')),
      felderZeichnen(zustand.seite.felder, zustand.daten, 'w', null));
    wurzel.scrollTop = scroll;
  }

  function sichtbar(f, obj) { return !f.nurWenn || Object.entries(f.nurWenn).every(([k, v]) => !!obj[k] === !!v); }

  function felderZeichnen(felder, obj, pfad, kontext) {
    const frag = document.createDocumentFragment();
    const ids = {}; // Eingabefelder der Einträge, damit Kurznamen automatisch ausgefüllt werden können
    for (const f of felder) {
      if (!sichtbar(f, obj)) continue;
      if (f.t === 'gruppe') {
        obj[f.k] = obj[f.k] || {};
        frag.append(h('fieldset', { class: 'gruppe' }, h('legend', { text: f.l }), felderZeichnen(f.felder, obj[f.k], `${pfad}.${f.k}`, kontext)));
      } else if (f.t === 'liste') {
        frag.append(listeZeichnen(f, obj, `${pfad}.${f.k}`));
      } else {
        frag.append(feldZeichnen(f, obj, `${pfad}.${f.k}`, kontext, ids));
      }
    }
    return frag;
  }

  function feldZeichnen(f, obj, pfad, kontext, ids) {
    const id = 'f' + pfad.replace(/\W+/g, '_');
    const setze = (wert) => { obj[f.k] = wert; aenderung(); };
    const hilfe = f.hilfe ? h('p', { class: 'hilfe', id: id + '-h' }, f.hilfe) : null;
    const beschr = hilfe ? { 'aria-describedby': id + '-h' } : {};
    let eingabe;
    switch (f.t) {
      case 'text':
        eingabe = h('input', { type: 'text', id, value: obj[f.k] ?? '', ...beschr, oninput: (e) => { setze(e.target.value); if (kontext?.slugVon === f.k) slugNachziehen(obj, ids, e.target.value); } });
        eingabe.value = obj[f.k] ?? '';
        break;
      case 'id': {
        const gesperrt = f.sperreNachAnlegen && !zustand.neu.has(obj) && obj[f.k];
        eingabe = h('input', { type: 'text', id, ...beschr, disabled: gesperrt ? true : null, oninput: (e) => setze(slug(e.target.value) || '') });
        eingabe.value = obj[f.k] ?? ''; ids.id = eingabe;
        break;
      }
      case 'area':
        eingabe = h('textarea', { id, rows: f.zeilen || 3, ...beschr, oninput: (e) => setze(e.target.value) }); eingabe.value = obj[f.k] ?? '';
        break;
      case 'absaetze':
        eingabe = h('textarea', { id, rows: Math.max(4, (obj[f.k] || []).length * 3), ...beschr, oninput: (e) => setze(e.target.value.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean)) });
        eingabe.value = (obj[f.k] || []).join('\n\n');
        break;
      case 'tags':
        eingabe = h('input', { type: 'text', id, ...beschr, oninput: (e) => setze(e.target.value.split(',').map((t) => t.trim()).filter(Boolean)) });
        eingabe.value = (obj[f.k] || []).join(', ');
        break;
      case 'datum':
        eingabe = h('input', { type: 'date', id, ...beschr, oninput: (e) => setze(e.target.value) }); eingabe.value = obj[f.k] || '';
        break;
      case 'ja-nein':
        return h('div', { class: 'feld' }, h('label', { class: 'haken' }, h('input', { type: 'checkbox', checked: !!obj[f.k], onchange: (e) => { setze(e.target.checked); formularZeichnen(); } }), h('span', {}, f.l)), hilfe);
      case 'symbol':
      case 'icon': {
        eingabe = h('select', { id, ...beschr, onchange: (e) => setze(e.target.value) });
        const og = h('optgroup', { label: 'Symbole' }, zustand.schema.symbole.map((s) => h('option', { value: s }, s)));
        eingabe.append(og);
        if (f.t === 'icon') {
          eingabe.append(h('optgroup', { label: 'Bilder (assets/icons)' }, zustand.schema.icons.map((s) => h('option', { value: s }, s))));
          eingabe.append(h('optgroup', { label: 'Weitere' }, h('option', { value: '/assets/marke/logo/geoaig-icon.svg' }, 'GeoaiG-Logo')));
        }
        eingabe.value = obj[f.k] || '';
        break;
      }
      case 'bannerbild': return bannerFeld(f, obj);
      case 'albumfoto': return albumFotoFeld(f, obj, id, hilfe);
      default: eingabe = h('div', { text: '(unbekannte Feldart ' + f.t + ')' });
    }
    return h('div', { class: 'feld' }, h('label', { for: id }, f.l), eingabe, hilfe);
  }

  function slugNachziehen(obj, ids, name) {
    if (!ids.id || !zustand.neu.has(obj) || ids.id.disabled) return;
    const neu = slug(name); obj.id = neu; ids.id.value = neu;
  }

  function bannerFeld(f, obj) {
    const b = obj[f.k];
    const bild = h('img', { class: 'vorschaubild', alt: 'Aktuelles Titelbild', src: b ? '/site' + b.klein : null });
    const datei = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/tiff,image/bmp', 'aria-label': 'Neues Titelbild wählen', onchange: async (e) => {
      const d = e.target.files[0]; if (!d) return;
      status('Titelbild wird verarbeitet …');
      try {
        const neu = await api('POST', '/api/titelbild?dateiname=' + encodeURIComponent(d.name), d, true);
        obj[f.k] = neu; bild.src = '/site' + neu.klein; aenderung();
        toast('Titelbild verarbeitet (verkleinert, ohne GPS-Daten). Zum Übernehmen „Speichern“ klicken.');
      } catch (er) { toast(er.message, true); status('Titelbild fehlgeschlagen', true); }
      e.target.value = '';
    } });
    return h('div', { class: 'feld' }, h('span', { class: 'bez' }, f.l), bild, datei,
      h('p', { class: 'hilfe' }, 'Querformat, mindestens 2000 Pixel breit. Das Bild wird verkleinert und alle Metadaten (GPS, Kamera) werden entfernt. Der Text steht rechts, links sollte das Bild ruhig sein.'));
  }

  function albumFotoFeld(f, obj, id, hilfe) {
    const album = (zustand.fotos || []).find((a) => a.id === obj.id);
    const optionen = [];
    for (const t of album?.themen || []) for (const x of t.fotos) optionen.push({ wert: `${t.id}/klein/${x.datei}`, text: `${t.name}: ${x.datei}${x.text ? ' – ' + x.text : ''}`, bildtext: x.text });
    const bild = h('img', { class: 'vorschaubild', alt: '', src: obj[f.k] ? `/site/assets/fotos/${obj.id}/${obj[f.k]}` : null, hidden: obj[f.k] ? null : true });
    const sel = h('select', { id, onchange: (e) => { obj[f.k] = e.target.value; const o = optionen.find((x) => x.wert === e.target.value); if (o && !obj.titelbildAlt) obj.titelbildAlt = o.bildtext || ''; aenderung(); formularZeichnen(); } },
      h('option', { value: '' }, optionen.length ? '(kein Titelbild)' : '(noch keine Fotos in diesem Album)'),
      optionen.map((o) => h('option', { value: o.wert }, o.text)));
    sel.value = obj[f.k] || '';
    return h('div', { class: 'feld' }, h('label', { for: id }, f.l), bild, sel, hilfe);
  }

  function listeZeichnen(f, obj, pfad) {
    obj[f.k] = obj[f.k] || [];
    const liste = obj[f.k];
    const kopf = h('div', { class: 'liste-kopf', text: f.l });
    const box = h('div', { class: 'liste' }, kopf, f.hilfe ? h('p', { class: 'hilfe' }, f.hilfe) : null);
    const neuZeichnen = () => formularZeichnen();
    liste.forEach((it, i) => {
      const schluessel = `${pfad}[${i}]`;
      const titel = (f.titelFeld && String(it[f.titelFeld] || '').trim()) || `${f.einzahl || 'Eintrag'} ${i + 1}`;
      const werkzeug = (text, label, fn, extra) => h('button', { type: 'button', class: 'knopf knopf--klein ' + (extra || ''), 'aria-label': label, title: label, onclick: (e) => { e.preventDefault(); e.stopPropagation(); fn(); } }, text);
      const werkzeuge = h('span', { class: 'werkzeuge' },
        i > 0 ? werkzeug('↑', 'Nach oben', () => { [liste[i - 1], liste[i]] = [liste[i], liste[i - 1]]; aenderung(); neuZeichnen(); }) : null,
        i < liste.length - 1 ? werkzeug('↓', 'Nach unten', () => { [liste[i + 1], liste[i]] = [liste[i], liste[i + 1]]; aenderung(); neuZeichnen(); }) : null,
        werkzeug('✕', 'Entfernen', () => {
          const hinweis = f.loeschHinweis ? '\n\n' + f.loeschHinweis : '';
          if (confirm(`„${titel}“ wirklich entfernen?${hinweis}`)) { liste.splice(i, 1); aenderung(); neuZeichnen(); }
        }, 'knopf--gefahr'));
      const det = h('details', { class: 'eintrag', open: zustand.offen.has(schluessel) ? true : null, ontoggle: (e) => { if (e.target.open) zustand.offen.add(schluessel); else zustand.offen.delete(schluessel); } },
        h('summary', {}, h('span', { class: 'zusammen', text: titel }), werkzeuge),
        h('div', { class: 'koerper' }, felderZeichnen(f.item, it, schluessel, f)));
      box.append(det);
    });
    box.append(h('button', { type: 'button', class: 'knopf knopf--klein neu-knopf', onclick: () => {
      const neu = JSON.parse(JSON.stringify(f.neu || {}));
      if (f.slugVon) neu.id = eindeutig(slug(neu[f.slugVon]) || 'neu', liste.map((x) => x.id));
      zustand.neu.add(neu); liste.push(neu);
      zustand.offen.add(`${pfad}[${liste.length - 1}]`);
      aenderung(); neuZeichnen();
    } }, '+ ' + (f.einzahl || 'Eintrag') + ' hinzufügen'));
    return box;
  }
  const eindeutig = (basis, vorhanden) => { let n = basis, i = 2; while (vorhanden.includes(n)) n = `${basis}-${i++}`; return n; };

  async function formularSpeichern() {
    const daten = zustand.daten;
    // Termine nach Datum ordnen
    (function sortieren(felder, obj) {
      for (const f of felder) {
        if (f.t === 'gruppe' && obj[f.k]) sortieren(f.felder, obj[f.k]);
        if (f.t === 'liste' && obj[f.k]) {
          if (f.sortiere) obj[f.k].sort((a, b) => String(a[f.sortiere]).localeCompare(String(b[f.sortiere])));
          obj[f.k].forEach((it) => sortieren(f.item, it));
        }
      }
    })(zustand.seite.felder, daten);
    const erg = await api('PUT', '/api/inhalt/' + zustand.seite.datei, daten);
    sauber(); zustand.neu = new WeakSet(); formularZeichnen();
    vorschauNeu();
    status('Gespeichert');
    if (erg.pruefung?.fehler?.length) toast('Achtung:\n' + erg.pruefung.fehler.join('\n'), true);
    else if (erg.pruefung?.warnungen?.length) toast('Hinweis:\n' + erg.pruefung.warnungen.join('\n'));
    else toast('Gespeichert. Die Vorschau ist aktualisiert.');
  }

  // ------------------------------------------------------------ Fotos verwalten
  async function fotosAnsicht() {
    const [{ alben }, inhalt] = await Promise.all([api('GET', '/api/fotos'), api('GET', '/api/inhalt/fotos')]);
    zustand.fotoAlben = alben; zustand.fotosJson = inhalt;
    zustand.fotoAlbumFolgt = inhalt.alben.filter((a) => a.kommend);
    zustand.fotoAlbum = zustand.fotoAlbum && alben.some((a) => a.id === zustand.fotoAlbum) ? zustand.fotoAlbum : alben[0]?.id;
    zustand.speichern = fotosSpeichern;
    fotosZeichnen();
  }

  function fotosZeichnen() {
    const wurzel = $('#inhalt'); const scroll = wurzel.scrollTop;
    const alben = zustand.fotoAlben;
    const folgt = zustand.fotoAlbumFolgt.length ? h('div', { class: 'hinweis' }, h('b', {}, 'Noch ohne eigene Seite: '),
      zustand.fotoAlbumFolgt.map((a) => h('button', { type: 'button', class: 'knopf knopf--klein', style: 'margin:0 6px 4px 0', onclick: () => freischalten(a.id) }, `${a.titel} freischalten`)),
      h('p', { class: 'hilfe' }, 'Ein Album kommt hier erst zum Hochladen von Fotos vor, wenn es eine Seite hat. „Freischalten“ legt die Seite mit einem Thema an. Die Titel änderst du danach unter „Fotos & Alben“.')) : null;
    if (!alben.length) { fuelle(wurzel, h('h1', { text: 'Fotos verwalten' }), folgt, h('p', {}, 'Es gibt noch kein Album mit eigener Seite. Lege unter „Fotos & Alben“ ein Album an oder schalte oben eines frei.')); return; }
    const album = alben.find((a) => a.id === zustand.fotoAlbum);
    vorschauLaden(`/fotos/${album.id}/`);
    const wahl = h('select', { id: 'album-wahl', 'aria-label': 'Album', onchange: (e) => { if (zustand.geaendert && !confirm('Ungespeicherte Änderungen an Fotos verwerfen?')) { e.target.value = zustand.fotoAlbum; return; } sauber(); zustand.fotoAlbum = e.target.value; fotosAnsicht(); } },
      alben.map((a) => h('option', { value: a.id }, a.titel)));
    wahl.value = album.id;
    const titel = (zustand.fotosJson.alben.find((a) => a.id === album.id) || {}).titelbild || '';
    fuelle(wurzel,
      h('h1', { text: 'Fotos verwalten' }),
      h('p', { class: 'untertitel' }, 'Fotos hochladen, Bildtexte ändern, Reihenfolge festlegen und löschen. Beim Hochladen werden die Fotos verkleinert und GPS- und Kameradaten entfernt. Bitte nur Fotos ohne erkennbare Personen.'),
      h('div', { class: 'feld' }, h('label', { for: 'album-wahl' }, 'Album'), wahl),
      folgt,
      album.themen.length ? null : h('p', { class: 'leer' }, 'Dieses Album hat noch kein Thema. Lege unter „Fotos & Alben“ ein Thema an.'),
      album.themen.map((t) => themaZeichnen(album, t, titel)));
    wurzel.scrollTop = scroll;
  }

  function themaZeichnen(album, t, titelbild) {
    t.fotos.forEach((f) => { f._lokal = f._lokal || { text: f.text, c: f.c || '', weg: false }; });
    const raster = h('div', { class: 'raster' });
    const textVorgabe = h('input', { type: 'text', value: t.name, 'aria-label': 'Bildtext für neue Fotos' });
    textVorgabe.value = t.name;
    const urheberVorgabe = h('input', { type: 'text', placeholder: 'z. B. © Max Muster (leer = von mir)', 'aria-label': 'Copyright für neue Fotos', oninput: (e) => { t._neuC = e.target.value; } });
    urheberVorgabe.value = t._neuC || '';
    t.fotos.forEach((f, i) => {
      const ist = titelbild === `${t.id}/klein/${f.datei}`;
      const eingabe = h('input', { type: 'text', 'aria-label': 'Bildtext', placeholder: 'Bildtext (leer = keiner)', disabled: f._lokal.weg ? true : null, oninput: (e) => { f._lokal.text = e.target.value; t._dirty = true; aenderung(); } });
      eingabe.value = f._lokal.text;
      const urheber = h('input', { type: 'text', 'aria-label': 'Copyright', placeholder: '© Urheber (leer = von mir)', disabled: f._lokal.weg ? true : null, oninput: (e) => { f._lokal.c = e.target.value; t._dirty = true; aenderung(); } });
      urheber.value = f._lokal.c;
      raster.append(h('div', { class: 'foto' + (f._lokal.weg ? ' entfernen' : '') },
        h('img', { src: `/site/assets/fotos/${album.id}/${t.id}/klein/${f.datei}`, alt: f.text || f.datei, loading: 'lazy' }),
        h('div', { class: 'unten' }, eingabe, urheber,
          ist ? h('span', { class: 'titel-marke' }, '★ Albumtitel') : null,
          h('div', { class: 'reihe' },
            i > 0 ? h('button', { type: 'button', class: 'knopf knopf--klein', 'aria-label': 'Nach vorn', onclick: () => { [t.fotos[i - 1], t.fotos[i]] = [t.fotos[i], t.fotos[i - 1]]; t._dirty = true; aenderung(); fotosZeichnen(); } }, '←') : null,
            i < t.fotos.length - 1 ? h('button', { type: 'button', class: 'knopf knopf--klein', 'aria-label': 'Nach hinten', onclick: () => { [t.fotos[i + 1], t.fotos[i]] = [t.fotos[i], t.fotos[i + 1]]; t._dirty = true; aenderung(); fotosZeichnen(); } }, '→') : null,
            f._lokal.weg
              ? h('button', { type: 'button', class: 'knopf knopf--klein', onclick: () => { f._lokal.weg = false; fotosZeichnen(); } }, 'Doch behalten')
              : h('button', { type: 'button', class: 'knopf knopf--klein knopf--gefahr', 'aria-label': 'Foto löschen', onclick: () => { f._lokal.weg = true; t._dirty = true; aenderung(); fotosZeichnen(); } }, '✕'),
            !ist && !f._lokal.weg ? h('button', { type: 'button', class: 'knopf knopf--klein', title: 'Als Titelbild der Albumkarte verwenden', onclick: () => albumTitel(album.id, `${t.id}/klein/${f.datei}`, f._lokal.text) }, '★') : null))));
    });
    const datei = h('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/tiff,image/bmp', onchange: (e) => hochladen(album, t, [...e.target.files], textVorgabe.value, urheberVorgabe.value) });
    const ablage = h('label', { class: 'ablage', ondragover: (e) => { e.preventDefault(); ablage.classList.add('drueber'); }, ondragleave: () => ablage.classList.remove('drueber'),
      ondrop: (e) => { e.preventDefault(); ablage.classList.remove('drueber'); hochladen(album, t, [...e.dataTransfer.files], textVorgabe.value, urheberVorgabe.value); } },
      'Fotos hierher ziehen oder zum Auswählen klicken (JPG, PNG)', datei);
    return h('section', { class: 'themen-abschnitt' }, h('h2', { text: `${t.name} (${t.fotos.filter((f) => !f._lokal.weg).length})` }),
      t.fotos.length ? raster : h('p', { class: 'leer' }, 'Noch keine Fotos.'),
      h('div', { class: 'feld' }, h('label', {}, 'Bildtext für neue Fotos'), textVorgabe),
      h('div', { class: 'feld' }, h('label', {}, 'Copyright für neue Fotos (optional)'), urheberVorgabe,
        h('p', { class: 'hilfe' }, 'Nur für Fotos, die nicht von dir sind. Der Text erscheint klein unten rechts auf dem Foto. Leer lassen bei eigenen Fotos.')),
      ablage);
  }

  async function hochladen(album, t, dateien, text, urheber = '') {
    dateien = dateien.filter((d) => /\.(jpe?g|png|tiff?|bmp)$/i.test(d.name));
    if (!dateien.length) { toast('Bitte JPG- oder PNG-Dateien wählen. HEIC bitte vorher als JPG exportieren.', true); return; }
    let n = 0;
    for (const d of dateien) {
      n++; status(`Verarbeite Foto ${n} von ${dateien.length}: ${d.name} …`);
      try {
        const erg = await api('POST', `/api/foto?album=${album.id}&thema=${t.id}&dateiname=${encodeURIComponent(d.name)}&text=${encodeURIComponent(text)}&copyright=${encodeURIComponent(urheber)}`, d, true);
        for (const f of erg.fotos) if (!t.fotos.some((x) => x.datei === f.datei)) t.fotos.push(f);
      } catch (e) { toast(`${d.name}: ${e.message}`, true); }
    }
    status(`${n} Foto(s) verarbeitet`); toast('Fotos hochgeladen. Sie sind sofort in der Vorschau. Ändere Texte und Reihenfolge nach Belieben und klicke dann auf „Speichern“.');
    vorschauNeu();
    fotosZeichnen();
  }

  async function freischalten(id) {
    try {
      const inhalt = await api('GET', '/api/inhalt/fotos');
      const a = inhalt.alben.find((x) => x.id === id);
      a.kommend = false;
      if (!a.themen || !a.themen.length) a.themen = [{ id: 'fotos', name: 'Fotos', text: '' }];
      a.seitenBeschreibung = a.seitenBeschreibung || `Fotos: ${a.titel}`;
      await api('PUT', '/api/inhalt/fotos', inhalt);
      zustand.fotoAlbum = id; toast(`„${a.titel}“ hat jetzt eine eigene Seite. Du kannst Fotos hochladen.`);
      await fotosAnsicht();
    } catch (e) { toast(e.message, true); }
  }

  async function albumTitel(albumId, wert, text) {
    try {
      const inhalt = await api('GET', '/api/inhalt/fotos');
      const a = inhalt.alben.find((x) => x.id === albumId); a.titelbild = wert; if (!a.titelbildAlt) a.titelbildAlt = text || '';
      await api('PUT', '/api/inhalt/fotos', inhalt);
      zustand.fotosJson = inhalt; toast('Titelbild des Albums gesetzt.'); fotosZeichnen();
    } catch (e) { toast(e.message, true); }
  }

  async function fotosSpeichern() {
    for (const a of zustand.fotoAlben) for (const t of a.themen) {
      if (!t._dirty) continue;
      const liste = t.fotos.filter((f) => !f._lokal.weg).map((f) => ({ datei: f.datei, text: f._lokal.text, c: f._lokal.c }));
      const erg = await api('PUT', `/api/fotos/${a.id}/${t.id}`, { fotos: liste });
      t.fotos = erg.fotos;
    }
    sauber();
    await fotosAnsicht();
    vorschauNeu();
    status('Gespeichert'); toast('Fotos gespeichert.');
  }

  // ------------------------------------------------------------ Veröffentlichen
  async function gitAnsicht() {
    zustand.speichern = null;
    vorschauLaden('/');
    const [g, p] = await Promise.all([api('GET', '/api/git'), api('GET', '/api/pruefung')]);
    const gruppen = { texte: [], fotos: 0, seiten: [], sonst: [] };
    for (const c of g.geaendert) {
      if (c.datei.startsWith('inhalt/')) gruppen.texte.push(c.datei.replace('inhalt/', '').replace('.json', ''));
      else if (c.datei.startsWith('assets/fotos/') && c.datei.endsWith('.jpg') && !c.datei.includes('/klein/')) gruppen.fotos++;
      else if (c.datei.startsWith('assets/fotos/')) continue;
      else if (/\.html$/.test(c.datei)) gruppen.seiten.push(c.datei);
      else gruppen.sonst.push(`${c.status} ${c.datei}`);
    }
    const nichts = !g.geaendert.length && !g.voraus;
    const nachricht = h('input', { type: 'text', id: 'nachricht', value: 'Inhalte aktualisiert' }); nachricht.value = 'Inhalte aktualisiert';
    const log = h('div', { class: 'ablauf', hidden: true });
    const knopf = h('button', { type: 'button', class: 'knopf knopf--primaer', disabled: nichts || p.fehler.length ? true : null, onclick: async () => {
      if (zustand.geaendert) { toast('Bitte erst speichern.', true); return; }
      if (!confirm('Jetzt auf georgaigner.net veröffentlichen? Danach kann jeder die Änderungen sehen.')) return;
      knopf.disabled = true; status('Veröffentliche …');
      try {
        const erg = await api('POST', '/api/veroeffentlichen', { nachricht: nachricht.value });
        log.hidden = false; log.textContent = erg.protokoll;
        status(''); toast(erg.nichts ? 'Es gab nichts Neues.' : 'Veröffentlicht. In ein bis zwei Minuten ist es auf georgaigner.net zu sehen.');
        if (!erg.nichts) setTimeout(() => oeffne('veroeffentlichen'), 2500);
      } catch (e) { log.hidden = false; log.textContent = e.message; status('Veröffentlichen fehlgeschlagen', true); knopf.disabled = false; }
    } }, 'Jetzt veröffentlichen');
    fuelle($('#inhalt'),
      h('h1', { text: 'Veröffentlichen' }),
      h('p', { class: 'untertitel' }, 'Hier gehen deine Änderungen live auf georgaigner.net. Schau sie dir vorher in der Vorschau an.'),
      p.fehler.length ? h('div', { class: 'meldung-fehler' }, h('b', {}, 'Das muss erst behoben werden:'), h('ul', {}, p.fehler.map((x) => h('li', {}, x)))) : null,
      p.warnungen.length ? h('div', { class: 'meldung-warn' }, h('b', {}, 'Bitte kurz prüfen:'), h('ul', {}, p.warnungen.map((x) => h('li', {}, x)))) : null,
      nichts ? h('div', { class: 'meldung-ok' }, 'Alles ist schon veröffentlicht. Es gibt keine neuen Änderungen.') : h('div', {},
        h('h2', {}, 'Das wird veröffentlicht'),
        h('ul', { class: 'liste-aenderungen' },
          gruppen.texte.length ? h('li', {}, 'Texte geändert: ' + gruppen.texte.join(', ')) : null,
          gruppen.fotos ? h('li', {}, `Fotos: ${gruppen.fotos} neue oder geänderte Dateien`) : null,
          gruppen.seiten.length ? h('li', {}, `${gruppen.seiten.length} Seite(n) neu erzeugt`) : null,
          g.voraus ? h('li', {}, `${g.voraus} bereits gespeicherte Änderung(en), die noch nicht bei GitHub sind`) : null,
          gruppen.sonst.map((x) => h('li', {}, 'Sonstiges: ' + x))),
        gruppen.sonst.length ? h('p', { class: 'hilfe' }, 'Unter „Sonstiges“ stehen Programmdateien der Website oder des Editors (zum Beispiel Layout oder Funktionen, die im Chat geändert wurden). Sie werden mit hochgeladen.') : null),
      h('div', { class: 'feld' }, h('label', { for: 'nachricht' }, 'Kurze Notiz zur Änderung (für dich, nicht öffentlich sichtbar)'), nachricht),
      knopf, log);
  }

  // ------------------------------------------------------------ Start
  async function start() {
    try {
      zustand.schema = await api('GET', '/api/schema');
      const id = location.hash.slice(1);
      zustand.seite = zustand.schema.seiten.find((x) => x.id === id) || zustand.schema.seiten[0];
      navZeichnen();
      await oeffne(zustand.seite.id);
    } catch (e) { $('#inhalt').replaceChildren(h('div', { class: 'meldung-fehler' }, e.message)); }
  }

  $('#knopf-online').addEventListener('click', () => oeffne('veroeffentlichen'));
  setInterval(onlineZahl, 15000);
  window.addEventListener('focus', onlineZahl);

  $('#knopf-speichern').addEventListener('click', async () => {
    if (!zustand.speichern) return;
    const k = $('#knopf-speichern'); k.disabled = true; status('Speichere …');
    try { await zustand.speichern(); } catch (e) { k.disabled = false; status('Speichern fehlgeschlagen', true); toast(e.message, true); }
  });
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); $('#knopf-speichern').click(); } });
  $('#knopf-vorschau-an').addEventListener('click', (e) => {
    const an = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(an));
    $('#rahmen').classList.toggle('ohne-vorschau', !an);
  });
  start();
})();
