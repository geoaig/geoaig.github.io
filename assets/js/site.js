/* georgaigner.net – kleines Skript ohne Abhängigkeiten, kein Tracking */
(function () {
  'use strict';
  document.documentElement.classList.remove('kein-js');

  // Navigation auf schmalen Bildschirmen
  var knopf = document.querySelector('.nav-knopf');
  var nav = document.getElementById('hauptnav');
  if (knopf && nav) {
    knopf.addEventListener('click', function () {
      var offen = nav.classList.toggle('offen');
      knopf.setAttribute('aria-expanded', offen ? 'true' : 'false');
    });
  }

  // Jahr in der Fußzeile
  document.querySelectorAll('[data-jahr]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // E-Mail-Adresse erst im Browser zusammensetzen (Schutz vor Adress-Sammlern)
  document.querySelectorAll('[data-mail-name][data-mail-domain]').forEach(function (el) {
    var adresse = el.getAttribute('data-mail-name') + '@' + el.getAttribute('data-mail-domain');
    var a = document.createElement('a');
    a.href = 'mailto:' + adresse;
    a.textContent = adresse;
    a.className = el.className;
    el.replaceWith(a);
  });

  // Foto-Galerien: Daten kommen aus assets/fotos/<album>/album.js (vom Foto-Skript erzeugt)
  var alben = window.GALERIE || {};
  var leuchtkasten = null, lkBild, lkText, aktuelleListe = [], aktuellerIndex = 0, zuletztFokus = null;

  function leuchtkastenBauen() {
    leuchtkasten = document.createElement('div');
    leuchtkasten.className = 'leuchtkasten';
    leuchtkasten.setAttribute('role', 'dialog');
    leuchtkasten.setAttribute('aria-modal', 'true');
    leuchtkasten.setAttribute('aria-label', 'Fotoansicht');
    leuchtkasten.innerHTML =
      '<figure><img alt=""><figcaption></figcaption></figure>' +
      '<button class="lk-knopf lk-zu" type="button" aria-label="Schließen">×</button>' +
      '<button class="lk-knopf lk-zurueck" type="button" aria-label="Vorheriges Foto">‹</button>' +
      '<button class="lk-knopf lk-vor" type="button" aria-label="Nächstes Foto">›</button>';
    document.body.appendChild(leuchtkasten);
    lkBild = leuchtkasten.querySelector('img');
    lkText = leuchtkasten.querySelector('figcaption');
    leuchtkasten.querySelector('.lk-zu').addEventListener('click', schliessen);
    leuchtkasten.querySelector('.lk-zurueck').addEventListener('click', function () { zeigen(aktuellerIndex - 1); });
    leuchtkasten.querySelector('.lk-vor').addEventListener('click', function () { zeigen(aktuellerIndex + 1); });
    leuchtkasten.addEventListener('click', function (e) { if (e.target === leuchtkasten) schliessen(); });
    document.addEventListener('keydown', function (e) {
      if (!leuchtkasten.classList.contains('offen')) return;
      if (e.key === 'Escape') schliessen();
      if (e.key === 'ArrowLeft') zeigen(aktuellerIndex - 1);
      if (e.key === 'ArrowRight') zeigen(aktuellerIndex + 1);
    });
  }

  function zeigen(i) {
    var n = aktuelleListe.length;
    aktuellerIndex = (i + n) % n;
    var f = aktuelleListe[aktuellerIndex];
    lkBild.src = f.gross;
    lkBild.alt = f.text || '';
    lkText.textContent = (f.text ? f.text + ' · ' : '') + (aktuellerIndex + 1) + ' / ' + n;
  }

  function oeffnen(liste, i) {
    if (!leuchtkasten) leuchtkastenBauen();
    zuletztFokus = document.activeElement;
    aktuelleListe = liste;
    zeigen(i);
    leuchtkasten.classList.add('offen');
    document.body.style.overflow = 'hidden';
    leuchtkasten.querySelector('.lk-zu').focus();
  }

  function schliessen() {
    leuchtkasten.classList.remove('offen');
    document.body.style.overflow = '';
    if (zuletztFokus) zuletztFokus.focus();
  }

  document.querySelectorAll('[data-album]').forEach(function (ziel) {
    var name = ziel.getAttribute('data-album');
    var album = alben[name];
    var basis = ziel.getAttribute('data-pfad') || '';
    if (!album || !album.fotos || !album.fotos.length) {
      var anzahl = parseInt(ziel.getAttribute('data-platzhalter') || '6', 10);
      for (var p = 0; p < anzahl; p++) {
        var ph = document.createElement('div');
        ph.className = 'platzhalter';
        ph.textContent = 'Foto folgt';
        ziel.appendChild(ph);
      }
      return;
    }
    var liste = album.fotos.map(function (f) {
      return { gross: basis + f.datei, klein: basis + 'klein/' + f.datei, text: f.text, b: f.b, h: f.h };
    });
    liste.forEach(function (f, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Foto vergrößern' + (f.text ? ': ' + f.text : ''));
      var img = document.createElement('img');
      img.src = f.klein;
      img.alt = f.text || '';
      img.loading = 'lazy';
      img.decoding = 'async';
      b.appendChild(img);
      b.addEventListener('click', function () { oeffnen(liste, i); });
      ziel.appendChild(b);
    });
  });
})();
