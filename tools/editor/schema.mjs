// Beschreibt, welche Formulare der Editor für die Dateien in inhalt/ zeigt.
// Feldarten: text, area, absaetze (Liste von Absätzen), tags, datum, ja-nein, symbol, icon, bannerbild, screenshot, albumfoto, id
//            gruppe (Felder zusammengefasst), liste (wiederholbare Einträge)

const SCHREIBWEISE = 'Links: [Text](https://adresse), fett: **Wort**';

const buehne = (extra = []) => ({
  t: 'gruppe', k: 'buehne', l: 'Kopfbereich der Seite',
  felder: [
    { k: 'zeile', t: 'text', l: 'Kleine Zeile über der Überschrift' },
    { k: 'titel', t: 'text', l: 'Überschrift' },
    { k: 'text', t: 'area', l: 'Einleitung', zeilen: 3 },
    ...extra,
  ],
});

const beschreibung = { k: 'beschreibung', t: 'area', l: 'Beschreibung für Suchmaschinen', zeilen: 2, hilfe: 'Ein bis zwei Sätze. Erscheint in Suchergebnissen unter dem Seitentitel.' };

export const SEITEN = [
  {
    id: 'start', titel: 'Startseite', datei: 'start', vorschau: '/',
    felder: [
      beschreibung,
      buehne([
        { k: 'bild', t: 'bannerbild', l: 'Titelbild' },
        { k: 'bildAlt', t: 'text', l: 'Bildbeschreibung (für Screenreader)', hilfe: 'Beschreibe, was auf dem Titelbild zu sehen ist.' },
        { k: 'bildCopyright', t: 'text', l: 'Copyright des Titelbilds (optional)', hilfe: 'Nur wenn das Foto nicht von dir ist, z. B. „© Max Muster“. Erscheint klein unten rechts auf dem Bild. Leer = von mir.' },
        { t: 'gruppe', k: 'knopf1', l: 'Erster Knopf', felder: [{ k: 'text', t: 'text', l: 'Beschriftung' }, { k: 'href', t: 'text', l: 'Ziel', hilfe: 'z. B. /fotos/ oder /kontakt/' }] },
        { t: 'gruppe', k: 'knopf2', l: 'Zweiter Knopf', felder: [{ k: 'text', t: 'text', l: 'Beschriftung' }, { k: 'href', t: 'text', l: 'Ziel' }] },
      ]),
      { k: 'erwartetTitel', t: 'text', l: 'Überschrift über den Kacheln' },
      {
        t: 'liste', k: 'kacheln', l: 'Kacheln', titelFeld: 'titel', einzahl: 'Kachel',
        neu: { symbol: 'link', titel: 'Neue Kachel', text: '', mehr: 'Mehr →', href: '/' },
        item: [
          { k: 'symbol', t: 'symbol', l: 'Symbol' },
          { k: 'titel', t: 'text', l: 'Titel' },
          { k: 'text', t: 'area', l: 'Text', zeilen: 2 },
          { k: 'mehr', t: 'text', l: 'Text des Links', hilfe: 'z. B. „Zu den Fotos →“' },
          { k: 'href', t: 'text', l: 'Ziel' },
        ],
      },
      { k: 'ueberTitel', t: 'text', l: 'Überschrift „Über mich“' },
      { k: 'ueber', t: 'absaetze', l: 'Text „Über mich“', hilfe: 'Ein Absatz pro Textblock, getrennt durch eine Leerzeile. ' + SCHREIBWEISE },
      { k: 'kurzTitel', t: 'text', l: 'Überschrift der Kurzinfo' },
      {
        t: 'liste', k: 'kurz', l: 'Kurzinfo', titelFeld: 'label', einzahl: 'Zeile',
        neu: { label: 'Neu', text: '' },
        item: [{ k: 'label', t: 'text', l: 'Stichwort' }, { k: 'text', t: 'text', l: 'Inhalt' }],
      },
    ],
  },
  {
    id: 'fotos', titel: 'Fotos & Alben', datei: 'fotos', vorschau: '/fotos/',
    felder: [
      beschreibung,
      buehne(),
      { k: 'albenTitel', t: 'text', l: 'Überschrift über den Alben' },
      { k: 'hinweis', t: 'area', l: 'Hinweis unter den Alben', zeilen: 2 },
      {
        t: 'liste', k: 'alben', l: 'Alben (Reiseziele)', titelFeld: 'titel', einzahl: 'Album', slugVon: 'titel',
        hilfe: 'Jedes Album bekommt eine eigene Seite unter /fotos/<Ordnername>/. Die Fotos selbst verwaltest du unter „Fotos verwalten“.',
        loeschHinweis: 'Die Albumseite verschwindet. Die Fotos bleiben aber im Projektordner (assets/fotos), werden mitveröffentlicht und sind über die direkte Adresse weiter abrufbar. Sollen sie weg, lösch sie vorher unter „Fotos verwalten“.',
        neu: { id: '', titel: 'Neues Album', untertitel: '', kommend: false, zeile: '', einleitung: '', seitenBeschreibung: '', themen: [{ id: 'fotos', name: 'Fotos', text: '' }] },
        item: [
          { k: 'id', t: 'id', l: 'Ordnername', hilfe: 'Kleinbuchstaben, Ziffern, Bindestrich. Nach dem Anlegen nicht mehr änderbar.', sperreNachAnlegen: true },
          { k: 'titel', t: 'text', l: 'Titel' },
          { k: 'untertitel', t: 'text', l: 'Zeile auf der Karte', hilfe: 'z. B. „August 2026 · Nuuk, Diskobucht“' },
          { k: 'kommend', t: 'ja-nein', l: 'Album folgt erst (noch ohne eigene Seite)', hilfe: 'Angehakt zeigt die Übersicht nur einen Platzhalter „Folgt“. Schon hochgeladene Fotos bleiben über ihre direkte Adresse abrufbar.' },
          { k: 'titelbild', t: 'albumfoto', l: 'Titelbild der Karte', nurWenn: { kommend: false }, hilfe: 'Foto aus diesem Album. Ein Copyright des Fotos erscheint automatisch auch auf der Karte.' },
          { k: 'titelbildAlt', t: 'text', l: 'Bildbeschreibung des Titelbilds', nurWenn: { kommend: false } },
          { k: 'zeile', t: 'text', l: 'Kleine Zeile über der Überschrift', nurWenn: { kommend: false }, hilfe: 'z. B. „August 2026“' },
          { k: 'einleitung', t: 'area', l: 'Einleitung der Albumseite', zeilen: 3, nurWenn: { kommend: false } },
          { k: 'seitenBeschreibung', t: 'area', l: 'Beschreibung für Suchmaschinen', zeilen: 2, nurWenn: { kommend: false } },
          {
            t: 'liste', k: 'themen', l: 'Themen im Album', titelFeld: 'name', einzahl: 'Thema', slugVon: 'name', nurWenn: { kommend: false },
            loeschHinweis: 'Das Thema verschwindet von der Albumseite. Die Fotos bleiben aber im Projektordner (assets/fotos), werden mitveröffentlicht und sind über die direkte Adresse weiter abrufbar. Sollen sie weg, lösch sie vorher unter „Fotos verwalten“.',
            neu: { id: '', name: 'Neues Thema', text: '' },
            item: [
              { k: 'id', t: 'id', l: 'Ordnername', hilfe: 'Nach dem Anlegen nicht mehr änderbar.', sperreNachAnlegen: true },
              { k: 'name', t: 'text', l: 'Name' },
              { k: 'text', t: 'area', l: 'Kurztext', zeilen: 2 },
            ],
          },
        ],
      },
    ],
  },
  { id: 'fotos-verwalten', titel: 'Fotos verwalten', spezial: 'fotos' },
  {
    id: 'musik', titel: 'Musik & Chor', datei: 'musik', vorschau: '/musik/',
    felder: [
      beschreibung,
      buehne(),
      {
        t: 'liste', k: 'abschnitte', l: 'Textabschnitte', titelFeld: 'titel', einzahl: 'Abschnitt',
        neu: { titel: 'Neuer Abschnitt', absaetze: [''] },
        item: [{ k: 'titel', t: 'text', l: 'Überschrift' }, { k: 'absaetze', t: 'absaetze', l: 'Text', hilfe: 'Absätze durch eine Leerzeile trennen. ' + SCHREIBWEISE }],
      },
      { k: 'termineTitel', t: 'text', l: 'Überschrift über den Terminen' },
      {
        t: 'liste', k: 'termine', l: 'Termine', titelFeld: 'text', einzahl: 'Termin', sortiere: 'von',
        hilfe: 'Vergangene Termine verschwinden von selbst, am Tag nach dem letzten Datum. Mehrtägig: „bis“ ausfüllen.',
        neu: { von: '', bis: '', text: '' },
        item: [
          { k: 'von', t: 'datum', l: 'Datum (erster Tag)' },
          { k: 'bis', t: 'datum', l: 'bis (letzter Tag, nur bei mehrtägigen Terminen)', leerErlaubt: true },
          { k: 'text', t: 'text', l: 'Was und wo', hilfe: 'z. B. „Konzert im Minoritensaal, Graz“' },
        ],
      },
      { k: 'termineLeer', t: 'text', l: 'Text, wenn kein Termin ansteht' },
    ],
  },
  {
    id: 'it', titel: 'IT-Projekte', datei: 'it', vorschau: '/it/',
    felder: [
      beschreibung,
      buehne(),
      {
        t: 'liste', k: 'gruppen', l: 'Gruppen', titelFeld: 'titel', einzahl: 'Gruppe',
        neu: { titel: 'Neue Gruppe', projekte: [] },
        item: [
          { k: 'titel', t: 'text', l: 'Überschrift der Gruppe' },
          {
            t: 'liste', k: 'projekte', l: 'Projekte', titelFeld: 'name', einzahl: 'Projekt', slugVon: 'name',
            neu: { id: '', icon: 'code', name: 'Neues Projekt', text: '', tags: [] },
            item: [
              { k: 'id', t: 'id', l: 'Kurzname für den Link', hilfe: 'Wird zur Adresse /it/#kurzname. Nur Kleinbuchstaben, Ziffern, Bindestrich.' },
              { k: 'name', t: 'text', l: 'Name' },
              { k: 'icon', t: 'icon', l: 'Symbol oder Bild' },
              { k: 'text', t: 'area', l: 'Beschreibung', zeilen: 3 },
              { k: 'bild', t: 'screenshot', l: 'Screenshot (optional)' },
              { k: 'tags', t: 'tags', l: 'Schlagwörter', hilfe: 'Mit Komma trennen, z. B. Windows, Flutter' },
              { k: 'linkText', t: 'text', l: 'Link: Beschriftung (optional)' },
              { k: 'linkUrl', t: 'text', l: 'Link: Adresse (optional)' },
            ],
          },
        ],
      },
      { k: 'arbeitTitel', t: 'text', l: 'Überschrift unten' },
      { k: 'arbeit', t: 'absaetze', l: 'Text unten', hilfe: 'Absätze durch eine Leerzeile trennen. ' + SCHREIBWEISE },
    ],
  },
  {
    id: 'kontakt', titel: 'Kontakt', datei: 'kontakt', vorschau: '/kontakt/',
    felder: [
      beschreibung,
      buehne(),
      { k: 'mailTitel', t: 'text', l: 'Überschrift E-Mail' },
      { k: 'mailName', t: 'text', l: 'E-Mail: Name vor dem @', hilfe: 'Die Adresse wird erst im Browser zusammengesetzt und steht nie im Klartext im Seitenquelltext. Schreib sie nie als ganze Adresse in Texte.' },
      { k: 'mailDomain', t: 'text', l: 'E-Mail: Domain nach dem @' },
      { k: 'mailText', t: 'area', l: 'Text unter der Adresse', zeilen: 3, hilfe: SCHREIBWEISE },
      { k: 'netzTitel', t: 'text', l: 'Überschrift „Im Netz“' },
      {
        t: 'liste', k: 'links', l: 'Links', titelFeld: 'text', einzahl: 'Link',
        neu: { symbol: 'link', text: '', url: 'https://' },
        item: [{ k: 'symbol', t: 'symbol', l: 'Symbol' }, { k: 'text', t: 'text', l: 'Beschriftung' }, { k: 'url', t: 'text', l: 'Adresse' }],
      },
    ],
  },
  rechtsseite('offenlegung', 'Offenlegung', true),
  rechtsseite('datenschutz', 'Datenschutz', false),
  {
    id: 'allgemein', titel: 'Allgemein', datei: 'allgemein', vorschau: '/',
    felder: [
      { k: 'name', t: 'text', l: 'Dein Name', hilfe: 'Erscheint im Titel jeder Seite und in der Fußzeile.' },
      { k: 'fusszeile', t: 'text', l: 'Text in der Fußzeile', hilfe: 'Steht hinter „© Jahr Name.“' },
      { k: 'zaehler', t: 'text', l: 'Besucherzähler: Name bei GoatCounter (optional)', hilfe: 'Nur der Name aus NAME.goatcounter.com. Leer = kein Zähler. Die Zahlen siehst du auf dieser Adresse, nicht im Editor.' },
    ],
  },
  { id: 'veroeffentlichen', titel: 'Veröffentlichen', spezial: 'git' },
  { id: 'zugriffe', titel: 'Zugriffe', spezial: 'zugriffe' },
];

