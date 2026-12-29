/* Zeitreise Schweiz: Adresse suchen, mit dem Schieber durch alte Landeskarten und Luftbilder von swisstopo.
   Alles läuft im Browser. Daten: wmts.geo.admin.ch (Kacheln), api3.geo.admin.ch (Suche, Jahre pro Ort). */
(function () {
  "use strict";
  window.ZR_EBENE = new URLSearchParams(location.hash.slice(1)).get("ebene") || ""; // für ebenen.js merken, bevor setHash den Link neu schreibt

  var WMTS = "https://wmts.geo.admin.ch/1.0.0/{layer}/default/{time}/3857/{z}/{x}/{y}.{ext}";
  var API = "https://api3.geo.admin.ch/rest/services/api";
  var CH = { center: [8.23, 46.82], zoom: 7 };
  var BOUNDS = [[5.4, 45.6], [11.0, 48.0]];
  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var HEUTE_KARTE = { label: "heute", num: 9999, subKey: "map_today", layer: "ch.swisstopo.pixelkarte-farbe", time: "current", ext: "jpeg", maxz: 19 };

  /* ---------- Sprache (Deutsch, Französisch, Italienisch) ---------- */
  var TX = window.ZR_TEXT;
  function pickLang() {
    try { var s = localStorage.getItem("zr-sprache"); if (TX[s]) return s; } catch (e) {}
    var n = String(navigator.language || "de").slice(0, 2).toLowerCase();
    return TX[n] ? n : "de";
  }
  var LANG = pickLang(), T = TX[LANG];

  // Schrift wächst mit der Einstellung am iPhone (Textgrösse), aber höchstens bis 24 px
  (function () {
    if (!window.CSS || !CSS.supports || !CSS.supports("font", "-apple-system-body")) return;
    var probe = document.createElement("span");
    probe.style.font = "-apple-system-body";
    probe.style.position = "absolute"; probe.style.visibility = "hidden";
    document.body.appendChild(probe);
    var px = parseFloat(getComputedStyle(probe).fontSize) || 17;
    document.body.removeChild(probe);
    document.documentElement.style.fontSize = Math.max(17, Math.min(24, px)) + "px";
  })();

  // Entdecken: geprüfte Orte mit grosser Veränderung (entdecken.js)
  var PLACES = window.ZR_PLACES || [];

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    q: $("q"), form: $("searchForm"), hits: $("hits"),
    mReise: $("mReise"), mVergl: $("mVergl"), kK: $("kK"), kL: $("kL"),
    zoom: $("zoom"), zIn: $("zIn"), zOut: $("zOut"),
    reiseBox: $("reiseBox"), verglBox: $("verglBox"),
    tI: $("tI"), tA: $("tA"), tB: $("tB"), tIval: $("tIval"), tAval: $("tAval"), tBval: $("tBval"),
    first: $("first"), last: $("last"), badgeL: $("badgeL"), badgeR: $("badgeR"),
    split: $("split"), knob: $("splitKnob"), mapB: $("mapB"), status: $("status"),
    about: $("about"), aboutBtn: $("aboutBtn"), hideBtn: $("hideBtn"), showBtn: $("showBtn"),
    startBox: $("startBox"), noData: $("noData"), here: $("here"), actions: $("actions"), kindSeg: $("kindSeg"),
    playBtn: $("playBtn"), playTxt: $("playTxt"), shareBtn: $("shareBtn"), cleanBar: $("cleanBar"),
    cPrev: $("cPrev"), cPlay: $("cPlay"), cNext: $("cNext"), geoBtn: $("geoBtn"), aboutBody: $("aboutBody"), story: $("story"), discover: $("discover"), discoverList: $("discoverList")
  };

  var state = {
    mode: "reise",          // "reise" oder "vergl"
    kind: "k",              // "k" Karten, "l" Luftbilder
    lists: { k: [], l: [] },
    i: 0, a: 0, b: 0,
    split: 50,
    place: null,            // [lon, lat] des geladenen Orts
    here: "",               // Name des gewählten Orts, für «Sie sind hier»
    loading: false
  };

  /* ---------- Karte ---------- */

  function tileUrl(e) {
    return WMTS.replace("{layer}", e.layer).replace("{time}", e.time).replace("{ext}", e.ext);
  }
  // Für die Karte: Luftbilder laufen über «zrt://», damit fehlende Kacheln ersetzt werden können (siehe unten)
  function mapTileUrl(e) {
    var u = tileUrl(e);
    return e.layer === "ch.swisstopo.swissimage-product" ? u.replace("https://", "zrt://") : u;
  }

  // swisstopo liefert bei manchen Schwarzweiss-Jahrgängen in einzelnen Zoomstufen einen Fehler (HTTP 501) statt eines Bildes.
  // Dann nehmen wir die gröbere Kachel darüber (bis drei Stufen) und vergrössern den passenden Viertel. So bleibt kein Loch.
  // Fair Use von swisstopo: höchstens 1200 Kachel-Anfragen pro Minute. Alle Wege zählen hier zusammen: Karte, Ersatzbilder
  // und Vorladen. Was der Browser schon hat, zählt nicht. Ab SPARE Anfragen ruht alles, was man noch nicht sieht.
  var asked = [], had = {}, gone = {}, SPARE = 450, TIGHT = 750;
  function counted(u) { if (had[u]) return; had[u] = true; asked.push(Date.now()); }
  function lately() { var t = Date.now() - 60000; while (asked.length && asked[0] < t) asked.shift(); return asked.length; }
  function countMap(url) { if (url.indexOf("https://wmts.geo.admin.ch/") === 0) counted(url); }
  function fetchTile(url, signal) {
    if (gone[url]) { var g = new Error("tile 501"); g.status = 501; return Promise.reject(g); }
    counted(url);
    return fetch(url, { signal: signal }).then(function (r) {
      if (r.status === 501) gone[url] = true;
      if (r.ok) return r.arrayBuffer();
      var err = new Error("HTTP " + r.status); err.status = r.status; throw err;
    });
  }
  function parentTile(url, signal, depth, quiet) {
    var m = /\/(\d+)\/(\d+)\/(\d+)\.(jpeg|png)$/.exec(url);
    if (!m || depth > 3 || Number(m[1]) < 9) return Promise.reject(new Error("kein Ersatz"));
    var z = Number(m[1]), x = Number(m[2]), y = Number(m[3]);
    var up = url.replace(/\/\d+\/\d+\/\d+\.(jpeg|png)$/, "/" + (z - 1) + "/" + (x >> 1) + "/" + (y >> 1) + "." + m[4]);
    return fetchTile(up, signal).then(function (buf) { if (depth >= 2 && !quiet) markCoarse(url); return buf; }).catch(function (e) {
      if (e.status !== 501) throw e;
      return parentTile(up, signal, depth + 1, quiet).then(function (buf) { return buf; });
    }).then(function (buf) {
      return createImageBitmap(new Blob([buf])).then(function (bmp) {
        var c = document.createElement("canvas"); c.width = 256; c.height = 256;
        var g = c.getContext("2d"); g.imageSmoothingQuality = "high";
        var h = bmp.width / 2;
        g.drawImage(bmp, (x & 1) * h, (y & 1) * h, h, h, 0, 0, 256, 256);
        return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.9); });
      }).then(function (blob) { return blob.arrayBuffer(); });
    });
  }
  // Ist das Luftbild eines Jahres hier nur zwei oder mehr Stufen gröber vorhanden, sagen wir das einmal (sonst wirkt es wie ein Fehler)
  var coarse = {}, coarseTold = {}, coarseTimer = null;
  function markCoarse(url) {
    var m = /\/default\/([^/]+)\/3857\//.exec(url);
    if (!m) return;
    coarse[m[1]] = true;
    clearTimeout(coarseTimer); coarseTimer = setTimeout(checkCoarse, 1500);
  }
  var emptyBuf = null;
  function emptyTile() {
    if (emptyBuf) return Promise.resolve(emptyBuf.slice(0));
    var c = document.createElement("canvas"); c.width = 1; c.height = 1;
    return new Promise(function (ok) { c.toBlob(ok, "image/png"); }).then(function (b) { return b.arrayBuffer(); }).then(function (a) { emptyBuf = a; return a.slice(0); });
  }
  var placeholders = {};
  function shownEntries() {
    if (!state.lists[state.kind].length) return [];
    return state.mode === "vergl" ? [cur("a"), cur("b")] : [cur()];
  }
  function shownTimes() { var o = {}; shownEntries().forEach(function (e) { if (e) o[e.time] = true; }); return o; }
  function refreshPlaceholders() {
    clearTimeout(filledTimer); filledTimer = setTimeout(checkFilled, 1200);
    shownEntries().forEach(function (e) {
      if (!e || !placeholders[e.time]) return;
      var list = placeholders[e.time]; delete placeholders[e.time];
      [[mapA, poolA], [mapB, poolB]].forEach(function (mp) {
        var id = mp[0] && mp[1][keyOf(e)];
        if (id && mp[0].getSource(id)) { try { mp[0].refreshTiles(id, list); } catch (err) {} }
      });
    });
  }
  function checkCoarse() {
    if (!state.lists[state.kind].length) return;
    var shown = state.mode === "vergl" ? [cur("a"), cur("b")] : [cur()];
    shown.forEach(function (e) {
      if (!e || e.layer !== "ch.swisstopo.swissimage-product" || !coarse[e.time] || coarseTold[e.time]) return;
      coarseTold[e.time] = true; if (filledText(e)) return; // der Hinweis auf das gefüllte Jahr ist wichtiger
      sayFor(T.coarse.replace("{y}", disp(e)), 6000);
    });
  }
  // Viel besser als vergrössern: swisstopo hat dieselben Luftbilder im Schweizer Raster (LV95) fast lückenlos.
  // Fehlt eine Web-Mercator-Kachel, setzen wir sie aus den LV95-Kacheln zusammen (umgerechnet, auf etwa 1 m genau).
  var LV_RES = [4000,3750,3500,3250,3000,2750,2500,2250,2000,1750,1500,1250,1000,750,650,500,250,100,50,20,10,5,2.5,2,1.5,1,0.5,0.25,0.1];
  function toLV95(lat, lon) { // Näherungsformeln von swisstopo
    var p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
    return [2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l,
            1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p];
  }
  // Eine LV95-Kachel liegt unter bis zu vier Web-Mercator-Kacheln: jede nur einmal holen
  var lvCache = new Map();
  function lvBitmap(u, signal) {
    var hit = lvCache.get(u);
    if (hit) { lvCache.delete(u); lvCache.set(u, hit); return hit; }
    var pr = fetchTile(u).then(function (b) { return createImageBitmap(new Blob([b])); });
    pr.catch(function () { lvCache.delete(u); });
    lvCache.set(u, pr);
    if (lvCache.size > 400) { var old = lvCache.keys().next().value; var op = lvCache.get(old); lvCache.delete(old); op.then(function (bm) { if (bm.close) bm.close(); }, function () {}); }
    if (!signal) return pr;
    return new Promise(function (ok, no) { // Abbruch betrifft nur diese Anfrage, die geteilte Kachel lädt weiter
      if (signal.aborted) return no(new DOMException("aborted", "AbortError"));
      signal.addEventListener("abort", function () { no(new DOMException("aborted", "AbortError")); });
      pr.then(ok, no);
    });
  }
  function lvTile(url, signal) {
    var m = /\/default\/([^/]+)\/3857\/(\d+)\/(\d+)\/(\d+)\.jpeg$/.exec(url);
    if (!m || Number(m[2]) < 12) return Promise.reject(new Error("kein LV95"));
    var time = m[1], z = Number(m[2]), x = Number(m[3]), y = Number(m[4]), n = Math.pow(2, z);
    function ll(px, py) { var lon = (x + px / 256) / n * 360 - 180, t = Math.PI * (1 - 2 * (y + py / 256) / n); return toLV95(Math.atan(Math.sinh(t)) * 180 / Math.PI, lon); }
    var c0 = ll(0, 0), c1 = ll(256, 0), c2 = ll(0, 256), c3 = ll(256, 256);
    var mpp = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) / 256; // Meter pro Bildpunkt der gewünschten Kachel
    var levels = [];
    for (var L = LV_RES.length - 2; L >= 20; L--) if (LV_RES[L] >= mpp * 0.6) levels.push(L); // fein zuerst, aber nicht feiner als nötig
    levels = levels.filter(function (L, i) { return i < 4; }); // höchstens vier Stufen probieren
    function tryLevel(i) {
      if (i >= levels.length) return Promise.reject(new Error("kein LV95"));
      var L = levels[i], r = LV_RES[L];
      var g = [c0, c1, c2, c3].map(function (c) { return [(c[0] - 2420000) / r, (1350000 - c[1]) / r]; });
      var tx0 = Math.floor(Math.min(g[0][0], g[2][0]) / 256), tx1 = Math.floor(Math.max(g[1][0], g[3][0]) / 256);
      var ty0 = Math.floor(Math.min(g[0][1], g[1][1]) / 256), ty1 = Math.floor(Math.max(g[2][1], g[3][1]) / 256);
      if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 16) return tryLevel(i + 1);
      function lvUrl(LL, tx, ty) { return "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage-product/default/" + time + "/2056/" + LL + "/" + tx + "/" + ty + ".jpeg"; }
      // Fehlt eine einzelne LV95-Kachel, füllen wir nur dieses Stück aus der nächst gröberen Stufe (bis drei Stufen).
      // So bleibt der Rest in voller Schärfe, statt dass die ganze Kachel gröber wird.
      function fill(tx, ty, k) {
        var Lc = L - k; if (k > 5 || Lc < 20) return Promise.reject(new Error("kein LV95"));
        var r2 = LV_RES[Lc], f = r / r2, gx0 = tx * 256 * f, gy0 = ty * 256 * f, sz = 256 * f;
        var cx0 = Math.floor(gx0 / 256), cx1 = Math.floor((gx0 + sz - 1e-6) / 256), cy0 = Math.floor(gy0 / 256), cy1 = Math.floor((gy0 + sz - 1e-6) / 256);
        var parts = [];
        for (var cy = cy0; cy <= cy1; cy++) for (var cx = cx0; cx <= cx1; cx++) (function (cx, cy) {
          parts.push(lvBitmap(lvUrl(Lc, cx, cy), signal).then(function (bmp) { return [cx, cy, bmp]; }));
        })(cx, cy);
        return Promise.all(parts).then(function (ps) {
          return { tx: tx, ty: ty, draw: function (mc, dx, dy) {
            mc.save(); mc.beginPath(); mc.rect(dx, dy, 256, 256); mc.clip();
            ps.forEach(function (t) { mc.drawImage(t[2], dx + (t[0] * 256 - gx0) / f, dy + (t[1] * 256 - gy0) / f, 256 / f, 256 / f); });
            mc.restore();
          } };
        }, function (e) { if (signal && signal.aborted) throw e; return fill(tx, ty, k + 1); });
      }
      var jobs = [], have = 0;
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) (function (tx, ty) {
        jobs.push(lvBitmap(lvUrl(L, tx, ty), signal).then(function (bmp) { have++; return [tx, ty, bmp]; }, function (e) {
          if (signal && signal.aborted) throw e;
          return fill(tx, ty, 1).then(function (fl) { return [tx, ty, null, fl]; });
        }));
      })(tx, ty);
      return Promise.all(jobs).then(function (imgs) {
        if (!have) return tryLevel(i + 1); // ganz leer: gleich die gröbere Stufe
        var bx = tx0 * 256, by = ty0 * 256;
        // Affine Abbildung: LV95-Bildpunkt (relativ zu bx/by) -> Bildpunkt der Kachel
        var ox = g[0][0] - bx, oy = g[0][1] - by;
        var ux = (g[1][0] - g[0][0]) / 256, uy = (g[1][1] - g[0][1]) / 256, vx = (g[2][0] - g[0][0]) / 256, vy = (g[2][1] - g[0][1]) / 256;
        var det = ux * vy - vx * uy, p = vy / det, q = -vx / det, rr = -uy / det, s2 = ux / det;
        // Erst alle LV95-Kacheln gerade nebeneinander legen (keine Nähte), dann einmal gedreht und skaliert zeichnen
        var mo = document.createElement("canvas"); mo.width = (tx1 - tx0 + 1) * 256; mo.height = (ty1 - ty0 + 1) * 256;
        var mc = mo.getContext("2d");
        imgs.forEach(function (t) {
          var dx = (t[0] - tx0) * 256, dy = (t[1] - ty0) * 256;
          if (t[2]) mc.drawImage(t[2], dx, dy); else t[3].draw(mc, dx, dy);
        });
        var cv = document.createElement("canvas"); cv.width = 256; cv.height = 256;
        var gc = cv.getContext("2d"); gc.imageSmoothingQuality = "high";
        gc.setTransform(p, rr, q, s2, -(p * ox + q * oy), -(rr * ox + s2 * oy));
        gc.drawImage(mo, 0, 0);
        if (r > mpp * 2.2) markCoarse(url);
        return new Promise(function (ok) { cv.toBlob(ok, "image/jpeg", 0.9); }).then(function (blob) { return blob.arrayBuffer(); });
      }, function (e) {
        if (signal && signal.aborted) throw e;
        return tryLevel(i + 1);
      });
    }
    return tryLevel(0);
  }
  /* Schwarze Lücken: Zwischen zwei Flugstreifen fehlt in manchen Jahren ein Stück, swisstopo liefert dort reines Schwarz.
     Wir füllen es mit dem zeitlich nächsten Luftbild (höchstens HOLE_YEARS Jahre daneben), in Helligkeit und Kontrast angepasst,
     und sagen es dazu. Gibt es keines, bleibt die Stelle hell statt schwarz. */
  // Fehlt ein ganzes Kartenblatt, liefert swisstopo dort reines Weiss: das füllen wir gleich. Ausserhalb der Schweiz bleibt es weiss.
  var HOLE_YEARS = 12, FAR_YEARS = 25, S = 256, FULL = "2021"; // FULL: ein vollständiger Jahrgang, zeigt, wo es überhaupt Bilder gibt
  var filled = {};      // Jahr (time) -> { "z/x/y": { b: [w,s,e,n], src: { 1971: true }, open: true } }
  var filledTold = {}, filledTimer = null, toneCache = new Map();
  function pixels(buf) {
    return createImageBitmap(new Blob([buf])).then(function (bmp) {
      var c = document.createElement("canvas"); c.width = c.height = S;
      var g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bmp, 0, 0, S, S);
      if (bmp.close) bmp.close();
      return { c: c, g: g, img: g.getImageData(0, 0, S, S) };
    });
  }
  // Mittel über ein Quadrat (Radius r). Ausserhalb der Kachel gilt der Randwert.
  function box(src, r) {
    var tmp = new Float32Array(S * S), out = new Float32Array(S * S), w = 2 * r + 1, x, y, k, s;
    for (y = 0; y < S; y++) { s = 0; for (k = -r; k <= r; k++) s += src[y * S + Math.max(0, Math.min(S - 1, k))];
      for (x = 0; x < S; x++) { tmp[y * S + x] = s / w; s += src[y * S + Math.min(S - 1, x + r + 1)] - src[y * S + Math.max(0, x - r)]; } }
    for (x = 0; x < S; x++) { s = 0; for (k = -r; k <= r; k++) s += tmp[Math.max(0, Math.min(S - 1, k)) * S + x];
      for (y = 0; y < S; y++) { out[y * S + x] = s / w; s += tmp[Math.min(S - 1, y + r + 1) * S + x] - tmp[Math.max(0, y - r) * S + x]; } }
    return out;
  }
  // Lücke = zusammenhängend fast reines Schwarz. Dunkler Wald und Schatten haben immer etwas Zeichnung und fallen durch.
  // Kleine Ecken zählen nur am Kachelrand: dort ist es der Zipfel einer grösseren Lücke nebenan.
  function whiteMask(img) { // grosse, völlig weisse Flächen. Schnee hat fast immer etwas Zeichnung
    var d = img.data, m = new Float32Array(S * S), n = 0, i;
    for (i = 0; i < m.length; i++) if (d[i * 4] > 251 && d[i * 4 + 1] > 251 && d[i * 4 + 2] > 251) { m[i] = 1; n++; }
    if (n < 60) return null;
    var big = box(m, 3), k = 0;
    for (i = 0; i < m.length; i++) if (big[i] > 0.985) { m[i] = 1; k++; } else m[i] = 0;
    if (k < 25) return null;
    var wide = box(m, 9);
    for (i = 0; i < m.length; i++) wide[i] = wide[i] > 0.0001 ? 1 : 0;
    return box(wide, 2);
  }
  function holeMask(img) {
    var d = img.data, m = new Float32Array(S * S), n = 0, i;
    for (i = 0; i < m.length; i++) if (d[i * 4] < 9 && d[i * 4 + 1] < 9 && d[i * 4 + 2] < 9) { m[i] = 1; n++; }
    if (n < 8) return null;
    var big = box(m, 3), small = box(m, 1), k = 0, edge = 0;
    for (i = 0; i < m.length; i++) {
      var x = i % S, y = (i - x) / S, e = x < 2 || y < 2 || x > S - 3 || y > S - 3;
      if (big[i] > 0.995) { m[i] = 1; k++; } else if (small[i] > 0.995 && e) { m[i] = 1; edge++; } else m[i] = 0;
    }
    if (k < 40 && edge < 4) return null;
    var wide = box(m, 7);                                      // Rand mitnehmen: dort ist das JPEG verwaschen
    for (i = 0; i < m.length; i++) wide[i] = wide[i] > 0.0001 ? 1 : 0;
    return box(wide, 2);                                       // weicher Übergang, 0 bis 1
  }
  function yearTile(url, sig) { // eine Kachel irgendwie beschaffen: direkt, aus LV95 oder gröber
    return fetchTile(url, sig).catch(function (e) {
      if (e.status !== 501) throw e;
      return lvTile(url, sig).catch(function (e2) { if (sig && sig.aborted) throw e2; return parentTile(url, sig, 1, true); });
    });
  }
  function swapTime(url, time) { return url.replace(/\/default\/[^/]+\//, "/default/" + time + "/"); }
  function luma(d, i) { return d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; }
  // Helligkeit und Kontrast der beiden Jahre vergleichen, auf einer gröberen Kachel, damit Nachbarkacheln gleich angepasst werden
  function tone(url, time) {
    var m = /\/(\d+)\/(\d+)\/(\d+)\.jpeg$/.exec(url), up = Math.min(3, Math.max(0, Number(m[1]) - 12));
    var ref = url.replace(m[0], "/" + (Number(m[1]) - up) + "/" + (Number(m[2]) >> up) + "/" + (Number(m[3]) >> up) + ".jpeg"), key = time + ref;
    if (toneCache.has(key)) return toneCache.get(key);
    var pr = Promise.all([yearTile(ref).then(pixels), yearTile(swapTime(ref, time)).then(pixels)]).then(function (r) {
      var a = r[0].img.data, b = r[1].img.data, n = 0, sa = 0, sb = 0, qa = 0, qb = 0;
      for (var i = 0; i < a.length; i += 4) { var u = luma(a, i), v = luma(b, i); if (u < 8 || v < 8 || u > 250 || v > 250) continue; n++; sa += u; sb += v; qa += u * u; qb += v * v; }
      if (n < 6000) return [1, 0];
      var ma = sa / n, mb = sb / n, da = Math.sqrt(qa / n - ma * ma), db = Math.sqrt(qb / n - mb * mb);
      var gain = Math.max(0.6, Math.min(1.6, da / Math.max(1, db)));
      return [gain, ma - mb * gain];
    }).catch(function () { return [1, 0]; });
    toneCache.set(key, pr);
    if (toneCache.size > 200) toneCache.delete(toneCache.keys().next().value);
    return pr;
  }
  function fillHoles(url, buf, sig) {
    var m = /\/default\/(\d{4})\/3857\/(\d+)\/(\d+)\/(\d+)\.jpeg$/.exec(url);
    if (!m || Number(m[2]) < 8) return Promise.resolve(buf);
    return pixels(buf).then(function (host) {
      var black = holeMask(host.img), white = whiteMask(host.img);
      if (!white) return black ? fillWith(black) : buf;
      if (!shownTimes()[m[1]]) { // vorgeladenes Jahr: erst füllen, wenn es gezeigt wird
        (placeholders[m[1]] = placeholders[m[1]] || []).push({ z: Number(m[2]), x: Number(m[3]), y: Number(m[4]) });
        return black ? fillWith(black) : buf;
      }
      return yearTile(swapTime(url, FULL), sig).then(pixels).then(function (f) {
        var abroad = whiteMask(f.img), n = 0;
        for (var i = 0; i < white.length; i++) { if (abroad && abroad[i] > 0) white[i] = 0; if (black && black[i] > white[i]) white[i] = black[i]; if (white[i] > 0.02) n++; }
        if (n <= 60) return buf;
        var all = new Float32Array(white); if (black) for (i = 0; i < white.length; i++) if (black[i] > 0 && black[i] >= white[i]) white[i] = 0; // merkt sich, was weiss war
        return fillWith(all);
      });
      function fillWith(mask) {
      var me = null, year = Number(m[1]), H = host.img.data;
      state.lists.l.forEach(function (e) { if (e.time === m[1] && e.layer === "ch.swisstopo.swissimage-product") me = e; });
      var bw = !me || me.subKey === "air_bw";
      var cands = state.lists.l.filter(function (e) { return e.layer === "ch.swisstopo.swissimage-product" && e.time !== m[1] && Math.abs(e.num - year) <= FAR_YEARS && (bw || e.subKey !== "air_bw"); })
        .sort(function (p, q) { return Math.abs(p.num - year) - Math.abs(q.num - year); });
      var near = cands.filter(function (e) { return Math.abs(e.num - year) <= HOLE_YEARS; });
      // zuerst die nächsten Jahre, dann spätere: je später, desto mehr Kartenblätter sind geflogen
      cands = near.slice(0, 4).concat(cands.filter(function (e) { return near.indexOf(e) < 0 || near.indexOf(e) >= 4; }).filter(function (e) { return e.num > year; }).slice(-2).reverse());
      var left = new Float32Array(mask), src = {}, i; // left: was noch fehlt
      for (i = 0; i < left.length; i++) if (left[i] > 0) { H[i * 4] *= 1 - left[i]; H[i * 4 + 1] *= 1 - left[i]; H[i * 4 + 2] *= 1 - left[i]; }
      function step(k) {
        var rest = 0; for (var q = 0; q < left.length; q++) if (left[q] > 0.02) rest++;
        if (!rest || k >= cands.length) return Promise.resolve(rest);
        var e = cands[k];
        return Promise.all([yearTile(swapTime(url, e.time), sig).then(pixels), tone(url, e.time)]).then(function (r) {
          var D = r[0].img.data, own = holeMask(r[0].img), ownW = whiteMask(r[0].img), t = r[1], used = 0;
          for (var i = 0; i < left.length; i++) {
            if (left[i] <= 0) continue;
            var w = left[i] * (own ? 1 - own[i] : 1) * (ownW ? 1 - ownW[i] : 1); if (w <= 0) continue;
            var j = i * 4, L = luma(D, j);
            for (var c = 0; c < 3; c++) H[j + c] += w * Math.max(0, Math.min(255, (bw ? L : D[j + c]) * t[0] + t[1]));
            left[i] -= w; used += w;
          }
          if (used > 20) src[e.label] = true;
        }).catch(function (err) { if (sig && sig.aborted) throw err; }).then(function () { return step(k + 1); });
      }
      return step(0).then(function (rest) {
        // nichts gefunden: heller, neutraler Ton statt Schwarz
        if (rest) for (var i = 0; i < left.length; i++) if (left[i] > 0) { var wh = white && white[i] > 0; H[i * 4] += left[i] * (wh ? 255 : 226); H[i * 4 + 1] += left[i] * (wh ? 255 : 230); H[i * 4 + 2] += left[i] * (wh ? 255 : 234); }
        host.g.putImageData(host.img, 0, 0);
        var z = Number(m[2]), x = Number(m[3]), y = Number(m[4]), n = Math.pow(2, z);
        function lat(v) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) * 180 / Math.PI; }
        (filled[m[1]] = filled[m[1]] || {})[z + "/" + x + "/" + y] = { b: [x / n * 360 - 180, lat(y + 1), (x + 1) / n * 360 - 180, lat(y)], src: src, open: rest > 200 };
        clearTimeout(filledTimer); filledTimer = setTimeout(checkFilled, 900);
        return new Promise(function (ok) { host.c.toBlob(ok, "image/jpeg", 0.93); }).then(function (bl) { return bl.arrayBuffer(); });
      });
      }
    }).catch(function (err) { if (sig && sig.aborted) throw err; return buf; }); // im Zweifel das Original
  }
  // Welche Jahre stecken im sichtbaren Ausschnitt? { years: ["1971"], open: false } oder null
  function filledIn(e, box) { // box: [w, s, e, n], sonst die sichtbare Karte
    var t = e && e.layer === "ch.swisstopo.swissimage-product" && filled[e.time];
    if (!t || !mapA) return null;
    var v = mapA.getBounds(), b = box || [v.getWest(), v.getSouth(), v.getEast(), v.getNorth()], ys = {}, open = false, any = false;
    Object.keys(t).forEach(function (k) {
      var f = t[k]; if (f.b[0] > b[2] || f.b[2] < b[0] || f.b[1] > b[3] || f.b[3] < b[1]) return;
      any = true; open = open || f.open; Object.keys(f.src).forEach(function (y) { ys[y] = true; });
    });
    return any ? { years: Object.keys(ys).sort(), open: open } : null;
  }
  function filledText(e, box) {
    var f = filledIn(e, box); if (!f) return "";
    return (f.years.length ? T.gapFilled.replace("{s}", f.years.join(", ")) : T.gapOpen).replace("{y}", disp(e));
  }
  function checkFilled() {
    if (state.kind !== "l") return;
    shownEntries().forEach(function (e) {
      if (!e || filledTold[e.time]) return;
      var t = filledText(e); if (!t) return;
      filledTold[e.time] = true; sayFor(t, 7000);
    });
  }
  if (maplibregl.addProtocol) {
    maplibregl.addProtocol("zrt", function (params, abort) {
      var url = params.url.replace("zrt://", "https://"), sig = abort && abort.signal;
      return fetchTile(url, sig).catch(function (e) {
        if (e.status !== 501) throw e;
        // Vorgeladene Nachbarjahre: vorerst grob (spart Anfragen), sobald das Jahr gezeigt wird, laden wir scharf nach
        var tm = /\/default\/([^/]+)\/3857\/(\d+)\/(\d+)\/(\d+)\./.exec(url);
        if (tm && !shownTimes()[tm[1]]) {
          (placeholders[tm[1]] = placeholders[tm[1]] || []).push({ z: Number(tm[2]), x: Number(tm[3]), y: Number(tm[4]) });
          return parentTile(url, sig, 1, true).catch(function (e4) { if (sig && sig.aborted) throw e4; return emptyTile(); });
        }
        return (lately() > (document.body.classList.contains("order-shooting") ? 1100 : TIGHT) ? Promise.reject(new Error("spar")) : lvTile(url, sig)).catch(function (e2) {
          if (sig && sig.aborted) throw e2;
          return parentTile(url, sig, 1).catch(function (e3) {
            if (sig && sig.aborted) throw e3;
            return emptyTile(); // nirgends ein Bild: leer lassen statt Fehler
          });
        });
      }).then(function (buf) { return buf.byteLength > 200 ? fillHoles(url, buf, sig) : buf; }).then(function (buf) { return { data: buf }; });
    });
  }

  function baseStyle() {
    return { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#EEF5FC" } }] };
  }

  var mapA, mapB = null;
  var poolA = {}, poolB = {}, seq = 0;
  var FADE = REDUCED ? 0 : 160;
  var HIDDEN = 0.001; // nicht ganz 0: bei 0 lädt MapLibre die Kacheln einer Ebene gar nicht

  try {
    mapA = new maplibregl.Map({
      container: "map", style: baseStyle(), center: CH.center, zoom: CH.zoom,
      minZoom: 6.5, maxZoom: 19, maxBounds: BOUNDS, attributionControl: false,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, transformRequest: countMap,
      fadeDuration: 0, refreshExpiredTiles: false, maxTileCacheZoomLevels: 3
    });
    mapA.touchZoomRotate.disableRotation();
    mapA.keyboard.disableRotation();
  } catch (err) {
    say(T.noMap);
    return;
  }

  // Jedes Jahr bekommt eine eigene Kartenebene. Die Nachbarjahre liegen unsichtbar bereit (ihre Kacheln laden schon),
  // damit der nächste Schritt sofort da ist. Ein neues Jahr wird erst weich eingeblendet, wenn seine Kacheln geladen sind.
  function keyOf(e) { return e.layer + "/" + e.time; }
  var lubisMeta = {}; // id -> { e, cover, res, ready: Promise }
  function ensureLayer(map, pool, e) {
    var k = keyOf(e);
    if (pool[k] && (map.getLayer(pool[k]) || lubisMeta[pool[k]])) return pool[k];
    var id = "y" + (++seq);
    pool[k] = id;
    if (e.src === "lubis") { lubisDraw(map, id, e); return id; }
    map.addSource(id, { type: "raster", tiles: [maplibregl.addProtocol ? mapTileUrl(e) : tileUrl(e)], tileSize: 256, minzoom: 0, maxzoom: e.maxz });
    map.addLayer({ id: id, type: "raster", source: id, layout: { visibility: map._moving ? "none" : "visible" }, paint: {
      "raster-opacity": HIDDEN, "raster-opacity-transition": { duration: FADE, delay: 0 }, "raster-fade-duration": 0 } });
    return id;
  }

  // Einzelfoto (LUBIS): nur den sichtbaren Ausschnitt in passender Auflösung lesen und als Bild auf die Karte legen
  function viewBounds(map) { var b = map.getBounds(); return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]; }
  function lubisDraw(map, id, e) {
    var meta = lubisMeta[id] = { e: e };
    meta.ready = window.ZR_LUBIS.render(e.url, viewBounds(map), map.getCanvas().width).then(function (r) {
      if (!r || !map.getStyle() || lubisMeta[id] !== meta) return false;
      meta.cover = r.cover; meta.res = r.res;
      map.addSource(id, { type: "canvas", canvas: r.canvas, coordinates: r.coordinates, animate: false });
      map.addLayer({ id: id, type: "raster", source: id, paint: {
        "raster-opacity": HIDDEN, "raster-opacity-transition": { duration: FADE, delay: 0 }, "raster-fade-duration": 0 } });
      return true;
    }).catch(function () { return false; });
    return meta.ready;
  }
  // Nach dem Verschieben: reicht der gezeichnete Ausschnitt nicht mehr, neu zeichnen und austauschen
  function lubisRefresh(map, pool) {
    var id = pool._shown, meta = lubisMeta[id];
    if (!meta || !meta.cover) return;
    var b = viewBounds(map), L = window.ZR_LUBIS;
    var c = [L.toLV95(b[0], b[1]), L.toLV95(b[2], b[3])];
    var need = (c[1][0] - c[0][0]) / Math.min(2600, map.getCanvas().width * 1.5);
    var inside = c[0][0] >= meta.cover[0] && c[0][1] >= meta.cover[1] && c[1][0] <= meta.cover[2] && c[1][1] <= meta.cover[3];
    if (inside && meta.res <= need * 1.6) return;
    var k = keyOf(meta.e), nid = "y" + (++seq);
    lubisDraw(map, nid, meta.e).then(function (ok) {
      if (!ok) return;
      if (pool._shown !== id) { drop(map, nid); delete lubisMeta[nid]; return; }
      map.setPaintProperty(nid, "raster-opacity", 1); document.dispatchEvent(new Event("zr-overlay-top"));
      pool[k] = nid; pool._shown = nid; if (pool._want === id) pool._want = nid;
      setTimeout(function () { drop(map, id); }, FADE + 60);
    });
  }
  // Beim schnellen Schieben durch die Jahre höchstens alle 250 ms ein neues Jahr laden. Sonst laden 20 Jahre gleichzeitig,
  // die Leitung ist verstopft und es bleiben helle Flächen stehen. Schon geladene Jahre erscheinen sofort.
  function showOn(map, pool, entry, keep) {
    // nicht isStyleLoaded(): das meldet «nicht bereit», solange irgendein Bild lädt (zum Beispiel im Flug)
    if (!map || !entry || !map._zrReady) return false;
    clearTimeout(pool._timer);
    // Während des Flugs zu einer Adresse bleibt das alte Bild stehen. Die Bilder am Ziel laden schon (aheadOf),
    // aber nichts von dem, was man unterwegs nur kurz sieht.
    if (map._fly) { pool._landing = function () { showNow(map, pool, entry, keep); }; if (map === mapA) aheadOf(entry, map._fly); return true; }
    var have = pool[keyOf(entry)], wait = 250 - (Date.now() - (pool._at || 0));
    if (wait > 0 && pool._shown && !(have && map.getSource(have) && map.isSourceLoaded(have))) {
      pool._timer = setTimeout(function () { showNow(map, pool, entry, keep); }, wait);
      return true;
    }
    return showNow(map, pool, entry, keep);
  }
  // Unter dem scharfen Bild liegen zwei gröbere Fassungen desselben Jahres: «_base» zwei Stufen gröber (eine Kachel
  // deckt 16 feine) und zuunterst «_far» vier Stufen gröber (eine Kachel ist grösser als ein Bildschirm).
  // So ist beim Verschieben sofort etwas da und wird dann scharf.
  function underlay(map, pool, entry) {
    if (entry.src === "lubis" || document.body.classList.contains("order-shooting")) { dropUnderlay(map, pool); return; } // Aufnahme für den Druck: nur das scharfe Bild
    var top = Math.min(entry.maxz, Math.round(map.getZoom() + 1)), z = Math.max(8, top - 2);
    rough(map, pool, "_base", entry, z);
    if (top - 4 >= 8) rough(map, pool, "_far", entry, top - 4); else dropOne(map, pool, "_far");
  }
  function rough(map, pool, slot, entry, z) {
    var k = keyOf(entry) + "/" + z, now = pool[slot];
    if (now && now.k === k && map.getLayer(now.id)) return;
    var id = "u" + (++seq), skip = slot === "_base" && pool._far ? pool._far.id : "", layers = map.getStyle().layers.slice(1).filter(function (l) { return l.id !== skip; });
    map.addSource(id, { type: "raster", tiles: [mapTileUrl(entry)], tileSize: 256, minzoom: 0, maxzoom: z });
    // grobe Karten wirken hart, darum blasser (aufgehellt statt durchsichtig, sonst mischen sich die zwei Schichten)
    map.addLayer({ id: id, type: "raster", source: id, paint: { "raster-fade-duration": 0, "raster-brightness-min": entry.ext === "png" ? 0.5 : 0 } }, layers[0] && layers[0].id);
    dropOne(map, pool, slot);
    pool[slot] = { id: id, k: k };
  }
  function dropOne(map, pool, slot) {
    var o = pool[slot]; if (!o) return;
    if (map.getLayer(o.id)) map.removeLayer(o.id); if (map.getSource(o.id)) map.removeSource(o.id); pool[slot] = null;
  }
  function dropUnderlay(map, pool) { dropOne(map, pool, "_base"); dropOne(map, pool, "_far"); }
  // Lädt das gewünschte Bild noch?
  function busy(map, pool) {
    var id = pool._want;
    if (!id || map._moving) return true;
    if (lubisMeta[id]) return pool._shown !== id;
    return !!map.getSource(id) && !map.isSourceLoaded(id);
  }
  // Bilder am Ziel holen: zuerst die groben, dann die scharfen von der Mitte nach aussen. Der Browser behält sie.
  function aheadOf(e, to) {
    if (e.src === "lubis") return;
    var c = mapA.getContainer(), base = tileUrl(e), z1 = Math.max(0, Math.min(e.maxz, Math.round(to.z + 1)));
    var steps = [Math.max(8, z1 - 2), z1]; if (z1 - 4 >= 8) steps.unshift(z1 - 4);
    steps.reduce(function (before, z) { return before.then(function () { // jede Stufe wartet höchstens 600 ms auf die gröbere
      if (mapA._fly !== to && z === z1) return; // schon gelandet: die Karte lädt selbst
      var jobs = [], n = Math.pow(2, z), s = 512 * Math.pow(2, to.z) / n, lat = to.ll[1] * Math.PI / 180; // s: Grösse einer Kachel auf dem Bildschirm
      var fx = (to.ll[0] + 180) / 360 * n, fy = (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * n + (to.dy || 0) / s;
      var w = c.clientWidth / 2 / s, h = c.clientHeight / 2 / s, all = [];
      for (var x = Math.floor(fx - w); x <= Math.floor(fx + w); x++)
        for (var y = Math.floor(fy - h); y <= Math.floor(fy + h); y++) all.push([x, y]);
      all.sort(function (a, b) { return Math.hypot(a[0] + 0.5 - fx, a[1] + 0.5 - fy) - Math.hypot(b[0] + 0.5 - fx, b[1] + 0.5 - fy); });
      all.slice(0, 60).forEach(function (t) {
        var u = base.replace("{z}", z).replace("{x}", t[0]).replace("{y}", t[1]);
        if (!warmed[u]) { warmed[u] = true; counted(u); jobs.push(fetch(u, { mode: "cors", credentials: "same-origin" }).then(function (r) { return r.blob(); }).catch(function () {})); }
      });
      return Promise.race([Promise.all(jobs), new Promise(function (ok) { setTimeout(ok, 600); })]);
    }); }, Promise.resolve());
  }
  function landed() {
    [[mapA, poolA], [mapB, poolB]].forEach(function (mp) {
      if (!mp[0]) return;
      mp[0]._fly = null;
      var go = mp[1]._landing; mp[1]._landing = null;
      if (go) go();
    });
  }
  // Alte Karten sind schwer (rund 175 kB pro Kachel). Ist noch gar nichts zu sehen, laden darum die Schichten nacheinander:
  // ganz grob, grob, scharf. Gleichzeitig würden sie sich die Leitung teilen und alles käme erst am Schluss.
  function whenReady(map, o, ms, then) {
    var t0 = Date.now();
    (function look() {
      if (!o || !map.getSource(o.id) || map.isSourceLoaded(o.id) || Date.now() - t0 > ms) then(); else setTimeout(look, 30);
    })();
  }
  function showNow(map, pool, entry, keep) {
    pool._hold = null;
    if (entry.ext === "png" && entry !== HEUTE_KARTE && !pool._shown && !pool._want) {
      pool._hold = entry;
      var top = Math.min(entry.maxz, Math.round(map.getZoom() + 1)), go = function (fn) { return function () { if (pool._hold === entry && map.getStyle()) fn(); }; };
      if (top - 4 >= 8) rough(map, pool, "_far", entry, top - 4);
      whenReady(map, pool._far, 1000, go(function () {
        underlay(map, pool, entry);
        whenReady(map, pool._base, 1000, go(function () { pool._hold = null; showReal(map, pool, entry, keep); }));
      }));
      return true;
    }
    return showReal(map, pool, entry, keep);
  }
  function showReal(map, pool, entry, keep) {
    if (!pool._base && (entry !== HEUTE_KARTE || pool._shown)) underlay(map, pool, entry); // zuerst anfragen: wenige Bilder, schnell da
    var id = ensureLayer(map, pool, entry);
    pool._at = Date.now();
    keep = keep || [];
    pool._want = id; pool._entry = entry;
    // Zwischenjahre, die niemand mehr braucht, sofort weg: das bricht auch ihre Ladevorgänge ab
    var need = {}; need[id] = need[pool._shown] = need[pool._under] = true; keep.forEach(function (e) { need[pool[keyOf(e)]] = true; });
    Object.keys(pool).forEach(function (k) { if (k.charAt(0) !== "_" && !need[pool[k]]) { drop(map, pool[k]); delete pool[k]; } });
    // Nachbarjahre erst vorladen, wenn das gewünschte Bild fertig ist: sonst nehmen sie ihm die Leitung weg
    clearTimeout(pool._keep); clearTimeout(pool._baseT);
    var asked = Date.now();
    // die grobe Fassung des neuen Jahres, sobald der Regler kurz ruht
    if (pool._base) pool._baseT = setTimeout(function () { if (pool._want === id && map.getStyle()) underlay(map, pool, entry); }, 350);
    pool._keep = setTimeout(function ahead() {
      if (pool._want !== id || !map.getStyle()) return;
      if (busy(map, pool) && Date.now() - asked < 10000) { pool._keep = setTimeout(ahead, 200); return; }
      underlay(map, pool, entry);
      if (lately() > SPARE) { pool._keep = setTimeout(ahead, 2000); return; }
      keep.forEach(function (e) { ensureLayer(map, pool, e); });
      document.dispatchEvent(new Event("zr-overlay-top"));
    }, 300);
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "visible"); // das gewünschte Bild lädt immer, auch während einer Bewegung
    var done = false;
    function reveal() {
      if (done || pool._want !== id || !map.getLayer(id)) return;
      done = true;
      map.moveLayer(id); document.dispatchEvent(new Event("zr-overlay-top"));
      if (pool._shown !== id && !pool._under) pool._under = pool._shown;
      pool._shown = id;
      map.setLayoutProperty(id, "visibility", "visible");
      map.setPaintProperty(id, "raster-opacity", 1);
      // Fehlen noch Kacheln, bleibt das vorherige Bild darunter liegen, bis alles da ist (sonst helle Löcher in der Karte)
      var since = Date.now();
      setTimeout(function clean() {
        if (pool._want !== id) return;
        var b = pool._base, ground = b && b.k.indexOf(keyOf(entry) + "/") === 0 && map.getSource(b.id) && map.isSourceLoaded(b.id);
        if (!lubisMeta[id] && map.getSource(id) && !map.isSourceLoaded(id) && !ground && Date.now() - since < 20000) { setTimeout(clean, 250); return; }
        pool._under = null;
        var keepIds = {}; keepIds[id] = true;
        keep.forEach(function (e) { keepIds[pool[keyOf(e)]] = true; });
        Object.keys(pool).forEach(function (k) {
          if (k.charAt(0) === "_") return;
          var o = pool[k];
          if (o === id) return;
          if (!keepIds[o]) { drop(map, o); delete pool[k]; }
          else if (map.getLayer(o)) {
            map.setPaintProperty(o, "raster-opacity", HIDDEN);
            if (map._moving) map.setLayoutProperty(o, "visibility", "none");
          }
        });
      }, FADE + 60);
    }
    if (lubisMeta[id]) {
      if (lubisMeta[id].ready) lubisMeta[id].ready.then(function (ok) { if (ok) reveal(); else if (pool._want === id) sayFor(T.photoFail, 4000); });
      return true;
    }
    if (map.getSource(id) && map.isSourceLoaded(id)) { reveal(); return true; }
    function onData(ev) {
      if (ev.sourceId !== id) return;
      if (!map.getSource(id)) { map.off("sourcedata", onData); return; } // schon wieder entfernt (schnelles Klicken)
      if (map.isSourceLoaded(id)) { map.off("sourcedata", onData); reveal(); }
    }
    map.on("sourcedata", onData);
    setTimeout(function () { map.off("sourcedata", onData); reveal(); }, 900); // was schon da ist, zeigen: darunter liegt noch das alte Bild
    return true;
  }
  function drop(map, id) {
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
    delete lubisMeta[id];
  }
  var lastDir = -1; // man schiebt meist zurück in die Vergangenheit
  function neighbours(n) {
    var list = state.lists[state.kind], out = [];
    [n + lastDir, n - lastDir, n + 2 * lastDir].forEach(function (k) { if (list[k] && list[k].src !== "lubis") out.push(list[k]); });
    return out;
  }
  // Während die Karte sich bewegt, laden nur die sichtbaren Bilder. Die unsichtbaren Nachbarjahre warten,
  // damit sie dem sichtbaren Bild keine Leitung wegnehmen.
  function quietWhileMoving(map, pool) {
    function setAll(vis) {
      map._moving = vis === "none";
      Object.keys(pool).forEach(function (k) {
        if (k.charAt(0) === "_") return;
        var id = pool[k];
        if (id !== pool._want && id !== pool._shown && id !== pool._under && map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
      });
    }
    map.on("movestart", function () { setAll("none"); });
    var restT = 0;
    map.on("movestart", function () { clearTimeout(restT); });
    map.on("moveend", function () {
      map._moving = false;
      lubisRefresh(map, pool);
      clearTimeout(restT);
      var asked = Date.now();
      restT = setTimeout(function rest() { // Nachbarjahre erst wieder laden, wenn die Karte ruht und die Umgebung vorgeht
        if (busy(map, pool) && Date.now() - asked < 10000) { restT = setTimeout(rest, 300); return; }
        if (pool._entry && pool._want === pool[keyOf(pool._entry)]) underlay(map, pool, pool._entry);
        if (lately() > SPARE) { restT = setTimeout(rest, 2000); return; } // zu viele Anfragen: Nachbarjahre warten
        setAll("visible");
      }, 1200);
    });
  }

  // Im Hintergrund die Kacheln aller Jahre für den aktuellen Ausschnitt holen (der Browser behält sie eine Stunde).
  // Nächste Jahre zuerst, höchstens 300 Kacheln pro Ausschnitt, nicht bei «Daten sparen» oder langsamer Verbindung.
  var warmGen = 0, warmed = {}, drift = [0, 0], from = null;
  mapA.on("movestart", function () { from = mapA.getCenter(); });
  mapA.on("moveend", function () {
    if (!from) return;
    var c = mapA.getCenter(), dx = c.lng - from.lng, dy = (from.lat - c.lat) * 1.46, d = Math.hypot(dx, dy);
    if (d > 1e-5) drift = [dx / d, dy / d];
  });
  // pad: Rand in Kacheln, screens: Rand in ganzen Bildschirmen (gilt statt pad)
  function tilesFor(e, pad, coarser, screens) {
    if (e.src === "lubis") return [];
    var z = Math.max(0, Math.min(e.maxz, Math.round(mapA.getZoom() + 1) - (coarser || 0)));
    var n = Math.pow(2, z), b = mapA.getBounds();
    var tx = function (lon) { return Math.floor((lon + 180) / 360 * n); };
    var ty = function (lat) { var r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
    var urls = [], base = tileUrl(e);
    var x0 = tx(b.getWest()), x1 = tx(b.getEast()), y0 = ty(b.getNorth()), y1 = ty(b.getSouth()), p = pad || 0, q = p, all = [];
    if (screens) {
      var box = mapA.getContainer(), size = 512 * Math.pow(2, mapA.getZoom()) / n; // Grösse einer Kachel auf dem Bildschirm
      p = Math.ceil(screens * box.clientWidth / size); q = Math.ceil(screens * box.clientHeight / size); pad = 1;
    }
    for (var x = x0 - p; x <= x1 + p; x++)
      for (var y = y0 - q; y <= y1 + q; y++)
        if (!pad || x < x0 || x > x1 || y < y0 || y > y1) all.push([x, y]);
    if (pad || coarser < 0) { // zuerst dorthin, wohin zuletzt geschoben wurde (fürs Zoomen: von der Mitte aus)
      var dr = pad ? drift : [0, 0], cx = (x0 + x1) / 2 + dr[0] * (x1 - x0 + 1) / 2, cy = (y0 + y1) / 2 + dr[1] * (y1 - y0 + 1) / 2;
      all.sort(function (a, c) { return Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(c[0] - cx, c[1] - cy); });
    }
    all.forEach(function (t) { urls.push(base.replace("{z}", z).replace("{x}", t[0]).replace("{y}", t[1])); });
    return urls;
  }
  // Vorladen nur, solange genug Anfragen frei sind. Alte Karten sind grosse Dateien (bis 200 kB): am Handy höchstens
  // 8 MB pro Ausschnitt und 16 MB pro Minute, das schont das Abo.
  var warmBytes = [], viewBytes = 0, small = Math.min(window.innerWidth, window.innerHeight) < 600;
  mapA.on("moveend", function () { viewBytes = 0; });
  function warmRoom() {
    var now = Date.now();
    while (warmBytes.length && now - warmBytes[0][0] > 60000) warmBytes.shift();
    if (warmBytes.reduce(function (a, b) { return a + b[1]; }, 0) > (small ? 16e6 : 36e6)) return 0;
    return SPARE - lately();
  }
  function warm() {
    var gen = ++warmGen;
    if (busy(mapA, poolA) || (mapB && state.mode === "vergl" && busy(mapB, poolB))) { setTimeout(function () { if (gen === warmGen) warm(); }, 400); return; }
    var c = navigator.connection;
    if (c && (c.saveData || /2g$/.test(c.effectiveType || ""))) return;
    var budget = c && c.effectiveType === "3g" ? 100 : 300;
    var list = state.lists[state.kind];
    if (!list.length) return;
    var wide = mapA.getZoom() < 11; // weite Ansicht: nur die Umgebung, keine anderen Jahre
    var center = state.mode === "vergl" ? state.a : state.i;
    var order = list.map(function (e, n) { return n; }).sort(function (p, q) { return Math.abs(p - center) - Math.abs(q - center); });
    // zuerst die Landschaft rundherum im gezeigten Jahr, damit das Verschieben ohne Nachladen geht
    var queue = [], rough = {};
    // Grob (zwei Stufen, eine Kachel deckt 16 feine) reicht der Vorrat drei Bildschirme weit in jede Richtung,
    // scharf bei Luftbildern einen Bildschirm, bei den schweren alten Karten zwei Kacheln.
    var seen = {}, add = function (us, isRough) { us.forEach(function (u) { if (seen[u]) return; seen[u] = true; if (isRough) rough[u] = true; queue.push(u); }); };
    var shownNow = (state.mode === "vergl" ? [state.a, state.b] : [state.i]).filter(function (n) { return list[n]; });
    shownNow.forEach(function (n) { if (mapA.getZoom() >= 11) add(tilesFor(list[n], 0, 4, 3), true); }); // ganz grob: nur eine Handvoll Kacheln
    shownNow.forEach(function (n) { add(tilesFor(list[n], 1, 2), true); });
    shownNow.forEach(function (n) { add(tilesFor(list[n], 1)); });
    shownNow.forEach(function (n) { add(tilesFor(list[n], 0, 2, 3), true); });
    shownNow.forEach(function (n) { add(list[n].ext === "png" ? tilesFor(list[n], 2) : tilesFor(list[n], 0, 0, 1)); });
    budget += queue.length;
    if (list[center] && !wide) queue = queue.concat(tilesFor(list[center], 0, 1), tilesFor(list[center], 0, -1).slice(0, list[center].ext === "png" ? 12 : 30)); // eine Stufe weiter weg und die Mitte eine Stufe näher
    if (!wide) order.forEach(function (n) { if (queue.length < budget) queue = queue.concat(tilesFor(list[n])); });
    // danach die andere Art (Karten oder Luftbilder), damit auch der Wechsel sofort geht
    var other = state.lists[state.kind === "k" ? "l" : "k"];
    var oc = nearest(other, (list[center] || {}).num || 0);
    if (!wide) other.map(function (e, n) { return n; }).sort(function (p, q) { return Math.abs(p - oc) - Math.abs(q - oc); })
      .forEach(function (n) { if (queue.length < budget) queue = queue.concat(tilesFor(other[n])); });
    queue = queue.slice(0, budget);
    var active = 0;
    function next() {
      while (gen === warmGen && !mapA._moving && active < 12 && queue.length) {
        if (small && viewBytes > 8e6) return;
        if (warmRoom() <= (rough[queue[0]] ? -400 : 0)) { setTimeout(next, 5000); return; } // die wenigen groben Bilder dürfen etwas mehr
        var u = queue.shift();
        if (warmed[u]) continue;
        warmed[u] = true;
        counted(u);
        active++;
        fetch(u, { mode: "cors", credentials: "same-origin" }).then(function (r) { return r.blob(); }).then(function (b) { warmBytes.push([Date.now(), b.size]); viewBytes += b.size; }).catch(function () {}).then(function () { active--; next(); });
      }
    }
    next();
  }
  var warmSoon = debounce(warm, 250);

  // Das erste Bild aus index.html weg, sobald die Karte selbst etwas zeigt oder bewegt wird
  function firstOff() {
    var f = $("firstPic"); if (!f || f.className.indexOf("off") > 0) return;
    f.classList.add("off"); setTimeout(function () { f.remove(); }, 250);
  }
  mapA.on("idle", function () { if (poolA._shown) firstOff(); });
  mapA.on("render", function () { var b = poolA._base; if (poolA._shown && mapA.getSource(poolA._shown) && mapA.isSourceLoaded(poolA._shown) || b && mapA.getSource(b.id) && mapA.isSourceLoaded(b.id)) firstOff(); });
  ["dragstart", "zoomstart"].forEach(function (n) { mapA.on(n, function (ev) { if (ev.originalEvent) firstOff(); }); });
  setTimeout(firstOff, 12000);

  quietWhileMoving(mapA, poolA);
  if (/[?&]debug/.test(location.search)) window.__zr = { mapA: mapA, poolA: poolA, poolB: poolB, getB: function () { return mapB; }, state: state };
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
  maplibregl.setMaxParallelImageRequests && maplibregl.setMaxParallelImageRequests(24);
  mapA.on("load", function () {
    mapA._zrReady = true;
    // Öffnet jemand einen Link mit Ort und Jahr, laden wir gleich dieses Bild und nicht zuerst die heutige Karte
    var q = new URLSearchParams(location.hash.slice(1)), there = q.get("lat") && q.get("lon");
    if (there && q.get("art") === "luftbild" && /^\d{4}$/.test(q.get("jahr") || "")) {
      restoreFromHash();
      showOn(mapA, poolA, { label: q.get("jahr"), num: Number(q.get("jahr")), layer: "ch.swisstopo.swissimage-product", time: q.get("jahr"), ext: "jpeg", maxz: 20 });
    } else if (there) {
      restoreFromHash();
      setTimeout(function () { if (!poolA._want && !poolA._hold) rough(mapA, poolA, "_base", HEUTE_KARTE, Math.max(8, Math.min(HEUTE_KARTE.maxz, Math.round(mapA.getZoom() + 1)) - 2)); }, 1500);
      setTimeout(function () { if (!poolA._want && !poolA._hold) showOn(mapA, poolA, HEUTE_KARTE); }, 5000); // nur falls die Jahre auf sich warten lassen
    } else {
      showOn(mapA, poolA, HEUTE_KARTE);
    }
  });

  /* ---------- Jahre pro Ort (nur echte Flüge und echte Kartenausgaben) ---------- */

  var cache = {};

  function identify(layer, lon, lat, offset) {
    var u = API + "/MapServer/identify?geometryType=esriGeometryPoint&geometry=" + lon + "," + lat +
      "&sr=4326&layers=all:" + layer + "&tolerance=0&mapExtent=0,0,1,1&imageDisplay=0,0,0&returnGeometry=false&lang=de&offset=" + offset;
    // Beim Start hat der kleine Vorspann in index.html diese Abfrage vielleicht schon gestellt
    var early = window.ZR_EARLY && window.ZR_EARLY[u];
    if (early) delete window.ZR_EARLY[u];
    return (early || Promise.reject()).catch(function () { var ac = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ac) ac.abort(); }, 10000); return fetch(u, ac ? { signal: ac.signal } : {}).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; }); }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) { return j.results || []; });
  }
  // Die Antwort kommt in Seiten zu 200. Zwei Seiten gleich parallel holen, weitere nur wenn nötig.
  function identifyAll(layer, lon, lat, pages) {
    var offs = [];
    for (var n = 0; n < (pages || 1); n++) offs.push(n * 200);
    return Promise.all(offs.map(function (o) { return identify(layer, lon, lat, o); })).then(function (parts) {
      var all = [].concat.apply([], parts);
      var tail = parts[parts.length - 1];
      if (tail.length < 200 || offs.length >= 10) return all;
      return identifyMore(layer, lon, lat, offs.length * 200, all);
    });
  }
  function identifyMore(layer, lon, lat, off, all) {
    return identify(layer, lon, lat, off).then(function (res) {
      all = all.concat(res);
      if (res.length >= 200 && off < 2000) return identifyMore(layer, lon, lat, off + 200, all);
      return all;
    });
  }

  // Luftbilder: ein Jahrgang zählt nur, wenn in diesem Jahr wirklich geflogen wurde.
  function airYears(rows) {
    var seen = {}, out = [];
    rows.forEach(function (r) {
      var a = r.attributes || {};
      var y = Number(a.bgdi_flugjahr), f = Number(a.flightyear);
      if (!y || y !== f || seen[y]) return;
      seen[y] = true;
      out.push({
        label: String(f), num: f, subKey: a.colormode === "RGB" ? "air_rgb" : "air_bw",
        layer: "ch.swisstopo.swissimage-product", time: String(y), ext: "jpeg", maxz: 20
      });
    });
    return out.sort(function (p, q) { return p.num - q.num; });
  }

  // Karten: pro Jahr das genaueste Kartenwerk, und nur, wenn eine neue Ausgabe erschien.
  function rank(p) {
    var m = /(\d+)$/.exec(p || "");
    var n = m ? Number(m[1]) : 999;
    return n <= 25 ? 1 : n <= 50 ? 2 : n <= 100 ? 3 : 4;
  }
  function mapName(p) {
    if (/^ta/.test(p)) return "map_ta";
    if (/^lk/.test(p)) return "map_lk";
    return "map_topo";
  }
  function mapYears(rows) {
    var byYear = {};
    rows.forEach(function (r) {
      var a = r.attributes || {};
      var y = Number(a.years);
      if (!y) return;
      var cand = { p: a.produkt, rel: Number(a.release_year), r: rank(a.produkt) };
      var cur = byYear[y];
      if (!cur || cand.r < cur.r || (cand.r === cur.r && cand.rel > cur.rel)) byYear[y] = cand;
    });
    var out = [], lastKey = "";
    Object.keys(byYear).map(Number).sort(function (p, q) { return p - q; }).forEach(function (y) {
      var c = byYear[y], key = c.p + "/" + c.rel;
      if (key === lastKey || !c.rel) return;
      lastKey = key;
      out.push({ label: String(c.rel), num: c.rel, subKey: mapName(c.p), layer: "ch.swisstopo.zeitreihen", time: y + "1231", ext: "png", maxz: 18 });
    });
    // gleiche Ausgabe nur einmal, die erste behalten
    var seen = {};
    out = out.filter(function (e) { var k = e.subKey + e.label; if (seen[k]) return false; seen[k] = true; return true; });
    out.push(HEUTE_KARTE);
    return out;
  }

  // Jahreslisten auch über Besuche hinweg merken (eine Woche), dann ist ein bekannter Ort sofort da
  var STORE = "zr-jahre-v2", WEEK = 7 * 864e5;
  function readStore() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
  function remember(key, lists) {
    try {
      var all = readStore();
      all[key] = { t: Date.now(), d: lists };
      var keys = Object.keys(all).sort(function (p, q) { return all[q].t - all[p].t; });
      keys.slice(60).forEach(function (k) { delete all[k]; });
      localStorage.setItem(STORE, JSON.stringify(all));
    } catch (e) {}
  }
  function fetchYears(lon, lat) {
    var key = lon.toFixed(3) + "," + lat.toFixed(3);
    if (lon < BOUNDS[0][0] || lon > BOUNDS[1][0] || lat < BOUNDS[0][1] || lat > BOUNDS[1][1]) return Promise.resolve({ k: [], l: [], v: 3, lubis: true });
    if (!cache[key]) {
      var hit = readStore()[key];
      if (hit && Date.now() - hit.t < WEEK && hit.d && hit.d.k && hit.d.v === 3) { cache[key] = Promise.resolve(hit.d); return cache[key]; }
      cache[key] = Promise.all([
        identifyAll("ch.swisstopo.zeitreihen", lon, lat, 2),
        identifyAll("ch.swisstopo.swissimage-product.metadata", lon, lat)
      ]).then(function (res) {
        var lists = { k: mapYears(res[0]), l: airYears(res[1]), v: 3 };
        if (!res[0].length && !res[1].length) lists = { k: [], l: [], v: 3, lubis: true }; // ausserhalb der Schweiz
        return lists;
      });
      cache[key].catch(function () { delete cache[key]; });
    }
    return cache[key];
  }

  function loadYears(lon, lat, again) {
    var place = [lon, lat];
    state.place = place; state.failed = false;
    state.loading = true;
    var slow = setTimeout(function () { say(T.loading); }, 400);
    fetchYears(lon, lat).then(function (lists) {
      clearTimeout(slow);
      if (state.place !== place) return;
      state.loading = false;
      say("");
      applyLists(lists);
      addPhotos(lon, lat, lists, place);
    }).catch(function () {
      clearTimeout(slow);
      if (state.place !== place) return;
      if ((again || 0) < 2) { setTimeout(function () { if (state.place === place) loadYears(lon, lat, (again || 0) + 1); }, again ? 4000 : 1200); return; }
      state.loading = false; say("");
      state.failed = true; state.lists = { k: [], l: [], v: 3, lubis: true }; // keine Jahre vom vorherigen Ort stehen lassen
      render(true);
    });
  }

  // Einzelfotos (LUBIS) kommen etwas später dazu: nur Jahre, die es als Luftbild-Mosaik noch nicht gibt
  function addPhotos(lon, lat, lists, place) {
    var key = lon.toFixed(3) + "," + lat.toFixed(3);
    if (lists.lubis || !window.ZR_LUBIS) return;
    window.ZR_LUBIS.find(lon, lat).then(function (photos) {
      var have = {};
      lists.l.forEach(function (e) { have[e.num] = true; });
      var add = photos.filter(function (e) { return !have[e.num]; });
      // eine neue Liste, nicht die gezeigte ändern: sonst zeigt die gemerkte Stelle plötzlich auf ein anderes Jahr
      lists = Object.assign({}, lists, { l: lists.l.concat(add).sort(function (p, q) { return p.num - q.num; }), lubis: true });
      remember(key, lists); cache[key] = Promise.resolve(lists);
      if (state.place === place && add.length) applyLists(lists);
    }).catch(function () { remember(key, lists); });
  }

  function nearest(list, num) {
    var best = 0, d = Infinity;
    list.forEach(function (e, n) { var x = Math.abs(e.num - num); if (x < d) { d = x; best = n; } });
    return best;
  }

  // Was ist gerade gewählt? Damit merken wir, ob jemand seit dem Öffnen des Links selbst ein Jahr gewählt hat
  function picked() {
    return [state.kind, state.mode].concat([cur(), cur("a"), cur("b")].map(function (e) { return e ? keyOf(e) : ""; })).join("|");
  }
  function applyLists(lists) {
    var old = cur(), now = picked();
    var oldA = cur("a"), oldB = cur("b");
    state.lists = lists;
    var list = lists[state.kind];
    if (pendingHash) { useHashSelection(); return; }
    if (state.hashAgain && now !== state.hashPick) state.hashAgain = null; // selbst gewählt: nicht zum Jahr aus dem Link zurückspringen
    if (state.hashAgain && lists.lubis) { pendingHash = state.hashAgain; state.hashAgain = null; useHashSelection(); return; }
    state.i = old ? nearest(list, old.num) : Math.max(0, list.length - (state.kind === "k" ? 4 : 6));
    state.a = oldA ? nearest(list, oldA.num) : 0;
    state.b = oldB ? nearest(list, oldB.num) : list.length - 1;
    render(true);
  }

  function cur(which) {
    var list = state.lists[state.kind];
    if (!list.length) return null;
    var n = which === "a" ? state.a : which === "b" ? state.b : state.i;
    return list[Math.max(0, Math.min(list.length - 1, n))];
  }

  /* ---------- Anzeige ---------- */

  var shown = { a: null, b: null };

  function render(force) {
    var list = state.lists[state.kind];
    var has = list.length > 0;
    var vergl = state.mode === "vergl";

    var started = !!state.place;
    el.startBox.hidden = started;
    el.noData.hidden = !started || has;
    if (started && !has) {
      el.noData.textContent = state.failed ? T.yearsFail : state.kind === "k" ? T.noMaps : T.noAir;
      if (state.failed) {
        var re = document.createElement("button"); re.type = "button"; re.className = "wide again"; re.textContent = T.again;
        re.addEventListener("click", function () { loadYears(state.place[0], state.place[1]); }); el.noData.appendChild(re);
      }
    }
    el.kindSeg.hidden = !started;
    el.actions.hidden = !has;
    el.playBtn.hidden = vergl;
    el.cPlay.hidden = vergl;
    el.here.hidden = !state.here || !!state.story;
    el.story.hidden = !state.story;
    if (state.story) {
      el.story.textContent = "";
      var sb = document.createElement("b"); sb.textContent = state.story.name[LANG] + ": ";
      el.story.appendChild(sb); el.story.appendChild(document.createTextNode(state.story.text[LANG]));
    }
    if (state.here) el.here.textContent = T.here + " " + state.here;
    if (!has) { setClean(false); stopPlay(); }
    el.reiseBox.hidden = !has || vergl;
    el.verglBox.hidden = !has || !vergl;
    el.split.hidden = !has || !vergl;
    el.mapB.hidden = !has || !vergl;
    el.badgeL.hidden = !has || !vergl;
    el.badgeR.hidden = !has;
    fitButtons();

    [el.tI, el.tA, el.tB].forEach(function (s) { s.max = Math.max(0, list.length - 1); });
    if (!has) { setHash(); document.dispatchEvent(new Event("zr-render")); return; }

    el.tI.value = state.i; el.tA.value = state.a; el.tB.value = state.b;
    el.first.textContent = disp(list[0]);
    el.last.textContent = disp(list[list.length - 1]);

    var ei = cur(), ea = cur("a"), eb = cur("b");
    el.tIval.textContent = disp(ei); el.tI.setAttribute("aria-valuetext", disp(ei) + ", " + subText(ei));
    el.tAval.textContent = disp(ea); el.tA.setAttribute("aria-valuetext", disp(ea) + ", " + subText(ea));
    el.tBval.textContent = disp(eb); el.tB.setAttribute("aria-valuetext", disp(eb) + ", " + subText(eb));

    var right = vergl ? eb : ei;
    badge(el.badgeR, right);
    if (vergl) {
      badge(el.badgeL, ea);
      ensureMapB();
      if ((force || shown.b !== ea) && showOn(mapB, poolB, ea, neighbours(state.a))) shown.b = ea;
      applySplit();
    }
    if ((force || shown.a !== right) && showOn(mapA, poolA, right, neighbours(vergl ? state.b : state.i))) shown.a = right;
    setTimeout(refreshPlaceholders, 0);
    setHash();
    warmSoon();
    document.dispatchEvent(new Event("zr-render")); // für die Ebenen (ebenen.js)
  }

  function disp(e) { return e.num === 9999 ? T.today : e.label; }
  function subRaw(e) { return String(T[e.subKey] || "").replace("{d}", e.date || ""); }
  function subText(e) { return subRaw(e).replace("\n", ", "); }
  function badge(node, e) {
    node.textContent = disp(e);
    var s = document.createElement("small");
    s.textContent = subRaw(e);
    node.appendChild(s);
    node.setAttribute("aria-label", T.pickTitle + ", " + disp(e) + ", " + subText(e));
  }

  // Tippen aufs Jahres-Schild: alle Jahre zur Auswahl
  var pickFor = "i";
  function openPick(which) {
    var list = state.lists[state.kind];
    if (!list.length) return;
    stopPlay();
    pickFor = which;
    $("pickTitle").textContent = state.mode === "vergl" ? (which === "a" ? T.pickLeft : T.pickRight) : T.pickTitle;
    var box = $("pickList");
    box.innerHTML = "";
    list.forEach(function (e, n) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = disp(e);
      var s = document.createElement("small");
      s.textContent = subRaw(e).split("\n")[0];
      b.appendChild(s);
      b.setAttribute("aria-label", disp(e) + ", " + subText(e));
      if (n === state[which]) b.setAttribute("aria-current", "true");
      b.addEventListener("click", function () {
        $("pick").close();
        if (n === state[pickFor]) return;
        lastDir = n > state[pickFor] ? 1 : -1;
        state[pickFor] = n;
        render(false);
      });
      box.appendChild(b);
    });
    var d = $("pick");
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    var cur = box.querySelector("[aria-current]");
    if (cur) d.scrollTop = Math.max(0, cur.offsetTop - d.clientHeight / 2);
  }
  el.badgeR.addEventListener("click", function () { openPick(state.mode === "vergl" ? "b" : "i"); });
  el.badgeL.addEventListener("click", function () { openPick("a"); });

  function ensureMapB() {
    if (mapB) { mapB.resize(); syncB(); return; }
    el.mapB.hidden = false;
    mapB = new maplibregl.Map({
      container: "mapB", style: baseStyle(), center: mapA.getCenter(), zoom: mapA.getZoom(),
      interactive: false, attributionControl: false, renderWorldCopies: false, transformRequest: countMap,
      fadeDuration: 0, refreshExpiredTiles: false, maxTileCacheZoomLevels: 3
    });
    syncB();
    mapB.on("load", function () { mapB._zrReady = true; shown.b = null; Object.keys(poolB).forEach(function (k) { delete poolB[k]; }); render(true); });
    quietWhileMoving(mapB, poolB);
    if (markerA) markerB = new maplibregl.Marker({ color: "#1673BD" }).setLngLat(markerA.getLngLat()).addTo(mapB);
  }
  function syncB() {
    if (mapB && state.mode === "vergl") mapB.jumpTo({ center: mapA.getCenter(), zoom: mapA.getZoom(), padding: mapA.getPadding() });
  }
  mapA.on("move", syncB);

  function applySplit() {
    el.split.style.left = state.split + "%";
    el.mapB.style.clipPath = "inset(0 " + (100 - state.split) + "% 0 0)";
    el.knob.setAttribute("aria-valuenow", String(Math.round(state.split)));
  }

  var sayTimer = null;
  function say(t) { clearTimeout(sayTimer); el.status.textContent = t; }
  function sayFor(t, ms) { say(t); sayTimer = setTimeout(function () { if (el.status.textContent === t) say(""); }, ms); }

  // Dauert ein Bild länger, sagen wir es. Sobald es scharf da ist, verschwindet der Hinweis.
  var slowSince = 0;
  setInterval(function () {
    if (!mapA._zrReady || document.hidden || playing) return;
    var on = el.status.textContent === T.imgLoading, b = !!state.place && !map0() && (poolA._hold || poolA._want) && busy(mapA, poolA);
    if (!b) { slowSince = 0; if (on) say(""); return; }
    if (!slowSince) slowSince = Date.now();
    if (Date.now() - slowSince > 1500 && !el.status.textContent) say(T.imgLoading);
  }, 300);
  function map0() { return mapA._moving || state.failed; }

  /* ---------- Bedienung ---------- */

  function debounce(fn, ms) {
    var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); };
  }
  // Bedienung wegklappen, damit auf dem Handy das ganze Bild frei ist
  function setClean(on) {
    document.body.classList.toggle("clean", on);
    el.cleanBar.hidden = !on;
    if (on) fitButtons();
    if (on) el.showBtn.focus(); else if (document.activeElement === el.showBtn) el.hideBtn.focus();
  }
  el.hideBtn.addEventListener("click", function () { setClean(true); });
  el.showBtn.addEventListener("click", function () { setClean(false); });

  var renderSoon = debounce(function () { render(false); }, 30);

  el.tI.addEventListener("input", function () { var v = Number(el.tI.value); if (v !== state.i) lastDir = v > state.i ? 1 : -1; state.i = v; stopPlay(); el.tIval.textContent = disp(cur()); renderSoon(); });
  el.tA.addEventListener("input", function () { var v = Number(el.tA.value); if (v !== state.a) lastDir = v > state.a ? 1 : -1; state.a = v; el.tAval.textContent = disp(cur("a")); renderSoon(); });
  el.tB.addEventListener("input", function () { var v = Number(el.tB.value); if (v !== state.b) lastDir = v > state.b ? 1 : -1; state.b = v; el.tBval.textContent = disp(cur("b")); renderSoon(); });

  // Pfeile: genau ein Jahr zurück oder vor
  function stepBy(which, d) {
    var list = state.lists[state.kind];
    if (!list.length) return;
    var v = Math.max(0, Math.min(list.length - 1, state[which] + d));
    if (v === state[which]) return;
    lastDir = d > 0 ? 1 : -1;
    state[which] = v;
    render(false);
  }
  Array.prototype.forEach.call(document.querySelectorAll(".step"), function (b) {
    b.addEventListener("click", function () { stopPlay(); stepBy(b.getAttribute("data-t"), Number(b.getAttribute("data-d"))); });
  });
  function cleanTarget() { return state.mode === "vergl" ? "a" : "i"; }
  el.cPrev.addEventListener("click", function () { stopPlay(); stepBy(cleanTarget(), -1); });
  el.cNext.addEventListener("click", function () { stopPlay(); stepBy(cleanTarget(), 1); });

  // Abspielen: alle Jahre nacheinander, jedes erst, wenn sein Bild ganz geladen ist
  var playing = false, playTimer = null, PLAY_MS = 1500;
  function setPlayUi() {
    document.body.classList.toggle("playing", playing);
    el.playTxt.textContent = playing ? T.pause : T.play;
    el.cPlay.setAttribute("aria-label", playing ? T.pause : T.play);
  }
  function stopPlay() {
    if (!playing) return;
    playing = false; clearTimeout(playTimer); setPlayUi();
  }
  function startPlay() {
    var list = state.lists[state.kind];
    if (!list.length || state.mode === "vergl") return;
    playing = true; setPlayUi();
    lastDir = 1;
    if (state.i >= list.length - 1) { state.i = 0; render(false); }
    playTimer = setTimeout(tick, PLAY_MS);
  }
  function tick() {
    if (!playing) return;
    if (poolA._want && poolA._shown !== poolA._want && Date.now() - (poolA._at || 0) < 6000) { playTimer = setTimeout(tick, 150); return; }
    var list = state.lists[state.kind];
    if (state.i >= list.length - 1) { stopPlay(); return; }
    state.i++; render(false);
    playTimer = setTimeout(tick, PLAY_MS);
  }
  function togglePlay() { if (playing) stopPlay(); else startPlay(); }
  el.playBtn.addEventListener("click", togglePlay);
  el.cPlay.addEventListener("click", togglePlay);

  // Teilen: am Handy das normale Teilen-Menü, sonst Link kopieren
  el.shareBtn.addEventListener("click", function () {
    setHash();
    var e = state.mode === "vergl" ? cur("a") : cur();
    var data = { title: T.title, text: T.shareText.replace("{y}", e ? disp(e) : ""), url: location.href };
    if (navigator.share) { navigator.share(data).catch(function () {}); return; }
    var done = function () { sayFor(T.copied, 3000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done, function () { window.prompt("", location.href); });
    else window.prompt("", location.href);
  });

  function $card() { return document.getElementById("card"); }
  function setMode(m) {
    stopPlay();
    // Handy quer: Trennlinie in die Mitte des freien Teils statt hinter die Bedienkarte
    if (m === "vergl" && state.mode !== m && state.split === 50) { var c = $card().getBoundingClientRect(); if (c.left > window.innerWidth / 3 && c.height > window.innerHeight * 0.5) state.split = Math.round(c.left / 2 / window.innerWidth * 100 + 8); }
    state.mode = m;
    el.mReise.setAttribute("aria-pressed", String(m === "reise"));
    el.mVergl.setAttribute("aria-pressed", String(m === "vergl"));
    render(false);
  }
  el.mReise.addEventListener("click", function () { setMode("reise"); });
  el.mVergl.addEventListener("click", function () { setMode("vergl"); });

  function setKind(k) {
    if (state.kind === k) return;
    stopPlay();
    var oi = cur(), oa = cur("a"), ob = cur("b");
    state.kind = k;
    el.kK.setAttribute("aria-pressed", String(k === "k"));
    el.kL.setAttribute("aria-pressed", String(k === "l"));
    var list = state.lists[k];
    if (list.length) {
      state.i = oi ? nearest(list, oi.num) : list.length - 1;
      state.a = oa ? nearest(list, oa.num) : 0;
      state.b = ob ? nearest(list, ob.num) : list.length - 1;
    }
    render(true);
  }
  el.kK.addEventListener("click", function () { setKind("k"); });
  el.kL.addEventListener("click", function () { setKind("l"); });

  // Zoom-Schieber links
  var zooming = false;
  el.zoom.addEventListener("input", function () { zooming = true; mapA.jumpTo({ zoom: Number(el.zoom.value) }); });
  el.zoom.addEventListener("change", function () { zooming = false; });
  mapA.on("zoom", function () { if (!zooming) el.zoom.value = mapA.getZoom().toFixed(1); });
  el.zIn.addEventListener("click", function () { mapA.easeTo({ zoom: Math.min(19, mapA.getZoom() + 1), duration: REDUCED ? 0 : 300 }); });
  el.zOut.addEventListener("click", function () { mapA.easeTo({ zoom: Math.max(6.5, mapA.getZoom() - 1), duration: REDUCED ? 0 : 300 }); });
  function sizeZoom() {
    var tr = el.zoom.parentNode, box = tr.parentNode, card = $("card");
    // Ab Tablet sitzt der Zoom unten rechts (apple.css), dort keine Höhe rechnen
    if (!window.matchMedia("(orientation:landscape) and (max-height:520px)").matches && !window.matchMedia("(min-width:768px) and (min-height:600px)").matches && card.offsetParent) {
      box.classList.remove("gone"); // sonst misst man eine ausgeblendete Leiste und sie springt
      var room = card.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;
      // Wenig Platz (grosse Schrift): nur Plus und Minus, ohne Schieber, damit nichts übereinander liegt
      box.classList.toggle("short", room < 170);
      // Kein Platz (kleines iPhone): Regler weg, Zoomen mit zwei Fingern geht weiter
      box.classList.toggle("gone", room < 104);
      box.style.height = room < 170 ? "" : Math.min(window.innerWidth >= 768 ? 260 : 360, room) + "px";
    } else { box.style.height = ""; box.classList.remove("short", "gone"); }
    // Trennknopf im Vergleich in die Mitte des freien Kartenteils
    var st = document.querySelector(".stage"), sr = st.getBoundingClientRect(), cr = card.getBoundingClientRect(), tb = document.querySelector(".topstack").getBoundingClientRect().bottom;
    var below = card.offsetParent && cr.width > sr.width * 0.7 && cr.top > tb ? (tb + cr.top) / 2 - sr.top : 0;
    // Tablet hochkant: Bedienkarte oben links, der Knopf rückt darunter. Handy quer: unter den Umschalter
    if (!below && window.innerWidth < 1100 && card.offsetParent) below = cr.left < sr.width / 4 && cr.bottom < sr.bottom - 100 ? (cr.bottom + sr.bottom) / 2 - sr.top : cr.left > sr.width / 3 ? (tb + sr.bottom - 60) / 2 - sr.top : 0;
    st.style.setProperty("--knob", below ? Math.round(below) + "px" : "44%");
    el.zoom.style.setProperty("--len", Math.max(80, tr.clientHeight - 4) + "px");
  }
  window.addEventListener("resize", function () { sizeZoom(); if (mapB) mapB.resize(); });
  sizeZoom();
  if (window.ResizeObserver) new ResizeObserver(function () { sizeZoom(); fitButtons(); }).observe($("card"));

  // Knopftexte nie abschneiden: passt einer nicht, ordnen wir die Knöpfe anders an (zwei pro Zeile oder untereinander)
  function fitButtons() {
    var cb = el.cleanBar;
    if (cb && !cb.hidden) { cb.classList.remove("tight"); cb.classList.toggle("tight", cb.scrollWidth > window.innerWidth - 24); }
    var a = el.actions;
    if (a && !a.hidden) {
      a.classList.remove("tight");
      var over = Array.prototype.some.call(a.querySelectorAll(".act span"), function (s) { return s.offsetParent && s.scrollWidth > s.clientWidth + 1; });
      a.classList.toggle("tight", over);
    }
  }
  window.addEventListener("resize", fitButtons);
  // Die Seite selbst rollt nie (iOS verschiebt sie sonst manchmal nach oben)
  window.addEventListener("scroll", function () { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); });

  // Trennlinie ziehen
  var dragging = false;
  function splitAt(clientX) {
    var r = el.mapB.getBoundingClientRect();
    state.split = Math.max(2, Math.min(98, (clientX - r.left) / r.width * 100));
    applySplit();
  }
  el.knob.addEventListener("pointerdown", function (ev) { dragging = true; el.knob.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  el.knob.addEventListener("pointermove", function (ev) { if (dragging) splitAt(ev.clientX); });
  el.knob.addEventListener("pointerup", function () { dragging = false; });
  el.knob.addEventListener("pointercancel", function () { dragging = false; });
  el.knob.addEventListener("keydown", function (ev) {
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
      state.split = Math.max(2, Math.min(98, state.split + (ev.key === "ArrowLeft" ? -5 : 5)));
      applySplit(); ev.preventDefault();
    }
  });

  // Nach dem Verschieben der Karte: Jahre für die neue Mitte holen, wenn man nah genug ist und weit genug weg vom letzten Ort.
  var markerA = null, markerB = null;
  mapA.on("moveend", debounce(function () {
    setHash();
    warmSoon();
    if (mapA.getZoom() < 12) return;
    var c = mapA.getCenter();
    if (!state.place || state.failed || dist(state.place, [c.lng, c.lat]) > 1500) {
      if (state.place) { state.here = ""; state.story = null; }
      loadYears(c.lng, c.lat);
    }
  }, 600));
  function dist(p, q) {
    var dx = (p[0] - q[0]) * 111320 * Math.cos(p[1] * Math.PI / 180), dy = (p[1] - q[1]) * 110540;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* ---------- Adresssuche ---------- */

  var ZOOMS = { address: 16.3, parcel: 16.3, gazetteer: 15, zipcode: 14, gg25: 13.5, district: 11, kantone: 9 };
  var hits = [], active = -1, lastQ = "", hitsFor = null;
  // Passt der Treffer wirklich zum Text? Jedes Wort und jede Hausnummer muss darin vorkommen.
  function norm(t) { return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u").replace(/\bst\.?\b/g, "sankt").split(/[^a-z0-9]+/).filter(Boolean); }
  function fits(q, h) {
    var have = norm(plain(h.label));
    return norm(q).every(function (w) { return have.some(function (x) { return /^\d/.test(w) ? x === w : x.indexOf(w) === 0; }); });
  }
  // Mit Hausnummer gesucht: Adressen vor Flurnamen und Haltestellen
  function sorted(q, list) {
    if (!/[a-zà-ü.]\s+\d/i.test(q)) return list;
    return list.map(function (h, n) { return [h, (h.origin === "address" ? 0 : 100) + (fits(q, h) ? 0 : 50) + n]; }).sort(function (a, b) { return a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  function ask(q) {
    return fetch(API + "/SearchServer?searchText=" + encodeURIComponent(q) + "&type=locations&sr=4326&limit=8&lang=" + LANG)
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { return sorted(q, (j.results || []).map(function (h) { return h.attrs; })); });
  }

  function plain(html) {
    var doc = new DOMParser().parseFromString(String(html).replace(/\s*<b>/, ", <b>"), "text/html"); return (doc.body.textContent || "").replace(/^[\s,]+/, "").trim(); // kein Komma vorne, wenn der Name gleich fett beginnt
  }

  var search = debounce(function () {
    var q = el.q.value.trim();
    if (q.length < 2) { lastQ = ""; showHits([]); return; }
    if (q === lastQ) return;
    lastQ = q;
    ask(q).then(function (list) { if (q === lastQ) showHits(list, q); })
      .catch(function () { if (q === lastQ) { lastQ = ""; sayFor(T.searchFail, 5000); } });
  }, 220);

  function showHits(list, q) {
    hits = list; active = -1; hitsFor = q || null;
    el.hits.innerHTML = "";
    list.forEach(function (h, n) {
      var li = document.createElement("li");
      li.id = "hit" + n; li.setAttribute("role", "option"); li.setAttribute("aria-selected", "false");
      li.textContent = plain(h.label);
      var s = document.createElement("small"); s.textContent = T.types[h.origin] || ""; li.appendChild(s);
      li.addEventListener("click", function () { choose(n); });
      el.hits.appendChild(li);
    });
    el.hits.hidden = !list.length;
    if (list[0]) {
      fetchYears(Number(list[0].lon), Number(list[0].lat)).catch(function () {});
      if (window.ZR_LUBIS) window.ZR_LUBIS.find(Number(list[0].lon), Number(list[0].lat)).catch(function () {});
    }
    el.q.setAttribute("aria-expanded", String(!!list.length));
  }

  function choose(n) {
    var h = hits[n];
    if (!h) return;
    el.q.value = plain(h.label);
    lastQ = el.q.value.trim(); // eine noch laufende Suche verwerfen
    showHits([]);
    var box = mapA.getContainer(); box.style.pointerEvents = "none"; setTimeout(function () { box.style.pointerEvents = ""; }, 600); // ein Doppelklick auf den Treffer soll den Flug nicht abbrechen
    if (state.place && location.hash) history.pushState(null, "", location.hash); // «Zurück» führt zum vorherigen Ort
    el.q.blur();
    goTo([Number(h.lon), Number(h.lat)], ZOOMS[h.origin] || 15, plain(h.label), h.origin === "address" || h.origin === "parcel");
  }

  // Am Handy verdeckt das Bedienfeld die untere Hälfte. Die Karte rechnet darum mit der Mitte des freien Teils:
  // Nadel, Zoomen und Teilen beziehen sich darauf. Gemessen wird das Feld so, wie es nach dem Laden der Jahre aussieht.
  function freePad() {
    var none = { top: 0, bottom: 0, left: 0, right: 0 }, card = $("card"), box = mapA.getContainer().getBoundingClientRect(), v = state.mode === "vergl";
    var set = [[el.startBox, true], [el.here, !state.here], [el.reiseBox, v], [el.verglBox, !v], [el.actions, false], [el.kindSeg, false], [$("orderBtn"), false]].filter(function (a) { return a[0]; }).map(function (a) { var was = a[0].hidden; a[0].hidden = a[1]; return [a[0], was]; });
    if (state.here) el.here.textContent = T.here + " " + state.here;
    fitButtons();
    var c = card.getBoundingClientRect(), t = document.querySelector(".topstack").getBoundingClientRect();
    set.forEach(function (a) { a[0].hidden = a[1]; });
    var top = Math.max(0, t.bottom - box.top), bottom = box.bottom - c.top;
    if (box.width >= 768 || c.width < box.width * 0.7 || !c.height || box.height - top - bottom < 60) return none;
    return { top: Math.round(top + 24), bottom: Math.round(bottom), left: 0, right: 0 }; // 24: Platz für die Nadel, die nach oben ragt
  }
  var padW = 0;
  mapA.on("resize", function () { // Gerät gedreht: wieder die ganze Fläche nehmen
    var w = mapA.getContainer().clientWidth;
    if (padW && padW !== w) { mapA.jumpTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 } }); padW = 0; }
  });

  // Zu einem Ort fliegen, Nadel setzen, «Sie sind hier» zeigen, Jahre laden
  function goTo(ll, z, name, pin, preset, story) {
    stopPlay();
    state.story = story || null;
    mapA.stop(); landed();
    state.here = name || "";
    var pad = freePad(); padW = mapA.getContainer().clientWidth;
    var to = { ll: ll, z: z, dy: (pad.bottom - pad.top) / 2 }; mapA._fly = to; if (mapB) mapB._fly = to;
    mapA.once("moveend", function () { if (mapA._fly === to) setTimeout(landed, 0); });
    mapA.flyTo({ center: ll, zoom: z, padding: pad, duration: REDUCED ? 0 : 700 });
    if (markerA) markerA.remove();
    if (markerB) markerB.remove();
    markerA = pin ? new maplibregl.Marker({ color: "#1673BD", className: "pin-new" }).setLngLat(ll).addTo(mapA) : null;
    markerB = markerA && mapB ? new maplibregl.Marker({ color: "#1673BD" }).setLngLat(ll).addTo(mapB) : null;
    if (preset) pendingHash = preset;
    loadYears(ll[0], ll[1]);
    render(false);
  }

  // Mein Standort
  el.geoBtn.addEventListener("click", function () {
    if (!navigator.geolocation) { sayFor(T.geoFail, 5000); return; }
    say(T.geoWait);
    navigator.geolocation.getCurrentPosition(function (pos) {
      say("");
      var ll = [pos.coords.longitude, pos.coords.latitude];
      if (ll[0] < BOUNDS[0][0] || ll[0] > BOUNDS[1][0] || ll[1] < BOUNDS[0][1] || ll[1] > BOUNDS[1][1]) { sayFor(T.geoOutside, 5000); return; }
      goTo(ll, 16.3, T.myPos, true);
    }, function () { sayFor(T.geoFail, 5000); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  });

  // Entdecken und «Überrasch mich»
  function openPlace(p) {
    if (el.discover.open) el.discover.close();
    state.kind = p.kind;
    el.kK.setAttribute("aria-pressed", String(p.kind === "k"));
    el.kL.setAttribute("aria-pressed", String(p.kind === "l"));
    setMode("vergl");
    goTo([p.lon, p.lat], p.zoom, p.name[LANG], false, new URLSearchParams("vergleich=" + p.a + "," + p.b), p);
  }
  var lastSurprise = -1;
  function surprise() {
    if (!PLACES.length) return;
    var n;
    do { n = Math.floor(Math.random() * PLACES.length); } while (PLACES.length > 1 && n === lastSurprise);
    lastSurprise = n;
    openPlace(PLACES[n]);
  }
  function renderDiscover() {
    el.discoverList.innerHTML = "";
    var cats = [];
    PLACES.forEach(function (p) { if (cats.indexOf(p.cat) < 0) cats.push(p.cat); });
    cats.forEach(function (c) {
      var h = document.createElement("h3"); h.className = "cat"; h.textContent = T.cats[c] || c;
      el.discoverList.appendChild(h);
      PLACES.filter(function (p) { return p.cat === c; }).forEach(function (p) {
        var b = document.createElement("button"); b.type = "button"; b.className = "place";
        var t = document.createElement("b"); t.textContent = p.name[LANG];
        var y = document.createElement("span"); y.textContent = (p.a === "heute" ? T.today : p.a) + " / " + (p.b === "heute" ? T.today : p.b) + ". " + p.text[LANG];
        b.appendChild(t); b.appendChild(y);
        b.addEventListener("click", function () { openPlace(p); });
        el.discoverList.appendChild(b);
      });
    });
  }
  function openDiscover() { stopPlay(); if (el.discover.showModal) el.discover.showModal(); else el.discover.setAttribute("open", ""); }
  $("discoverBtn").addEventListener("click", openDiscover);
  $("discoverBtn2").addEventListener("click", openDiscover);
  $("surpriseBtn").addEventListener("click", surprise);
  $("surpriseBtn2").addEventListener("click", surprise);
  if (!PLACES.length) { $("discoverBtn").hidden = true; $("surpriseBtn").hidden = true; $("discoverBtn2").hidden = true; }

  el.q.addEventListener("input", search);
  el.q.addEventListener("keydown", function (ev) {
    if (!hits.length) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      active = (active + (ev.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length;
      Array.prototype.forEach.call(el.hits.children, function (li, n) { li.setAttribute("aria-selected", String(n === active)); });
      el.q.setAttribute("aria-activedescendant", "hit" + active);
      ev.preventDefault();
    } else if (ev.key === "Escape") { showHits([]); }
  });
  el.form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var q = el.q.value.trim();
    if (active >= 0 && hits[active]) { choose(active); return; }
    if (q.length < 2) return;
    lastQ = q;
    (hitsFor === q && hits.length ? Promise.resolve(hits) : ask(q)).then(function (list) {
      if (q !== lastQ) return; // inzwischen weitergetippt
      if (!list.length) { showHits([]); sayFor(T.notFound, 5000); return; }
      hits = list;
      // Passt keiner genau, nicht still an einen fremden Ort springen, sondern die Vorschläge zeigen
      if (!fits(q, list[0]) && (norm(q).length > 1 || !/gg25|zipcode|kantone|district/.test(list[0].origin))) { showHits(list, q); sayFor(T.notExact, 6000); return; }
      choose(0);
    }).catch(function () { if (q === lastQ) { lastQ = ""; sayFor(T.searchFail, 5000); } });
  });
  document.addEventListener("click", function (ev) { if (!el.form.contains(ev.target)) showHits([]); });

  /* ---------- Link zum Teilen (im Adressfeld des Browsers) ---------- */

  var pendingHash = null;
  function setHash() {
    if (!mapA._zrReady) return;
    var c = mapA.getCenter(), p = new URLSearchParams();
    p.set("z", mapA.getZoom().toFixed(1)); p.set("lat", c.lat.toFixed(5)); p.set("lon", c.lng.toFixed(5));
    p.set("art", state.kind === "k" ? "karte" : "luftbild");
    if (state.lists[state.kind].length) {
      if (window.ZR_EBENE) p.set("ebene", window.ZR_EBENE);
      if (state.mode === "vergl") p.set("vergleich", cur("a").label + "," + cur("b").label);
      else p.set("jahr", cur().label);
    }
    history.replaceState(null, "", "#" + p.toString());
  }
  function restoreFromHash() {
    var p = new URLSearchParams(location.hash.slice(1));
    var lat = Number(p.get("lat")), lon = Number(p.get("lon")), z = Number(p.get("z"));
    if (!lat || !lon || Math.abs(lat) > 85 || Math.abs(lon) > 180) return;
    pendingHash = p;
    state.kind = p.get("art") === "luftbild" ? "l" : "k";
    el.kK.setAttribute("aria-pressed", String(state.kind === "k")); el.kL.setAttribute("aria-pressed", String(state.kind === "l"));
    if (p.get("vergleich")) setMode("vergl"); else if (state.mode === "vergl") setMode("reise");
    mapA.jumpTo({ center: [lon, lat], zoom: z || 16 });
    loadYears(lon, lat);
  }
  // Ein neuer Link im gleichen Fenster (nur die Angaben nach # ändern sich)
  window.addEventListener("hashchange", function () { if (mapA._zrReady) restoreFromHash(); });
  function useHashSelection() {
    var p = pendingHash; pendingHash = null;
    var list = state.lists[state.kind];
    var byLabel = function (l, d) {
      var n = list.findIndex(function (e) { return e.label === l; });
      if (n >= 0) return n;
      return /^\d{4}$/.test(l || "") ? nearest(list, Number(l)) : d; // Jahr gibt es hier nicht: das nächste nehmen
    };
    state.i = byLabel(p.get("jahr"), list.length - 1);
    if (!state.lists.lubis) state.hashAgain = p;
    var v = (p.get("vergleich") || "").split(",");
    state.a = byLabel(v[0], 0); state.b = byLabel(v[1], list.length - 1);
    state.hashPick = picked();
    render(true);
  }

  /* ---------- Sprache anwenden ---------- */
  function applyLang() {
    setTimeout(function () { fitButtons(); }, 0);
    document.documentElement.lang = LANG;
    document.title = T.title;
    var md = document.querySelector('meta[name="description"]'); if (md) md.setAttribute("content", T.desc);
    var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
    each("[data-i18n]", function (n) { var v = T[n.getAttribute("data-i18n")]; if (v) n.textContent = v; });
    each("[data-i18n-html]", function (n) { var v = T[n.getAttribute("data-i18n-html")]; if (v) n.innerHTML = v; });
    each("[data-i18n-aria]", function (n) { var v = T[n.getAttribute("data-i18n-aria")]; if (v) n.setAttribute("aria-label", v); });
    each("[data-i18n-ph]", function (n) { var v = T[n.getAttribute("data-i18n-ph")]; if (v) n.setAttribute("placeholder", v); });
    each("[data-lang]", function (n) { n.setAttribute("aria-pressed", String(n.getAttribute("data-lang") === LANG)); });
    el.aboutBody.innerHTML = T.about;
    if (state.here === TX.de.myPos || state.here === TX.fr.myPos || state.here === TX.it.myPos) state.here = T.myPos;
    try { mapA.getCanvas().setAttribute("aria-label", T.mapLabel); } catch (e) {}
    renderDiscover();
    setPlayUi();
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-lang]"), function (b) {
    b.addEventListener("click", function () {
      LANG = b.getAttribute("data-lang"); T = TX[LANG];
      try { localStorage.setItem("zr-sprache", LANG); } catch (e) {}
      applyLang(); render(false);
    });
  });
  applyLang();

  // Für den Bestellablauf (order.js): nur lesen und Jahr wechseln, sonst nichts
  window.ZR_APP = {
    state: state, cur: cur, disp: disp, sub: subText, T: function () { return T; }, lang: function () { return LANG; },
    mapA: function () { return mapA; }, mapB: function () { return mapB; },
    render: render, setMode: setMode, setClean: setClean, stopPlay: stopPlay, actions: el.actions, filledIn: filledIn, filledText: filledText, setHash: setHash
  };
  document.dispatchEvent(new Event("zr-ready"));

  /* ---------- Über diese Seite ---------- */
  el.aboutBtn.addEventListener("click", function () {
    if (el.about.showModal) el.about.showModal(); else el.about.setAttribute("open", "");
  });
})();
