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
    if (!r.ok) {
      // Die Oberfläche ist neuer als das laufende Programm: nach Änderungen am Editor hilft nur ein Neustart
      const veraltet = daten?.fehler === 'Unbekannte Adresse.';
      const e = new Error(veraltet ? 'Der Editor läuft noch mit dem alten Stand. Schließe das schwarze Fenster und starte „Editor starten.cmd“ neu.' : daten?.fehler || `Fehler ${r.status}`);
      e.daten = daten; throw e;
    }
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
    const gruppen = [['Seiten', ['start', 'fotos', 'musik', 'it', 'kontakt']], ['Fotos', ['fotos-verwalten']], ['Rechtliches', ['offenlegung', 'datenschutz', 'allgemein']], ['Online', ['veroeffentlichen', 'zugriffe']]];
    for (const [titel, ids] of gruppen) {
      nav.append(h('h2', { text: titel }));
      for (const id of ids) {
        const s = zustand.schema.seiten.find((x) => x.id === id);
        if (!s) continue; // das laufende Programm kennt den Bereich noch nicht (Neustart nötig)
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
      else if (zustand.seite.spezial === 'zugriffe') await zugriffeAnsicht();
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
      case 'screenshot': return screenshotFeld(f, obj);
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

  function screenshotFeld(f, obj) {
    const b = obj[f.k];
    const datei = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/bmp', 'aria-label': `Screenshot für ${obj.name || 'dieses Projekt'} wählen`, onchange: async (e) => {
      const d = e.target.files[0]; if (!d) return;
      status('Screenshot wird verarbeitet …');
      try {
        obj[f.k] = await api('POST', `/api/screenshot?name=${encodeURIComponent(obj.id || slug(obj.name) || 'app')}&dateiname=${encodeURIComponent(d.name)}`, d, true);
        aenderung(); formularZeichnen();
        toast('Screenshot übernommen. Zum Speichern „Speichern“ klicken.');
      } catch (er) { toast(er.message, true); status('Screenshot fehlgeschlagen', true); e.target.value = ''; }
    } });
    return h('div', { class: 'feld' }, h('span', { class: 'bez' }, f.l),
      b ? h('img', { class: 'vorschaubild', alt: 'Aktueller Screenshot', src: '/site' + b.klein }) : null,
      datei,
      b ? h('p', {}, h('button', { type: 'button', class: 'knopf knopf--klein knopf--gefahr', onclick: () => { delete obj[f.k]; aenderung(); formularZeichnen(); } }, 'Screenshot entfernen')) : null,
      h('p', { class: 'hilfe' }, 'Der Screenshot ist öffentlich. Prüfe vorher, dass keine Namen, E-Mail-Adressen, Ordnerpfade, Netzwerk- oder Serveradressen und kein genauer Standort zu sehen sind.'));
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
    zustand.auswahl = new Set(); // angeklickte Fotos, Schlüssel „thema/datei“
    menueZu(); ablageLeisteZu();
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
      h('p', { class: 'untertitel' }, 'Fotos hochladen, Bildtexte ändern, Reihenfolge festlegen und löschen. Beim Hochladen werden die Fotos verkleinert und alle Metadaten samt GPS aus den Bilddateien entfernt. Aufnahmezeit, Kamera, Objektiv, Brennweite und Belichtung merkt sich der Editor getrennt und zeigt sie auf der Website unter „i“. Bitte nur Fotos ohne erkennbare Personen.'),
      h('p', { class: 'hilfe' }, 'In ein anderes Thema verschieben: Foto auf ein Thema ziehen, oder rechte Maustaste bzw. „⇄“. Für mehrere Fotos erst die Bilder anklicken.'),
      h('div', { class: 'feld' }, h('label', { for: 'album-wahl' }, 'Album'), wahl),
      folgt,
      album.themen.length ? nachtragenKasten(album) : null,
      album.themen.length ? null : h('p', { class: 'leer' }, 'Dieses Album hat noch kein Thema. Lege unter „Fotos & Alben“ ein Thema an.'),
      album.themen.map((t) => themaZeichnen(album, t, titel)));
    wurzel.scrollTop = scroll;
  }

  function themaZeichnen(album, t, titelbild) {
    t.fotos.forEach((f) => { f._lokal = f._lokal || { text: f.text, c: f.c || '', weg: false }; });
    const raster = h('div', { class: 'raster' });
    const textVorgabe = h('input', { type: 'text', 'aria-label': 'Bildtext für neue Fotos', placeholder: 'leer = kein Bildtext', oninput: (e) => { t._neuText = e.target.value; } });
    textVorgabe.value = t._neuText || '';
    const urheberVorgabe = h('input', { type: 'text', placeholder: 'z. B. © Max Muster (leer = von mir)', 'aria-label': 'Copyright für neue Fotos', oninput: (e) => { t._neuC = e.target.value; } });
    urheberVorgabe.value = t._neuC || '';
    t.fotos.forEach((f, i) => {
      const ist = titelbild === `${t.id}/klein/${f.datei}`;
      const eingabe = h('input', { type: 'text', 'aria-label': 'Bildtext', placeholder: 'Bildtext (leer = keiner)', disabled: f._lokal.weg ? true : null, oninput: (e) => { f._lokal.text = e.target.value; t._dirty = true; aenderung(); } });
      eingabe.value = f._lokal.text;
      const urheber = h('input', { type: 'text', 'aria-label': 'Copyright', placeholder: '© Urheber (leer = von mir)', disabled: f._lokal.weg ? true : null, oninput: (e) => { f._lokal.c = e.target.value; t._dirty = true; aenderung(); } });
      urheber.value = f._lokal.c;
      const schluessel = `${t.id}/${f.datei}`;
      const bild = h('img', { src: `/site/assets/fotos/${album.id}/${t.id}/klein/${f.datei}`, alt: f.text || f.datei, loading: 'lazy', title: `${f.datei}\nAnklicken zum Auswählen, ziehen zum Verschieben`,
        draggable: f._lokal.weg ? 'false' : 'true',
        onclick: () => { if (f._lokal.weg) return; if (!zustand.auswahl.delete(schluessel)) zustand.auswahl.add(schluessel); karte.classList.toggle('gewaehlt', zustand.auswahl.has(schluessel)); },
        ondragstart: (e) => {
          const keys = zustand.auswahl.has(schluessel) ? [...zustand.auswahl] : [schluessel];
          zustand.gezogen = keys;
          e.dataTransfer.setData('application/x-foto', JSON.stringify(keys));
          e.dataTransfer.effectAllowed = 'move';
          setTimeout(() => ablageLeiste(album), 0);
        },
        ondragend: () => ablageLeisteZu() });
      const menue = (x, y) => verschiebeMenue(album, zustand.auswahl.has(schluessel) ? [...zustand.auswahl] : [schluessel], x, y);
      const karte = h('div', { class: 'foto' + (f._lokal.weg ? ' entfernen' : '') + (zustand.auswahl.has(schluessel) ? ' gewaehlt' : ''),
        oncontextmenu: (e) => { if (e.target.tagName === 'INPUT' || f._lokal.weg) return; e.preventDefault(); menue(e.clientX, e.clientY); } },
        bild,
        h('div', { class: 'unten' }, eingabe, urheber,
          ist ? h('span', { class: 'titel-marke' }, '★ Albumtitel') : null,
          h('div', { class: 'reihe' },
            i > 0 ? h('button', { type: 'button', class: 'knopf knopf--klein', 'aria-label': 'Nach vorn', onclick: () => { [t.fotos[i - 1], t.fotos[i]] = [t.fotos[i], t.fotos[i - 1]]; t._dirty = true; aenderung(); fotosZeichnen(); } }, '←') : null,
            i < t.fotos.length - 1 ? h('button', { type: 'button', class: 'knopf knopf--klein', 'aria-label': 'Nach hinten', onclick: () => { [t.fotos[i + 1], t.fotos[i]] = [t.fotos[i], t.fotos[i + 1]]; t._dirty = true; aenderung(); fotosZeichnen(); } }, '→') : null,
            f._lokal.weg
              ? h('button', { type: 'button', class: 'knopf knopf--klein', onclick: () => { f._lokal.weg = false; fotosZeichnen(); } }, 'Doch behalten')
              : h('button', { type: 'button', class: 'knopf knopf--klein knopf--gefahr', 'aria-label': 'Foto löschen', onclick: () => { f._lokal.weg = true; t._dirty = true; aenderung(); fotosZeichnen(); } }, '✕'),
            !ist && !f._lokal.weg ? h('button', { type: 'button', class: 'knopf knopf--klein', title: 'Als Titelbild der Albumkarte verwenden', onclick: () => albumTitel(album.id, `${t.id}/klein/${f.datei}`, f._lokal.text) }, '★') : null,
            f._lokal.weg ? null : h('button', { type: 'button', class: 'knopf knopf--klein', title: 'In ein anderes Thema verschieben', 'aria-label': 'Foto verschieben', onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); menue(r.left, r.bottom + 4); } }, '⇄'))));
      raster.append(karte);
    });
    const datei = h('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/tiff,image/bmp', onchange: (e) => hochladen(album, t, [...e.target.files], textVorgabe.value, urheberVorgabe.value) });
    // Ein gezogenes Foto aus der Seite ist kein Upload: dann übernimmt das Thema selbst
    const ablage = h('label', { class: 'ablage', ondragover: (e) => { if (istFotoZug(e)) return; e.preventDefault(); ablage.classList.add('drueber'); }, ondragleave: () => ablage.classList.remove('drueber'),
      ondrop: (e) => { if (istFotoZug(e)) return; e.preventDefault(); ablage.classList.remove('drueber'); hochladen(album, t, [...e.dataTransfer.files], textVorgabe.value, urheberVorgabe.value); } },
      'Fotos hierher ziehen oder zum Auswählen klicken (JPG, PNG)', datei);
    return h('section', { class: 'themen-abschnitt', ...zielFuer(album, album.id, t.id) }, h('h2', { text: `${t.name} (${t.fotos.filter((f) => !f._lokal.weg).length})` }),
      t.fotos.length ? raster : h('p', { class: 'leer' }, 'Noch keine Fotos.'),
      h('div', { class: 'feld' }, h('label', {}, 'Bildtext für neue Fotos'), textVorgabe),
      h('div', { class: 'feld' }, h('label', {}, 'Copyright für neue Fotos (optional)'), urheberVorgabe,
        h('p', { class: 'hilfe' }, 'Nur für Fotos, die nicht von dir sind. Der Text erscheint klein unten rechts auf dem Foto. Leer lassen bei eigenen Fotos.')),
      ablage);
  }

  // ---- Fotos zwischen Themen verschieben
  const istFotoZug = (e) => [...e.dataTransfer.types].includes('application/x-foto');

  // Ereignisse für ein Ablageziel (Themenabschnitt oder Feld in der Leiste)
  const zielFuer = (album, zielAlbum, zielThema) => ({
    ondragover: (e) => { if (!istFotoZug(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; e.currentTarget.classList.add('ziel'); },
    ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('ziel'); },
    ondrop: (e) => {
      if (!istFotoZug(e)) return;
      e.preventDefault(); e.currentTarget.classList.remove('ziel');
      const keys = zustand.gezogen || []; ablageLeisteZu();
      verschieben(album, keys, zielAlbum, zielThema);
    },
  });

  // Während des Ziehens stehen alle Themen oben bereit, damit man nicht scrollen muss
  function ablageLeiste(album) {
    ablageLeisteZu();
    document.body.append(h('div', { class: 'zugleiste', id: 'zugleiste' }, h('b', {}, 'Verschieben nach:'),
      album.themen.map((t) => h('div', { class: 'zugziel', ...zielFuer(album, album.id, t.id) }, t.name)),
      album.themen.length < 2 ? h('span', {}, 'Dieses Album hat nur ein Thema. Neue Themen legst du unter „Fotos & Alben“ an.') : null));
  }
  function ablageLeisteZu() { document.getElementById('zugleiste')?.remove(); }

  function menueZu() { document.getElementById('menue')?.remove(); }
  function verschiebeMenue(album, keys, x, y) {
    menueZu();
    const quellen = new Set(keys.map((k) => k.split('/')[0]));
    const eintrag = (a, t, text) => h('button', { type: 'button', role: 'menuitem', onclick: () => { menueZu(); verschieben(album, keys, a, t); } }, text);
    const hier = album.themen.filter((t) => quellen.size > 1 || !quellen.has(t.id)).map((t) => eintrag(album.id, t.id, t.name));
    const andere = zustand.fotoAlben.filter((a) => a.id !== album.id && a.themen.length)
      .flatMap((a) => [h('div', { class: 'menue-titel' }, a.titel), ...a.themen.map((t) => eintrag(a.id, t.id, t.name))]);
    const menue = h('div', { class: 'menue', id: 'menue', role: 'menu' },
      h('div', { class: 'menue-kopf' }, keys.length > 1 ? `${keys.length} Fotos verschieben nach` : 'Foto verschieben nach'),
      hier.length ? hier : h('p', {}, 'Kein anderes Thema in diesem Album. Neue Themen legst du unter „Fotos & Alben“ an.'),
      andere);
    document.body.append(menue);
    menue.style.left = Math.max(8, Math.min(x, innerWidth - menue.offsetWidth - 8)) + 'px';
    menue.style.top = Math.max(8, Math.min(y, innerHeight - menue.offsetHeight - 8)) + 'px';
    menue.querySelector('button')?.focus();
  }
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#menue')) menueZu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menueZu(); });
  // Ein daneben fallen gelassenes Foto soll der Browser nicht als Seite öffnen
  for (const art of ['dragover', 'drop']) document.addEventListener(art, (e) => { if (istFotoZug(e)) e.preventDefault(); });

  // Wird sofort gespeichert. Ungespeicherte Bildtexte, Reihenfolge und Löschmarken bleiben erhalten.
  async function verschieben(album, keys, zielAlbum, zielThema) {
    const jeThema = {};
    for (const k of keys) { const [thema, datei] = k.split('/'); if (album.id !== zielAlbum || thema !== zielThema) (jeThema[thema] = jeThema[thema] || []).push(datei); }
    if (!Object.keys(jeThema).length) return;
    const ziel = zustand.fotoAlben.find((a) => a.id === zielAlbum).themen.find((t) => t.id === zielThema);
    let anzahl = 0;
    status('Verschiebe …');
    try {
      for (const [thema, dateien] of Object.entries(jeThema)) {
        const erg = await api('POST', '/api/foto-verschieben', { von: { album: album.id, thema }, nach: { album: zielAlbum, thema: zielThema }, dateien });
        const quelle = album.themen.find((t) => t.id === thema);
        for (const { alt, foto } of erg.verschoben) {
          const i = quelle.fotos.findIndex((f) => f.datei === alt);
          const [vorher] = quelle.fotos.splice(i, 1);
          const lokal = vorher._lokal || { text: foto.text, c: foto.c || '', weg: false };
          ziel.fotos.push({ ...foto, _lokal: lokal });
          if (lokal.text !== foto.text || lokal.c !== (foto.c || '')) { ziel._dirty = true; aenderung(); }
          anzahl++;
        }
      }
      status(zustand.geaendert ? 'Ungespeicherte Änderungen' : '');
      toast(`${anzahl} Foto(s) nach „${ziel.name}“ verschoben.`);
    } catch (e) { status('Verschieben fehlgeschlagen', true); toast(e.message, true); }
    zustand.auswahl.clear();
    zustand.fotosJson = await api('GET', '/api/inhalt/fotos');
    vorschauNeu(); fotosZeichnen(); onlineZahl();
  }

  // ---- Aufnahmedaten für schon hochgeladene Fotos aus den Originalen nachtragen
  function nachtragenKasten(album) {
    const alle = album.themen.flatMap((t) => t.fotos);
    const mit = alle.filter((f) => f.info).length;
    const datei = h('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/tiff,image/bmp', onchange: (e) => nachtragen(album, [...e.target.files]) });
    const ablage = h('label', { class: 'ablage', ondragover: (e) => { if (istFotoZug(e)) return; e.preventDefault(); ablage.classList.add('drueber'); }, ondragleave: () => ablage.classList.remove('drueber'),
      ondrop: (e) => { if (istFotoZug(e)) return; e.preventDefault(); ablage.classList.remove('drueber'); nachtragen(album, [...e.dataTransfer.files]); } },
      'Originale hierher ziehen oder zum Auswählen klicken', datei);
    return h('details', { class: 'nachtragen' }, h('summary', {}, `Aufnahmedaten nachtragen (${mit} von ${alle.length} Fotos haben welche)`),
      h('p', { class: 'hilfe' }, 'Für Fotos, die schon hochgeladen sind: Wähle die Originaldateien dieses Albums. Es werden nur Aufnahmezeit, Kamera, Objektiv, Brennweite, ISO, Blende, Verschlusszeit und Blitz gelesen. Die Bilder auf der Website bleiben, wie sie sind. Zugeordnet wird über den Dateinamen.'),
      ablage);
  }

  async function nachtragen(album, dateien) {
    dateien = dateien.filter((d) => /\.(jpe?g|png|tiff?|bmp)$/i.test(d.name));
    if (!dateien.length) { toast('Bitte JPG-Dateien wählen.', true); return; }
    let n = 0, ergaenzt = 0, unbekannt = 0, leer = 0, fehler = 0;
    for (const d of dateien) {
      n++; status(`Lese Aufnahmedaten ${n} von ${dateien.length}: ${d.name} …`);
      try {
        const erg = await api('POST', `/api/foto-info?album=${album.id}&dateiname=${encodeURIComponent(d.name)}`, d, true);
        if (!erg.gefunden) unbekannt++; else if (!erg.hatDaten) leer++; else ergaenzt++;
        for (const x of erg.treffer) { const f = album.themen.find((t) => t.id === x.thema)?.fotos.find((y) => y.datei === x.datei); if (f) f.info = x.info; }
      } catch (e) { fehler++; toast(`${d.name}: ${e.message}`, true); }
    }
    status(zustand.geaendert ? 'Ungespeicherte Änderungen' : '');
    toast(`Aufnahmedaten ergänzt: ${ergaenzt}` + (unbekannt ? `\nKein Foto mit diesem Namen im Album: ${unbekannt}` : '') + (leer ? `\nOhne Aufnahmedaten in der Datei: ${leer}` : '') + (fehler ? `\nFehler: ${fehler}` : ''));
    vorschauNeu(); fotosZeichnen(); onlineZahl();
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
      const geloescht = t.fotos.filter((f) => f._lokal.weg).map((f) => f.datei);
      const erg = await api('PUT', `/api/fotos/${a.id}/${t.id}`, { fotos: liste, geloescht });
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

  // ------------------------------------------------------------ Zugriffe
  const SEITENNAMEN = { '/': 'Startseite', '/fotos/': 'Fotos', '/musik/': 'Musik & Chor', '/it/': 'IT', '/kontakt/': 'Kontakt', '/offenlegung/': 'Offenlegung', '/datenschutz/': 'Datenschutz' };
  let zugriffeTage = 30;

  function rangliste(titel, zeilen, leer) {
    const max = Math.max(1, ...zeilen.map((z) => z.zahl));
    return h('section', { class: 'rang' }, h('h2', { text: titel }),
      zeilen.length ? h('ol', {}, zeilen.map((z) => h('li', {},
        h('span', { class: 'rang-balken', style: `width:${(z.zahl / max) * 100}%` }),
        h('span', { class: 'rang-name', title: z.tipp || z.name || leer }, z.name || leer),
        h('b', {}, z.zahl.toLocaleString('de-AT'))))) : h('p', { class: 'leer' }, 'Noch nichts.'));
  }

  async function zugriffeAnsicht() {
    zustand.speichern = null;
    vorschauLaden('/');
    const tage = zugriffeTage;
    const wurzel = $('#inhalt');
    const kopf = [h('h1', { text: 'Zugriffe' }), h('p', { class: 'untertitel' }, 'Besuche auf georgaigner.net, gezählt von GoatCounter.')];
    const noch = () => zustand.seite?.spezial === 'zugriffe' && zugriffeTage === tage; // inzwischen woanders?
    fuelle(wurzel, kopf, h('p', { class: 'leer' }, 'Lade Zahlen …'));

    const schluesselFeld = () => {
      const feld = h('input', { type: 'password', id: 'gc-schluessel', autocomplete: 'off', spellcheck: 'false' });
      const knopf = h('button', { type: 'submit', class: 'knopf knopf--primaer' }, 'Schlüssel speichern');
      return h('form', { onsubmit: async (ev) => {
        ev.preventDefault(); knopf.disabled = true;
        try { await api('PUT', '/api/zugriffe/schluessel', { schluessel: feld.value }); toast('Schlüssel gespeichert.'); await zugriffeAnsicht(); }
        catch (e) { toast(e.message, true); knopf.disabled = false; }
      } }, h('div', { class: 'feld' }, h('label', { for: 'gc-schluessel' }, 'API-Schlüssel'), feld), knopf);
    };

    let d;
    try { d = await api('GET', '/api/zugriffe?tage=' + tage); }
    catch (e) {
      if (noch()) fuelle(wurzel, kopf, h('div', { class: 'meldung-fehler' }, e.message),
        h('p', {}, h('button', { type: 'button', class: 'knopf knopf--klein', onclick: () => zugriffeAnsicht() }, 'Nochmal versuchen')),
        e.message.includes('Schlüssel') ? schluesselFeld() : null);
      return;
    }
    if (!noch()) return;

    if (d.fehlt === 'name') {
      fuelle(wurzel, kopf, h('div', { class: 'meldung-warn' }, 'Trag zuerst unter „Allgemein“ deinen GoatCounter-Namen ein und speichere.'));
      return;
    }
    const adresse = `https://${d.name}.goatcounter.com`;
    if (d.fehlt === 'schluessel') {
      fuelle(wurzel, kopf,
        h('div', { class: 'hinweis' }, h('b', {}, 'Einmalig einrichten: '), 'Damit der Editor die Zahlen lesen darf, braucht er einen Schlüssel aus deinem Konto.',
          h('ol', {},
            h('li', {}, h('a', { href: adresse, target: '_blank', rel: 'noopener' }, `${d.name}.goatcounter.com`), ' öffnen und anmelden'),
            h('li', {}, 'Oben auf deinen Benutzernamen und dann auf „API“ klicken'),
            h('li', {}, 'Neuen Schlüssel anlegen, nur mit dem Recht zum Lesen der Statistik'),
            h('li', {}, 'Den Schlüssel hier einfügen'))),
        schluesselFeld(),
        h('p', { class: 'hilfe' }, 'Der Schlüssel bleibt auf diesem Rechner, außerhalb des Projektordners, und wird nicht veröffentlicht.'));
      return;
    }

    const max = Math.max(1, ...d.verlauf.map((v) => v.zahl));
    const datum = (t) => t.split('-').reverse().join('.');
    fuelle(wurzel, kopf,
      h('div', { class: 'zeitraum' }, [[7, '7 Tage'], [30, '30 Tage'], [90, '90 Tage'], [365, '1 Jahr']].map(([n, t]) =>
        h('button', { type: 'button', class: 'knopf knopf--klein', 'aria-pressed': String(n === tage), onclick: () => { zugriffeTage = n; zugriffeAnsicht(); } }, t))),
      h('p', { class: 'gesamt' }, h('b', {}, d.gesamt.toLocaleString('de-AT')), d.gesamt === 1 ? ' Besuch' : ' Besuche'),
      d.verlauf.length ? h('div', { class: 'verlauf', role: 'img', 'aria-label': `Besuche pro Tag, höchster Wert ${max}` },
        d.verlauf.map((v) => h('span', { title: `${datum(v.tag)}: ${v.zahl}` }, h('i', { style: `height:${(v.zahl / max) * 100}%` })))) : null,
      d.verlauf.length ? h('p', { class: 'verlauf-achse' }, h('span', {}, datum(d.verlauf[0].tag)), h('span', {}, `höchstens ${max} am Tag`), h('span', {}, datum(d.verlauf.at(-1).tag))) : null,
      rangliste('Seiten', d.seiten.map((s) => ({ name: SEITENNAMEN[s.pfad] || s.titel.replace(/ · [^·]*$/, '') || s.pfad, tipp: s.pfad, zahl: s.zahl })), '(ohne Name)'),
      h('div', { class: 'rang-paar' },
        rangliste('Woher', d.herkunft, 'Direkt oder unbekannt'), rangliste('Länder', d.laender, 'Unbekannt'),
        rangliste('Betriebssystem', d.systeme, 'Unbekannt'), rangliste('Browser', d.browser, 'Unbekannt')),
      h('p', {}, h('a', { href: adresse, target: '_blank', rel: 'noopener' }, 'Alles bei GoatCounter ansehen ↗')),
      h('p', {}, h('button', { type: 'button', class: 'knopf knopf--klein knopf--gefahr', onclick: async () => {
        if (!confirm('Den gespeicherten Schlüssel von diesem Rechner entfernen?')) return;
        try { await api('DELETE', '/api/zugriffe/schluessel'); await zugriffeAnsicht(); } catch (e) { toast(e.message, true); }
      } }, 'Schlüssel entfernen')));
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
  // Zurück im Editor: inzwischen importierte Fotos (Lightroom) anzeigen, sofern nichts Ungespeichertes offen ist
  window.addEventListener('focus', () => { if (zustand.seite?.spezial === 'fotos' && !zustand.geaendert && !zustand.auswahl?.size) fotosAnsicht().catch(() => {}); });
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