function rechtsseite(id, titel, mitDaten) {
  return {
    id, titel, datei: id, vorschau: `/${id}/`,
    felder: [
      beschreibung,
      buehne(),
      {
        t: 'liste', k: 'abschnitte', l: 'Abschnitte', titelFeld: 'titel', einzahl: 'Abschnitt',
        neu: { titel: 'Neuer Abschnitt', absaetze: [''] },
        item: [
          { k: 'titel', t: 'text', l: 'Überschrift' },
          ...(mitDaten ? [{
            t: 'liste', k: 'daten', l: 'Angaben als Liste (optional)', titelFeld: 'label', einzahl: 'Angabe',
            neu: { label: '', text: '' },
            item: [{ k: 'label', t: 'text', l: 'Stichwort' }, { k: 'text', t: 'text', l: 'Inhalt' }],
          }] : []),
          { k: 'absaetze', t: 'absaetze', l: 'Text', hilfe: 'Absätze durch eine Leerzeile trennen. ' + SCHREIBWEISE },
        ],
      },
      ...(id === 'datenschutz' ? [{
        t: 'gruppe', k: 'zaehler', l: 'Abschnitt zum Besucherzähler (erscheint nur, wenn unter „Allgemein“ ein Zähler eingetragen ist)',
        felder: [
          { k: 'titel', t: 'text', l: 'Überschrift' },
          { k: 'absaetze', t: 'absaetze', l: 'Text', hilfe: 'Absätze durch eine Leerzeile trennen. ' + SCHREIBWEISE },
        ],
      }] : []),
      { k: 'stand', t: 'text', l: 'Zeile „Stand“ am Ende (optional)', hilfe: 'z. B. „Stand: Dezember 2026“. Bei Änderungen am Datenschutz bitte aktualisieren.' },
    ],
  };
}
