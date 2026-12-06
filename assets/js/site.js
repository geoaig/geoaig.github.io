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

  // Abgelaufene Termine ausblenden (data-bis = letzter Tag, JJJJ-MM-TT)
  document.querySelectorAll('[data-termine]').forEach(function (liste) {
    var d = new Date();
    var heute = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    var offen = 0;
    liste.querySelectorAll('li[data-bis]').forEach(function (li) {
      if (li.getAttribute('data-bis') < heute) li.hidden = true; else offen++;
    });
    if (!offen) {
      var p = document.createElement('p');
      p.textContent = liste.getAttribute('data-leer') || '';
      liste.replaceWith(p);
    }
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
  var leuchtkasten = null, lkBild, lkC, lkText, aktuelleListe = [], aktuellerIndex = 0, zuletztFokus = null;

  function leuchtkastenBauen() {
    leuchtkasten = document.createElement('div');
    leuchtkasten.className = 'leuchtkasten';
    leuchtkasten.setAttribute('role', 'dialog');
    leuchtkasten.setAttribute('aria-modal', 'true');
    leuchtkasten.setAttribute('aria-label', 'Fotoansicht');
    leuchtkasten.innerHTML =
      '<figure><div class="lk-bild"><img alt=""><span class="foto-c" hidden></span></div><figcaption></figcaption></figure>' +
      '<button class="lk-knopf lk-zu" type="button" aria-label="Schließen">×</button>' +
      '<button class="lk-knopf lk-zurueck" type="button" aria-label="Vorheriges Foto">‹</button>' +
      '<button class="lk-knopf lk-vor" type="button" aria-label="Nächstes Foto">›</button>';
    document.body.appendChild(leuchtkasten);
    lkBild = leuchtkasten.querySelector('img');
    lkC = leuchtkasten.querySelector('.foto-c');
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
    lkC.textContent = f.c || '';
    lkC.hidden = !f.c;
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

  // Alle Fotos der Seite bilden eine gemeinsame Liste: im Großbild blätterst du durch alle Themen
  var alleFotos = [];

  document.querySelectorAll('[data-album]').forEach(function (ziel) {
    var name = ziel.getAttribute('data-album');
    var thema = (ziel.getAttribute('aria-label') || '').replace(/^Fotos:\s*/, '');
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
      return { gross: basis + f.datei, klein: basis + 'klein/' + f.datei, text: f.text || thema, c: f.c || '', b: f.b, h: f.h };
    });
    liste.forEach(function (f) {
      alleFotos.push(f);
      var nr = alleFotos.length - 1;
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Foto vergrößern' + (f.text ? ': ' + f.text : ''));
      var img = document.createElement('img');
      img.src = f.klein;
      img.alt = f.text || '';
      img.loading = 'lazy';
      img.decoding = 'async';
      b.appendChild(img);
      if (f.c) {
        var c = document.createElement('span');
        c.className = 'foto-c';
        c.textContent = f.c;
        b.appendChild(c);
      }
      b.addEventListener('click', function () { oeffnen(alleFotos, nr); });
      ziel.appendChild(b);
    });
  });
})();
