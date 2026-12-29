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
  // Auswahl je Ebene (Christoph 29.12.2026): der erste Tipp zeigt nur diese Klasse, weitere nehmen dazu oder weg. Leer heisst alle.
  var sel = {}, present = {}, ERA_FROM = [0, 1919, 1946, 1981, 2001, 0];
  // Häuser: Zeiten nach dem Bildjahr gibt es dort noch nicht. Bleibt so keine übrig, gelten wieder alle.
  function free(k, i, y) { return k !== "baujahr" || ERA_FROM[i] <= (y || 9999); }
  function picked(k, y) { return (sel[k] || []).filter(function (i) { return free(k, i, y); }); }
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
    gemeinden: { group: 0, layer: "ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill", op: 1, maxz: 18, tap: "id", mix: true, src: "BFS",
      time: function (e) { var y = Math.max(1850, Math.min(2026, e.num || 2026)); return { l: this.layer, t: y, y: y }; } },
    gletscher: { group: 1, layer: "ch.swisstopo.geologie-gletscherausdehnung", op: 0.75, maxz: 16, src: "GLAMOS",
      legend: [["#004DA8", "1850"], ["#0078FF", "1973"], ["#73DFFF", "2010"], ["#BEFFE8", "2016"], ["#CD8966", "debris"]] },
    eiszeit: { group: 1, layer: "ch.swisstopo.geologie-eiszeit-lgm-raster", op: 0.9, maxz: 12, zoom: 9.6 },
    relief: { group: 1, layer: "ch.swisstopo.swissalti3d-reliefschattierung", op: 0.85, maxz: 18 },
    temperatur: { group: 1, op: 0.65, maxz: 12, near: true, zoom: 11, src: "MeteoSchweiz", time: norm("temperatur"), scale: TEMP, unit: "°C", tap: "pixel" },
    niederschlag: { group: 1, op: 0.65, maxz: 12, near: true, zoom: 11, src: "MeteoSchweiz", time: norm("niederschlag"), scale: RAIN, unit: "mm", tap: "pixel" },
    erdbeben: { group: 1, quakes: true, op: 1, zoom: 9, src: "SED" },
    wege: { group: 2, layer: "ch.astra.ivs-nat", op: 1, maxz: 16, big: true, hue: 290, strong: true, src: "ASTRA", tap: "id" },
    kultur: { group: 2, layer: "ch.babs.kulturgueter", op: 1, maxz: 17, big: true, src: "BABS", tap: "id" },
    denkmal: { group: 2, layer: "ch.vbs.armee-kriegsdenkmaeler", op: 1, maxz: 18, zoom: 12, src: "VBS", tap: "id" },
    bahn: { group: 2, layer: "ch.bav.schienennetz", op: 1, maxz: 18, src: "BAV", tap: "id" },
    stau: { group: 2, layer: "ch.bfe.stauanlagen-bundesaufsicht", op: 1, maxz: 17, zoom: 10, src: "BFE", tap: "id" }
  };
  var KEYS = Object.keys(DEF);
  var TX = {
    de: {
      upTo: "neuste Aufnahme bis {y}", surveys: "Aufnahmen 1979–85, 1992–97, 2004–09 und 2013–18, je nach Ort ein anderes Jahr.", btn: "Ebenen", tip: "Einwohner, Gletscher, Relief oder Eiszeit darüberlegen", none: "Keine Ebene", strength: "Wie stark", close: "Schliessen", off: "Ebene ausschalten",
      einwohner: ["Einwohner", "Wo Menschen wohnen, 1990 bis 2025"], gletscher: ["Gletscher", "1850, 1973, 2010 und 2016"], relief: ["Relief", "Heutiges Gelände ohne Bäume und Häuser"], eiszeit: ["Eiszeit", "Eis vor rund 24'000 Jahren"],
      unit: "Einwohner pro Hektare", debris: "Schutt", noGlacier: "Hier gab es seit 1850 keinen Gletscher", noData: "Daten erst ab 1990", jump: "Neueres Jahr zeigen", left: "links", right: "rechts", none2: "keine",
      groups: ["Mit den Jahren", "Natur und Klima", "Spuren"], from: "Daten erst ab {y}", tap: "Antippen für mehr", here: "Hier", nothing: "Hier ist nichts eingetragen", failed: "Keine Antwort vom Server", closer: "Näher heran", until: "Häuser bis {y}", housesNote: "Zeiten antippen zum Auswählen. Nur Häuser, die heute noch stehen.", eraPick: "Bauzeiten auswählen", housesFar: "Die Häuser erscheinen erst von nahem",
      built: "Gebaut {y}", between: "Gebaut {a} bis {b}", before: "Gebaut vor 1919", since: "Gebaut ab 2016", unknown: "Baujahr nicht bekannt", quake: ["VI leichte Schäden", "VII mittlere Schäden", "VIII schwere Schäden", "IX zerstörend"], pick: "Auswählen", pickNote: "Antippen zum Auswählen", mm: "mm im Jahr", ice: "Jahr antippen: so weit reichte das Eis", gone: "Orange: Grenzen von 1850, die es nicht mehr gibt", find: "Gemeinde suchen", findPh: "Name, auch frühere Gemeinden", former: "Frühere Gemeinde", noHit: "Keine Gemeinde gefunden", fromTo: "{a} bis {b}", sinceY: "seit {a}", same: "Seit 1850 gleich geblieben", sizeThen: "Fläche", placeThen: "Dieser Ort gehörte zu", era: ["vor 1919", "1919–45", "1946–80", "1981–2000", "ab 2001", "unbekannt"], year: "Jahresmittel", yearSum: "Im Jahr", to: " bis ", inten: "Stärke", mag: "Magnitude", high: "m hoch", line: "Strecke", station: "Station",
      land: ["Industrie und Gewerbe", "Häuser", "Verkehr", "Besondere Siedlungsflächen", "Erholung und Grün", "Obst, Reben, Garten", "Acker", "Wiesen und Weiden", "Alpweiden", "Wald", "Gebüschwald", "Gehölze", "Seen", "Flüsse und Bäche", "Unproduktive Vegetation", "Fels, Geröll, Sand", "Gletscher, Firn"],
      baujahr: ["Baujahr der Häuser", "Welche Häuser schon standen"], boden: ["Bodennutzung", "Häuser, Acker, Wiese, Wald, ab 1985"], gemeinden: ["Gemeindegrenzen", "Seit 1850, auch frühere Gemeinden"], temperatur: ["Temperatur", "1961–1990 und 1991–2020"], niederschlag: ["Niederschlag", "1961–1990 und 1991–2020"], erdbeben: ["Historische Erdbeben", "Mit Schäden, aus dem Erdbebenkatalog"], wege: ["Historische Wege", "Von nationaler Bedeutung"], kultur: ["Kulturgüter", "Von nationaler Bedeutung"], denkmal: ["Armee- und Kriegsdenkmäler", "Rund 1000 Gedenksteine und Tafeln"], bahn: ["Bahnnetz", "Heutige Bahn- und Tramlinien"], stau: ["Stauanlagen", "Mauern und Dämme mit Baujahr"] },
    fr: {
      upTo: "dernier relevé jusqu'en {y}", surveys: "Relevés 1979–85, 1992–97, 2004–09 et 2013–18, l'année varie selon le lieu.", btn: "Couches", tip: "Ajouter habitants, glaciers, relief ou période glaciaire", none: "Aucune couche", strength: "Intensité", close: "Fermer", off: "Désactiver la couche",
      einwohner: ["Habitants", "Où vivent les gens, 1990 à 2025"], gletscher: ["Glaciers", "1850, 1973, 2010 et 2016"], relief: ["Relief", "Terrain actuel sans arbres ni maisons"], eiszeit: ["Période glaciaire", "La glace il y a env. 24 000 ans"],
      unit: "Habitants par hectare", debris: "Débris", noGlacier: "Pas de glacier ici depuis 1850", noData: "Données dès 1990", jump: "Année plus récente", left: "à gauche", right: "à droite", none2: "aucune",
      groups: ["Au fil des ans", "Nature et climat", "Traces"], from: "Données dès {y}", tap: "Touchez pour en savoir plus", here: "Ici", nothing: "Rien d'inscrit ici", failed: "Pas de réponse du serveur", closer: "Plus près", until: "Maisons jusqu'en {y}", housesNote: "Touchez une période pour la choisir. Maisons encore debout seulement.", eraPick: "Choisir les périodes", housesFar: "Les maisons apparaissent de plus près",
      built: "Construit en {y}", between: "Construit entre {a} et {b}", before: "Construit avant 1919", since: "Construit dès 2016", unknown: "Année inconnue", quake: ["VI dégâts légers", "VII dégâts moyens", "VIII dégâts graves", "IX destructeur"], pick: "Choisir", pickNote: "Touchez pour choisir", mm: "mm par an", ice: "Touchez une année : étendue de la glace", gone: "Orange : limites de 1850 disparues", find: "Chercher une commune", findPh: "Nom, aussi anciennes communes", former: "Ancienne commune", noHit: "Aucune commune trouvée", fromTo: "{a} à {b}", sinceY: "depuis {a}", same: "Inchangée depuis 1850", sizeThen: "Surface", placeThen: "Ce lieu faisait partie de", era: ["avant 1919", "1919–45", "1946–80", "1981–2000", "dès 2001", "inconnu"], year: "Moyenne annuelle", yearSum: "Par an", to: " à ", inten: "Intensité", mag: "Magnitude", high: "m de haut", line: "Ligne", station: "Gare",
      land: ["Industrie et artisanat", "Bâtiments", "Transports", "Surfaces d'infrastructure spéciales", "Détente et espaces verts", "Vergers, vignes, jardins", "Champs", "Prés et pâturages", "Alpages", "Forêt", "Forêt buissonnante", "Bosquets", "Lacs", "Cours d'eau", "Végétation improductive", "Rochers, éboulis, sable", "Glaciers, névés"],
      baujahr: ["Année des maisons", "Quelles maisons existaient déjà"], boden: ["Utilisation du sol", "Maisons, champs, prés, forêt, dès 1985"], gemeinden: ["Limites communales", "Depuis 1850, aussi les anciennes communes"], temperatur: ["Température", "1961–1990 et 1991–2020"], niederschlag: ["Précipitations", "1961–1990 et 1991–2020"], erdbeben: ["Séismes historiques", "Avec dégâts, selon le catalogue"], wege: ["Voies historiques", "D'importance nationale"], kultur: ["Biens culturels", "D'importance nationale"], denkmal: ["Monuments militaires", "Env. 1000 stèles et plaques"], bahn: ["Réseau ferré", "Lignes de train et de tram actuelles"], stau: ["Barrages", "Avec année de construction"] },
    it: {
      upTo: "ultimo rilievo fino al {y}", surveys: "Rilievi 1979–85, 1992–97, 2004–09 e 2013–18, l'anno varia secondo il luogo.", btn: "Livelli", tip: "Aggiungere abitanti, ghiacciai, rilievo o era glaciale", none: "Nessun livello", strength: "Intensità", close: "Chiudi", off: "Disattivare il livello",
      einwohner: ["Abitanti", "Dove vive la gente, 1990–2025"], gletscher: ["Ghiacciai", "1850, 1973, 2010 e 2016"], relief: ["Rilievo", "Terreno attuale senza alberi né case"], eiszeit: ["Era glaciale", "Il ghiaccio circa 24 000 anni fa"],
      unit: "Abitanti per ettaro", debris: "Detriti", noGlacier: "Qui nessun ghiacciaio dal 1850", noData: "Dati solo dal 1990", jump: "Anno più recente", left: "a sinistra", right: "a destra", none2: "nessuno",
      groups: ["Nel corso degli anni", "Natura e clima", "Tracce"], from: "Dati solo dal {y}", tap: "Tocca per saperne di più", here: "Qui", nothing: "Qui non è registrato nulla", failed: "Nessuna risposta dal server", closer: "Più vicino", until: "Case fino al {y}", housesNote: "Tocca un periodo per sceglierlo. Solo case ancora esistenti.", eraPick: "Scegliere i periodi", housesFar: "Le case appaiono solo da vicino",
      built: "Costruita nel {y}", between: "Costruita tra il {a} e il {b}", before: "Costruita prima del 1919", since: "Costruita dal 2016", unknown: "Anno non noto", quake: ["VI danni lievi", "VII danni medi", "VIII danni gravi", "IX distruttivo"], pick: "Scegliere", pickNote: "Tocca per scegliere", mm: "mm all'anno", ice: "Tocca un anno: estensione del ghiaccio", gone: "Arancione: confini del 1850 scomparsi", find: "Cercare un comune", findPh: "Nome, anche ex comuni", former: "Ex comune", noHit: "Nessun comune trovato", fromTo: "dal {a} al {b}", sinceY: "dal {a}", same: "Invariato dal 1850", sizeThen: "Superficie", placeThen: "Questo luogo apparteneva a", era: ["prima del 1919", "1919–45", "1946–80", "1981–2000", "dal 2001", "non noto"], year: "Media annua", yearSum: "All'anno", to: " a ", inten: "Intensità", mag: "Magnitudo", high: "m di altezza", line: "Linea", station: "Stazione",
      land: ["Industria e artigianato", "Edifici", "Trasporti", "Superfici insediative speciali", "Svago e verde", "Frutteti, vigneti, orti", "Campi", "Prati e pascoli", "Alpeggi", "Bosco", "Bosco arbustivo", "Boschetti", "Laghi", "Corsi d'acqua", "Vegetazione improduttiva", "Rocce, detriti, sabbia", "Ghiacciai, nevai"],
      baujahr: ["Anno delle case", "Quali case esistevano già"], boden: ["Uso del suolo", "Case, campi, prati, bosco, dal 1985"], gemeinden: ["Confini comunali", "Dal 1850, anche gli ex comuni"], temperatur: ["Temperatura", "1961–1990 e 1991–2020"], niederschlag: ["Precipitazioni", "1961–1990 e 1991–2020"], erdbeben: ["Terremoti storici", "Con danni, dal catalogo"], wege: ["Vie storiche", "Di importanza nazionale"], kultur: ["Beni culturali", "Di importanza nazionale"], denkmal: ["Monumenti militari", "Circa 1000 cippi e targhe"], bahn: ["Rete ferroviaria", "Linee attuali di treni e tram"], stau: ["Dighe", "Con anno di costruzione"] }
  };
  var A = null, on = null, op = {}, seq = 0, back = null;
  KEYS.forEach(function (k) { op[k] = DEF[k].op; });
  function L() { return TX[A ? A.lang() : "de"] || TX.de; }
  function h(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function fromHash() { var k = new URLSearchParams(location.hash.slice(1)).get("ebene"); return Object.prototype.hasOwnProperty.call(DEF, k) ? k : null; }
  var first = Object.prototype.hasOwnProperty.call(DEF, window.ZR_EBENE) ? window.ZR_EBENE : null; // app.js hat sie aus dem Link gelesen
  window.ZR_EBENE = first || "";

  /* ---------- Karte ---------- */
  function popYear(e) {
    if (!e || !e.num || e.num < POP_FROM) return null;
    return POP.reduce(function (p, y) { return Math.abs(y - e.num) < Math.abs(p - e.num) ? y : p; });
  }
  // Welche Kacheln gehören zu diesem Jahr? null heisst: dafür gibt es keine Daten
  function timeFor(e) { var d = DEF[on]; if (!d || d.houses || d.quakes || !e) return null; return d.time ? d.time(e) : at(d.layer); }
  function f(s, o) { return s.replace(/\{(\w)\}/g, function (_, k) { return o[k]; }); }
  function drop(map, id) { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); map._ov = (map._ov || []).filter(function (x) { return x !== id; }); }
  // Rechnen mit Kacheln: Auswahl, Grenzen und Farben ablesen. Läuft in einem eigenen Faden (Worker), damit das Verschieben
  // der Karte nicht stockt. Ohne Worker läuft derselbe Code auf der Seite. Darf darum nichts von aussen benutzen.
  function CORE() {
    var tiles = {}, order = [], finders = {};
    function canvas() { if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(256, 256); var c = document.createElement("canvas"); c.width = c.height = 256; return c; }
    function tileData(u) {
      if (!tiles[u]) {
        tiles[u] = fetch(u).then(function (q) { if (!q.ok) { var e = new Error("tile " + q.status); e.status = q.status; throw e; } return q.blob(); }).then(function (b) { return createImageBitmap(b); }).then(function (im) {
          var g = canvas().getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, 256, 256); if (im.close) im.close(); return g.getImageData(0, 0, 256, 256);
        });
        tiles[u].catch(function () { delete tiles[u]; });
        order.push(u); if (order.length > 160) delete tiles[order.shift()];
      }
      return tiles[u];
    }
    function rgb(x) { var v = parseInt(x.replace("#", ""), 16); return [v >> 16, v >> 8 & 255, v & 255]; }
    function finder(cols) { // nächste Farbe, mit Gedächtnis
      var c = cols.map(rgb), mem = {};
      return function (a, b, d) {
        var k = a << 16 | b << 8 | d; if (mem[k] !== undefined) return mem[k];
        var best = 0, bd = 1e9; c.forEach(function (q, i) { var w = Math.abs(q[0] - a) + Math.abs(q[1] - b) + Math.abs(q[2] - d); if (w < bd) { bd = w; best = i; } });
        return mem[k] = best;
      };
    }
    // Nur die gewählten Klassen einer Kachel
    function classes(u, k, pick, hex) {
      return tileData(u).then(function (src) {
        var find = finders[k] = finders[k] || finder(hex), out = new ImageData(new Uint8ClampedArray(src.data), 256, 256), p = out.data, cols = hex.map(rgb), i, c, q;
        for (i = 0; i < p.length; i += 4) {
          if (!p[i + 3]) continue; c = find(p[i], p[i + 1], p[i + 2]);
          if (k !== "gletscher") { if (pick.indexOf(c) < 0) p[i + 3] = 0; continue; }
          // Gletscher: die Farbe sagt, wann hier zuletzt Eis war. «1850» heisst darum: alle Flächen, in denen damals Eis lag
          if (c === 4 && pick.indexOf(4) >= 0) continue;
          q = Math.min(c, 3); while (q >= 0 && pick.indexOf(q) < 0) q--;
          if (q < 0) p[i + 3] = 0; else { p[i] = cols[q][0]; p[i + 1] = cols[q][1]; p[i + 2] = cols[q][2]; }
        }
        return out;
      });
    }
    // Gemeindegrenzen: Grenzen von 1850 orange, die des gezeigten Jahres violett darüber. Orange bleibt, was es nicht mehr gibt
    function borders(u, pick, hex) {
      var all = !pick.length, blank = { data: new Uint8ClampedArray(256 * 256 * 4) };
      function get(v) { return tileData(v).catch(function (e) { if (e.status === 404 || e.status === 204 || e.status === 400) return blank; throw e; }); }
      return Promise.all([all || pick.indexOf(0) >= 0 ? get(u) : blank, all || pick.indexOf(1) >= 0 ? get(u.replace(/default\/\w+\//, "default/1850/")) : blank]).then(function (t) {
        var out = new ImageData(256, 256), p = out.data, A = t[0].data, B = t[1].data, n = rgb(hex[0]), o = rgb(hex[1]), i, j, a, b, dx, dy, near, c, v;
        for (i = 0; i < p.length; i += 4) {
          a = A[i + 3]; b = B[i + 3]; if (!a && !b) continue;
          near = a > 40; // leicht verschobene, neu vermessene Grenzen nicht doppelt zeigen
          if (!near && b) for (dy = -2; dy <= 2 && !near; dy++) for (dx = -2; dx <= 2; dx++) { j = i + (dy * 256 + dx) * 4 + 3; if (j > 0 && j < p.length && A[j] > 40) { near = true; break; } }
          c = near ? n : o; v = near ? a : b; p[i] = c[0]; p[i + 1] = c[1]; p[i + 2] = c[2]; p[i + 3] = Math.min(255, v * 1.7);
        }
        return out;
      });
    }
    return {
      tile: function (q) { return (q.k === "gemeinden" ? borders(q.u, q.pick, q.cols) : classes(q.u, q.k, q.pick, q.cols)).then(function (d) { return createImageBitmap(d); }); },
      warm: function (q) { return Promise.all(q.list.map(function (u) { return tileData(u).catch(function () {}); })).then(function () { return 1; }); },
      // Farbe an Punkten ablesen: Nummer der Klasse oder -1
      sample: function (q) {
        var cols = q.cols.map(rgb);
        return Promise.all(q.list.map(function (j) { return tileData(j[0]).then(function (im) {
          var p = (j[2] * 256 + j[1]) * 4, d = im.data, best = -1, bd = 60; if (d[p + 3] < 128) return -1;
          cols.forEach(function (v, i) { var w = Math.abs(v[0] - d[p]) + Math.abs(v[1] - d[p + 1]) + Math.abs(v[2] - d[p + 2]); if (w < bd) { bd = w; best = i; } }); return best;
        }, function (e) { if (q.list.length === 1) throw e; return -1; }); }));
      }
    };
  }
  var worker = null, local = null, jobs = {}, jobNo = 0;
  try {
    if (window.Worker && window.OffscreenCanvas) {
      worker = new Worker(URL.createObjectURL(new Blob(["var C=(" + CORE + ")(),off={};onmessage=function(e){var q=e.data;if(q.off){off[q.off]=1;return;}setTimeout(function(){if(off[q.id]){delete off[q.id];return;}C[q.fn](q).then(function(r){delete off[q.id];postMessage({id:q.id,r:r},r&&r.close?[r]:[]);},function(x){postMessage({id:q.id,err:String(x&&x.message||x)});});},0);};"], { type: "text/javascript" })));
      worker.onmessage = function (e) { var j = jobs[e.data.id]; delete jobs[e.data.id]; if (j) { if (e.data.err) j[1](new Error(e.data.err)); else j[0](e.data.r); } };
      worker.onerror = function () { var l = jobs; jobs = {}; worker = null; Object.keys(l).forEach(function (i) { run(l[i][2]).then(l[i][0], l[i][1]); }); };
    }
  } catch (e) { worker = null; }
  function run(q, sig) {
    if (!worker) { local = local || CORE(); return local[q.fn](q); }
    return new Promise(function (ok, no) {
      var id = q.id = ++jobNo; jobs[id] = [ok, no, q]; worker.postMessage(q);
      if (sig) sig.addEventListener("abort", function () { if (jobs[id]) { delete jobs[id]; if (worker) worker.postMessage({ off: id }); no(new DOMException("aborted", "AbortError")); } });
    });
  }
  var NOW = "#7A28D8", OLD = "#F26B0F";
  function colors(k) { var d = DEF[k]; return k === "gemeinden" ? [NOW, OLD] : d.scale ? d.scale.map(function (c) { return c[0]; }) : k === "boden" ? LAND.map(function (c) { return c[0]; }) : (d.legend || []).map(function (c) { return c[0]; }); }
  // zrf://…#ebene;1.3 : nur die gewählten Klassen einer Kachel
  if (window.maplibregl && window.maplibregl.addProtocol) window.maplibregl.addProtocol("zrf", function (q, abort) {
    var m = /^zrf:\/\/(.*)#(\w+);([\d.]*)$/.exec(q.url);
    return run({ fn: "tile", u: "https://" + m[1], k: m[2], pick: m[3] ? m[3].split(".").map(Number) : [], cols: colors(m[2]) }, abort && abort.signal).then(function (b) { return { data: b }; });
  });
  // Eine Reihe Kacheln rund um den Ausschnitt vorholen, wenn die Karte ruht: dann ist beim Verschieben schon etwas da
  var ringT = 0, ringDone = {}, ringN = 0;
  function ring() { clearTimeout(ringT); ringT = setTimeout(function () {
    var m = A.mapA(), d = DEF[on], c = navigator.connection; if (!d || !m._ovId || !m.getSource(m._ovId) || m.isMoving() || hideAll() || c && (c.saveData || /2g|3g/.test(c.effectiveType || ""))) return;
    var tpl = m.getSource(m._ovId).tiles[0], z = Math.max(7, Math.min(d.maxz, Math.round(m.getZoom() + (d.big ? 0 : 1)))), n = Math.pow(2, z), b = m.getBounds(), l = [], x, y;
    function ty(lat) { var r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); }
    var x0 = Math.floor((b.getWest() + 180) / 360 * n) - 1, x1 = Math.floor((b.getEast() + 180) / 360 * n) + 1, y0 = ty(b.getNorth()) - 1, y1 = ty(b.getSouth()) + 1;
    for (x = x0; x <= x1; x++) for (y = y0; y <= y1; y++) if (x === x0 || x === x1 || y === y0 || y === y1) {
      var u = tpl.replace("zrf:", "https:").replace(/#.*/, "").replace("{z}", z).replace("{x}", x).replace("{y}", y); if (ringDone[u]) continue; ringDone[u] = 1; l.push(u);
      if (d.mix) { u = u.replace(/default\/\w+\//, "default/1850/"); if (!ringDone[u]) { ringDone[u] = 1; l.push(u); } }
    }
    ringN += l.length; if (ringN > 1500) { ringN = 0; ringDone = {}; }
    l = l.slice(0, 60); if (!l.length) return;
    if (tpl.indexOf("zrf:") === 0) run({ fn: "warm", list: l }).catch(function () {}); else l.forEach(function (u) { fetch(u).catch(function () {}); });
  }, 500); }

  function put(map, time) {
    if (!map || !map._zrReady) return;
    var hide = !on || !time || document.body.classList.contains("ordering") || document.body.classList.contains("order-shooting");
    var pk = picked(on).slice().sort(), key = hide ? "" : on + "/" + time.l + "/" + time.t + "/" + pk.join(".");
    if (map._ovKey === key) { if (key && map.getLayer(map._ovId)) map.setPaintProperty(map._ovId, "raster-opacity", op[on]); return; }
    var old = (map._ov || []).slice(); map._ovKey = key;
    if (hide) { old.forEach(function (o) { drop(map, o); }); map._ovId = null; return; }
    var d = DEF[on], id = "zr-ov" + (++seq);
    map.addSource(id, { type: "raster", tiles: [d.mix || pk.length ? WMTS.replace("https", "zrf").replace("{l}", time.l).replace("{t}", time.t) + "#" + on + ";" + pk.join(".") : WMTS.replace("{l}", time.l).replace("{t}", time.t)], tileSize: d.big ? 512 : 256, minzoom: 7, maxzoom: d.maxz });
    map.addLayer({ id: id, type: "raster", source: id, paint: { "raster-opacity": 0.001, "raster-opacity-transition": { duration: 160, delay: 0 }, "raster-fade-duration": 0, "raster-resampling": d.near ? "nearest" : "linear", "raster-saturation": d.strong ? 1 : 0, "raster-brightness-max": d.strong ? 0.8 : 1, "raster-hue-rotate": d.hue || 0 } });
    // Zwischenjahre, die nie sichtbar wurden, sofort weg: sonst laden beim schnellen Schieben alle gleichzeitig
    old = old.filter(function (o) { if (o === map._ovSeen) return true; drop(map, o); return false; });
    map._ov = old.concat(id); map._ovId = id;
    // erst zeigen, wenn die Kacheln da sind: so flackert es beim Schieben durch die Jahre nicht
    var done = false, t = setTimeout(show, 2500);
    function show() {
      if (done) return; done = true; clearTimeout(t); map.off("sourcedata", data);
      if (map._ovId !== id || !map.getLayer(id)) { drop(map, id); return; }
      map._ovSeen = id; map.setPaintProperty(id, "raster-opacity", op[on]);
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
    houses(); quakes(); town(); chip(s); lift(); look(s); if (on) ring();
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
      busy++; loadCell(k).then(function (l) { cells[k] = l; }, function () { delete cells[k]; }).then(function () { busy--; cellNo++; soon(); pump(); });
    })(queue.shift());
  }
  var cellNo = 0, paintT = 0;
  function soon() { if (paintT) return; paintT = setTimeout(function () { paintT = 0; if (A.mapA().isMoving()) { soon(); return; } paint(); }, busy ? 400 : 60); }
  function hideAll() { return document.body.classList.contains("ordering") || document.body.classList.contains("order-shooting"); }
  function houses() {
    var m = A.mapA(), act = on === "baujahr" && !hideAll();
    if (act && m.getZoom() >= HZ) {
      var b = m.getBounds(), x, y, k; queue = queue.filter(function (q) { delete cells[q]; return false; });
      for (x = Math.floor(b.getWest() / CX); x <= Math.floor(b.getEast() / CX); x++) for (y = Math.floor(b.getSouth() / CY); y <= Math.floor(b.getNorth() / CY); y++) { k = x + "/" + y; if (!cells[k]) { cells[k] = "wait"; queue.push(k); } }
      trim(); pump();
    }
    paint();
  }
  var shakes = null, QC = ["#FFE600", "#FF9500", "#F01414", "#7A0000"], QI = { VI: 0, VII: 1, VIII: 2, IX: 3 };
  function quakes() {
    if (on !== "erdbeben" || shakes) return; shakes = [];
    var bb = "5.5,45.5,11,48.2";
    identify("geometry=" + bb + "&geometryType=esriGeometryEnvelope&sr=4326&imageDisplay=1000,800,96&mapExtent=" + bb + "&tolerance=0&returnGeometry=true&geometryFormat=geojson&limit=200&layers=all:ch.bafu.gefahren-historische_erdbeben").then(function (r) {
      r.forEach(function (x) { var q = x.properties || {}, c = x.geometry && x.geometry.coordinates; if (QI[q.intensity] === undefined || !c) return;
        shakes.push({ type: "Feature", geometry: { type: "Point", coordinates: typeof c[0] === "number" ? c : c[0] }, properties: { era: QI[q.intensity], from: 0, epicentral: q.epicentral || "", intensity: q.intensity, magnitude: q.magnitude || 0, date_time: q.date_time || "" } }); });
      shakes.sort(function (a, b) { return a.properties.era - b.properties.era; }); paint();
    }).catch(function (e) { shakes = null; if (window.console) console.warn("erdbeben", e); });
  }
  // Zu viele Felder im Speicher: die weit entfernten vergessen
  function trim() {
    var l = Object.keys(cells); if (l.length < 260) return; var c = A.mapA().getCenter(), cx = c.lng / CX, cy = c.lat / CY;
    function far(k) { var p = k.split("/"); return Math.max(Math.abs(p[0] - cx), Math.abs(p[1] - cy)); }
    l.filter(function (k) { return cells[k] !== "wait"; }).sort(function (a, b) { return far(b) - far(a); }).slice(0, 120).forEach(function (k) { delete cells[k]; }); cellNo++;
  }
  function paint() {
    var hs = on === "baujahr", act = (hs || on === "erdbeben") && !hideAll(), s = sides(), mb = A.mapB(), feats = null;
    [[A.mapA(), s[s.length - 1]], [mb, s.length > 1 ? s[0] : null]].forEach(function (v) {
      var m = v[0], e = v[1]; if (!m || !m._zrReady) return;
      if (!act || !e || m._hk !== on) { if (m.getLayer("zr-houses")) m.removeLayer("zr-houses"); if (m.getSource("zr-houses")) m.removeSource("zr-houses"); m._hk = on; if (!act || !e) return; }
      if (!feats) { feats = []; if (hs) Object.keys(cells).forEach(function (k) { var l = cells[k]; if (l !== "wait") for (var i = 0; i < l.length; i++) feats.push(l[i]); }); else feats = shakes || []; }
      var sig = hs ? "h" + cellNo : "q" + feats.length, data = { type: "FeatureCollection", features: feats }, C = hs ? ERA : QC;
      if (m.getSource("zr-houses")) { if (m._hn !== sig) m.getSource("zr-houses").setData(data); }
      else {
        m.addSource("zr-houses", { type: "geojson", data: data });
        m.addLayer({ id: "zr-houses", type: "circle", source: "zr-houses", minzoom: hs ? HZ - 0.1 : 0, paint: {
          "circle-radius": hs ? ["interpolate", ["linear"], ["zoom"], 15.5, 3.5, 17, 7, 19, 12] : ["match", ["get", "era"], 0, 5, 1, 7, 2, 10, 13],
          "circle-stroke-width": hs ? ["interpolate", ["linear"], ["zoom"], 15.5, 0.8, 17, 2] : 1.5, "circle-stroke-color": hs ? "#fff" : "#12243D",
          "circle-color": ["match", ["get", "era"], 0, C[0], 1, C[1], 2, C[2], 3, C[3], 4, ERA[4], ERA[5]] } });
      }
      m._hn = sig;
      var pick = picked(on, e.num); if (!pick.length) pick = [0, 1, 2, 3, 4, 5];
      m.setPaintProperty("zr-houses", "circle-opacity", op[on]); m.setPaintProperty("zr-houses", "circle-stroke-opacity", op[on]);
      m.setFilter("zr-houses", ["all", ["<=", ["get", "from"], hs ? e.num || 9999 : 9999], ["in", ["get", "era"], ["literal", pick]]]);
    });
  }

  /* ---------- Gemeinden: Suche, Geschichte und Umriss ---------- */
  var GEM = "ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill", gem = null, shapes = {};
  function shape(id) {
    if (!shapes[id]) { shapes[id] = fetch("https://api3.geo.admin.ch/rest/services/api/MapServer/" + GEM + "/" + id + "?geometryFormat=geojson&sr=4326").then(function (r) { if (!r.ok) throw new Error("shape"); return r.json(); }).then(function (j) { return j.feature || j; }); shapes[id].catch(function () { delete shapes[id]; }); }
    return shapes[id];
  }
  function km(a) { return (a / 100).toFixed(1).replace(".", ",") + " km²"; }
  // Alle Stände an einem Ort, zusammengefasst zu Zeiträumen. Neue Vermessungen (unter 3 Prozent) zählen nicht als Änderung
  function periods(ll, r, named) {
    var y = {}, per = [];
    r.slice().sort(function (p, q) { return p.attributes.jahr - q.attributes.jahr; }).forEach(function (x) {
      var a = x.attributes, id = x.featureId, l = per[per.length - 1]; if (a.jahr > 2026 || y[a.jahr]) return;
      y[a.jahr] = { id: id, name: a.gemname, kt: a.kanton, ha: a.gemflaeche };
      if (!l || l.name !== a.gemname || Math.abs(l.ha - a.gemflaeche) / l.ha > 0.03) per.push({ name: a.gemname, kt: a.kanton, ha: a.gemflaeche, a: a.jahr, b: a.jahr, id: id }); else l.b = a.jahr;
    });
    return per.length ? { ll: ll, years: y, per: per, named: named } : null;
  }
  function history(ll) {
    var b = [ll.lng - 0.05, ll.lat - 0.05, ll.lng + 0.05, ll.lat + 0.05].map(function (v) { return v.toFixed(5); }).join(",");
    return identify("geometry=" + ll.lng.toFixed(6) + "," + ll.lat.toFixed(6) + "&geometryType=esriGeometryPoint&sr=4326&imageDisplay=1000,1000,96&mapExtent=" + b + "&tolerance=0&returnGeometry=false&limit=200&layers=all:" + GEM).then(function (r) { return periods(ll, r); });
  }
  function historyOf(ll, q) {
    return fetch("https://api3.geo.admin.ch/rest/services/api/MapServer/find?layer=" + GEM + "&searchField=gemname&contains=false&returnGeometry=false&limit=200&searchText=" + encodeURIComponent(q.gemname)).then(function (r) { if (!r.ok) throw new Error("find"); return r.json(); }).then(function (j) {
      return periods(ll, (j.results || []).filter(function (x) { return x.attributes.gemname === q.gemname && x.attributes.kanton === q.kanton; }), true);
    });
  }
  function townYear() { var s = sides(), t = timeFor(s[s.length - 1]); return t ? t.y : 2026; }
  function townInfo() {
    var t = L(), y = townYear(), c = gem.years[y], per = gem.per, n = per[per.length - 1], head = c || n, items = [[head.name + (head.kt ? " (" + head.kt + ")" : ""), c ? y + ", " + km(c.ha) : f(t.fromTo, { a: per[0].a, b: n.b })]];
    if (per.length < 2) { if (per[0].a === 1850 && n.b >= 2026) items.push(["", t.same]); }
    else items.push([gem.named ? t.sizeThen : t.placeThen].concat(per.slice(-6).map(function (p) { return (p.b >= 2026 ? f(t.sinceY, { a: p.a }) : p.a === p.b ? p.a : f(t.fromTo, { a: p.a, b: p.b })) + ": " + (gem.named ? "" : p.name + ", ") + km(p.ha); })));
    return items;
  }
  function townOff(m) { ["zr-town-fill", "zr-town-line", "zr-town-old"].forEach(function (i) { if (m.getLayer(i)) m.removeLayer(i); }); ["zr-town", "zr-town0"].forEach(function (i) { if (m.getSource(i)) m.removeSource(i); }); m._tk = ""; }
  // Umriss der gewählten Gemeinde: violett im gezeigten Jahr, orange gestrichelt der frühere Stand. Folgt dem Zeitregler
  function town() {
    var m = A.mapA(); if (!m._zrReady) return;
    if (on !== "gemeinden" || !gem || hideAll()) { if (m._tk) townOff(m); if (on !== "gemeinden") gem = null; return; }
    var y = townYear(), c = gem.years[y], old = gem.per[0].id, key = (c && c.id) + "|" + old, g = gem;
    if (m._tk === key) return; m._tk = key; if (pop) bubble(gem.ll, townInfo());
    Promise.all([c ? shape(c.id) : null, shape(old)]).then(function (r) {
      if (gem !== g || m._tk !== key || on !== "gemeinden") return; townOff(m); m._tk = key;
      if (r[0]) {
        m.addSource("zr-town", { type: "geojson", data: { type: "Feature", properties: {}, geometry: r[0].geometry } });
        m.addLayer({ id: "zr-town-fill", type: "fill", source: "zr-town", paint: { "fill-color": NOW, "fill-opacity": 0.16 } });
        m.addLayer({ id: "zr-town-line", type: "line", source: "zr-town", layout: { "line-join": "round" }, paint: { "line-color": NOW, "line-width": 3.5 } });
      }
      m.addSource("zr-town0", { type: "geojson", data: { type: "Feature", properties: {}, geometry: r[1].geometry } });
      m.addLayer({ id: "zr-town-old", type: "line", source: "zr-town0", layout: { "line-join": "round" }, paint: { "line-color": OLD, "line-width": 3, "line-dasharray": [2, 1.2] } });
    }).catch(function () { if (m._tk === key) m._tk = ""; });
  }
  function rings(g) { return g.type === "Polygon" ? [g.coordinates] : g.coordinates; }
  function inside(g, x, y) {
    return rings(g).some(function (p) { var c = false; p.forEach(function (q) { for (var i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; }); return c; });
  }
  function goTown(hit) {
    var no = ++tapNo;
    shape(hit.id).then(function (ft) {
      var g = ft.geometry, b = [180, 90, -180, -90], x, y, i, j, p = null;
      rings(g).forEach(function (q) { q[0].forEach(function (c) { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; }); });
      if (inside(g, hit.lon, hit.lat)) p = { lng: hit.lon, lat: hit.lat };
      for (i = 1; i < 16 && !p; i++) for (j = 1; j < 16 && !p; j++) { x = b[0] + (b[2] - b[0]) * (i * 7 % 16) / 16; y = b[1] + (b[3] - b[1]) * (j * 5 % 16) / 16; if (inside(g, x, y)) p = { lng: x, lat: y }; }
      if (!p) p = { lng: hit.lon, lat: hit.lat };
      var card = document.getElementById("card"), low = big.matches ? 110 : (card ? card.offsetHeight : 300) + 20;
      A.mapA().fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 130, bottom: low, left: 40, right: 40 }, maxZoom: 15, duration: 900 });
      return historyOf(p, ft.properties || {}).then(function (h1) { if (no !== tapNo || on !== "gemeinden" || !h1) return; gem = h1; bubble(gem.ll, townInfo()); town(); });
    }).catch(function () { if (no === tapNo) bubble(A.mapA().getCenter(), [[L().failed]]); });
  }
  // Suche: auch Gemeinden, die es nicht mehr gibt. Fünf Stichjahre decken die Zeit seit 1850 ab
  var findNo = 0;
  function findTown(q, done) {
    var no = ++findNo; q = q.trim(); if (q.length < 2) return done(null);
    Promise.all([2026, 2000, 1950, 1900, 1850].map(function (y) {
      return fetch("https://api3.geo.admin.ch/rest/services/api/SearchServer?type=featuresearch&features=" + GEM + "&timeEnabled=true&timeStamps=" + y + "&sr=4326&limit=20&searchText=" + encodeURIComponent(q)).then(function (r) { if (!r.ok) throw new Error("search"); return r.json(); }).then(function (j) { return j.results || []; });
    })).then(function (all) {
      if (no !== findNo) return; var seen = {}, out = [], full = all[0].length >= 20, low = q.toLowerCase();
      all.forEach(function (l, i) { l.forEach(function (x) {
        var a = x.attrs, nr = Number((/ (\d+)$/.exec(a.detail) || [])[1]); if (nr >= 9000 && nr < 10000) return; var n = a.label.replace(/<[^>]+>/g, "").replace(/ \d{4}$/, ""), k = n.toLowerCase(); if (seen[k] && Math.hypot(seen[k][0] - a.lat, seen[k][1] - a.lon) < 0.12) return; seen[k] = [a.lat, a.lon];
        out.push({ id: a.featureId, name: n, lat: a.lat, lon: a.lon, former: i > 0 && !full });
      }); });
      out.sort(function (a, b) { function w(x) { var n = x.name.toLowerCase(); return n === low ? 0 : n.indexOf(low) === 0 ? 1 : 2; } return w(a) - w(b) || a.name.length - b.name.length; });
      done(out.slice(0, 6));
    }).catch(function () { if (no === findNo) done("fail"); });
  }

  /* ---------- Antippen ---------- */
  // Farbe einer Kachel an einem Ort lesen (Klima und Bodennutzung haben keine Abfrage)
  function spot(src, z, ll) {
    var n = Math.pow(2, z), x = (ll.lng + 180) / 360 * n, r = ll.lat * Math.PI / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
    return [WMTS.replace("{l}", src.l).replace("{t}", src.t).replace("{z}", z).replace("{x}", Math.floor(x)).replace("{y}", Math.floor(y)), Math.floor(x % 1 * 256), Math.floor(y % 1 * 256)];
  }
  function pixel(src, z, ll, list) { return run({ fn: "sample", list: [spot(src, z, ll)], cols: list.map(function (c) { return c[0]; }) }).then(function (r) { return r[0] < 0 ? null : list[r[0]]; }); }
  function span(c, unit) { return c[1].replace(" / ", L().to) + " " + unit; }
  var READ = {
    kultur: function (a, y, l) { return [[a.beschreibung, String(a["objektart_" + l + "_list"] || a.objektart_de_list || "").split(",").pop().trim(), [a.adresse_list, a.gemeinde].filter(Boolean).join(", ")]]; },
    denkmal: function (a) { return [[a.bezeichnung, [a.kategorie, a.baujahr].filter(Boolean).join(", "), a.standort]]; },
    wege: function (a, y, l) { return [[a.ivs_slaname, a["ivs_signatur_" + l] || a.ivs_signatur_de]]; },
    bahn: function (a) { return a.nom_point ? [[a.nom_point, L().station]] : a.point_debut_nom ? [[a.point_debut_nom + " – " + a.point_fin_nom, L().line]] : []; },
    stau: function (a, y, l) { return [[a.damname, [l !== "it" && a["damtype_" + l], a.baujahr].filter(Boolean).join(", "), a.damheight ? Math.round(a.damheight) + " " + L().high : ""]]; }
  };
  function quakeInfo(a) { var d = /^(\d+)\/(\d+)\/(\d+)/.exec(a.date_time), t = L(); return [a.epicentral || t.unknown, d ? Number(d[3]) + "." + Number(d[2]) + "." + Number(d[1]) : a.date_time, t.inten + " " + a.intensity + ", " + t.mag + " " + a.magnitude]; }
  function bubble(ll, items) {
    unbubble(); var box = h("div", "lay-pop");
    items.slice(0, 3).forEach(function (it) { var p = h("p"); if (it[0]) p.appendChild(h("b", "", it[0])); it.slice(1).forEach(function (x) { if (x) p.appendChild(h("span", "", x)); }); box.appendChild(p); });
    pop = new window.maplibregl.Popup({ closeButton: false, closeOnClick: false, anchor: "bottom", maxWidth: "260px", offset: 10, className: "lay-popup" }).setLngLat(ll).setDOMContent(box).addTo(A.mapA()); document.body.classList.add("lay-info");
    requestAnimationFrame(fit);
  }
  // Infofenster ganz zeigen: die Karte so weit schieben, dass es zwischen Kopfzeile, Zoom und Leiste Platz hat
  function fit() {
    var e = pop && pop.getElement(), q = function (x) { var n = document.querySelector(x), b = n && n.getBoundingClientRect(); return b && b.width ? b : null; }; if (!e) return;
    var b = e.getBoundingClientRect(), box = A.mapA().getContainer().getBoundingClientRect(), small = !big.matches, t = q(window.innerWidth < 768 && window.innerHeight <= 700 ? ".search" : ".topstack"), z = small && q(".zoom"), c = q("#card"), dx = 0, dy = 0;
    var top = (t ? t.bottom : box.top) + 8, left = (z && z.left < 80 ? z.right : box.left) + 8, right = (c && small && c.left > box.left + 200 ? c.left : box.right) - 8;
    if (b.right > right) dx = b.right - right; if (b.left - dx < left) dx = b.left - left; if (b.top < top) dy = b.top - top;
    if (dx || dy) A.mapA().panBy([dx, dy], { duration: 300 });
  }
  function unbubble() { if (pop) { pop.remove(); pop = null; } if (document.body.classList.contains("lay-info")) document.body.classList.remove("lay-info"); }
  var tapNo = 0;
  function tapAt(ev) {
    var had = !!pop; unbubble(); if (on !== "gemeinden") gem = null; if (!on || hideAll()) return;
    var d = DEF[on], t = L(), m = A.mapA(), s = sides(), left = s.length > 1 && ev.point.x < m.getContainer().clientWidth * A.state.split / 100, e = s[left || s.length === 1 ? 0 : 1], no = ++tapNo;
    function show(items, ll) { if (no !== tapNo) return; if (items && items.length) bubble(ll || ev.lngLat, items); else if (!had) bubble(ev.lngLat, [[t.nothing]]); }
    function fail() { if (no === tapNo) bubble(ev.lngLat, [[t.failed]]); }
    if (d.quakes) {
      var mq = left ? A.mapB() : m; if (!mq.getLayer("zr-houses")) return; var got = {};
      show(mq.queryRenderedFeatures([[ev.point.x - 12, ev.point.y - 12], [ev.point.x + 12, ev.point.y + 12]], { layers: ["zr-houses"] }).map(function (x) { return x.properties; }).filter(function (a) { var k = a.date_time + a.epicentral; return got[k] ? false : got[k] = true; }).sort(function (a, b) { return b.magnitude - a.magnitude; }).map(quakeInfo)); return;
    }
    if (on === "gemeinden") { history(ev.lngLat).then(function (g) { if (no !== tapNo || on !== "gemeinden") return; gem = g; if (g) { bubble(g.ll, townInfo()); town(); } else show(null); }).catch(fail); return; }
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
      pixel(src, d.maxz, ev.lngLat, d.scale || LAND).then(function (c) { show(c && [d.scale ? [span(c, d.unit), (on === "temperatur" ? t.year : t.yearSum) + " " + src.y] : [t.land[c[1]], f(t.upTo, { y: src.y })]]); }).catch(fail); return;
    }
    var b = m.getBounds(), k = on, box = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (v) { return v.toFixed(5); }).join(","), c = m.getContainer();
    identify("geometry=" + ev.lngLat.lng.toFixed(6) + "," + ev.lngLat.lat.toFixed(6) + "&geometryType=esriGeometryPoint&sr=4326&imageDisplay=" + c.clientWidth + "," + c.clientHeight + ",96&mapExtent=" + box + "&tolerance=18&returnGeometry=false&limit=12&lang=" + A.lang() + "&layers=all:" + d.layer).then(function (r) {
      var out = [], seen = {};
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
    panel.hidden = !v; if (v) { var sel = panel.querySelector("[aria-checked=true]"); panel.scrollTop = sel ? Math.max(0, sel.offsetTop - panel.clientHeight / 2) : 0; } btn.setAttribute("aria-expanded", String(v)); document.body.classList.toggle("lay-open", v); fresh();
    if (v) { var c = panel.querySelector("[aria-checked=true]"); if (c) c.focus({ preventScroll: true }); }
  }
  // Die Karte nach jeder Änderung an der Liste neu zeichnen (heller Fleck unter der Liste, Bildschirmfoto Christoph 29.12.2026)
  function fresh() { [0, 120, 500].forEach(function (ms) { setTimeout(function () { [A.mapA(), A.mapB()].forEach(function (m) { if (m) m.triggerRepaint(); }); }, ms); }); }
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
      if (k === "gletscher" && noIce && on !== k) { b.disabled = true; b.querySelector("small").textContent = t.noGlacier; }
      b.addEventListener("click", function () { choose(k); });
      g.appendChild(b);
      if (k && k === on) { var ex = extras(k); if (ex) g.appendChild(ex); }
    });
    g.addEventListener("keydown", function (e) {
      if (!e.target.classList.contains("lay-row")) return;
      var d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault();
      var r = Array.prototype.filter.call(g.children, function (x) { return x.classList.contains("lay-row") && !x.disabled; }), n = r.indexOf(document.activeElement); r[(n + d + r.length) % r.length].focus();
    });
    if (on) {
      var lab = h("label", "lay-op"), inp = h("input"); lab.appendChild(h("span", "", t.strength)); inp.type = "range"; inp.min = 20; inp.max = 100; inp.step = 5; inp.value = Math.round(op[on] * 100);
      inp.addEventListener("input", function () { op[on] = Number(inp.value) / 100; draw(); }); lab.appendChild(inp); panel.appendChild(lab);
    }
    panel.scrollTop = top; fresh();
  }
  // Unter der gewählten Ebene: Gemeindesuche, am Handy auch die Auswahl (dort ist im Schild wenig Platz)
  function extras(k) {
    var box = h("div", "lay-extra"), t = L();
    if (k === "gemeinden") {
      var inp = h("input", "lay-find"), res = h("div", "lay-hits"), wait = 0, enter = false; inp.type = "search"; inp.id = "layFind"; inp.placeholder = t.findPh; inp.setAttribute("aria-label", t.find); inp.autocomplete = "off"; res.setAttribute("aria-live", "polite");
      inp.addEventListener("input", function () { enter = false; clearTimeout(wait); wait = setTimeout(function () { findTown(inp.value, function (l) {
        res.textContent = ""; if (!l) return; if (l === "fail" || !l.length) { res.appendChild(h("p", "", l === "fail" ? t.failed : t.noHit)); return; }
        l.forEach(function (x) { var b = h("button", "lay-hit"); b.type = "button"; b.appendChild(h("b", "", x.name)); if (x.former) b.appendChild(h("small", "", t.former)); b.addEventListener("click", function () { open(false); goTown(x); }); res.appendChild(b); });
        if (enter) { enter = false; res.querySelector("button").click(); }
      }); }, 250); });
      inp.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Enter") { var b = res.querySelector("button"); if (b) b.click(); else enter = true; } if (e.key === "Escape") { open(false); btn.focus(); } });
      box.appendChild(inp); box.appendChild(res);
    }
    if (!big.matches && items(k)) box.appendChild(chips(k, sides(), panel));
    return box.firstChild ? box : null;
  }
  // Gletscher nur anbieten, wo es seit 1850 einen gab
  var asked = 0, noIce = false;
  function glacierHere() {
    noIce = false;
    var m = A.mapA(), b = m.getBounds(), n = ++asked, bb = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (v) { return v.toFixed(5); }).join(",");
    fetch("https://api3.geo.admin.ch/rest/services/api/MapServer/identify?geometry=" + bb + "&geometryType=esriGeometryEnvelope&sr=4326&imageDisplay=500,500,96&mapExtent=" + bb + "&tolerance=0&limit=1&returnGeometry=false&layers=all:" + DEF.gletscher.layer)
      .then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        var row = panel.querySelector('[data-k="gletscher"]'); if (n !== asked || !row || (j.results || []).length || on === "gletscher") return;
        noIce = true; row.disabled = true; row.querySelector("small").textContent = L().noGlacier;
      }).catch(function () {}); // keine Antwort: einfach anbieten
  }
  function choose(k) {
    var was = on; on = k; window.ZR_EBENE = k || "";
    var m = A.mapA();
    unbubble(); gem = null;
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
    var d = DEF[on], head = h("div", "lay-taghead"), name = t[on][0], two = s.length > 1, ys = s.map(function (e) { return d.houses || d.quakes ? { y: e && e.num } : timeFor(e); }), none = ys.every(function (y) { return !y; });
    if (none) name += ": " + f(t.from, { y: d.from });
    else if (on === "boden" && !two) name += ", " + f(t.upTo, { y: ys[0].y });
    else if (d.time && !d.scale) name += " " + (two ? ys.map(function (y, k) { return (k ? t.right : t.left) + " " + (y ? y.y : t.none2); }).join(", ") : ys[0].y);
    else if (d.houses && !two && ys[0].y) name = f(t.until, { y: ys[0].y });
    head.appendChild(h("b", "", name)); head.appendChild(xBtn(t.off, function () { choose(null); })); tag.appendChild(head);
    if (none) {
      var l = A.state.lists[A.state.kind], lim = on === "einwohner" ? POP_FROM : 1981, i = l.findIndex(function (e) { return e.num >= lim; });
      if (i >= 0 && !two) tag.appendChild(jump(t.jump, function () { A.stopPlay(); A.state.i = i; A.render(false); }));
      return;
    }
    if (d.houses && A.mapA().getZoom() < HZ) { tag.appendChild(h("small", "", t.housesFar)); tag.appendChild(jump(t.closer, function () { A.mapA().easeTo({ zoom: 16.5, duration: 700 }); })); return; }
    if (d.scale) climate(d, ys);
    if (items(on)) tag.appendChild(chips(on, s, tag));
    if (on === "gemeinden") tag.appendChild(jump(t.find, function () { open(true); var i = document.getElementById("layFind"); if (i) { i.focus(); i.scrollIntoView({ block: "center" }); } }));
    var note = d.houses ? t.housesNote : on === "gletscher" ? t.ice : on === "gemeinden" ? t.gone : on === "einwohner" ? t.unit + ". " + t.pickNote : on === "temperatur" ? t.year + ". " + t.pickNote : on === "niederschlag" ? t.mm + ". " + t.pickNote : on === "boden" ? t.surveys + " " + t.pickNote : d.quakes ? t.pickNote : on === "relief" || on === "eiszeit" ? t[on][1] : d.tap ? t.tap : "";
    if (note) tag.appendChild(h("small", "", note));
    if (items(on) && on !== "gemeinden") { var pb = h("button", "lay-pick", t.pick); pb.type = "button"; pb.addEventListener("click", function () { open(true); }); tag.appendChild(pb); }
  }
  // Klassen einer Ebene: [Farbe, Name]
  function items(k) {
    var t = L(), d = DEF[k];
    return k === "baujahr" ? ERA.map(function (c, i) { return [c, t.era[i]]; }) : k === "erdbeben" ? QC.map(function (c, i) { return [c, t.quake[i]]; }) : k === "boden" ? LAND.map(function (c) { return ["#" + c[0], t.land[c[1]]]; }) :
      d.scale ? d.scale.map(function (c) { return ["#" + c[0], c[1].replace(" / ", c[1].indexOf("−") >= 0 ? t.to : "–") + (k === "temperatur" ? " °C" : "")]; }) : k === "gemeinden" ? [[NOW, String(townYear())], [OLD, "1850"]] : d.legend ? d.legend.map(function (c) { return [c[0], c[1] === "debris" ? t.debris : c[1]]; }) : null;
  }
  // Knöpfe: der erste Tipp zeigt nur diese Klasse, weitere nehmen dazu oder weg, ohne Auswahl sind alle da
  function chips(k, s, where) {
    var t = L(), top = Math.max.apply(null, s.map(function (e) { return e && e.num || 9999; })), act = picked(k, top), g = h("div", "lay-eras" + (act.length ? " some" : "")), all = items(k), left = where._sl && where._sl[k] || 0;
    g.setAttribute("role", "group"); g.setAttribute("aria-label", t.pick);
    all.forEach(function (c, i) {
      if (DEF[k].scale || k === "boden") { if (present[k] ? present[k].indexOf(i) < 0 && act.indexOf(i) < 0 : act.indexOf(i) < 0) return; } // nur was im Bild vorkommt
      var b = h("button", "lay-era"), dot = h("i"); b.type = "button"; b.setAttribute("data-era", i); b.setAttribute("aria-pressed", String(act.indexOf(i) >= 0)); b.disabled = !free(k, i, top);
      dot.style.background = c[0]; b.appendChild(dot); b.appendChild(document.createTextNode(c[1]));
      b.addEventListener("click", function () {
        var n = act.indexOf(i); sel[k] = n >= 0 ? act.filter(function (x) { return x !== i; }) : act.concat(i); if (sel[k].length === all.length) sel[k] = [];
        where._sl = where._sl || {}; where._sl[k] = g.scrollLeft; unbubble(); draw(); if (!panel.hidden) list();
        var f2 = where.querySelector('[data-era="' + i + '"]'); if (f2) f2.focus({ preventScroll: true });
      });
      g.appendChild(b);
    });
    g.addEventListener("scroll", function () { where._sl = where._sl || {}; where._sl[k] = g.scrollLeft; }, { passive: true });
    if (left) requestAnimationFrame(function () { g.scrollLeft = left; });
    return g;
  }
  // Welche Farben sind gerade im Bild? Stichproben aus den Kacheln, die ohnehin gezeigt werden
  var lookNo = 0;
  function look(s) {
    var k = on, d = DEF[k]; if (!d || !(d.scale || k === "boden") || hideAll()) return;
    var no = ++lookNo, m = A.mapA(), b = m.getBounds(), z = Math.min(d.maxz, Math.max(7, Math.floor(m.getZoom() + 1))), cols = d.scale || LAND, pts = [], i, j;
    s.map(timeFor).filter(Boolean).forEach(function (src) { for (i = 0; i < 14; i++) for (j = 0; j < 10; j++) pts.push(spot(src, z, { lng: b.getWest() + (b.getEast() - b.getWest()) * (i + 0.5) / 14, lat: b.getSouth() + (b.getNorth() - b.getSouth()) * (j + 0.5) / 10 })); });
    run({ fn: "sample", list: pts, cols: cols.map(function (c) { return c[0]; }) }).then(function (r) {
      if (no !== lookNo || on !== k) return; var set = {}; r.forEach(function (c) { if (c >= 0) set[c] = 1; });
      var l = Object.keys(set).map(Number).sort(function (a, c) { return a - c; }); if (!l.length || (present[k] || []).join() === l.join()) return;
      present[k] = l; chip(sides()); lift(); if (!panel.hidden && !big.matches) list();
    }).catch(function () {});
  }
  function jump(txt, fn) { var j = h("button", "lay-jump", txt); j.type = "button"; j.addEventListener("click", fn); return j; }
  // Klima: beide Zeiträume in der Bildmitte, so sieht man den Unterschied sofort
  var climNo = 0;
  function climate(d, ys) {
    var no = ++climNo, t = L(), box = h("div", "lay-clim"), c = A.mapA().getCenter(), k = on; tag.appendChild(box);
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
    var LV = ["l1", "l2", "mini", "gone"]; tag.classList.remove("l1", "l2", "mini", "gone"); if (tag.hidden) return;
    function hit() {
      var a = tag.getBoundingClientRect();
      return a.width && [".badge-r", ".badge-l", ".topstack", ".split-knob"].some(function (q) { var e = document.querySelector(q), b = e && e.getBoundingClientRect();
        return b && b.width && a.left < b.right && b.left < a.right && a.top < b.bottom + 4 && b.top < a.bottom; });
    }
    // Wird es eng: zuerst der Hinweis weg, dann die Auswahl (sie steht auch in der Liste), dann nur der Name
    for (var i = 0; i < LV.length && hit(); i++) { if (i) tag.classList.remove(LV[i - 1]); tag.classList.add(LV[i]); }
  }

  function start() {
    if (A) return; A = window.ZR_APP; build(); home(); if (big.addEventListener) big.addEventListener("change", function () { home(); lift(); }); else big.addListener(home);
    if (first) { on = first; window.ZR_EBENE = on; }
    var lastKey = "", drawT = 0, drawAt = 0; function go() { drawAt = Date.now(); draw(); }
    document.addEventListener("zr-render", function () { var k = sides().map(function (e) { return e && e.label; }).join(); if (k !== lastKey) { lastKey = k; if (!gem) unbubble(); } clearTimeout(drawT); var w = Date.now() - drawAt; if (w > 600) go(); else drawT = setTimeout(go, 220); drawAt = Date.now(); });
    document.addEventListener("zr-overlay-top", function () { [A.mapA(), A.mapB()].forEach(function (m) { if (m) (m._ov || []).concat("zr-town-fill", "zr-town-line", "zr-town-old", "zr-houses").forEach(function (id) { if (m.getLayer(id)) m.moveLayer(id); }); }); });
    window.addEventListener("hashchange", function () { var k = fromHash(); if (k === on) return; back = null; unbubble(); on = k; window.ZR_EBENE = k || ""; draw(); if (!panel.hidden) list(); }, true); // vor app.js lesen, das den Link neu schreibt
    new MutationObserver(function () { if (document.body.classList.contains("ordering")) { if (!panel.hidden) open(false); unbubble(); } draw(); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(function () { draw(); if (!panel.hidden) list(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    if (window.ResizeObserver) new ResizeObserver(lift).observe(document.getElementById("card"));
    A.mapA().on("click", tapAt);
    // Ruckelt das Verschieben, fällt der Milchglas-Effekt der Bedienfelder weg: er kostet auf schwacher Grafik fast die halbe Zeit
    var slow = 0, root = document.documentElement;
    A.mapA().on("movestart", function () {
      if (root.classList.contains("lite")) return; var t = 0, n = 0, bad = 0;
      requestAnimationFrame(function step(now) {
        if (!A.mapA().isMoving() || n > 40) { if (n >= 10) { slow = bad > n / 2 ? slow + 1 : 0; if (slow >= 2) root.classList.add("lite"); } return; }
        if (t && now - t < 500) { n++; if (now - t > 28) bad++; } t = now; requestAnimationFrame(step);
      });
    });
    var moved = 0; A.mapA().on("moveend", function () { if (on) ring(); if (!on || !(DEF[on].houses || DEF[on].scale || on === "boden")) return; clearTimeout(moved); moved = setTimeout(draw, 250); });
    draw(); lift();
  }
  if (window.ZR_APP) start(); else document.addEventListener("zr-ready", start);
})();
