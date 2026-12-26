// Testbogen für die Probefassung (nur Kapitel 1): zählt beim Spielen still mit und fragt am Ende Kind und Eltern.
// Alles bleibt auf dem Gerät, bis jemand die Datei selbst speichert und verschickt. Keine Namen, kein Server.
// Einbau: testbogen.css laden und dieses Skript als LETZTES nach js/katzendorf.js einbinden. Am Spiel selbst ändert es nichts.
(function () {
  'use strict';
  const CA = window.CatAttack || null, KEY = 'kat-testbogen-v2', $ = (s, e = document) => e.querySelector(s);
  const B = 'bilder/', esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lies = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) || v; } catch (e) { return v; } };
  // Jeder Bogen gehört zu genau einem Kind. Statt eines Namens gibt es einen zufälligen Code: Daran erkennt die Auswertung, welche Datei zu wem gehört.
  const TIERE = ['Fuchs', 'Igel', 'Otter', 'Dachs', 'Luchs', 'Biber', 'Falke', 'Hase', 'Wal', 'Panda', 'Koala', 'Tiger', 'Zebra', 'Robbe', 'Eule', 'Storch'];
  const code = () => TIERE[Math.floor(Math.random() * TIERE.length)] + '-' + Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X');
  const d = lies(KEY, null) || { v: 2, code: code(), start: new Date().toISOString(), aktiv: 0, besuche: [], pannen: [], a: {} };
  const merk = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* dann nur für diese Sitzung */ } };

  // Erst nach dem Hinweis an die Familie mit dem Zählen beginnen.
  function startHinweis() {
    const box = document.createElement('dialog');
    box.id = 'fb-start';
    box.setAttribute('aria-labelledby', 'fb-start-titel');
    box.innerHTML = `<h2 id="fb-start-titel">Kurz für die Eltern</h2>
      <p>Beim Probespielen speichert der Testbogen auf diesem Gerät, welche Aufgaben euer Kind ausprobiert, wie lange es spielt und wie viele Versuche, Fehler, Tipps, Abbrüche und Sterne es gibt.</p>
      <p>Die Katzenpost enthält diese Angaben, eure Antworten, einen Zufallscode, Zeitangaben, Gerätetyp, Fenstergröße und mögliche technische Fehlermeldungen.</p>
      <p>Ihr könnt den Brief vor dem Teilen lesen. Ihr entscheidet selbst, ob und an wen ihr ihn schickt. Bitte keine Namen angeben.</p>
      <p><b>Der Fragebogen kommt von selbst, sobald euer Kind das ganze Kapitel geschafft hat. Hört es früher auf? Dann tippt im Zimmer auf „Rückmeldung geben“.</b></p>
      <button type="button">Verstanden, los geht’s!</button>`;
    document.body.appendChild(box);
    box.addEventListener('cancel', e => e.preventDefault());
    box.querySelector('button').onclick = () => {
      box.remove();
      d.hinweisGelesen = true;
      if (!d.aktiv && !d.besuche.length) d.start = new Date().toISOString();
      merk();
      starten();
    };
    if (box.showModal) box.showModal();
    else box.setAttribute('open', '');
    box.querySelector('button').focus();
  }
  function starten() {
    // ---------- Mitzählen ----------
    let b = d.offen || null, tipp = Date.now();
    const ende = aus => { if (!b) return; d.besuche.push(Object.assign(b, { aus: b.fertig ? 'fertig' : b.demo ? 'angesehen' : aus })); delete b.fertig; delete b.n0; delete d.offen; b = null; merk(); };
    if (b) ende('Seite geschlossen');
    if (CA && window.BUEHNE && CA.store) {
      const fuer = BUEHNE.fuer, save = CA.store.save;
      BUEHNE.fuer = function (ci, st, opts, normal, nurDemo) { try { ende('abgebrochen'); const L = (CA.progress().log || {})[st.id]; b = d.offen = { id: st.id, sek: 0, fehler: 0, tipps: 0, n0: L ? L.n : 0 }; if (nurDemo) b.demo = 1; merk(); } catch (e) { /* Zählen darf nie stören */ } return fuer.apply(this, arguments); };
      CA.store.save = function (p) { const r = save.apply(this, arguments); try { const L = b && (p.log || {})[b.id]; if (L && L.n > b.n0) { b.fertig = 1; b.sterne = L.stars; b.n0 = L.n; merk(); } } catch (e) { } return r; };
      new MutationObserver(M => { if (b && M.some(m => m.type === 'attributes' && m.target.matches && m.target.matches('.say.bad'))) b.fehler++; }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
      document.addEventListener('click', e => { if (b && e.target.closest('[data-a="tip"]')) b.tipps++; }, true);
      const panne = t => { if (d.pannen.length < 20) { d.pannen.push({ wo: b ? b.id : 'Karte', was: String(t).slice(0, 200) }); merk(); } };
      window.addEventListener('error', e => { if (e.message) panne(e.message); }); window.addEventListener('unhandledrejection', e => panne((e.reason && e.reason.message) || e.reason));
    }
    ['pointerdown', 'pointermove', 'keydown'].forEach(ev => document.addEventListener(ev, () => { tipp = Date.now(); }, { capture: true, passive: true }));
    let wieder = false, ruhe = 0, takt = 0, gefragtBei = -1; // „Später“ oder abgebrochen: nach der nächsten Übung oder beim nächsten Besuch noch einmal fragen, bis der Brief verschickt ist
    const istFrei = () => !$('#app.station-view') && !$('.overlay') && !$('.bn-ebene') && !$('.vorspann') && !$('.vorspann-titel') && !$('#fb');
    function kapitelFrage() { // true, wenn Krümel gefragt hat
      if (!CA.starsOf('k1-boss')) return false;
      if (!d.abgegeben && gefragtBei !== d.besuche.length) { gefragtBei = d.besuche.length; einladung(); return true; }
      // Brief schon vor der Prüfung abgegeben und jetzt das Kapitel geschafft: genau einmal zum Ergänzen einladen, alle Antworten stehen noch da
      if (d.abgegeben && d.frueh) { delete d.frueh; merk(); einladung('Jetzt hast du das ganze Katzendorf geschafft! Möchtest du deinen Brief ergänzen?'); return true; }
      return false;
    }
    // „Zurück ins Katzenzimmer“ nach dem Hafenfilm: sofort fragen, sobald das Zimmer zu sehen ist
    if (CA) document.addEventListener('click', e => {
      if (!e.target.closest('.vorspann-titel button')) return; let n = 0;
      const uhr = setInterval(() => { if (++n > 100) return clearInterval(uhr); if (!istFrei() || !$('#app .zimmer')) return; clearInterval(uhr); if (b) ende('abgebrochen'); kapitelFrage(); }, 100);
    }, true);
    if (CA) setInterval(() => {
      const brett = !!$('#app.station-view'), frei = istFrei();
      if (b && !brett && !$('.bn-ebene')) ende('abgebrochen');
      if (!document.hidden && Date.now() - tipp < 120000 && !$('#fb')) { d.aktiv++; if (b) b.sek++; } // Pausen über zwei Minuten zählen nicht
      if (!document.hidden) { if (d.zuletzt && Date.now() - d.zuletzt > 1800000) wieder = true; d.zuletzt = Date.now(); } // nach mehr als einer halben Stunde Pause wieder da
      if (++takt % 10 === 0) merk();
      const zk = $('#app .zimmer-kopf'); // Knopf im Zimmer: auch wer früher aufhört, kann jederzeit antworten
      if (zk && !$('#fb-knopf')) { zk.classList.add('filme'); const k = document.createElement('button'); k.type = 'button'; k.id = 'fb-knopf'; k.textContent = '✉ Rückmeldung geben'; k.addEventListener('click', () => { if (!$('.overlay')) oeffne(); }); zk.insertBefore(k, $('#z-lehrkraft')); }
      ruhe = frei && $('#app').children.length ? ruhe + 1 : 0;
      if (ruhe >= 4 && kapitelFrage()) return;
      // Wiedergekommen, noch keine Rückmeldung, Kapitel nicht fertig: genau einmal im Zimmer nachfragen (ab fünf geschafften Übungen)
      if (wieder && ruhe >= 3 && !d.abgegeben && !d.wiederGefragt && $('#app .zimmer') && !CA.starsOf('k1-boss') && CA.KAPITEL[0].stationen.filter(x => CA.starsOf(x.id) > 0).length >= 5) { d.wiederGefragt = 1; merk(); einladung('Schön, dass du wieder da bist! Magst du mir sagen, wie es dir bisher gefällt?', 'winkt'); }
    }, 1000);
    window.addEventListener('pagehide', merk); document.addEventListener('visibilitychange', () => { if (document.hidden) merk(); });

    // ---------- Fragen ----------
    const kz = () => (CA && (CA.progress().kaetzchen || {}).variante) || 'rot', kat = p => `${B}kz-${kz()}-${p}.webp`;
    const figur = f => (window.PIECE_IMG || {})[f] || '';
    // Ähnliche Übungen bilden eine Kachel. Andere Stationen behalten ihren Titel.
    const gruppen = [
      ['Fische fangen', 'station-turm-fische', 'turm1 laeufer1 dame1 koenig1 springer1 bauer1'],
      ['Hindernisse', 'station-turm-kisten', 'turm1b laeufer1b dame1b koenig1b bauer-stopp'],
      ['Labyrinthe', 'karte-hecke', 'turm-lab laeufer-lab dame2 dame2d koenig3'],
      ['Die Rennen', 'karte-lorenbahn', 'turm2 laeufer2 dame-rennen'],
      ['Die Bauernrutsche', 'karte-rutsche', 'koenig2'],
      ['Großputz', 'karte-putz', 'turm-farbroller'],
      ['Katzen-Disco', 'karte-disco', 'laeufer-disco'],
      ['Zum Thron!', 'karte-thron', 'koenig-thron'],
      ['Springer-Ziele', 'karte-ziel', 'springer2'],
      ['Pferde parken', 'station-springer-parken', 'springer-parken'],
      ['Pferderennen', 'karte-renn', 'pferderennen'],
      ['Brezels Kekse', 'karte-backhaus', 'kekse'],
      ['Bauer wird Dame', 'Q', 'bauer3'],
      ['Die Grundstellung', 'K', 'aufstellung'],
      ['Das Erdbeben', 'karte-erdbeben', 'erdbeben nachbeben'],
      ['Die Prüfung', 'mira', 'boss']
    ];
    function ortwahl() {
      const offen = new Map(stationen().filter(x => x.m).map(x => [x.id, x.titel]));
      const auswahl = [];
      for (const [t, img, ids] of gruppen) {
        const treffer = ids.split(' ').filter(id => offen.delete('k1-' + id));
        if (!treffer.length) continue;
        const b = img.length === 1 ? figur(img) : img === 'mira' ? B + 'kopf-mira.png' : B + img + '.webp';
        auswahl.push({ t, b, fig: img.length === 1, rund: img === 'mira' });
      }
      for (const [id, titel] of offen) auswahl.push({ t: titel || id, b: kat('winkt') });
      return auswahl;
    }
    const FIG = [['Turm', 'R'], ['Läufer', 'B'], ['Dame', 'Q'], ['König', 'K'], ['Springer', 'N'], ['Bauer', 'P']];
    const FRAGEN = [
      { id: 'gefallen', f: 'Wie hat dir das Spiel gefallen?', art: 'eins', sp: 2, w: () => [{ t: 'Super!', b: kat('jubelt') }, { t: 'Gut', b: kat('winkt') }, { t: 'Geht so', b: `${B}kaetzchen-${kz()}.png` }, { t: 'Nicht so', b: kat('baron') }] },
      { id: 'rang', f: 'Was hat dir am besten gefallen?', art: 'rang', sp: 3, w: ortwahl, mehr: 'Magst du mehr erzählen?' },
      { id: 'doof', f: 'Und was war doof oder langweilig? Sei ruhig ehrlich!', art: 'viele', sp: 3, w: () => [{ t: 'Nichts!', b: kat('jubelt'), allein: 1 }, ...ortwahl()], mehr: 'Warum?' },
      { id: 'schwer', f: 'Wie schwer war es?', art: 'eins', sp: 3, w: () => [1, 2, 3].map(n => ({ t: ['Zu leicht', 'Genau richtig', 'Zu schwer'][n - 1], kisten: n })) },
      { id: 'unklar', f: 'Wo wusstest du nicht, was du tun sollst?', art: 'viele', sp: 3, w: () => [{ t: 'Ich wusste es immer', b: kat('winkt'), allein: 1 }, ...FIG.map(([n, p]) => ({ t: 'Beim ' + n, b: figur(p), fig: 1 })).map(x => ({ ...x, t: { 'Beim Dame': 'Bei der Dame', 'Beim Bauer': 'Beim Bauern' }[x.t] || x.t })), { t: 'Auf dem Dorfplatz', b: B + 'ort-brunnen.webp' }, { t: 'Auf der Karte', b: B + 'tor-rahmen.webp' }], mehr: 'Was war da los?' },
      { id: 'figuren', f: 'Welche Figuren kannst du jetzt ziehen?', art: 'viele', sp: 3, w: () => FIG.map(([n, p]) => ({ t: n, b: figur(p), fig: 1 })) },
      { id: 'morgen', f: 'Würdest du morgen gerne wieder Kat-Attack spielen?', art: 'eins', sp: 3, w: () => [{ t: 'Ja!', b: kat('rennt') }, { t: 'Vielleicht', b: kat('staunt') }, { t: 'Nein', b: kat('baron') }] },
      { id: 'weiter', f: 'Möchtest du wissen, wie die Geschichte weitergeht?', art: 'eins', sp: 3, w: () => [{ t: 'Ja, unbedingt!', b: kat('rennt') }, { t: 'Vielleicht', b: kat('staunt') }, { t: 'Nein', b: kat('baron') }] }
    ];
    const ELTERN = [
      { id: 'alter', f: 'Wie alt ist das Kind?', w: ['unter 5', '5', '6', '7', '8', '9', '10', 'über 10'] },
      { id: 'vorher', f: 'Konnte es vorher schon Schach?', w: ['Nein', 'Ein bisschen', 'Ja, es spielt schon'] },
      { id: 'geraet', f: 'Womit wurde gespielt?', w: ['Handy', 'Tablet', 'Computer'] },
      { id: 'hilfe', f: 'Wie viel musstet ihr helfen?', w: ['Gar nicht', 'Ab und zu', 'Oft'], text: 'Wobei?' },
      { id: 'lesen', f: 'Kam das Kind mit den Texten zurecht?', w: ['Hat selbst gelesen', 'Hat zugehört', 'Wir haben vorgelesen'] },
      { id: 'pfoten', f: 'Wie gut findet ihr das hier? Fünf Pfoten sind das Beste.', reihen: ['Aussehen', 'Geschichte', 'Erklärungen', 'Bedienung'] },
      { id: 'wieder', f: 'Wollte euer Kind von sich aus noch einmal spielen?', w: ['Ja, mehrmals', 'Ja, einmal', 'Nein', 'Bisher gab es nur eine Gelegenheit'] },
      { id: 'gelernt', f: 'Habt ihr bemerkt, dass euer Kind etwas Neues über Schach gelernt hat?', w: ['Ja', 'Nein', 'Noch schwer zu sagen'], text: 'Was ist euch aufgefallen? (freiwillig)' },
      { id: 'warum', f: 'Warum hat das Kind aufgehört?', w: ['Kapitel geschafft', 'Müde oder keine Zeit', 'Zu schwer', 'Langweilig', 'Etwas ging nicht'] },
      { id: 'fehler', f: 'Ist etwas hängen geblieben oder war etwas falsch?', text: 'Was ist passiert, und an welcher Stelle?' },
      { id: 'zuerst', f: 'Was würdet ihr als Erstes ändern?', text: 'Ganz offen, das hilft uns am meisten' }
    ];
    let KIND = FRAGEN, N = KIND.length;
    function fragenVorbereiten() {
      const orte = ortwahl();
      const namen = new Set(orte.map(o => o.t));
      for (const id of ['rang', 'doof']) {
        const x = d.a[id];
        if (x && x.w) x.w = x.w.filter(t => namen.has(t) || (id === 'doof' && t === 'Nichts!'));
      }
      KIND = FRAGEN.filter(q => orte.length || !['rang', 'doof'].includes(q.id));
      const rang = KIND.find(q => q.id === 'rang');
      if (rang) rang.f = orte.length === 1 ? 'War das ein Lieblingsspiel für dich? Dann tippe es an. Sonst tippe auf „Weiter“.' :
        'Was hat dir am besten gefallen? Tippe zuerst deinen Liebling an. Du kannst bis zu ' + (orte.length === 2 ? 'zwei' : 'drei') + ' Spiele wählen.';
      N = KIND.length;
    }
    // ---------- Fenster ----------
    let T = null, s = 0, vorher = null;
    const kopf = t => `<header class="fb-kopf"><button type="button" class="fb-rund" data-zu aria-label="Schließen">✕</button><b>${t}</b>${s > 0 && s <= N && window.speechSynthesis ? '<button type="button" class="fb-rund" data-laut aria-label="Frage vorlesen">🔊</button>' : '<i></i>'}</header>`;
    const hat = id => { const x = d.a[id]; return !!x && !!((x.w && x.w.length) || x.p || (x.text && x.text.trim())); };
    const felder = () => `<div class="fb-felder" role="img" aria-label="Frage ${s} von ${N}">${KIND.map((q, k) => `<i class="${k % 2 ? 'dunkel' : 'hell'}${hat(q.id) ? ' da' : ''}${k === s - 1 ? ' jetzt' : ''}"></i>`).join('')}</div>`;
    const sagt = (wer, name, t) => `<div class="fb-sagt"><img src="${B}kopf-${wer}.png" alt=""><div class="fb-blase"><small>${name}</small><p tabindex="-1">${t}</p></div></div>`;
    const fuss = (z, w) => `<footer class="fb-fuss">${z ? `<button type="button" class="fb-btn" data-zurueck>Zurück</button>` : ''}<button type="button" class="fb-btn haupt" data-weiter>${w}</button></footer>`;
    function kachel(w, x, rang) {
      const i = ((x || {}).w || []).indexOf(w.t), an = i >= 0;
      return `<button type="button" class="fb-kachel${an ? ' an' : ''}${w.fig ? ' fig' : ''}${w.rund ? ' rund' : ''}" data-w="${esc(w.t)}"${w.allein ? ' data-allein' : ''}${rang && an ? ` data-platz="${i + 1}"` : ''} aria-pressed="${an}"><span class="fb-bild">${w.kisten ? `<span class="fb-kisten k${w.kisten}">${`<img src="${B}truemmer-kiste.webp" alt="">`.repeat(w.kisten)}</span>` : `<img src="${w.b}" alt="">`}</span><b>${esc(w.t)}</b></button>`;
    }
    const PF = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 19c6 0 11 5.5 11 10.5 0 4-3 6-6 5.5-2-.4-3-.8-5-.8s-3 .4-5 .8c-3 .5-6-1.500-6-5.500C9 24.500 14 19 20 19z"/><ellipse cx="7.500" cy="17.500" rx="4" ry="5.200" transform="rotate(-24 7.500 17.500)"/><ellipse cx="15.500" cy="10" rx="4.200" ry="5.800" transform="rotate(-7 15.500 10)"/><ellipse cx="24.500" cy="10" rx="4.200" ry="5.800" transform="rotate(7 24.500 10)"/><ellipse cx="32.500" cy="17.500" rx="4" ry="5.200" transform="rotate(24 32.500 17.500)"/></svg>';
    const pfoten = z => { const n = (((d.a.pfoten || {}).p) || {})[z] || 0; return `<div class="fb-reihe" role="group" aria-label="${z}"><span>${z}</span>${[1, 2, 3, 4, 5].map(k => `<button type="button" class="fb-pfote${k <= n ? ' an' : ''}" data-pf="${k}" data-reihe="${z}" aria-label="${z}: ${k} von 5" aria-pressed="${k === n}">${PF}</button>`).join('')}</div>`; };
    const feld = (id, ph) => `<label class="fb-text"><span class="fb-weg">${esc(ph)}</span><textarea data-text="${id}" rows="2" placeholder="${esc(ph)}">${esc((d.a[id] || {}).text)}</textarea></label>`;
    function inhalt() {
      if (s === 0) return kopf('Deine Meinung zählt!') + `<div class="fb-innen mitte"><img class="fb-jubel" src="${kat('winkt')}" alt="">${sagt('kruemel', 'Krümel', 'Psst! Hilfst du mir? Ich will wissen, wie dir das Katzendorf gefällt. Es gibt kein Richtig und kein Falsch!')}<p class="fb-klein">Alle Fragen sind freiwillig. Erst bist du dran, dann ein Erwachsener.<br>Bitte keine Namen hineinschreiben.</p></div>` + fuss(false, 'Los geht’s!');
      if (s <= N) { const q = KIND[s - 1], x = d.a[q.id]; return kopf('Deine Meinung') + `<div class="fb-innen">${felder()}${sagt('mira', 'Meisterin Mira', q.f)}<div class="fb-raster" style="--sp:${q.sp}" data-frage="${q.id}">${q.w().map(w => kachel(w, x, q.art === 'rang')).join('')}</div>${q.mehr ? feld(q.id, q.mehr) : ''}</div>` + fuss(true, 'Weiter'); }
      if (s === N + 1) return kopf('Für die Großen') + `<div class="fb-innen">${sagt('brezel', 'Bäckerin Brezel', 'Super gemacht! Jetzt gib das Gerät bitte einem Erwachsenen. Für euch habe ich auch ein paar Fragen.')}${ELTERN.map(q => `<section class="fb-zettel"><h3 id="fb-${q.id}">${q.f}</h3>${q.w ? `<div class="fb-chips" role="group" aria-labelledby="fb-${q.id}" data-frage="${q.id}">${q.w.map(w => { const an = ((d.a[q.id] || {}).w || []).includes(w); return `<button type="button" class="fb-chip${an ? ' an' : ''}" data-w="${esc(w)}" aria-pressed="${an}">${esc(w)}</button>`; }).join('')}</div>` : ''}${q.reihen ? q.reihen.map(z => pfoten(z)).join('') : ''}${q.text ? feld(q.id, q.text) : ''}</section>`).join('')}</div>` + fuss(true, 'Fertig');
      const teilen = kannTeilen();
      return kopf('Katzenpost') + `<div class="fb-innen mitte"><div class="fb-post"><img src="${kat('jubelt')}" alt=""><div class="fb-brief"><i></i></div></div>${sagt('kruemel', 'Krümel', 'Danke! Jetzt muss der Brief nur noch auf die Reise gehen.')}<div class="fb-knoepfe">${teilen ? '<button type="button" class="fb-btn haupt" data-teilen>Per WhatsApp oder E-Mail verschicken</button>' : ''}<button type="button" class="fb-btn${teilen ? '' : ' haupt'}" data-datei>Als Datei speichern</button><button type="button" class="fb-btn" data-kopie>Text kopieren</button></div><p class="fb-meldung" role="status" aria-live="polite">${teilen ? 'Wählt WhatsApp oder Mail und schickt den Brief an die Person, von der ihr das Spiel habt.' : 'Speichert die Datei und schickt sie an die Person, von der ihr das Spiel habt.'}</p><details class="fb-drin"><summary>Was steht in dem Brief?</summary><pre></pre></details></div>` + fuss(true, 'Zurück zum Spiel');
    }
    function male(fokus) {
      T.dataset.seite = s === 0 || s > N + 1 ? 'post' : s <= N ? 'kind' : 'gross'; T.innerHTML = `<div class="fb-karte" role="dialog" aria-modal="true" aria-label="Fragebogen">${inhalt()}</div>`;
      T.querySelectorAll('img').forEach(img => { img.onerror = () => {
          const ersatz = { 'ort-brunnen.webp': 'land-dorfplatz.webp', 'tor-rahmen.webp': 'karte-quer.webp' }[img.getAttribute('src').split('/').pop()];
          if (ersatz) img.src = B + ersatz;
          else img.hidden = true;
        }; });
      const p = $('.fb-drin pre', T); if (p) p.textContent = brief(); if (window.speechSynthesis) speechSynthesis.cancel();
      if (fokus) { const e = $('.fb-blase p', T); if (e) e.focus({ preventScroll: true }); }
    }
    function oeffne(seite) { if (T) return; fragenVorbereiten(); vorher = document.activeElement; T = document.createElement('div'); T.id = 'fb'; s = seite == null ? 0 : seite; document.body.appendChild(T); document.documentElement.classList.add('fb-offen'); if (window.STIMME && STIMME.still) STIMME.still(); T.addEventListener('click', klick); T.addEventListener('input', e => { const id = e.target.dataset.text; if (id) { (d.a[id] = d.a[id] || {}).text = e.target.value; merk(); } }); T.addEventListener('keydown', taste); male(true); }
    function schliesse() { if (!T) return; merk(); if (window.speechSynthesis) speechSynthesis.cancel(); T.remove(); T = null; document.documentElement.classList.remove('fb-offen'); if (vorher && vorher.isConnected) vorher.focus(); }
    function taste(e) {
      if (e.key === 'Escape') return schliesse(); if (e.key !== 'Tab') return;
      const F = [...T.querySelectorAll('button, textarea, summary')], v = F[0], l = F[F.length - 1];
      if (e.shiftKey && (document.activeElement === v || !F.includes(document.activeElement))) { e.preventDefault(); l.focus(); } else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); v.focus(); }
    }
    function klick(e) {
      const k = e.target.closest('button'); if (!k) return; const D = k.dataset;
      if ('zu' in D) return schliesse();
      if ('laut' in D) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(KIND[s - 1].f + ' ' + KIND[s - 1].w().map(w => w.t).join('. ')); u.lang = 'de-DE'; u.rate = 0.95; return speechSynthesis.speak(u); }
      if ('zurueck' in D) { s--; return male(true); }
      if ('weiter' in D) { if (s === N + 2) return schliesse(); s++; return male(true); }
      if (D.pf) { const x = d.a.pfoten = d.a.pfoten || {}, p = x.p = x.p || {}; p[D.reihe] = p[D.reihe] === +D.pf ? 0 : +D.pf; if (!p[D.reihe]) delete p[D.reihe]; merk(); k.parentNode.querySelectorAll('[data-pf]').forEach(y => { y.classList.toggle('an', +y.dataset.pf <= (p[D.reihe] || 0)); y.setAttribute('aria-pressed', +y.dataset.pf === p[D.reihe]); }); return; }
      if ('datei' in D) return speichere(); if ('teilen' in D) return teile(); if ('kopie' in D) return kopiere();
      const G = k.closest('[data-frage]'); if (!G) return;
      const id = G.dataset.frage, x = d.a[id] = d.a[id] || {}, q = KIND.find(y => y.id === id), rang = q && q.art === 'rang', viele = q && q.art === 'viele'; let w = x.w || [];
      if (w.includes(D.w)) w = w.filter(y => y !== D.w); else if (rang) { if (w.length > 2) return melde2(G); w = w.concat(D.w); } else if (!viele || 'allein' in D) w = [D.w]; else { const A = $('[data-allein]', G); w = w.filter(y => !A || y !== A.dataset.w).concat(D.w); }
      x.w = w; merk(); G.querySelectorAll('[data-w]').forEach(y => { const an = w.includes(y.dataset.w); y.classList.toggle('an', an); y.setAttribute('aria-pressed', an); if (rang && an) y.dataset.platz = w.indexOf(y.dataset.w) + 1; else delete y.dataset.platz; });
      const f = q && T.querySelectorAll('.fb-felder i')[s - 1]; if (f) f.classList.toggle('da', hat(id));
    }
    // Schon drei Plätze vergeben: die drei wackeln kurz, damit das Kind sieht, dass es erst einen wegnehmen muss
    function melde2(G) { G.querySelectorAll('.an').forEach(y => { y.classList.remove('wackel'); void y.offsetWidth; y.classList.add('wackel'); }); }
    function einladung(satz = 'Du hast das ganze Katzendorf geschafft! Verrätst du mir, wie es dir gefallen hat?', pose = 'jubelt') {
      const o = document.createElement('div'); o.id = 'fb'; o.dataset.seite = 'post';
      o.innerHTML = `<div class="fb-karte klein" role="dialog" aria-modal="true" aria-label="Einladung zum Fragebogen"><div class="fb-innen mitte"><img class="fb-jubel" src="${kat(pose)}" alt="">${sagt('kruemel', 'Krümel', satz)}<div class="fb-knoepfe"><button type="button" class="fb-btn haupt" data-ja>Ja, gern!</button><button type="button" class="fb-btn" data-nein>Später</button></div></div></div>`;
      o.addEventListener('click', e => { const j = e.target.closest('[data-ja]'); if (!j && !e.target.closest('[data-nein]')) return; o.remove(); if (j) oeffne(); }); document.body.appendChild(o); $('[data-ja]', o).focus();
    }

    // ---------- Brief ----------
    const zeit = n => (n < 60 ? n + ' s' : Math.floor(n / 60) + ' min ' + String(n % 60).padStart(2, '0') + ' s'), heute = () => new Date().toLocaleDateString('sv-SE');
    function stationen() {
      const S = CA ? CA.KAPITEL[0].stationen : (window.TESTBOGEN_PROBE || []), M = {}; [...d.besuche, ...(b ? [{ ...b, aus: 'gerade offen' }] : [])].filter(x => !x.demo).forEach(x => { const m = M[x.id] = M[x.id] || { mal: 0, sek: 0, fehler: 0, tipps: 0, ab: 0, sterne: 0 }; m.mal++; m.sek += x.sek; m.fehler += x.fehler; m.tipps += x.tipps; if (x.aus !== 'fertig') m.ab++; m.sterne = Math.max(m.sterne, x.sterne || 0); });
      return S.map(x => ({ id: x.id, titel: x.titel, m: M[x.id] }));
    }
    function brief() {
      const ant = q => { const x = d.a[q.id] || {}, t = [q.art === 'rang' ? (x.w || []).map((w, i) => `Platz ${i + 1}: ${w}`).join(', ') : (x.w || []).join(', '), Object.entries(x.p || {}).map(([k, n]) => `${k} ${n} von 5`).join(', '), (x.text || '').trim()].filter(Boolean).join(' – '); return `${q.f}\n  ${t || '(keine Antwort)'}\n`; }, S = stationen(), da = S.filter(x => x.m), nie = S.filter(x => !x.m);
      return ['KAT-ATTACK · Probespiel Kapitel 1', `Code ${d.code} · ${new Date().toLocaleDateString('de-DE')} · gespielt: ${zeit(d.aktiv)}`, '', '=== DAS KIND ===', '', ...KIND.map(ant), '=== DIE ELTERN ===', '', ...ELTERN.map(ant), '=== BEIM SPIELEN MITGEZÄHLT ===', '',
        ...da.map(({ titel, m }) => `${titel}: ${m.sterne ? '★'.repeat(m.sterne) : 'nicht geschafft'}, ${zeit(m.sek)}, ${m.mal}-mal geöffnet, Fehler ${m.fehler}, Tipps ${m.tipps}${m.ab ? `, abgebrochen ${m.ab}` : ''}`), ...(da.length ? [] : ['(noch nichts gespielt)']), '', ...(nie.length && da.length ? ['Nie geöffnet: ' + nie.map(x => x.titel).join(', '), ''] : []), ...(d.pannen.length ? ['Technische Fehler:', ...d.pannen.map(p => `- ${p.wo}: ${p.was}`), ''] : []),
        `Gerät: ${geraet()}`, '', '--- Daten zum Auswerten, bitte stehen lassen ---', JSON.stringify({ kat: 'testbogen', v: d.v, code: d.code, start: d.start, ende: new Date().toISOString(), geraet: geraet(), aktiv: d.aktiv, sterne: CA ? Object.fromEntries(CA.KAPITEL[0].stationen.map(x => [x.id, CA.starsOf(x.id)]).filter(x => x[1])) : (window.TESTBOGEN_STERNE || {}), a: d.a, besuche: b ? [...d.besuche, { ...b, aus: 'gerade offen' }] : d.besuche, pannen: d.pannen })].join('\n');
    }
    const geraet = () => { const u = navigator.userAgent, art = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android-Handy' : 'Android-Tablet') : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'Chromebook' : 'anderes Gerät'; return `${art}, ${window.innerWidth} × ${window.innerHeight}`; };
    const name = () => `Kat-Attack_${d.code}_${heute()}.txt`, datei = () => new File(['\ufeff' + brief()], name(), { type: 'text/plain' }), melde = t => { const e = T && $('.fb-meldung', T); if (e) { e.textContent = t; e.classList.add('neu'); } };
    const abgegeben = () => { d.abgegeben = new Date().toISOString(); if (CA && !CA.starsOf('k1-boss')) d.frueh = 1; else delete d.frueh; merk(); }; // danach lädt Krümel nicht mehr ein
    const kannTeilen = () => { try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [datei()] }); } catch (e) { return false; } };
    async function teile() { try { await navigator.share({ files: [datei()], title: 'Kat-Attack Fragebogen' }); abgegeben(); melde('Danke! Der Brief ist unterwegs.'); } catch (e) { if (e.name !== 'AbortError') melde('Das ging hier nicht. Nehmt bitte „Als Datei speichern“.'); } }
    async function speichere() {
      try {
        if (window.claude && claude.use) { const D = await claude.use('downloads'); if (!D) return melde('Speichern geht hier nicht. Nehmt bitte „Text kopieren“.'); await D.save({ filename: name(), data: '\ufeff' + brief() }); }
        else { const u = URL.createObjectURL(datei()), a = document.createElement('a'); a.href = u; a.download = name(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
        abgegeben(); melde(`Gespeichert als „${name()}“, meist im Ordner Downloads. Jetzt nur noch verschicken!`);
      } catch (e) { melde('Das hat nicht geklappt. Nehmt bitte „Text kopieren“.'); }
    }
    async function kopiere() {
      const t = brief(); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;top:0;opacity:0'; T.appendChild(x); x.select(); try { ok = document.execCommand('copy'); } catch (f) { } x.remove(); }
      if (ok) abgegeben(); else $('.fb-drin', T).open = true; melde(ok ? 'Kopiert! Jetzt in WhatsApp oder eine Mail einfügen.' : 'Bitte den Text unten markieren und kopieren.');
    }
    window.TESTBOGEN = { oeffne, einladung, brief, stand: () => d };
  }
  if (d.hinweisGelesen) starten();
  else startHinweis();
})();
