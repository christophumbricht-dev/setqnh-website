/* Knopf «Ebenen»: eine zusätzliche Ebene halb durchsichtig über Karte oder Luftbild (Christoph 29.12.2026).
   Alle Daten sind freie Geodaten des Bundes über geo.admin.ch. Immer nur eine Ebene.
   Baujahr der Häuser: Punkte aus dem Gebäuderegister (GWR), alles andere sind fertige Kacheln.
   Beim Bestellen ist die Ebene aus, bis der Druck geklärt ist. */
(function () {
  "use strict";
  var WMTS = "https://wmts.geo.admin.ch/1.0.0/{l}/default/{t}/3857/{z}/{x}/{y}.png";
  var POP = [1990, 2000, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025], POP_FROM = 1985;
  var METEO = "ch.meteoschweiz.klimanormwerte-", GWR = "ch.bfs.gebaeude_wohnungs_register";
  var TEMP = [["071E46", "< −9"], ["072F6B", "−9 / −8"], ["08529C", "−8 / −7"], ["2171B5", "−7 / −6"], ["4292C7", "−6 / −5"], ["5AA0CD", "−5 / −4"], ["78BFD6", "−4 / −3"], ["AADCE6", "−3 / −2"], ["DBF5FF", "−2 / −1"], ["F0FCFF", "−1 / 0"],
    ["FFF0F5", "0 / 2"], ["FFE0E0", "2 / 4"], ["FCBBAA", "4 / 6"], ["FC9272", "6 / 7"], ["FB6A4A", "7 / 8"], ["F03C2B", "8 / 9"], ["CC181E", "9 / 10"], ["A60F14", "10 / 12"], ["780A0F", "12 / 14"], ["5F0000", "> 14"]];
  var RAIN = [["FFFFFF", "< 10"], ["EDFAC2", "10 / 500"], ["CDFFCD", "500 / 700"], ["99F0B2", "700 / 900"], ["53BD9F", "900 / 1100"], ["32A696", "1100 / 1300"], ["3296B4", "1300 / 1500"], ["0570B0", "1500 / 1700"], ["05508C", "1700 / 2000"], ["0A1F96", "2000 / 2500"], ["2C0246", "2500 / 3000"], ["6A2C5A", "> 3000"]];
  // Die 17 Klassen der Arealstatistik, der Index zeigt auf TX.*.land
  var LAND = [["A60013", 0], ["DC0018", 1], ["333333", 2], ["8E8E8E", 3], ["F5B3BB", 4], ["A65300", 5], ["C49A00", 6], ["F3BF00", 7], ["6C5500", 8], ["399D50", 9], ["185C2B", 10], ["A4B315", 11], ["C2CEF2", 12], ["4B62B3", 13], ["BBDDC1", 14], ["CDCCCC", 15], ["E5F3F7", 16]];
  // Farben der Bauzeit, von alt nach neu. Der Index zeigt auf TX.*.era
  var ERA = ["#6A1B9A", "#1E6FC0", "#149B7E", "#F2B705", "#F0592A", "#8A94A0"];
  // Bauperioden des GWR (an 2000 Häusern mit bekanntem Baujahr geprüft, 29.12.2026)
  var PERIOD = { 8011: [0, 1918], 8012: [1919, 1945], 8013: [1946, 1960], 8014: [1961, 1970], 8015: [1971, 1980], 8016: [1981, 1985], 8017: [1986, 1990], 8018: [1991, 1995], 8019: [1996, 2000], 8020: [2001, 2005], 8021: [2006, 2010], 8022: [2011, 2015], 8023: [2016, 9999] };
  function at(l, t) { return { l: l, t: t || "current" }; }
  function norm(k) { return function (e) { var old = e.num && e.num <= 1990; return { l: METEO + k + (old ? "_1961_1990" : "_aktuelle_periode"), t: "current", y: old ? "1961–1990" : "1991–2020" }; }; }
  var DEF = {
    baujahr: { group: 0, houses: true, op: 1, src: "BFS", from: 0 },
    einwohner: { group: 0, layer: "ch.bfs.volkszaehlung-bevoelkerungsstatistik_einwohner", op: 0.6, maxz: 15, near: true, src: "BFS", from: 1990,
      time: function (e) { var y = popYear(e); return y && { l: this.layer, t: y, y: y }; },
      legend: [["#FFFFB2", "1–3"], ["#FED976", "4–6"], ["#FEB24C", "7–15"], ["#FD8D3C", "16–40"], ["#F03B20", "41–120"], ["#BD0026", "> 120"]] },
    boden: { group: 0, layer: "ch.bfs.arealstatistik", op: 0.6, maxz: 14, near: true, src: "BFS", from: 1985, tap: "pixel",
      time: function (e) { if (!e.num || e.num < 1981) return null; var y = Math.max(1985, Math.min(2024, e.num)); return { l: this.layer, t: y, y: y }; }, land: [1, 0, 2, 6, 7, 8, 9, 12] },
    gemeinden: { group: 0, layer: "ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill", op: 1, maxz: 18, tap: "id", strong: true,
      time: function (e) { var y = Math.max(1850, Math.min(2026, e.num || 2026)); return { l: this.layer, t: y, y: y }; } },
    gletscher: { group: 1, layer: "ch.swisstopo.geologie-gletscherausdehnung", op: 0.75, maxz: 16, src: "GLAMOS",
      legend: [["#004DA8", "1850"], ["#0078FF", "1973"], ["#73DFFF", "2010"], ["#BEFFE8", "2016"], ["#CD8966", "debris"]] },
    eiszeit: { group: 1, layer: "ch.swisstopo.geologie-eiszeit-lgm-raster", op: 0.9, maxz: 12, zoom: 9.6 },
    relief: { group: 1, layer: "ch.swisstopo.swissalti3d-reliefschattierung", op: 0.85, maxz: 18 },
    temperatur: { group: 1, op: 0.65, maxz: 12, near: true, zoom: 11, src: "MeteoSchweiz", time: norm("temperatur"), scale: TEMP, unit: "°C", tap: "pixel" },
    niederschlag: { group: 1, op: 0.65, maxz: 12, near: true, zoom: 11, src: "MeteoSchweiz", time: norm("niederschlag"), scale: RAIN, unit: "mm", tap: "pixel" },
    erdbeben: { group: 1, layer: "ch.bafu.gefahren-historische_erdbeben", op: 1, maxz: 18, zoom: 9, src: "SED", tap: "id", legend: [["#FFFF00", "VI"], ["#FFA500", "VII"], ["#FF0000", "VIII"], ["#7F0000", "IX"]] },
    wege: { group: 2, layer: "ch.astra.ivs-nat", op: 1, maxz: 16, big: true, hue: 290, strong: true, src: "ASTRA", tap: "id" },
    kultur: { group: 2, layer: "ch.babs.kulturgueter", op: 1, maxz: 17, big: true, src: "BABS", tap: "id" },
    denkmal: { group: 2, layer: "ch.vbs.armee-kriegsdenkmaeler", op: 1, maxz: 18, zoom: 12, src: "VBS", tap: "id" },
    bahn: { group: 2, layer: "ch.bav.schienennetz", op: 1, maxz: 18, src: "BAV", tap: "id" },
    stau: { group: 2, layer: "ch.bfe.stauanlagen-bundesaufsicht", op: 1, maxz: 17, zoom: 10, src: "BFE", tap: "id" }
  };
  var KEYS = Object.keys(DEF);
  var TX = {
    de: { btn: "Ebenen", tip: "Einwohner, Gletscher, Relief oder Eiszeit darüberlegen", none: "Keine Ebene", strength: "Wie stark", close: "Schliessen", off: "Ebene ausschalten",
      einwohner: ["Einwohner", "Wo Menschen wohnen, 1990 bis 2025"], gletscher: ["Gletscher", "1850, 1973, 2010 und 2016"], relief: ["Relief", "Heutiges Gelände ohne Bäume und Häuser"], eiszeit: ["Eiszeit", "Eis vor rund 24'000 Jahren"],
      unit: "Einwohner pro Hektare", debris: "Schutt", noGlacier: "Hier gab es seit 1850 keinen Gletscher", noData: "Daten erst ab 1990", jump: "Neueres Jahr zeigen", left: "links", right: "rechts", none2: "keine",
      groups: ["Mit den Jahren", "Natur und Klima", "Spuren"], from: "Daten erst ab {y}", tap: "Antippen für mehr", here: "Hier", nothing: "Hier ist nichts eingetragen", failed: "Keine Antwort vom Server", closer: "Näher heran", until: "Häuser bis {y}", housesNote: "Nur Häuser, die heute noch stehen. Antippen für das Baujahr.", housesFar: "Die Häuser erscheinen erst von nahem",
      built: "Gebaut {y}", between: "Gebaut {a} bis {b}", before: "Gebaut vor 1919", since: "Gebaut ab 2016", unknown: "Baujahr nicht bekannt", era: ["vor 1919", "1919–45", "1946–80", "1981–2000", "ab 2001", "unbekannt"], year: "Jahresmittel", yearSum: "Im Jahr", to: " bis ", inten: "Stärke", mag: "Magnitude", high: "m hoch", line: "Strecke", station: "Station",
      land: ["Industrie und Gewerbe", "Häuser", "Verkehr", "Besondere Siedlungsflächen", "Erholung und Grün", "Obst, Reben, Garten", "Acker", "Wiesen und Weiden", "Alpweiden", "Wald", "Gebüschwald", "Gehölze", "Seen", "Flüsse und Bäche", "Unproduktive Vegetation", "Fels, Geröll, Sand", "Gletscher, Firn"],
      baujahr: ["Baujahr der Häuser", "Welche Häuser schon standen"], boden: ["Bodennutzung", "Häuser, Acker, Wiese, Wald, ab 1985"], gemeinden: ["Gemeindegrenzen", "Seit 1850, auch frühere Gemeinden"], temperatur: ["Temperatur", "1961–1990 und 1991–2020"], niederschlag: ["Niederschlag", "1961–1990 und 1991–2020"], erdbeben: ["Historische Erdbeben", "Mit Schäden, aus dem Erdbebenkatalog"], wege: ["Historische Wege", "Von nationaler Bedeutung"], kultur: ["Kulturgüter", "Von nationaler Bedeutung"], denkmal: ["Armee- und Kriegsdenkmäler", "Rund 1000 Gedenksteine und Tafeln"], bahn: ["Bahnnetz", "Heutige Bahn- und Tramlinien"], stau: ["Stauanlagen", "Mauern und Dämme mit Baujahr"] },
    fr: { btn: "Couches", tip: "Ajouter habitants, glaciers, relief ou période glaciaire", none: "Aucune couche", strength: "Intensité", close: "Fermer", off: "Désactiver la couche",
      einwohner: ["Habitants", "Où vivent les gens, 1990 à 2025"], gletscher: ["Glaciers", "1850, 1973, 2010 et 2016"], relief: ["Relief", "Terrain actuel sans arbres ni maisons"], eiszeit: ["Période glaciaire", "La glace il y a env. 24 000 ans"],
      unit: "Habitants par hectare", debris: "Débris", noGlacier: "Pas de glacier ici depuis 1850", noData: "Données dès 1990", jump: "Année plus récente", left: "à gauche", right: "à droite", none2: "aucune",
      groups: ["Au fil des ans", "Nature et climat", "Traces"], from: "Données dès {y}", tap: "Touchez pour en savoir plus", here: "Ici", nothing: "Rien d'inscrit ici", failed: "Pas de réponse du serveur", closer: "Plus près", until: "Maisons jusqu'en {y}", housesNote: "Seulement les maisons encore debout. Touchez pour voir l'année.", housesFar: "Les maisons apparaissent de plus près",
      built: "Construit en {y}", between: "Construit entre {a} et {b}", before: "Construit avant 1919", since: "Construit dès 2016", unknown: "Année inconnue", era: ["avant 1919", "1919–45", "1946–80", "1981–2000", "dès 2001", "inconnu"], year: "Moyenne annuelle", yearSum: "Par an", to: " à ", inten: "Intensité", mag: "Magnitude", high: "m de haut", line: "Ligne", station: "Gare",
      land: ["Industrie et artisanat", "Bâtiments", "Transports", "Surfaces d'infrastructure spéciales", "Détente et espaces verts", "Vergers, vignes, jardins", "Champs", "Prés et pâturages", "Alpages", "Forêt", "Forêt buissonnante", "Bosquets", "Lacs", "Cours d'eau", "Végétation improductive", "Rochers, éboulis, sable", "Glaciers, névés"],
      baujahr: ["Année des maisons", "Quelles maisons existaient déjà"], boden: ["Utilisation du sol", "Maisons, champs, prés, forêt, dès 1985"], gemeinden: ["Limites communales", "Depuis 1850, aussi les anciennes communes"], temperatur: ["Température", "1961–1990 et 1991–2020"], niederschlag: ["Précipitations", "1961–1990 et 1991–2020"], erdbeben: ["Séismes historiques", "Avec dégâts, selon le catalogue"], wege: ["Voies historiques", "D'importance nationale"], kultur: ["Biens culturels", "D'importance nationale"], denkmal: ["Monuments militaires", "Env. 1000 stèles et plaques"], bahn: ["Réseau ferré", "Lignes de train et de tram actuelles"], stau: ["Barrages", "Avec année de construction"] },
    it: { btn: "Livelli", tip: "Aggiungere abitanti, ghiacciai, rilievo o era glaciale", none: "Nessun livello", strength: "Intensità", close: "Chiudi", off: "Disattivare il livello",
      einwohner: ["Abitanti", "Dove vive la gente, 1990–2025"], gletscher: ["Ghiacciai", "1850, 1973, 2010 e 2016"], relief: ["Rilievo", "Terreno attuale senza alberi né case"], eiszeit: ["Era glaciale", "Il ghiaccio circa 24 000 anni fa"],
      unit: "Abitanti per ettaro", debris: "Detriti", noGlacier: "Qui nessun ghiacciaio dal 1850", noData: "Dati solo dal 1990", jump: "Anno più recente", left: "a sinistra", right: "a destra", none2: "nessuno",
      groups: ["Nel corso degli anni", "Natura e clima", "Tracce"], from: "Dati solo dal {y}", tap: "Tocca per saperne di più", here: "Qui", nothing: "Qui non è registrato nulla", failed: "Nessuna risposta dal server", closer: "Più vicino", until: "Case fino al {y}", housesNote: "Solo case ancora esistenti. Tocca per vedere l'anno.", housesFar: "Le case appaiono solo da vicino",
      built: "Costruita nel {y}", between: "Costruita tra il {a} e il {b}", before: "Costruita prima del 1919", since: "Costruita dal 2016", unknown: "Anno non noto", era: ["prima del 1919", "1919–45", "1946–80", "1981–2000", "dal 2001", "non noto"], year: "Media annua", yearSum: "All'anno", to: " a ", inten: "Intensità", mag: "Magnitudo", high: "m di altezza", line: "Linea", station: "Stazione",
      land: ["Industria e artigianato", "Edifici", "Trasporti", "Superfici insediative speciali", "Svago e verde", "Frutteti, vigneti, orti", "Campi", "Prati e pascoli", "Alpeggi", "Bosco", "Bosco arbustivo", "Boschetti", "Laghi", "Corsi d'acqua", "Vegetazione improduttiva", "Rocce, detriti, sabbia", "Ghiacciai, nevai"],
      baujahr: ["Anno delle case", "Quali case esistevano già"], boden: ["Uso del suolo", "Case, campi, prati, bosco, dal 1985"], gemeinden: ["Confini comunali", "Dal 1850, anche gli ex comuni"], temperatur: ["Temperatura", "1961–1990 e 1991–2020"], niederschlag: ["Precipitazioni", "1961–1990 e 1991–2020"], erdbeben: ["Terremoti storici", "Con danni, dal catalogo"], wege: ["Vie storiche", "Di importanza nazionale"], kultur: ["Beni culturali", "Di importanza nazionale"], denkmal: ["Monumenti militari", "Circa 1000 cippi e targhe"], bahn: ["Rete ferroviaria", "Linee attuali di treni e tram"], stau: ["Dighe", "Con anno di costruzione"] }
  };
  var A = null, on = null, op = {}, seq = 0, back = null;
  KEYS.forEach(function (k) { op[k] = DEF[k].op; });
  function L() { return TX[A ? A.lang() : "de"] || TX.de; }
  function h(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function fromHash() { var k = new URLSearchParams(location.hash.slice(1)).get("ebene"); return DEF[k] ? k : null; }
  var first = DEF[window.ZR_EBENE] ? window.ZR_EBENE : null; // app.js hat sie aus dem Link gelesen
  window.ZR_EBENE = first || "";

  /* ---------- Karte ---------- */
  function popYear(e) {
    if (!e || !e.num || e.num < POP_FROM) return null;
    return POP.reduce(function (p, y) { return Math.abs(y - e.num) < Math.abs(p - e.num) ? y : p; });
  }
  // Welche Kacheln gehören zu diesem Jahr? null heisst: dafür gibt es keine Daten
  function timeFor(e) { var d = DEF[on]; if (!d || d.houses || !e) return null; return d.time ? d.time(e) : at(d.layer); }
  function f(s, o) { return s.replace(/\{(\w)\}/g, function (_, k) { return o[k]; }); }
  function drop(map, id) { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); map._ov = (map._ov || []).filter(function (x) { return x !== id; }); }
  function put(map, time) {
    if (!map || !map._zrReady) return;
    var hide = !on || !time || document.body.classList.contains("ordering") || document.body.classList.contains("order-shooting");
    var key = hide ? "" : on + "/" + time.l + "/" + time.t;
    if (map._ovKey === key) { if (key && map.getLayer(map._ovId)) map.setPaintProperty(map._ovId, "raster-opacity", op[on]); return; }
    var old = (map._ov || []).slice(); map._ovKey = key;
    if (hide) { old.forEach(function (o) { drop(map, o); }); map._ovId = null; return; }
    var d = DEF[on], id = "zr-ov" + (++seq);
    map.addSource(id, { type: "raster", tiles: [WMTS.replace("{l}", time.l).replace("{t}", time.t)], tileSize: d.big ? 512 : 256, minzoom: 7, maxzoom: d.maxz });
    map.addLayer({ id: id, type: "raster", source: id, paint: { "raster-opacity": 0.001, "raster-opacity-transition": { duration: 160, delay: 0 }, "raster-fade-duration": 0, "raster-resampling": d.near ? "nearest" : "linear", "raster-saturation": d.strong ? 1 : 0, "raster-brightness-max": d.strong ? 0.8 : 1, "raster-hue-rotate": d.hue || 0 } });
    map._ov = old.concat(id); map._ovId = id;
    // erst zeigen, wenn die Kacheln da sind: so flackert es beim Schieben durch die Jahre nicht
    var done = false, t = setTimeout(show, 2500);
    function show() {
      if (done) return; done = true; clearTimeout(t); map.off("sourcedata", data);
      if (map._ovId !== id || !map.getLayer(id)) { drop(map, id); return; }
      map.setPaintProperty(id, "raster-opacity", op[on]);
      setTimeout(function () { old.forEach(function (o) { if (o !== map._ovId) drop(map, o); }); }, 180);
    }
    function data(ev) { if (ev.sourceId === id && map.getSource(id) && map.isSourceLoaded(id)) show(); }
    map.on("sourcedata", data);
  }
  function sides() { return A.state.mode === "vergl" ? [A.cur("a"), A.cur("b")] : [A.cur()]; }
  function draw() {
    if (!A) return;
    var s = sides();
    put(A.mapA(), timeFor(s[s.length - 1])); // im Vergleich zeigt mapA das rechte Bild, mapB das linke
    var mb = A.mapB();
    if (mb) { if (s.length > 1) { if (mb._zrReady) put(mb, timeFor(s[0])); else mb.once("load", function () { setTimeout(draw, 0); }); } }
    houses(); chip(s); lift();
  }

  /* ---------- Baujahr der Häuser ---------- */
  // In kleinen Feldern laden und behalten: beim Verschieben kommt nur Neues dazu
  var CX = 0.005, CY = 0.0035, HZ = 15.5, cells = {}, queue = [], busy = 0, pop = null;
  function identify(q) {
    return fetch("https://api3.geo.admin.ch/rest/services/api/MapServer/identify?" + q).then(function (r) { if (!r.ok) throw new Error("identify " + r.status); return r.json(); }).then(function (j) { return j.results || []; });
  }
  function loadCell(k) {
    var p = k.split("/").map(Number), bb = [p[0] * CX, p[1] * CY, (p[0] + 1) * CX, (p[1] + 1) * CY].map(function (v) { return v.toFixed(5); }).join(","), out = [], seen = {};
    function page(n) {
      return identify("geometry=" + bb + "&geometryType=esriGeometryEnvelope&imageDisplay=1000,1000,96&mapExtent=" + bb + "&tolerance=0&layers=all:" + GWR + "&sr=4326&geometryFormat=geojson&returnGeometry=true&limit=200&offset=" + n * 200).then(function (r) {
        r.forEach(function (x) {
          var q = x.properties || {}; if (q.gstat !== 1004 || seen[q.egid] || !x.geometry) return; seen[q.egid] = 1; // nur bestehende Gebäude, jedes einmal
          var per = PERIOD[q.gbaup], y = q.gbauj || null, from = y || (per ? per[0] : -1), e = from < 0 ? 5 : from < 1919 ? 0 : from < 1946 ? 1 : from < 1981 ? 2 : from < 2001 ? 3 : 4;
          out.push({ type: "Feature", geometry: x.geometry, properties: { from: from, y: y || 0, p: q.gbaup || 0, era: e, adr: q.strname_deinr || "" } });
        });
        return r.length === 200 && n < 7 ? page(n + 1) : out;
      });
    }
    return page(0);
  }
  function pump() {
    while (busy < 4 && queue.length) (function (k) {
      busy++; loadCell(k).then(function (l) { cells[k] = l; }, function () { delete cells[k]; }).then(function () { busy--; paint(); pump(); });
    })(queue.shift());
  }
  function hideAll() { return document.body.classList.contains("ordering") || document.body.classList.contains("order-shooting"); }
  function houses() {
    var m = A.mapA(), act = on === "baujahr" && !hideAll();
    if (act && m.getZoom() >= HZ) {
      var b = m.getBounds(), x, y, k; queue = queue.filter(function (q) { delete cells[q]; return false; });
      for (x = Math.floor(b.getWest() / CX); x <= Math.floor(b.getEast() / CX); x++) for (y = Math.floor(b.getSouth() / CY); y <= Math.floor(b.getNorth() / CY); y++) { k = x + "/" + y; if (!cells[k]) { cells[k] = "wait"; queue.push(k); } }
      pump();
    }
    paint();
  }
  function paint() {
    var act = on === "baujahr" && !hideAll(), s = sides(), mb = A.mapB(), feats = null;
    [[A.mapA(), s[s.length - 1]], [mb, s.length > 1 ? s[0] : null]].forEach(function (v) {
      var m = v[0], e = v[1]; if (!m || !m._zrReady) return;
      if (!act || !e) { if (m.getLayer("zr-houses")) m.removeLayer("zr-houses"); if (m.getSource("zr-houses")) m.removeSource("zr-houses"); return; }
      if (!feats) { feats = []; Object.keys(cells).forEach(function (k) { if (cells[k] !== "wait") feats = feats.concat(cells[k]); }); }
      var data = { type: "FeatureCollection", features: feats };
      if (m.getSource("zr-houses")) { if (m._hn !== feats.length) m.getSource("zr-houses").setData(data); }
      else {
        m.addSource("zr-houses", { type: "geojson", data: data });
        m.addLayer({ id: "zr-houses", type: "circle", source: "zr-houses", minzoom: HZ - 0.1, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 15.5, 3.5, 17, 7, 19, 12], "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 15.5, 0.8, 17, 2],
          "circle-stroke-color": "#fff", "circle-color": ["match", ["get", "era"], 0, ERA[0], 1, ERA[1], 2, ERA[2], 3, ERA[3], 4, ERA[4], ERA[5]] } });
      }
      m._hn = feats.length;
      m.setPaintProperty("zr-houses", "circle-opacity", op.baujahr); m.setPaintProperty("zr-houses", "circle-stroke-opacity", op.baujahr);
      m.setFilter("zr-houses", ["<=", ["get", "from"], e.num || 9999]);
    });
  }

  /* ---------- Antippen ---------- */
  // Farbe einer Kachel an einem Ort lesen (Klima und Bodennutzung haben keine Abfrage)
  var tiles = {};
  function pixel(src, z, ll, list) {
    var n = Math.pow(2, z), x = (ll.lng + 180) / 360 * n, r = ll.lat * Math.PI / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
    var u = WMTS.replace("{l}", src.l).replace("{t}", src.t).replace("{z}", z).replace("{x}", Math.floor(x)).replace("{y}", Math.floor(y));
    if (!tiles[u]) tiles[u] = fetch(u).then(function (q) { if (!q.ok) throw new Error("tile"); return q.blob(); }).then(function (b) { return createImageBitmap(b); }).then(function (im) {
      var c = document.createElement("canvas"); c.width = c.height = 256; var g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, 256, 256); return g;
    });
    return tiles[u].then(function (g) {
      var p = g.getImageData(Math.floor(x % 1 * 256), Math.floor(y % 1 * 256), 1, 1).data; if (p[3] < 128) return null;
      var best = null, bd = 1e9; list.forEach(function (c) { var v = parseInt(c[0], 16), d = Math.abs((v >> 16) - p[0]) + Math.abs((v >> 8 & 255) - p[1]) + Math.abs((v & 255) - p[2]); if (d < bd) { bd = d; best = c; } });
      return bd < 60 ? best : null;
    }, function (e) { delete tiles[u]; throw e; });
  }
  function span(c, unit) { return c[1].replace(" / ", L().to) + " " + unit; }
  var READ = {
    gemeinden: function (a, y) { return [[a.gemname + (a.kanton ? " (" + a.kanton + ")" : ""), y + (a.gemflaeche ? ", " + (a.gemflaeche / 100).toFixed(1).replace(".", ",") + " km²" : "")]]; },
    kultur: function (a, y, l) { return [[a.beschreibung, String(a["objektart_" + l + "_list"] || a.objektart_de_list || "").split(",").pop().trim(), [a.adresse_list, a.gemeinde].filter(Boolean).join(", ")]]; },
    denkmal: function (a) { return [[a.bezeichnung, [a.kategorie, a.baujahr].filter(Boolean).join(", "), a.standort]]; },
    erdbeben: function (a) { var d = /^(\d+)\/(\d+)\/(\d+)/.exec(a.date_time || ""), t = L(); return [[a.epicentral || "", d ? Number(d[3]) + "." + Number(d[2]) + "." + Number(d[1]) : a.date_time, t.inten + " " + a.intensity + ", " + t.mag + " " + a.magnitude]]; },
    wege: function (a, y, l) { return [[a.ivs_slaname, a["ivs_signatur_" + l] || a.ivs_signatur_de]]; },
    bahn: function (a) { return a.nom_point ? [[a.nom_point, L().station]] : a.point_debut_nom ? [[a.point_debut_nom + " – " + a.point_fin_nom, L().line]] : []; },
    stau: function (a, y, l) { return [[a.damname, [l !== "it" && a["damtype_" + l], a.baujahr].filter(Boolean).join(", "), a.damheight ? Math.round(a.damheight) + " " + L().high : ""]]; }
  };
  function bubble(ll, items) {
    unbubble(); var box = h("div", "lay-pop");
    items.slice(0, 3).forEach(function (it) { var p = h("p"); p.appendChild(h("b", "", it[0])); it.slice(1).forEach(function (x) { if (x) p.appendChild(h("span", "", x)); }); box.appendChild(p); });
    pop = new window.maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: "260px", offset: 10, className: "lay-popup" }).setLngLat(ll).setDOMContent(box).addTo(A.mapA());
  }
  function unbubble() { if (pop) { pop.remove(); pop = null; } }
  var tapNo = 0;
  function tapAt(ev) {
    var had = !!pop; unbubble(); if (!on || hideAll()) return;
    var d = DEF[on], t = L(), m = A.mapA(), s = sides(), left = s.length > 1 && ev.point.x < m.getContainer().clientWidth * A.state.split / 100, e = s[left || s.length === 1 ? 0 : 1], no = ++tapNo;
    function show(items, ll) { if (no !== tapNo) return; if (items && items.length) bubble(ll || ev.lngLat, items); else if (!had) bubble(ev.lngLat, [[t.nothing]]); }
    function fail() { if (no === tapNo) bubble(ev.lngLat, [[t.failed]]); }
    if (d.houses) {
      var mm = left ? A.mapB() : m; if (!mm.getLayer("zr-houses")) return;
      var hit = mm.queryRenderedFeatures([[ev.point.x - 16, ev.point.y - 16], [ev.point.x + 16, ev.point.y + 16]], { layers: ["zr-houses"] }), best = null, bd = 1e9;
      hit.forEach(function (x) { var p = mm.project(x.geometry.coordinates), q = Math.hypot(p.x - ev.point.x, p.y - ev.point.y); if (q < bd) { bd = q; best = x; } });
      if (!best) return; var p = best.properties, per = PERIOD[p.p];
      var txt = p.y ? f(t.built, { y: p.y }) : !per ? t.unknown : p.p === 8011 ? t.before : p.p === 8023 ? t.since : f(t.between, { a: per[0], b: per[1] });
      show([[txt, p.adr]], best.geometry.coordinates); return;
    }
    var src = timeFor(e); if (!src || !d.tap) return;
    if (d.tap === "pixel") {
      pixel(src, d.maxz, ev.lngLat, d.scale || LAND).then(function (c) { show(c && [d.scale ? [span(c, d.unit), (on === "temperatur" ? t.year : t.yearSum) + " " + src.y] : [t.land[c[1]], src.y]]); }).catch(fail); return;
    }
    var b = m.getBounds(), k = on, box = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (v) { return v.toFixed(5); }).join(","), c = m.getContainer();
    identify("geometry=" + ev.lngLat.lng.toFixed(6) + "," + ev.lngLat.lat.toFixed(6) + "&geometryType=esriGeometryPoint&sr=4326&imageDisplay=" + c.clientWidth + "," + c.clientHeight + ",96&mapExtent=" + box + "&tolerance=" + (k === "gemeinden" ? 0 : 18) + "&returnGeometry=false&limit=12&lang=" + A.lang() + "&layers=all:" + d.layer + (k === "gemeinden" ? "&timeInstant=" + src.t : "")).then(function (r) {
      var out = [], seen = {};
      if (k === "erdbeben") r.sort(function (x, y) { return (y.attributes.magnitude || 0) - (x.attributes.magnitude || 0); });
      if (k === "bahn") r.sort(function (x, y) { return (y.attributes.nom_point ? 1 : 0) - (x.attributes.nom_point ? 1 : 0); });
      if (k === "bahn" && r.length && r[0].attributes.nom_point) r = r.filter(function (x) { return x.attributes.nom_point; });
      r.forEach(function (x) { READ[k](x.attributes || {}, src.y, A.lang()).forEach(function (it) { var id = it.join("|"); if (it[0] && !seen[id]) { seen[id] = 1; out.push(it); } }); });
      show(out);
    }).catch(fail);
  }

  /* ---------- Knopf, Auswahl und Schild ---------- */
  var btn, panel, tag;
  function build() {
    var stage = document.querySelector(".stage");
    btn = h("button", "lay-btn"); btn.type = "button"; btn.id = "layBtn"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "layPanel");
    btn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/></svg>';
    panel = h("div", "lay-panel"); panel.id = "layPanel"; panel.setAttribute("role", "dialog"); panel.hidden = true;
    tag = h("div", "lay-tag"); tag.id = "layTag"; tag.setAttribute("role", "status"); tag.hidden = true;
    stage.appendChild(btn); stage.appendChild(tag); stage.appendChild(panel);
    btn.addEventListener("click", function () { open(panel.hidden); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) { open(false); btn.focus(); } });
    document.addEventListener("pointerdown", function (e) { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) open(false); });
  }
  function open(v) {
    if (v) { list(); glacierHere(); }
    panel.hidden = !v; if (v) { var sel = panel.querySelector("[aria-checked=true]"); panel.scrollTop = sel ? Math.max(0, sel.offsetTop - panel.clientHeight / 2) : 0; } btn.setAttribute("aria-expanded", String(v)); document.body.classList.toggle("lay-open", v);
    if (v) { var c = panel.querySelector("[aria-checked=true]"); if (c) c.focus({ preventScroll: true }); }
  }
  function xBtn(label, fn) {
    var b = h("button", "lay-x"); b.type = "button"; b.setAttribute("aria-label", label);
    b.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
    b.addEventListener("click", fn); return b;
  }
  function list() {
    var t = L(), top = panel.scrollTop, grp = -1; panel.textContent = ""; panel.setAttribute("aria-label", t.btn);
    var head = h("div", "lay-head"); head.appendChild(h("h2", "", t.btn)); head.appendChild(xBtn(t.close, function () { open(false); btn.focus(); })); panel.appendChild(head);
    var g = h("div", "lay-list"); g.setAttribute("role", "radiogroup"); g.setAttribute("aria-label", t.btn); panel.appendChild(g);
    [null].concat(KEYS).forEach(function (k) {
      if (k && DEF[k].group !== grp) { grp = DEF[k].group; g.appendChild(h("h3", "", t.groups[grp])); }
      var b = h("button", "lay-row"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(on === k)); if (k) b.setAttribute("data-k", k);
      if (k) { var im = h("img"); im.src = "ebenen/" + k + ".jpg"; im.alt = ""; im.width = im.height = 48; b.appendChild(im); } else b.appendChild(h("span", "lay-no"));
      var tx = h("span", "lay-tx"); tx.appendChild(h("b", "", k ? t[k][0] : t.none)); if (k) tx.appendChild(h("small", "", t[k][1])); b.appendChild(tx);
      b.addEventListener("click", function () { choose(k); });
      g.appendChild(b);
    });
    g.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault();
      var r = Array.prototype.filter.call(g.children, function (x) { return x.tagName === "BUTTON" && !x.disabled; }), n = r.indexOf(document.activeElement); r[(n + d + r.length) % r.length].focus();
    });
    if (on) {
      var lab = h("label", "lay-op"), inp = h("input"); lab.appendChild(h("span", "", t.strength)); inp.type = "range"; inp.min = 20; inp.max = 100; inp.step = 5; inp.value = Math.round(op[on] * 100);
      inp.addEventListener("input", function () { op[on] = Number(inp.value) / 100; draw(); }); lab.appendChild(inp); panel.appendChild(lab);
    }
    panel.scrollTop = top;
  }
  // Gletscher nur anbieten, wo es seit 1850 einen gab
  var asked = 0;
  function glacierHere() {
    var m = A.mapA(), b = m.getBounds(), n = ++asked, bb = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (v) { return v.toFixed(5); }).join(",");
    fetch("https://api3.geo.admin.ch/rest/services/api/MapServer/identify?geometry=" + bb + "&geometryType=esriGeometryEnvelope&sr=4326&imageDisplay=500,500,96&mapExtent=" + bb + "&tolerance=0&limit=1&returnGeometry=false&layers=all:" + DEF.gletscher.layer)
      .then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        var row = panel.querySelector('[data-k="gletscher"]'); if (n !== asked || !row || (j.results || []).length || on === "gletscher") return;
        row.disabled = true; row.querySelector("small").textContent = L().noGlacier;
      }).catch(function () {}); // keine Antwort: einfach anbieten
  }
  function choose(k) {
    var was = on; on = k; window.ZR_EBENE = k || "";
    var m = A.mapA();
    unbubble();
    // Übersichten (Eiszeit, Klima, Erdbeben …): herauszoomen, beim Ausschalten wieder zurück. Häuser: heranzoomen
    var d = DEF[k];
    if (d && d.zoom) { if (m.getZoom() > d.zoom + 1.4) { back = back || { z: m.getZoom() }; m.easeTo({ zoom: d.zoom, duration: 700 }); } }
    else {
      if (back && was && DEF[was].zoom && m.getZoom() < DEF[was].zoom + 1.4) m.easeTo({ zoom: d && d.houses ? Math.max(16.5, back.z) : back.z, duration: 700 });
      else if (d && d.houses && m.getZoom() < HZ) m.easeTo({ zoom: 16.5, duration: 700 });
      back = null;
    }
    draw(); if (A.setHash) A.setHash(); list();
    if (!panel.hidden) { var c = panel.querySelector("[aria-checked=true]"); if (c) c.focus({ preventScroll: true }); }
    btn.classList.toggle("on", !!on);
  }
  function chip(s) {
    var t = L(); btn.hidden = !A.state.lists[A.state.kind].length;
    btn.setAttribute("aria-label", t.btn); btn.setAttribute("data-tip", t.tip); btn.classList.toggle("on", !!on);
    var src = on && DEF[on].src;
    Array.prototype.forEach.call(document.querySelectorAll(".credit-mini,.card>.credit"), function (n) { var x = n.querySelector(".lay-src"); if (x) x.remove(); if (src) n.appendChild(h("span", "lay-src", ", " + src)); });
    tag.hidden = !on || btn.hidden; tag.textContent = ""; if (tag.hidden) return;
    var d = DEF[on], head = h("div", "lay-taghead"), name = t[on][0], two = s.length > 1, ys = s.map(function (e) { return d.houses ? { y: e && e.num } : timeFor(e); }), none = ys.every(function (y) { return !y; });
    if (none) name += ": " + f(t.from, { y: d.from });
    else if (d.time && !d.scale) name += " " + (two ? ys.map(function (y, k) { return (k ? t.right : t.left) + " " + (y ? y.y : t.none2); }).join(", ") : ys[0].y);
    else if (d.houses && !two && ys[0].y) name = f(t.until, { y: ys[0].y });
    head.appendChild(h("b", "", name)); head.appendChild(xBtn(t.off, function () { choose(null); })); tag.appendChild(head);
    if (none) {
      var l = A.state.lists[A.state.kind], lim = on === "einwohner" ? POP_FROM : 1981, i = l.findIndex(function (e) { return e.num >= lim; });
      if (i >= 0 && !two) tag.appendChild(jump(t.jump, function () { A.stopPlay(); A.state.i = i; A.render(false); }));
      return;
    }
    if (d.houses && A.mapA().getZoom() < HZ) { tag.appendChild(h("small", "", t.housesFar)); tag.appendChild(jump(t.closer, function () { A.mapA().easeTo({ zoom: 16.5, duration: 700 }); })); return; }
    if (d.scale) { climate(d, ys); return; }
    var leg = d.houses ? ERA.map(function (c, k) { return [c, t.era[k]]; }) : d.land ? d.land.map(function (k) { return ["#" + LAND[k][0], t.land[k]]; }) : d.legend;
    if (leg) { var ul = h("div", "lay-leg"); leg.forEach(function (x) { var it = h("span"), c = h("i"); c.style.background = x[0]; it.appendChild(c); it.appendChild(document.createTextNode(x[1] === "debris" ? t.debris : x[1])); ul.appendChild(it); }); tag.appendChild(ul); }
    var note = d.houses ? t.housesNote : on === "einwohner" ? t.unit : on === "relief" || on === "eiszeit" ? t[on][1] : d.tap ? t.tap : ""; if (note) tag.appendChild(h("small", "", note));
  }
  function jump(txt, fn) { var j = h("button", "lay-jump", txt); j.type = "button"; j.addEventListener("click", fn); return j; }
  // Klima: beide Zeiträume in der Bildmitte, so sieht man den Unterschied sofort
  var climNo = 0;
  function climate(d, ys) {
    var no = ++climNo, t = L(), box = h("div", "lay-clim"), c = A.mapA().getCenter(), k = on === "temperatur" ? "temperatur" : "niederschlag"; tag.appendChild(box); tag.appendChild(h("small", "", (k === "temperatur" ? t.year : t.yearSum) + ". " + t.tap));
    Promise.all([1980, 2010].map(function (n) { var src = norm(k)({ num: n }); return pixel(src, d.maxz, c, d.scale).then(function (v) { return [src, v]; }); })).then(function (r) {
      if (no !== climNo) return;
      r.forEach(function (x) { if (!x[1]) return; var p = h("p"), i = h("i"); i.style.background = "#" + x[1][0]; if (ys.some(function (y) { return y && y.y === x[0].y; })) p.className = "now"; p.appendChild(i); p.appendChild(h("span", "", x[0].y)); p.appendChild(h("b", "", span(x[1], d.unit))); box.appendChild(p); }); lift();
    }).catch(function () {});
  }
  // Am Handy sitzt der Knopf im Bedienfeld neben «Alte Karten / Luftbilder», ab Tablet am Rand der Karte
  var big = window.matchMedia("(min-width:768px) and (min-height:600px)");
  function home() {
    var k = document.getElementById("kindSeg"), stage = document.querySelector(".stage"), to = big.matches || !k ? stage : k;
    if (btn.parentNode !== to) to.appendChild(btn);
  }
  // Das Schild sitzt am Handy direkt über dem Bedienfeld. Reicht der Platz nicht, zeigt es nur den Namen, sonst gar nichts.
  function lift() {
    var c = document.getElementById("card"); if (!c || !tag) return;
    tag.style.setProperty("--card", (c.offsetHeight || 0) + "px");
    tag.classList.remove("mini", "gone"); if (tag.hidden) return;
    function hit() {
      var a = tag.getBoundingClientRect();
      return a.width && [".badge-r", ".badge-l", ".topstack"].some(function (q) { var e = document.querySelector(q), b = e && e.getBoundingClientRect();
        return b && b.width && a.left < b.right && b.left < a.right && a.top < b.bottom + 4 && b.top < a.bottom; });
    }
    if (hit()) { tag.classList.add("mini"); if (hit()) tag.classList.add("gone"); }
  }

  function start() {
    if (A) return; A = window.ZR_APP; build(); home(); if (big.addEventListener) big.addEventListener("change", function () { home(); lift(); }); else big.addListener(home);
    if (first) { on = first; window.ZR_EBENE = on; }
    var lastKey = ""; document.addEventListener("zr-render", function () { var k = sides().map(function (e) { return e && e.label; }).join(); if (k !== lastKey) { lastKey = k; unbubble(); } draw(); });
    document.addEventListener("zr-overlay-top", function () { [A.mapA(), A.mapB()].forEach(function (m) { if (m) (m._ov || []).concat("zr-houses").forEach(function (id) { if (m.getLayer(id)) m.moveLayer(id); }); }); });
    window.addEventListener("hashchange", function () { var k = fromHash(); if (k === on) return; back = null; unbubble(); on = k; window.ZR_EBENE = k || ""; draw(); if (!panel.hidden) list(); }, true); // vor app.js lesen, das den Link neu schreibt
    new MutationObserver(function () { if (document.body.classList.contains("ordering")) { if (!panel.hidden) open(false); unbubble(); } draw(); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(function () { draw(); if (!panel.hidden) list(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    if (window.ResizeObserver) new ResizeObserver(lift).observe(document.getElementById("card"));
    A.mapA().on("click", tapAt);
    var moved = 0; A.mapA().on("moveend", function () { if (!on || !(DEF[on].houses || DEF[on].scale)) return; clearTimeout(moved); moved = setTimeout(draw, 250); });
    draw(); lift();
  }
  if (window.ZR_APP) start(); else document.addEventListener("zr-ready", start);
})();
