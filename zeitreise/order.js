/* Zeitreise Schweiz: Bild vormerken (Entwurf, Shop «damals heute»).
   1. Ausschnitt im Rahmen auf der Karte wählen, Produkt und Format oben wählen.
   2. Vorschau mit Rahmen und Preis. Bezahlen kommt erst mit Stripe und Gelato (siehe SHOP-KONZEPT.md).
   Bis dahin: Vormerken per Mail. Keine Daten gehen an uns ausser dem, was die Person selbst mailt.
   Panel 24.12.2026: Knopf heisst «Vormerken», Preise auf den Knöpfen, Schärfe pro Format geprüft, DE/FR/IT. */
(function () {
  "use strict";
  var MAIL = "hello@setqnh.ch";
  // Vormerken geht direkt in die Bestell-Liste im QNH Cockpit (Funktion shop_reserve, prüft alles und begrenzt pro Stunde).
  // Öffentlicher Schlüssel (publishable), sieht nur diese eine Funktion, nie die Liste.
  var DB = "https://ermlfcvlaxaruhxczfek.supabase.co", DBKEY = "sb_publishable_twqG8M8-Lek99ein7XHrFQ_DEQHXASS";
  // Bodenauflösung der Luftbilder (SWISSIMAGE und SWISSIMAGE HIST): 0,5 m. Für den Druck mindestens 150 dpi.
  var GROUND_M = 0.5, MIN_DPI = 150;
  var PRODUCTS = { // [id, Breite cm, Verhältnis, Verhältnis des Rahmens auf der Karte]
    single: { formats: [["30x40", 30, 3 / 4], ["50x70", 50, 5 / 7]] },
    pair:   { formats: [["40x30", 20, 4 / 3, 0.6], ["70x50", 35, 7 / 5, 0.62]] }, // Breite = eine Hälfte
    book:   { formats: [["20x20", 20, 1], ["30x30", 30, 1]] }
  };
  var FRAMES = [["none", null], ["natur", "#B98B5E"], ["schwarz", "#1F2226"], ["weiss", "#F3F3F1"]];
  var PRICE = { // CHF inkl. Versand, Vorschlag aus SHOP-KONZEPT.md (40×30 Paar: Vorschlag 24.12., Christoph entscheidet)
    "single/30x40/none": 39, "single/50x70/none": 59, "single/30x40/frame": 89, "single/50x70/frame": 139,
    "pair/40x30/none": 49, "pair/40x30/frame": 99, "pair/70x50/none": 69, "pair/70x50/frame": 149,
    "book/20x20": 69, "book/30x30": 119
  };
  var TXT = {
    de: {
      btn: "Als Bild bestellen", more: "Mehr zu Drucken, Rahmen und Preisen", region: "Bild vormerken: Ausschnitt wählen",
      soonBar: "Bestellen ab Januar 2027. Heute gratis vormerken.", noRoom: "Zu wenig Platz für den Rahmen. Bitte das Gerät drehen oder das Fenster grösser machen.",
      hint: "Verschieben und zoomen Sie die Karte. Gedruckt wird, was im Rahmen ist.",
      pairHint: "Beide Jahre zeigen denselben Ausschnitt, nebeneinander.",
      prod: "Produkt", fmt: "Format", cancel: "Abbrechen", next: "Weiter", busy: "Bild wird vorbereitet …",
      single: "Einzelbild", pair: "Damals und heute", book: "Buch", bookLong: "Buch «Mein Ort im Wandel»",
      from: "ab CHF {p}", cm: "{f} cm", pages: "{f} cm, {n} Seiten", quer: "{f} cm, quer",
      fit: "Passend herauszoomen", tooSmall: "Zu nah für {f} cm: Das Bild würde unscharf.",
      title: "Ihr Bild", frame: "Rahmen", frames: ["Ohne Rahmen", "Holz natur", "Schwarz", "Weiss"],
      incl: "inklusive Versand in der Schweiz",
      prevNote: "Vorschau. Der Druck hat keinen Schriftzug und ist schärfer.",
      soon: "Der Shop öffnet im Januar 2027. Merken Sie dieses Bild vor: Wir schreiben Ihnen, sobald Sie bestellen können. Vormerken kostet nichts.",
      mail: "Lieber per E-Mail vormerken",
      resMail: "E-Mail", resName: "Name (freiwillig)", resBtn: "Gratis vormerken", resBusy: "Wird vorgemerkt …",
      resOk: "Vorgemerkt. Ihre Nummer: {i}. Wir schreiben Ihnen an {m}, sobald Sie bestellen können.",
      resBadMail: "Bitte eine gültige E-Mail-Adresse eingeben.", resFull: "Gerade kommen sehr viele Vormerkungen. Bitte später nochmals versuchen oder per E-Mail vormerken.",
      resFail: "Das hat nicht geklappt. Bitte nochmals versuchen oder per E-Mail vormerken.",
      resPriv: "Wir brauchen Ihre E-Mail nur für diese Vormerkung und löschen sie spätestens sechs Monate nach dem Start des Shops.", resPrivLink: "Datenschutz", noMail: "Geht kein Mailprogramm auf? Kopieren Sie den Text und schicken Sie ihn an {m}.",
      copy: "Text kopieren", copied: "Kopiert. Jetzt in eine E-Mail an {m} einfügen.",
      back: "Ändern", close: "Zurück zur Karte",
      credit: "damals heute, ein Angebot von Christoph Umbricht. Karten und Luftbilder: © swisstopo. Kein Angebot von swisstopo.",
      map: "Karte", aerial: "Luftbild", edited: "bearbeitet", Map: "Karte", Aerial: "Luftbild", and: " und ", allYears: " (alle Jahre dazwischen)", frameIs: ". Rahmen: ",
      wandel: "{o} im Wandel", bis: "{a} bis {b}", yourPlace: "Ihr Ort", fail: "Das Bild konnte nicht vorbereitet werden. Bitte nochmals «Weiter» drücken.",
      mailIntro: "Guten Tag\n\nIch möchte dieses Bild vormerken:\n", mailPrice: "Preis: CHF ", mailEnd: "\n\nName:\nOrt:\n", subj: "Vormerken: ",
      preview: "Vorschau: ",
      own: "Eigener Satz", ownAdd: "+ CHF 9", ownPh: "z. B. Unser Haus seit 1987", ownHint: "Eine Zeile, höchstens 40 Zeichen. Wir lesen jeden Satz vor dem Druck.", ownIs: " Eigener Satz: «{s}».",
      pagesLbl: "Alle Seiten", cover: "Umschlag", pageN: "Seite {n}", busyN: "Seite {a} von {b} wird vorbereitet …"
    },
    fr: {
      btn: "Commander en image", more: "En savoir plus sur les tirages, cadres et prix", region: "Réserver une image : choisir le cadrage",
      soonBar: "Commande dès janvier 2027. Réservation gratuite dès aujourd'hui.", noRoom: "Pas assez de place pour le cadre. Tournez l'appareil ou agrandissez la fenêtre.",
      hint: "Déplacez et zoomez la carte. Nous imprimons ce qui est dans le cadre.",
      pairHint: "Les deux années montrent le même cadrage, côte à côte.",
      prod: "Produit", fmt: "Format", cancel: "Annuler", next: "Continuer", busy: "Préparation de l'image …",
      single: "Image", pair: "Hier et aujourd'hui", book: "Livre", bookLong: "Livre «Mon village au fil du temps»",
      from: "dès CHF {p}", cm: "{f} cm", pages: "{f} cm, {n} pages", quer: "{f} cm, paysage",
      fit: "Dézoomer juste assez", tooSmall: "Trop près pour {f} cm : l'image serait floue.",
      title: "Votre image", frame: "Cadre", frames: ["Sans cadre", "Bois naturel", "Noir", "Blanc"],
      incl: "livraison en Suisse comprise",
      prevNote: "Aperçu. L'impression n'a pas de filigrane et elle est plus nette.",
      soon: "La boutique ouvre en janvier 2027. Réservez cette image : nous vous écrirons dès que la commande sera possible. La réservation est gratuite.",
      mail: "Plutôt réserver par e-mail",
      resMail: "E-mail", resName: "Nom (facultatif)", resBtn: "Réserver gratuitement", resBusy: "Réservation en cours …",
      resOk: "Réservé. Votre numéro : {i}. Nous vous écrirons à {m} dès que vous pourrez commander.",
      resBadMail: "Veuillez saisir une adresse e-mail valide.", resFull: "Beaucoup de réservations arrivent en ce moment. Veuillez réessayer plus tard ou réserver par e-mail.",
      resFail: "Cela n'a pas fonctionné. Veuillez réessayer ou réserver par e-mail.",
      resPriv: "Nous utilisons votre e-mail uniquement pour cette réservation et l'effaçons au plus tard six mois après l'ouverture de la boutique.", resPrivLink: "Protection des données", noMail: "Aucun programme de messagerie ne s'ouvre ? Copiez le texte et envoyez-le à {m}.",
      copy: "Copier le texte", copied: "Copié. Collez-le dans un e-mail à {m}.",
      back: "Modifier", close: "Retour à la carte",
      credit: "damals heute, une offre de Christoph Umbricht. Cartes et images aériennes : © swisstopo. Pas une offre de swisstopo.",
      map: "carte", aerial: "image aérienne", edited: "retravaillée", Map: "Carte", Aerial: "Image aérienne", and: " et ", allYears: " (toutes les années)", frameIs: ". Cadre : ",
      wandel: "{o} au fil du temps", bis: "{a} à {b}", yourPlace: "Votre lieu", fail: "L'image n'a pas pu être préparée. Appuyez encore une fois sur «Continuer».",
      mailIntro: "Bonjour\n\nJe souhaite réserver cette image :\n", mailPrice: "Prix : CHF ", mailEnd: "\n\nNom :\nLocalité :\n", subj: "Réservation : ",
      preview: "Aperçu : ",
      own: "Votre phrase", ownAdd: "+ CHF 9", ownPh: "p. ex. Notre maison depuis 1987", ownHint: "Une ligne, 40 caractères au plus. Nous lisons chaque phrase avant l'impression.", ownIs: " Votre phrase : «{s}».",
      pagesLbl: "Toutes les pages", cover: "Couverture", pageN: "Page {n}", busyN: "Préparation de la page {a} sur {b} …"
    },
    it: {
      btn: "Ordinare come quadro", more: "Di più su stampe, cornici e prezzi", region: "Prenotare un'immagine: scegliere il riquadro",
      soonBar: "Ordini da gennaio 2027. Oggi prenotazione gratuita.", noRoom: "Troppo poco spazio per la cornice. Giri il dispositivo o ingrandisca la finestra.",
      hint: "Sposti e ingrandisca la carta. Stampiamo ciò che è nel riquadro.",
      pairHint: "Entrambi gli anni mostrano lo stesso riquadro, uno accanto all'altro.",
      prod: "Prodotto", fmt: "Formato", cancel: "Annulla", next: "Avanti", busy: "Preparazione dell'immagine …",
      single: "Immagine", pair: "Ieri e oggi", book: "Libro", bookLong: "Libro «Il mio paese nel tempo»",
      from: "da CHF {p}", cm: "{f} cm", pages: "{f} cm, {n} pagine", quer: "{f} cm, orizzontale",
      fit: "Allontanare lo zoom", tooSmall: "Troppo vicino per {f} cm: l'immagine sarebbe sfocata.",
      title: "La sua immagine", frame: "Cornice", frames: ["Senza cornice", "Legno naturale", "Nero", "Bianco"],
      incl: "spedizione in Svizzera inclusa",
      prevNote: "Anteprima. La stampa non ha la scritta ed è più nitida.",
      soon: "Il negozio apre a gennaio 2027. Prenoti questa immagine: le scriveremo appena potrà ordinare. La prenotazione è gratuita.",
      mail: "Meglio prenotare per e-mail",
      resMail: "E-mail", resName: "Nome (facoltativo)", resBtn: "Prenotare gratis", resBusy: "Prenotazione in corso …",
      resOk: "Prenotato. Il suo numero: {i}. Le scriveremo a {m} appena potrà ordinare.",
      resBadMail: "Inserisca un indirizzo e-mail valido.", resFull: "In questo momento arrivano moltissime prenotazioni. Riprovi più tardi o prenoti per e-mail.",
      resFail: "Non ha funzionato. Riprovi o prenoti per e-mail.",
      resPriv: "Usiamo la sua e-mail solo per questa prenotazione e la cancelliamo al più tardi sei mesi dopo l'apertura del negozio.", resPrivLink: "Protezione dei dati", noMail: "Non si apre nessun programma di posta? Copi il testo e lo invii a {m}.",
      copy: "Copiare il testo", copied: "Copiato. Lo incolli in un'e-mail a {m}.",
      back: "Modificare", close: "Torna alla carta",
      credit: "damals heute, un'offerta di Christoph Umbricht. Carte e immagini aeree: © swisstopo. Non è un'offerta di swisstopo.",
      map: "carta", aerial: "immagine aerea", edited: "rielaborata", Map: "Carta", Aerial: "Immagine aerea", and: " e ", allYears: " (tutti gli anni)", frameIs: ". Cornice: ",
      wandel: "{o} nel tempo", bis: "{a} fino al {b}", yourPlace: "Il suo luogo", fail: "Non è stato possibile preparare l'immagine. Prema di nuovo «Avanti».",
      mailIntro: "Buongiorno\n\nVorrei prenotare questa immagine:\n", mailPrice: "Prezzo: CHF ", mailEnd: "\n\nNome:\nLocalità:\n", subj: "Prenotazione: ",
      preview: "Anteprima: ",
      own: "La sua frase", ownAdd: "+ CHF 9", ownPh: "p. es. La nostra casa dal 1987", ownHint: "Una riga, al massimo 40 caratteri. Leggiamo ogni frase prima della stampa.", ownIs: " La sua frase: «{s}».",
      pagesLbl: "Tutte le pagine", cover: "Copertina", pageN: "Pagina {n}", busyN: "Preparazione della pagina {a} di {b} …"
    }
  };
  var sel = { product: "single", format: "30x40", frame: "none", own: false, text: "", page: 0 };
  var OWN = 9; // Aufpreis eigener Satz, CHF
  var gapNote = "";
  var spec = null; // genaue Auftragsdaten: Ausschnitt, Ebenen, Jahre
  function makeSpec(ys) {
    var map = A().mapA(), box = map.getContainer().getBoundingClientRect(), fr = frameEl.getBoundingClientRect();
    var p = function (x, y) { var q = map.unproject([x - box.left, y - box.top]); return [Math.round(q.lng * 1e6) / 1e6, Math.round(q.lat * 1e6) / 1e6]; };
    var sw = p(fr.left, fr.bottom), ne = p(fr.right, fr.top), d = new Date();
    var id = "DH-" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X");
    return { v: 1, id: id, product: sel.product, format: sel.format, kind: A().state.kind,
      bbox: [sw[0], sw[1], ne[0], ne[1]], zoom: Math.round(map.getZoom() * 100) / 100,
      years: ys.map(function (e) { var o = { label: A().disp(e), layer: e.layer, time: e.time }; if (e.url) o.url = e.url; return o; }) };
  }
  function specText() {
    if (!spec) return "";
    var o = JSON.parse(JSON.stringify(spec)); o.frame = sel.product === "book" ? null : sel.frame; o.text = ownText() || null; o.price = price();
    return JSON.stringify(o);
  }
  var shots = null; // Bilder aus dem Rahmen: [{ canvas, label }]
  var town = "", townAt = null, townJob = null;

  function A() { return window.ZR_APP; }
  function $(id) { return document.getElementById(id); }
  function L() { return TXT[A().lang()] || TXT.de; }
  function f(s, o) { return s.replace(/\{(\w)\}/g, function (_, k) { return o[k]; }); }
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function fmt() { return PRODUCTS[sel.product].formats.filter(function (x) { return x[0] === sel.format; })[0]; }
  function ratio() { var x = fmt(); return x ? x[2] : 1; }
  function frameRatio() { var x = fmt(); return x ? (x[3] || x[2]) : 1; }
  function ownText() { return sel.own ? sel.text.replace(/\s+/g, " ").trim().slice(0, 40) : ""; }
  function price() {
    var extra = ownText() ? OWN : 0;
    if (sel.product === "book") return PRICE["book/" + sel.format] + extra;
    return PRICE[sel.product + "/" + sel.format + "/" + (sel.frame === "none" ? "none" : "frame")] + extra;
  }
  function minPrice(p) {
    return Math.min.apply(null, Object.keys(PRICE).filter(function (k) { return k.indexOf(p + "/") === 0; }).map(function (k) { return PRICE[k]; }));
  }
  function fmtLabel(p, x) {
    var t = L(), size = x[0].replace("x", " × ");
    if (p === "book") return f(t.pages, { f: size, n: x[0] === "20x20" ? 32 : 40 });
    if (p === "pair") return f(t.quer, { f: size });
    return f(t.cm, { f: size });
  }
  function prodName(p, long) { var t = L(); return p === "book" && long ? t.bookLong : t[p]; }
  function placeName() {
    var here = (A().state.here || "").split(",").pop().replace(/\b\d{4}\s+/, "").replace(/\s*\(([A-Z]{2})\)\s*$/, "").trim();
    if (/standort|position|posizione/i.test(here)) here = "";
    // Gemeinde aus der Mitte des Rahmens zählt, die gesuchte Adresse nur, wenn sie dazu passt
    var s = town && (!here || here.indexOf(town) < 0 && town.indexOf(here) < 0) ? town : (here || town);
    return s || L().yourPlace;
  }
  // Welche Jahre gehören aufs Produkt
  function years() {
    var st = A().state, list = st.lists[st.kind];
    if (!list.length) return [];
    if (sel.product === "single") return [st.mode === "vergl" ? A().cur("a") : A().cur()];
    if (sel.product === "pair") {
      var a = st.mode === "vergl" ? A().cur("a") : A().cur(), b = st.mode === "vergl" ? A().cur("b") : list[list.length - 1];
      if (a === b) a = list[0];
      return a.num <= b.num ? [a, b] : [b, a];
    }
    return [list[0], list[list.length - 1]]; // Buch: Umschlag mit erstem und letztem Jahr
  }
  function bookYears() { // pro Seite ein Jahr, höchstens 30
    var st = A().state, list = st.lists[st.kind].slice();
    if (list.length <= 30) return list;
    var out = []; for (var k = 0; k < 30; k++) out.push(list[Math.round(k * (list.length - 1) / 29)]);
    return out;
  }
  function available(p) {
    var st = A().state, n = st.lists[st.kind].length;
    return p === "single" ? n > 0 : p === "pair" ? n > 1 : n > 3;
  }

  // Gemeinde in der Mitte des Rahmens nachschlagen (geo.admin.ch, nur Koordinaten)
  function lookupTown() {
    var c = A().mapA().getCenter();
    if (townAt && Math.abs(townAt.lng - c.lng) < 0.002 && Math.abs(townAt.lat - c.lat) < 0.0015 && townJob) return townJob;
    townAt = c; town = "";
    townJob = fetch("https://api3.geo.admin.ch/rest/services/all/MapServer/identify?geometryType=esriGeometryPoint&geometry=" + c.lng.toFixed(5) + "," + c.lat.toFixed(5) +
      "&sr=4326&layers=all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill&tolerance=0&returnGeometry=false")
      .then(function (r) { return r.json(); }).then(function (j) {
        var rs = (j.results || []).map(function (x) { return x.attributes || {}; });
        var now = rs.filter(function (a) { return a.is_current_jahr; })[0] || rs.sort(function (p, q) { return (q.jahr || 0) - (p.jahr || 0); })[0];
        if (now && now.gemname) town = now.gemname;
      }).catch(function () {});
    return townJob;
  }
  function withTimeout(p, ms) { return Promise.race([p, new Promise(function (ok) { setTimeout(ok, ms); })]); }

  // Ist der Ausschnitt gross genug für das Format? (nur Luftbilder, Karten sind gezeichnet)
  function groundWidth() {
    var map = A().mapA(), box = map.getContainer().getBoundingClientRect(), fr = frameEl.getBoundingClientRect();
    var y = fr.top + fr.height / 2 - box.top;
    var p = map.unproject([fr.left - box.left, y]), q = map.unproject([fr.right - box.left, y]);
    var R = 6371000, toR = Math.PI / 180, dLon = (q.lng - p.lng) * toR, lat = (p.lat + q.lat) / 2 * toR;
    return R * Math.abs(dLon) * Math.cos(lat);
  }
  function needWidth() { var x = fmt(); return x ? x[1] / 2.54 * MIN_DPI * GROUND_M : 0; }
  function fit(ms) {
    var map = A().mapA(), need = (sel.product === "pair" ? 2 : 1) * needWidth() * 1.08;
    map.easeTo({ zoom: map.getZoom() - Math.log(need / groundWidth()) / Math.LN2, duration: ms === 0 ? 0 : 700 });
  }
  function check() {
    var warn = $("oWarn"), go = $("oNext");
    if (!document.body.classList.contains("ordering")) return true;
    var aerial = A().state.kind !== "k", w = groundWidth(), need = sel.product === "pair" ? needWidth() * 2 : needWidth();
    var room = frameEl.clientWidth >= 90 && frameEl.clientHeight >= 90;
    var ok = room && (!aerial || w >= need);
    warn.hidden = ok;
    $("oFit").hidden = ok || !room;
    if (!room) $("oWarnTxt").textContent = L().noRoom;
    else if (!ok) $("oWarnTxt").textContent = f(L().tooSmall, { f: fmt()[0].replace("x", " × "), m: Math.ceil(need / 50) * 50, n: Math.round(w / 10) * 10 });
    go.disabled = !ok || !!run;
    return ok;
  }

  /* ---------- Schritt 1: Ausschnitt ---------- */
  var frameEl, barEl;
  function build() {
    var stage = document.querySelector(".stage");
    frameEl = h("div", { "class": "order-frame", id: "orderFrame", "aria-hidden": "true" });
    frameEl.appendChild(h("span", { "class": "order-src", text: "© swisstopo" }));
    barEl = h("div", { "class": "order-bar", id: "orderBar", role: "region" });
    barEl.innerHTML =
      '<div class="order-barhead"><svg class="dh-logo" viewBox="0 0 284 64" width="118" height="27" aria-label="damals heute" role="img"><text x="0" y="48" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="50" fill="#12243D">damals</text><line x1="154" y1="6" x2="154" y2="58" stroke="#1673BD" stroke-width="4"/><circle cx="154" cy="32" r="9" fill="#fff" stroke="#1673BD" stroke-width="4"/><text x="176" y="48" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="50" fill="#1673BD">heute</text></svg><p class="order-soonbar" id="oSoonBar"></p></div>' +
      '<p class="order-hint" id="oHint"></p>' +
      '<p class="sub-hint" id="oHint2" hidden></p>' +
      '<div class="order-row" role="group" id="oProd"></div>' +
      '<div class="order-row" role="group" id="oFmt"></div>' +
      '<div class="order-warn" id="oWarn" role="status" hidden><span id="oWarnTxt"></span> <button type="button" id="oFit"></button></div>' +
      '<div class="order-row order-go"><button type="button" class="wide alt" id="oCancel"></button><button type="button" class="wide" id="oNext"></button></div>';
    stage.appendChild(frameEl); stage.appendChild(barEl);
    $("oCancel").addEventListener("click", close);
    $("oNext").addEventListener("click", next);
    $("oFit").addEventListener("click", fit);
    var d = h("dialog", { id: "order", "class": "sheet", "aria-labelledby": "orderTitle" });
    d.innerHTML =
      '<div class="order-head"><h2 id="orderTitle"></h2><svg class="dh-logo" viewBox="0 0 284 64" width="118" height="27" aria-label="damals heute" role="img"><text x="0" y="48" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="50" fill="#12243D">damals</text><line x1="154" y1="6" x2="154" y2="58" stroke="#1673BD" stroke-width="4"/><circle cx="154" cy="32" r="9" fill="#fff" stroke="#1673BD" stroke-width="4"/><text x="176" y="48" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="50" fill="#1673BD">heute</text></svg></div>' +
      '<canvas id="oPreview" class="order-preview" width="900" height="700" role="img"></canvas>' +
      '<div id="oPagesBox" hidden><p class="sub-hint" id="oPagesLbl"></p><div class="order-pages" id="oPages" role="group"></div></div>' +
      '<p class="order-note" id="oNote"></p>' +
      '<p class="order-sum" id="oSum"></p>' +
      '<div id="oFrameBox"><p class="sub-hint" id="oFrameLbl"></p><div class="order-row" role="group" id="oFrames"></div></div>' +
      '<div class="order-own"><label class="order-own-on"><input type="checkbox" id="oOwn"> <span id="oOwnLbl"></span> <b id="oOwnAdd"></b></label>' +
      '<input type="text" id="oOwnTxt" maxlength="40" autocomplete="off" hidden><p class="sub-hint" id="oOwnHint" hidden></p></div>' +
      '<p class="order-price"><span id="oPrice"></span> <small id="oIncl"></small></p>' +
      '<div class="order-soon" id="oSoon"><p id="oSoonTxt"></p>' +
      '<form class="order-res" id="oRes" novalidate>' +
      '<label class="order-field"><span id="oResMailLbl"></span><input type="email" id="oResMail" autocomplete="email" inputmode="email" maxlength="200" required></label>' +
      '<label class="order-field"><span id="oResNameLbl"></span><input type="text" id="oResName" autocomplete="name" maxlength="100"></label>' +
      '<input type="text" id="oResHp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="order-hp">' +
      '<button type="submit" class="wide" id="oResBtn"></button>' +
      '<p class="sub-hint" id="oResPriv"></p></form>' +
      '<p class="order-resmsg" id="oResMsg" role="status" aria-live="polite"></p>' +
      '<a class="order-mail" id="oMail" href="#"></a>' +
      '<p class="order-nomail" id="oNoMail"></p><button type="button" class="wide alt" id="oCopy"></button></div>' +
      '<p class="order-more"><a id="oMore" href="shop/"></a></p>' +
      '<div class="order-go"><button type="button" class="wide alt" id="oBack"></button></div>' +
      '<p class="credit" id="oCredit"></p>' +
      '<form method="dialog"><button class="close order-close" id="oClose"></button></form>';
    document.body.appendChild(d);
    $("oBack").addEventListener("click", function () { stay = true; d.close(); open(); });
    var stay = false;
    $("oOwn").addEventListener("change", function () { sel.own = this.checked; showDialog(); if (sel.own) $("oOwnTxt").focus(); });
    var ownT = 0;
    $("oOwnTxt").addEventListener("input", function () { sel.text = this.value; clearTimeout(ownT); ownT = setTimeout(function () { refresh(); }, 250); });
    $("oRes").addEventListener("submit", function (e) { e.preventDefault(); reserve(); });
    $("oCopy").addEventListener("click", function () {
      var t = L(), txt = mailBody();
      var done = function () { $("oNoMail").textContent = f(t.copied, { m: MAIL }); };
      try { navigator.clipboard.writeText(MAIL + "\n\n" + txt).then(done, function () { $("oNoMail").textContent = MAIL + "\n\n" + txt; }); }
      catch (e) { $("oNoMail").textContent = MAIL + "\n\n" + txt; }
    });
    d.addEventListener("close", function () {
      if (shots) shots.forEach(function (s) { s.canvas.width = 0; });
      shots = null;
      if (!document.body.classList.contains("ordering") && !stay) close();
      stay = false;
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("ordering")) close(); });
    A().mapA().on("move", function () { if (document.body.classList.contains("ordering")) check(); });
    A().mapA().on("moveend", function (e) { if (e.originalEvent && document.body.classList.contains("ordering")) remember(); });
  }
  function texts() {
    var t = L();
    barEl.setAttribute("aria-label", t.region);
    $("oSoonBar").textContent = t.soonBar; $("oHint").textContent = t.hint; $("oHint2").textContent = t.pairHint;
    $("oProd").setAttribute("aria-label", t.prod); $("oFmt").setAttribute("aria-label", t.fmt);
    $("oCancel").textContent = t.cancel; $("oFit").textContent = t.fit; $("oNext").textContent = t.next;
    $("orderTitle").textContent = t.title; $("oFrameLbl").textContent = t.frame; $("oFrames").setAttribute("aria-label", t.frame);
    $("oIncl").textContent = t.incl; $("oNote").textContent = t.prevNote + (gapNote ? " " + gapNote : ""); $("oSoonTxt").textContent = t.soon;
    $("oMail").textContent = t.mail;
    $("oResMailLbl").textContent = t.resMail; $("oResNameLbl").textContent = t.resName; $("oResBtn").textContent = res.busy ? t.resBusy : t.resBtn;
    $("oResPriv").textContent = t.resPriv + " "; $("oResPriv").appendChild(h("a", { href: "shop/datenschutz.html", target: "_blank", rel: "noopener", text: t.resPrivLink })); $("oNoMail").textContent = f(t.noMail, { m: MAIL }); $("oCopy").textContent = t.copy;
    $("oBack").textContent = t.back; $("oClose").textContent = t.close; $("oCredit").textContent = t.credit; $("oMore").textContent = t.more;
    var sp = document.querySelector("#orderBtn span"); if (sp) sp.textContent = t.btn;
  }
  function chip(group, label, on, fn) {
    var b = h("button", { type: "button", "aria-pressed": String(on) });
    if (Array.isArray(label)) { b.appendChild(h("span", { text: label[0] })); b.appendChild(h("small", { text: label[1] })); } else b.textContent = label;
    b.addEventListener("click", fn);
    group.appendChild(b);
  }
  // Neu gebaute Knöpfe: der Fokus bleibt auf dem gewählten, sonst verliert ihn die Tastatur
  function keepFocus(box, build) {
    var had = box.contains(document.activeElement); build();
    if (had) { var b = box.querySelector("[aria-pressed=true]"); if (b) b.focus({ preventScroll: true }); }
  }
  // Anderes Produkt oder Format: wieder vom Ausschnitt ausgehen, den der Mensch gewählt hat, nicht vom zuletzt angepassten
  var home = null;
  function again() {
    keepFocus($("oProd"), function () { keepFocus($("oFmt"), chips); });
    fresh(true);
  }
  function fresh(reset) {
    place(true); if (reset) back(); centre();
    if (check()) return;
    fit(0); place(); // erst nach dem Zoomen steht fest, ob die Warnung bleibt
  }
  function back() { if (home) { var m = A().mapA(); m.stop(); m.jumpTo({ center: home.c, zoom: home.z }); } }
  function remember() { var m = A().mapA(); home = { c: m.getCenter(), z: m.getZoom() }; }
  function chips() {
    var p = $("oProd"), g = $("oFmt"), t = L(); p.textContent = ""; g.textContent = "";
    if (!available(sel.product)) { sel.product = "single"; sel.format = PRODUCTS.single.formats[0][0]; }
    Object.keys(PRODUCTS).forEach(function (k) {
      if (!available(k)) return;
      chip(p, [prodName(k), f(t.from, { p: minPrice(k) })], sel.product === k, function () {
        sel.product = k; sel.format = PRODUCTS[k].formats[0][0]; again();
      });
    });
    PRODUCTS[sel.product].formats.forEach(function (x) {
      chip(g, fmtLabel(sel.product, x), sel.format === x[0], function () { sel.format = x[0]; again(); });
    });
  }
  // Rahmen so gross wie möglich in die freie Fläche über der Leiste
  function place(again) {
    $("oHint2").hidden = sel.product !== "pair";
    $("oWarn").hidden = again !== "warn"; // zuerst ohne Warnung messen
    var stage = document.querySelector(".stage").getBoundingClientRect();
    // Wenig Höhe (Handy quer, starker Zoom am Laptop): Leiste als Spalte rechts, Rahmen links daneben
    var side = stage.height < 560 && stage.width > stage.height * 1.15;
    document.body.classList.toggle("order-side", side);
    document.body.classList.toggle("order-tiny", !side && stage.height < 660);
    var bar = barEl.getBoundingClientRect(), ts = document.querySelector(".topstack").getBoundingClientRect();
    var top = side ? 14 : Math.max(16, ts.bottom - stage.top + 12), bottom = side ? stage.height - 14 : (bar.top - stage.top) - 16;
    var x0 = side ? Math.max(14, parseFloat(getComputedStyle(barEl).getPropertyValue("--safe-l")) || 0) : 16, x1 = side ? bar.left - stage.left - 14 : stage.width - 16;
    var w = Math.max(0, x1 - x0), hgt = Math.max(0, bottom - top);
    var r = frameRatio(), fw = Math.min(w, hgt * r), fh = fw / r;
    frameEl.style.width = fw + "px"; frameEl.style.height = fh + "px";
    frameEl.style.left = x0 + (w - fw) / 2 + "px"; frameEl.style.top = top + (hgt - fh) / 2 + "px";
    check();
    // Die Warnung macht die Leiste höher: Rahmen noch einmal einpassen
    if (!again && !$("oWarn").hidden && Math.min(fw, fh) >= 90 && barEl.getBoundingClientRect().top < bar.top - 2) place("warn");
  }
  // Was vorher in der Mitte der freien Karte lag (zum Beispiel die Nadel), liegt jetzt in der Mitte des Rahmens
  var padBefore = null;
  function centre() {
    if (!document.body.classList.contains("ordering")) return;
    var map = A().mapA(), box = map.getContainer().getBoundingClientRect(), fr = frameEl.getBoundingClientRect(), d = 2 * (fr.top + fr.height / 2 - box.top) - box.height, x = 2 * (fr.left + fr.width / 2 - box.left) - box.width;
    map.jumpTo({ center: map.getCenter(), padding: { top: Math.max(0, Math.round(d)), bottom: Math.max(0, Math.round(-d)), left: Math.max(0, Math.round(x)), right: Math.max(0, Math.round(-x)) } });
  }
  function open() {
    var app = A();
    if (!app.state.lists[app.state.kind].length) return;
    app.stopPlay();
    texts();
    document.body.classList.add("ordering");
    if (app.state.mode === "vergl" && available("pair")) { sel.product = "pair"; sel.format = "40x30"; }
    chips();
    place();
    // Zu nah für das kleinste Format? Dann gleich passend herauszoomen, der Ausschnitt bleibt in der Mitte
    if (!padBefore) padBefore = app.mapA().getPadding();
    remember();
    setTimeout(function () { fresh(); }, 60);
    $("oNext").focus();
  }
  function close() {
    cancel();
    document.body.classList.remove("ordering");
    var m = A().mapA();
    if (padBefore) { back(); m.jumpTo({ center: m.getCenter(), padding: padBefore }); padBefore = null; }
    home = null;
    A().render(false); var b = $("orderBtn"); if (b) b.focus();
  }
  // Läuft gerade eine Aufnahme? Abbrechen stellt Jahr und Ansicht sofort wieder her, der alte Lauf endet von selbst.
  var run = null;
  function cancel() { var x = run; run = null; if (x) { x.off = true; if (x.restore) x.restore(); } idle(); }
  function idle() { document.body.classList.remove("order-shooting"); lock(false); $("oNext").textContent = L().next; $("oNext").disabled = false; }
  function lock(on) { Array.prototype.forEach.call(barEl.querySelectorAll("#oProd button,#oFmt button,#oFit"), function (b) { b.disabled = on; }); }

  /* ---------- Bild aus dem Rahmen holen ---------- */
  function waitIdle(map) {
    return new Promise(function (ok) {
      var done = false, t = setTimeout(fin, 15000);
      function fin() { if (done) return; done = true; clearTimeout(t); setTimeout(ok, 250); }
      if (map.loaded() && map.areTilesLoaded()) setTimeout(function () { if (map.areTilesLoaded()) fin(); else map.once("idle", fin); }, 400);
      else map.once("idle", fin);
    });
  }
  function grab(map) {
    return new Promise(function (ok, no) {
      map.once("render", function () {
        try {
          var cv = map.getCanvas(), box = map.getContainer().getBoundingClientRect(), fr = frameEl.getBoundingClientRect();
          var k = cv.width / box.width;
          var out = document.createElement("canvas"); out.width = Math.round(fr.width * k); out.height = Math.round(fr.height * k);
          out.getContext("2d").drawImage(cv, (fr.left - box.left) * k, (fr.top - box.top) * k, fr.width * k, fr.height * k, 0, 0, out.width, out.height);
          ok(out);
        } catch (e) { no(e); }
      });
      map.triggerRepaint();
    });
  }
  // Ein Jahr nach dem andern zeigen, abfotografieren, danach alles zurück wie vorher (auch nach einem Fehler)
  function shoot(list, step, job) {
    var app = A(), st = app.state, map = app.mapA();
    var keep = { mode: st.mode, i: st.i, a: st.a, b: st.b };
    var all = st.lists[st.kind], out = [];
    function restore() { st.mode = keep.mode; st.i = keep.i; st.a = keep.a; st.b = keep.b; }
    function alive() { if (job.off) throw new Error("abgebrochen"); }
    job.restore = restore;
    return list.reduce(function (p, e) {
      return p.then(function () {
        alive();
        if (step) step(out.length);
        st.mode = "reise"; st.i = all.indexOf(e); app.render(false);
        return waitIdle(map).then(function () { alive(); return grab(map); }).then(function (c) { out.push({ canvas: c, label: app.disp(e) }); });
      });
    }, Promise.resolve()).then(function () { alive(); restore(); return out; }, function (e) { if (!job.off) restore(); throw e; });
  }
  function next() {
    if (run || !check()) return;
    var job = run = { off: false }, btn = $("oNext"), t = L(); btn.disabled = true; btn.textContent = t.busy; lock(true); A().mapA().stop();
    document.body.classList.add("order-shooting");
    var ys = sel.product === "book" ? bookYears() : years();
    sel.page = 0; spec = makeSpec(ys); res.done = null; if ($("oRes")) { mailAlt(true); resMsg(""); }
    withTimeout(lookupTown(), 3000).then(function () { return shoot(ys, ys.length > 2 ? function (k) { btn.textContent = f(t.busyN, { a: k + 1, b: ys.length }); } : null, job); }).then(function (s) {
      if (job.off) return;
      shots = s;
      // Lücken im Luftbild, die mit einem anderen Jahr gefüllt sind: im Auftrag festhalten und dem Kunden sagen
      gapNote = ys.map(function (e, k) { var g = A().filledIn(e, spec.bbox); if (g && spec.years[k]) spec.years[k].filled = g.years; return A().filledText(e, spec.bbox); }).filter(Boolean).join(" ");
      document.body.classList.remove("ordering");
      showDialog();
    }).catch(function () {
      if (job.off) return;
      $("oWarn").hidden = false; $("oWarnTxt").textContent = t.fail; $("oFit").hidden = true;
    }).then(function () {
      if (job.off) return; // abgebrochen: cancel() hat schon aufgeräumt
      run = null; idle();
      A().render(false);
    });
  }

  /* ---------- Schritt 2: Vorschau ---------- */
  function summary() {
    var t = L(), y = years().map(function (e) { return A().disp(e); });
    var kind = A().state.kind === "k" ? t.map : t.aerial;
    return prodName(sel.product, true) + ", " + fmtLabel(sel.product, fmt()) + ". " + placeName() + ", " + kind + " " + y.join(t.and) +
      (sel.product === "book" ? t.allYears : t.frameIs + t.frames[FRAMES.map(function (x) { return x[0]; }).indexOf(sel.frame)]) + "." +
      (ownText() ? f(t.ownIs, { s: ownText() }) : "");
  }
  function mailBody() { var t = L(); return t.mailIntro + summary() + "\n" + t.mailPrice + price() + ".–\nLink: " + location.href + t.mailEnd + "\n\n" + (spec ? spec.id + "\n" + specText() : ""); }
  var res = { busy: false, done: null }; // Vormerken direkt: läuft, oder die vergebene Nummer
  function newId() { var d = new Date(); return "DH-" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X"); }
  function mailAlt(on) { ["oRes", "oMail", "oNoMail", "oCopy"].forEach(function (k) { $(k).hidden = !on; }); }
  function resMsg(text, bad) { var m = $("oResMsg"); m.textContent = text; m.classList.toggle("bad", !!bad); }
  function reserve(again) {
    var t = L(), mail = $("oResMail").value.trim(), name = $("oResName").value.trim();
    if (res.busy || !spec) return;
    if ($("oResHp").value) return; // Feld für Programme, Menschen sehen es nicht
    if (!/^[^@\s<>]+@[^@\s<>]+\.[a-z]{2,}$/i.test(mail)) { resMsg(t.resBadMail, true); $("oResMail").focus(); return; }
    res.busy = true; $("oResBtn").disabled = true; $("oResBtn").textContent = t.resBusy; resMsg("");
    var body = JSON.parse(specText()); body.link = location.href; body.lang = A().lang(); body.place = placeName();
    fetch(DB + "/rest/v1/rpc/shop_reserve", { method: "POST", headers: { apikey: DBKEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_spec: body, p_email: mail, p_name: name }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: r.ok, j: null }; }); })
      .then(function (x) {
        res.busy = false; $("oResBtn").disabled = false; $("oResBtn").textContent = t.resBtn;
        if (x.ok) { res.done = { id: x.j, mail: mail }; mailAlt(false); resMsg(f(t.resOk, { i: String(x.j).replace(/-/g, "\u2011"), m: mail })); return; }
        var code = x.j && x.j.code, msg = x.j && x.j.message;
        if (code === "23505" && !again) { spec.id = newId(); refresh(); return reserve(true); }
        resMsg(msg === "email" ? t.resBadMail : msg === "busy" ? t.resFull : t.resFail, true);
      }, function () { res.busy = false; $("oResBtn").disabled = false; $("oResBtn").textContent = t.resBtn; resMsg(t.resFail, true); });
  }
  function showDialog() {
    var d = $("order"), t = L();
    texts();
    $("oFrameBox").hidden = sel.product === "book";
    var g = $("oFrames"); keepFocus(g, function () { g.textContent = "";
    FRAMES.forEach(function (x, k) {
      chip(g, t.frames[k], sel.frame === x[0], function () { sel.frame = x[0]; showDialog(); });
    }); });
    $("oOwn").checked = sel.own; $("oOwnLbl").textContent = t.own; $("oOwnAdd").textContent = t.ownAdd;
    $("oOwnTxt").hidden = $("oOwnHint").hidden = !sel.own; $("oOwnTxt").placeholder = t.ownPh; $("oOwnHint").textContent = t.ownHint;
    if ($("oOwnTxt").value !== sel.text) $("oOwnTxt").value = sel.text;
    pages();
    refresh();
    if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
  }
  // Vorschau, Text und Preis neu, ohne die Knöpfe neu zu bauen
  function refresh() {
    var t = L();
    draw();
    var sum = summary(), y = years().map(function (e) { return A().disp(e); });
    $("oSum").textContent = sum;
    $("oPreview").setAttribute("aria-label", t.preview + sum);
    $("oPrice").textContent = "CHF " + price() + ".–";
    $("oMail").href = "mailto:" + MAIL + "?subject=" + encodeURIComponent(t.subj + placeName() + " " + y.join("/") + (spec ? " (" + spec.id + ")" : "")) + "&body=" + encodeURIComponent(mailBody());
    if (sel.product === "book") thumbs();
  }
  // Buch: kleine Bilder aller Seiten, Tippen zeigt die Seite gross
  function pages() {
    var box = $("oPages"), t = L(), on = sel.product === "book" && shots && shots.length > 1;
    $("oPagesBox").hidden = !on; box.textContent = ""; if (!on) return;
    $("oPagesLbl").textContent = t.pagesLbl;
    for (var k = 0; k <= shots.length; k++) (function (k) {
      var b = h("button", { type: "button", "aria-pressed": String(k === sel.page), "aria-label": k ? f(t.pageN, { n: k }) + ", " + shots[k - 1].label : t.cover });
      b.appendChild(h("canvas", { width: "150", height: "117" }));
      b.appendChild(h("small", { text: k ? shots[k - 1].label : t.cover }));
      b.addEventListener("click", function () {
        sel.page = k; Array.prototype.forEach.call(box.children, function (x, i) { x.setAttribute("aria-pressed", String(i === k)); });
        draw();
      });
      box.appendChild(b);
    })(k);
  }
  function thumbs() {
    var box = $("oPages"), big = document.createElement("canvas"); big.width = 900; big.height = 700;
    var keep = sel.page;
    Array.prototype.forEach.call(box.children, function (b, k) {
      sel.page = k; paint(big.getContext("2d"), 900, 700, true);
      var c = b.querySelector("canvas"), g = c.getContext("2d"); g.clearRect(0, 0, c.width, c.height); g.drawImage(big, 0, 0, c.width, c.height);
    });
    sel.page = keep;
  }
  function draw() { var c = $("oPreview"); paint(c.getContext("2d"), c.width, c.height); }
  function paint(g, W, H) {
    g.fillStyle = "#E7ECF1"; g.fillRect(0, 0, W, H);
    var font = getComputedStyle(document.body).getPropertyValue("--f-display") || "sans-serif";
    if (sel.product === "book") { if (sel.page > 0 && shots[sel.page - 1]) drawPage(g, W, H, font, shots[sel.page - 1], sel.page); else drawBook(g, W, H, font); return mark(g, W, H, font); }
    var r = ratio(), frameC = FRAMES.filter(function (x) { return x[0] === sel.frame; })[0][1];
    var maxW = W * 0.78, maxH = H * 0.84, fw = Math.min(maxW, maxH * r), fh = fw / r;
    var x = (W - fw) / 2, y = (H - fh) / 2;
    g.fillStyle = "rgba(18,36,61,.18)"; g.fillRect(x + 6, y + 8, fw, fh);
    var bw = frameC ? fw * 0.035 : 0;
    if (frameC) { g.fillStyle = frameC; g.fillRect(x, y, fw, fh); }
    var pad = fw * 0.06, ix = x + bw + pad, iy = y + bw + pad, iw = fw - 2 * (bw + pad), ih = fh - 2 * (bw + pad);
    g.fillStyle = "#FFFFFF"; g.fillRect(x + bw, y + bw, fw - 2 * bw, fh - 2 * bw);
    if (frameC === "#F3F3F1") { g.strokeStyle = "#D5D7DA"; g.lineWidth = 1; g.strokeRect(x + .5, y + .5, fw - 1, fh - 1); }
    var cap = fw * 0.085; ih -= cap;
    var n = shots.length;
    shots.forEach(function (s, k) {
      var cw = (iw - (n - 1) * pad * 0.5) / n, cx = ix + k * (cw + pad * 0.5);
      cover(g, s.canvas, cx, iy, cw, ih);
      g.fillStyle = "#12243D"; g.font = "700 " + Math.round(cap * 0.6) + "px " + font; g.textAlign = "center";
      if (n > 1) g.fillText(s.label, cx + cw / 2, iy + ih + cap * 0.55);
    });
    g.textAlign = "center"; g.fillStyle = "#12243D";
    var own = ownText(), title = placeName() + (n === 1 ? " · " + shots[0].label : "");
    if (n === 1 && own) {
      g.font = "700 " + fitFont(g, own, cap * 0.5, iw, font) + "px " + font; g.fillText(own, ix + iw / 2, iy + ih + cap * 0.5);
      g.font = "600 " + Math.round(cap * 0.3) + "px " + font; g.fillStyle = "#5E7390"; g.fillText(title, ix + iw / 2, iy + ih + cap * 0.88); g.fillStyle = "#12243D";
    }
    else if (n === 1) { g.font = "700 " + Math.round(cap * 0.6) + "px " + font; g.fillText(title, ix + iw / 2, iy + ih + cap * 0.55); }
    else { var line = own || placeName(); g.font = "600 " + fitFont(g, line, cap * 0.4, iw * 0.6, font) + "px " + font; g.fillText(line, ix + iw / 2, iy + ih + cap * 0.92); }
    // dezent am Papierrand: Logo unten links, Quelle unten rechts
    var foot = y + fh - bw - pad * 0.3;
    logo(g, ix, foot, cap * 0.26, font);
    g.font = Math.max(7, Math.round(cap * 0.17)) + "px sans-serif"; g.fillStyle = "#8A99AD"; g.textAlign = "right";
    g.fillText(srcLine(), ix + iw, foot); g.textAlign = "center";
    mark(g, W, H, font);
  }
  function srcLine() { var t = L(); return (A().state.kind === "k" ? t.Map : t.Aerial) + " © swisstopo, " + t.edited; }
  // Logo «damals | heute» einfarbig grau, Grundlinie bei y, Schrifthöhe hh
  function logo(g, x, y, hh, font) {
    g.save(); g.fillStyle = g.strokeStyle = "#9AA5B4"; g.textAlign = "left";
    g.font = "700 " + Math.round(hh) + "px \"Barlow Condensed\", " + font;
    var w1 = g.measureText("damals").width, gap = hh * 0.42;
    g.fillText("damals", x, y);
    var lx = x + w1 + gap, top = y - hh * 0.84, bot = y + hh * 0.2;
    g.lineWidth = Math.max(1, hh * 0.08); g.beginPath(); g.moveTo(lx, top); g.lineTo(lx, bot); g.stroke();
    g.beginPath(); g.arc(lx, (top + bot) / 2, hh * 0.18, 0, 7); g.fillStyle = "#fff"; g.fill(); g.stroke();
    g.fillStyle = "#9AA5B4"; g.fillText("heute", lx + gap, y);
    g.restore();
  }
  // Wasserzeichen über der Vorschau: locker gesetzt, damit man das eigene Haus noch sieht
  function mark(g, W, H, font) {
    var t = ({ fr: "APERÇU", it: "ANTEPRIMA" }[(document.documentElement.lang || "de").slice(0, 2)] || "VORSCHAU") + " · © swisstopo";
    g.save(); g.translate(W / 2, H / 2); g.rotate(-0.49);
    g.font = "600 34px " + font; g.textAlign = "center";
    g.fillStyle = "rgba(255,255,255,.30)"; g.strokeStyle = "rgba(18,36,61,.18)"; g.lineWidth = 1.2;
    var step = g.measureText(t).width + 160;
    for (var y = -H; y < H; y += 170) for (var x = -W - ((y / 170) % 2) * step / 2; x < W; x += step) { g.strokeText(t, x, y); g.fillText(t, x, y); }
    g.restore();
  }
  function drawBook(g, W, H, font) {
    var t = L(), s = Math.min(W, H) * 0.72, x = (W - s) / 2, y = (H - s) / 2;
    g.fillStyle = "rgba(18,36,61,.2)"; g.fillRect(x + 10, y + 10, s, s);
    g.fillStyle = "#12243D"; g.fillRect(x - 10, y, 12, s); // Buchrücken
    g.fillStyle = "#FFFFFF"; g.fillRect(x, y, s, s);
    cover(g, shots[0].canvas, x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.62);
    var y0 = years();
    g.fillStyle = "#12243D"; g.textAlign = "center";
    var head = ownText() || f(t.wandel, { o: placeName() });
    g.font = "700 " + fitFont(g, head, s * 0.07, s * 0.86, font) + "px " + font; g.fillText(head, x + s / 2, y + s * 0.83);
    g.font = "600 " + Math.round(s * 0.045) + "px " + font; g.fillStyle = "#1673BD";
    g.fillText((ownText() ? placeName() + ", " : "") + f(t.bis, { a: A().disp(y0[0]), b: A().disp(y0[1]) }), x + s / 2, y + s * 0.91);
    logo(g, x + s * 0.03, y + s * 0.985, s * 0.03, font); g.font = Math.max(7, Math.round(s * 0.018)) + "px sans-serif"; g.fillStyle = "#8A99AD"; g.textAlign = "right"; g.fillText(srcLine(), x + s * 0.97, y + s * 0.985); g.textAlign = "center";
  }
  // Buchseite: ein Jahr pro Seite
  function drawPage(g, W, H, font, shot, n) {
    var s = Math.min(W, H) * 0.72, x = (W - s) / 2, y = (H - s) / 2;
    g.fillStyle = "rgba(18,36,61,.2)"; g.fillRect(x + 8, y + 8, s, s);
    g.fillStyle = "#FFFFFF"; g.fillRect(x, y, s, s);
    cover(g, shot.canvas, x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.7);
    g.fillStyle = "#12243D"; g.textAlign = "center";
    g.font = "700 " + Math.round(s * 0.08) + "px " + font; g.fillText(shot.label, x + s / 2, y + s * 0.88);
    g.font = "600 " + Math.round(s * 0.032) + "px " + font; g.fillStyle = "#5E7390"; g.fillText(placeName(), x + s / 2, y + s * 0.93);
    g.font = Math.max(7, Math.round(s * 0.018)) + "px sans-serif"; g.fillStyle = "#8A99AD"; g.textAlign = "right"; g.fillText(srcLine(), x + s * 0.97, y + s * 0.985);
    g.textAlign = "left"; g.fillText(String(n), x + s * 0.03, y + s * 0.985); g.textAlign = "center";
  }
  // Schrift so gross wie möglich, aber nie breiter als w
  function fitFont(g, txt, size, w, font) {
    var px = Math.round(size); g.font = "700 " + px + "px " + font;
    while (px > 8 && g.measureText(txt).width > w) { px--; g.font = "700 " + px + "px " + font; }
    return px;
  }
  function cover(g, img, x, y, w, hh) { // Bild füllt die Fläche, Mitte bleibt
    var r = w / hh, ir = img.width / img.height, sw = img.width, sh = img.height, sx = 0, sy = 0;
    if (ir > r) { sw = img.height * r; sx = (img.width - sw) / 2; } else { sh = img.width / r; sy = (img.height - sh) / 2; }
    g.drawImage(img, sx, sy, sw, sh, x, y, w, hh);
  }

  /* ---------- Knopf in der Bedienung ---------- */
  function init() {
    if (!window.ZR_APP || !window.maplibregl) return;
    build();
    var b = h("button", { type: "button", "class": "wide order-cta", id: "orderBtn" });
    b.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="1.5"/><rect x="7" y="8" width="10" height="8"/></svg><span></span>';
    b.addEventListener("click", function () { lookupTown(); open(); });
    var acts = A().actions, kind = document.getElementById("kindSeg");
    kind.parentNode.insertBefore(b, kind.nextSibling);
    var sync = function () { b.hidden = acts.hidden; };
    sync(); new MutationObserver(sync).observe(acts, { attributes: true, attributeFilter: ["hidden"] });
    texts();
    Array.prototype.forEach.call(document.querySelectorAll("[data-lang]"), function (x) {
      x.addEventListener("click", function () { setTimeout(function () { texts(); if (document.body.classList.contains("ordering")) chips(); }, 0); });
    });
    window.addEventListener("resize", function () { if (document.body.classList.contains("ordering")) setTimeout(function () { cancel(); place(); centre(); }, 60); });
    if (/[?&]bestellen/.test(location.search)) document.body.classList.add("order-invite");
  }
  if (window.ZR_APP) init(); else document.addEventListener("zr-ready", init);
})();
