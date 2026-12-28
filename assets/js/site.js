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
  var leuchtkasten = null, lkBild, lkC, lkText, lkDaten, aktuelleListe = [], aktuellerIndex = 0, zuletztFokus = null;

  function leuchtkastenBauen() {
    leuchtkasten = document.createElement('div');
    leuchtkasten.className = 'leuchtkasten';
    leuchtkasten.setAttribute('role', 'dialog');
    leuchtkasten.setAttribute('aria-modal', 'true');
    leuchtkasten.setAttribute('aria-label', 'Fotoansicht');
    leuchtkasten.innerHTML =
      '<figure><div class="lk-bild"><img alt=""><span class="foto-c" hidden></span></div><figcaption></figcaption></figure>' +
      '<div class="lk-daten" id="lk-daten" hidden></div>' +
      '<button class="lk-knopf lk-info" type="button" aria-label="Informationen zum Foto" aria-controls="lk-daten" aria-expanded="false">i</button>' +
      '<button class="lk-knopf lk-zu" type="button" aria-label="Schließen">×</button>' +
      '<button class="lk-knopf lk-voll" type="button" aria-label="Vollbild" hidden>⛶</button>' +
      '<button class="lk-knopf lk-zurueck" type="button" aria-label="Vorheriges Foto">‹</button>' +
      '<button class="lk-knopf lk-vor" type="button" aria-label="Nächstes Foto">›</button>';
    document.body.appendChild(leuchtkasten);
    lkBild = leuchtkasten.querySelector('img');
    lkC = leuchtkasten.querySelector('.foto-c');
    lkText = leuchtkasten.querySelector('figcaption');
    lkDaten = leuchtkasten.querySelector('.lk-daten');
    leuchtkasten.querySelector('.lk-info').addEventListener('click', datenUmschalten);
    leuchtkasten.querySelector('.lk-zu').addEventListener('click', schliessen);
    leuchtkasten.querySelector('.lk-zurueck').addEventListener('click', function () { zeigen(aktuellerIndex - 1); });
    leuchtkasten.querySelector('.lk-vor').addEventListener('click', function () { zeigen(aktuellerIndex + 1); });
    leuchtkasten.addEventListener('click', function (e) { if (e.target === leuchtkasten) schliessen(); });
    var voll = leuchtkasten.querySelector('.lk-voll');
    if (leuchtkasten.requestFullscreen) {
      voll.hidden = false;
      voll.addEventListener('click', function () {
        if (document.fullscreenElement) document.exitFullscreen(); else leuchtkasten.requestFullscreen().catch(function () {});
      });
    }
    wischenEinrichten(leuchtkasten);
    document.addEventListener('keydown', function (e) {
      if (!leuchtkasten.classList.contains('offen')) return;
      if (e.key === 'Escape') schliessen();
      if (e.key === 'i' || e.key === 'I') datenUmschalten();
      // Die Tab-Taste bleibt in der Großansicht und wandert nur über ihre Knöpfe
      if (e.key === 'Tab') {
        var ks = Array.prototype.filter.call(leuchtkasten.querySelectorAll('button'), function (k) { return k.getClientRects().length > 0; });
        var jetzt = ks.indexOf(document.activeElement);
        e.preventDefault();
        ks[jetzt < 0 ? 0 : (jetzt + (e.shiftKey ? -1 : 1) + ks.length) % ks.length].focus();
      }
      if (e.key === 'ArrowLeft') zeigen(aktuellerIndex - 1);
      if (e.key === 'ArrowRight') zeigen(aktuellerIndex + 1);
    });
  }

  // Wischen am Handy: links/rechts blättert, nach unten schließt
  function wischenEinrichten(el) {
    var bild = el.querySelector('.lk-bild');
    var x0 = 0, y0 = 0, dx = 0, dy = 0, aktiv = false, achse = '';
    el.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || (window.visualViewport && window.visualViewport.scale > 1.05)) { aktiv = false; return; }
      aktiv = true; achse = ''; dx = dy = 0;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
      bild.style.transition = 'none';
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (!aktiv) return;
      if (e.touches.length !== 1) { aktiv = false; bild.style.transform = ''; return; }
      dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0;
      if (!achse && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) achse = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (achse === 'x') bild.style.transform = 'translateX(' + dx + 'px)';
      else if (achse === 'y' && dy > 0) bild.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    el.addEventListener('touchend', function () {
      if (!aktiv) return;
      aktiv = false;
      bild.style.transition = 'transform .18s ease-out';
      var breit = window.innerWidth;
      if (achse === 'x' && Math.abs(dx) > Math.min(70, breit * 0.2)) {
        var richtung = dx < 0 ? 1 : -1;
        bild.style.transform = 'translateX(' + (dx < 0 ? -breit : breit) + 'px)';
        setTimeout(function () {
          zeigen(aktuellerIndex + richtung);
          bild.style.transition = 'none';
          bild.style.transform = 'translateX(' + (dx < 0 ? breit : -breit) + 'px)';
          void bild.offsetWidth;
          bild.style.transition = 'transform .18s ease-out';
          bild.style.transform = '';
        }, 150);
      } else if (achse === 'y' && dy > 110) {
        bild.style.transform = '';
        schliessen();
      } else {
        bild.style.transform = '';
      }
    });
    el.addEventListener('touchcancel', function () { aktiv = false; bild.style.transform = ''; });
  }

  // Aufnahmedaten zum Foto (Knopf „i“); bleiben beim Blättern offen
  function datenUmschalten() {
    lkDaten.hidden = !lkDaten.hidden;
    leuchtkasten.querySelector('.lk-info').setAttribute('aria-expanded', lkDaten.hidden ? 'false' : 'true');
  }

  function datenZeigen(f) {
    var i = f.info || {};
    var zeit = String(i.zeit || '').match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/);
    var zeilen = [
      ['Dateiname', f.datei],
      ['Aufnahmezeit', zeit ? zeit[3] + '.' + zeit[2] + '.' + zeit[1] + ', ' + zeit[4] + ' Uhr' : ''],
      ['Kamera', i.kamera],
      ['Objektiv', i.objektiv],
      ['Brennweite', i.brennweite],
      ['ISO', i.iso],
      ['Blende', i.blende],
      ['Verschlusszeit', i.verschluss],
      ['Blitz', typeof i.blitz === 'boolean' ? (i.blitz ? 'ausgelöst' : 'nicht ausgelöst') : '']
    ];
    lkDaten.textContent = '';
    var dl = document.createElement('dl');
    zeilen.forEach(function (z) {
      if (!z[1]) return;
      var dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = z[0]; dd.textContent = z[1];
      dl.appendChild(dt); dl.appendChild(dd);
    });
    lkDaten.appendChild(dl);
    if (!f.info) {
      var p = document.createElement('p');
      p.textContent = 'Für dieses Foto sind keine Aufnahmedaten gespeichert.';
      lkDaten.appendChild(p);
    }
  }

  function nachladen(i) {
    var n = aktuelleListe.length;
    [i + 1, i - 1].forEach(function (k) { new Image().src = aktuelleListe[(k + n) % n].gross; });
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
    leuchtkasten.classList.toggle('ohne-info', !!f.ohneInfo); // Screenshots haben keine Aufnahmedaten
    datenZeigen(f);
    nachladen(aktuellerIndex);
  }

  function oeffnen(liste, i) {
    if (!leuchtkasten) leuchtkastenBauen();
    zuletztFokus = document.activeElement;
    aktuelleListe = liste;
    zeigen(i);
    leuchtkasten.classList.add('offen');
    // Am Handy gleich im Vollbild öffnen (der Tipp auf das Foto zählt als Erlaubnis); iPhones kennen das nicht
    if (leuchtkasten.requestFullscreen && window.matchMedia('(pointer:coarse)').matches && !document.fullscreenElement) {
      leuchtkasten.requestFullscreen({ navigationUI: 'hide' }).catch(function () {});
    }
    document.body.style.overflow = 'hidden';
    leuchtkasten.querySelector('.lk-zu').focus();
  }

  function schliessen() {
    if (document.fullscreenElement) document.exitFullscreen();
    leuchtkasten.classList.remove('offen');
    document.body.style.overflow = '';
    if (zuletztFokus) zuletztFokus.focus();
  }

  // Alle Fotos der Seite bilden eine gemeinsame Liste: im Großbild blätterst du durch alle Themen
  var alleFotos = [];

  document.querySelectorAll('[data-album]').forEach(function (ziel) {
    var name = ziel.getAttribute('data-album');
    var thema = (ziel.getAttribute('aria-label') || '').replace(/^Fotos:\s*/, '');
    if (thema === 'Fotos') thema = ''; // Sammelthema ohne eigenen Namen: kein Bildtext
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
      return { gross: basis + f.datei, klein: basis + 'klein/' + f.datei, text: f.text || thema, c: f.c || '', datei: f.datei, info: f.info, b: f.b, h: f.h };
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

  // App-Screenshots (IT-Seite): in derselben Großansicht, ohne JavaScript öffnet der Link das Bild
  var screenshots = [];
  document.querySelectorAll('a[data-bild]').forEach(function (a) {
    var nr = screenshots.push({ gross: a.getAttribute('href'), text: a.getAttribute('data-bild'), ohneInfo: true }) - 1;
    a.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      oeffnen(screenshots, nr);
    });
  });
})();
