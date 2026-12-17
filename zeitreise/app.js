/* Zeitreise Schweiz: Adresse suchen, mit dem Schieber durch alte Landeskarten und Luftbilder von swisstopo.
   Alles läuft im Browser. Daten: wmts.geo.admin.ch (Kacheln), api3.geo.admin.ch (Suche, Jahre pro Ort). */
(function () {
  "use strict";

  var WMTS = "https://wmts.geo.admin.ch/1.0.0/{layer}/default/{time}/3857/{z}/{x}/{y}.{ext}";
  var API = "https://api3.geo.admin.ch/rest/services/api";
  var CH = { center: [8.23, 46.82], zoom: 7 };
  var BOUNDS = [[5.4, 45.6], [11.0, 48.0]];
  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var HEUTE_KARTE = { label: "heute", num: 9999, sub: "Landeskarte", layer: "ch.swisstopo.pixelkarte-farbe", time: "current", ext: "jpeg", maxz: 19 };

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    q: $("q"), form: $("searchForm"), hits: $("hits"),
    mReise: $("mReise"), mVergl: $("mVergl"), kK: $("kK"), kL: $("kL"),
    zoom: $("zoom"), zIn: $("zIn"), zOut: $("zOut"),
    hint: $("hint"), reiseBox: $("reiseBox"), verglBox: $("verglBox"),
    tI: $("tI"), tA: $("tA"), tB: $("tB"), tIval: $("tIval"), tAval: $("tAval"), tBval: $("tBval"),
    first: $("first"), last: $("last"), badgeL: $("badgeL"), badgeR: $("badgeR"),
    split: $("split"), knob: $("splitKnob"), mapB: $("mapB"), status: $("status"),
    about: $("about"), aboutBtn: $("aboutBtn")
  };

  var state = {
    mode: "reise",          // "reise" oder "vergl"
    kind: "k",              // "k" Karten, "l" Luftbilder
    lists: { k: [], l: [] },
    i: 0, a: 0, b: 0,
    split: 50,
    place: null,            // [lon, lat] des geladenen Orts
    loading: false
  };

  /* ---------- Karte ---------- */

  function tileUrl(e) {
    return WMTS.replace("{layer}", e.layer).replace("{time}", e.time).replace("{ext}", e.ext);
  }

  function baseStyle() {
    return { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#EEF5FC" } }] };
  }

  var mapA, mapB = null;
  var layersA = [], layersB = [], seq = 0;

  try {
    mapA = new maplibregl.Map({
      container: "map", style: baseStyle(), center: CH.center, zoom: CH.zoom,
      minZoom: 6.5, maxZoom: 19, maxBounds: BOUNDS, attributionControl: false,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false
    });
    mapA.touchZoomRotate.disableRotation();
    mapA.keyboard.disableRotation();
  } catch (err) {
    say("Ihr Browser kann die Karte leider nicht anzeigen.");
    return;
  }

  // Neues Bild als oberste Ebene hinlegen. Das alte bleibt sichtbar, bis das neue geladen ist (kein weisses Blitzen).
  function showOn(map, store, entry) {
    if (!map || !entry || !map.isStyleLoaded()) return false;
    var id = "y" + (++seq);
    map.addSource(id, { type: "raster", tiles: [tileUrl(entry)], tileSize: 256, minzoom: 0, maxzoom: entry.maxz });
    map.addLayer({ id: id, type: "raster", source: id, paint: { "raster-fade-duration": 0 } });
    store.push(id);
    while (store.length > 3) drop(map, store.shift());
    map.once("idle", function () {
      while (store.length > 1 && store[0] !== id && store.indexOf(id) > 0) drop(map, store.shift());
    });
    return true;
  }
  function drop(map, id) {
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
  }

  mapA.on("load", function () {
    showOn(mapA, layersA, HEUTE_KARTE);
    restoreFromHash();
  });

  /* ---------- Jahre pro Ort (nur echte Flüge und echte Kartenausgaben) ---------- */

  var cache = {};

  function identify(layer, lon, lat, offset) {
    var u = API + "/MapServer/identify?geometryType=esriGeometryPoint&geometry=" + lon + "," + lat +
      "&sr=4326&layers=all:" + layer + "&tolerance=0&mapExtent=0,0,1,1&imageDisplay=0,0,0&returnGeometry=false&lang=de&offset=" + offset;
    return fetch(u).then(function (r) {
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
        label: String(f), num: f, sub: a.colormode === "RGB" ? "Luftbild, farbig" : "Luftbild, schwarz-weiss",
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
    if (/^ta/.test(p)) return "Siegfriedkarte";
    if (/^lk/.test(p)) return "Landeskarte";
    return "Topographische Karte";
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
      out.push({ label: String(c.rel), num: c.rel, sub: mapName(c.p), layer: "ch.swisstopo.zeitreihen", time: y + "1231", ext: "png", maxz: 18 });
    });
    // gleiche Ausgabe nur einmal, die erste behalten
    var seen = {};
    out = out.filter(function (e) { var k = e.sub + e.label; if (seen[k]) return false; seen[k] = true; return true; });
    out.push(HEUTE_KARTE);
    return out;
  }

  function loadYears(lon, lat) {
    var key = lon.toFixed(3) + "," + lat.toFixed(3);
    state.place = [lon, lat];
    if (cache[key]) { applyLists(cache[key]); return; }
    state.loading = true;
    say("Jahre werden geladen …");
    Promise.all([
      identifyAll("ch.swisstopo.zeitreihen", lon, lat, 2),
      identifyAll("ch.swisstopo.swissimage-product.metadata", lon, lat)
    ]).then(function (res) {
      var lists = { k: mapYears(res[0]), l: airYears(res[1]) };
      cache[key] = lists;
      state.loading = false;
      say("");
      applyLists(lists);
    }).catch(function () {
      state.loading = false;
      say("Die Jahre konnten nicht geladen werden. Bitte später nochmals versuchen.");
    });
  }

  function nearest(list, num) {
    var best = 0, d = Infinity;
    list.forEach(function (e, n) { var x = Math.abs(e.num - num); if (x < d) { d = x; best = n; } });
    return best;
  }

  function applyLists(lists) {
    var old = cur();
    var oldA = cur("a"), oldB = cur("b");
    state.lists = lists;
    var list = lists[state.kind];
    if (pendingHash) { useHashSelection(); return; }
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

    el.hint.hidden = has;
    if (!has) {
      el.hint.textContent = state.place
        ? (state.kind === "k" ? "Für diesen Ort gibt es hier keine alten Karten." : "Für diesen Ort gibt es hier keine Luftbilder.")
        : "Geben Sie oben Ihre Adresse ein. Dann schieben Sie hier durch die Zeit.";
    }
    el.reiseBox.hidden = !has || vergl;
    el.verglBox.hidden = !has || !vergl;
    el.split.hidden = !has || !vergl;
    el.mapB.hidden = !has || !vergl;
    el.badgeL.hidden = !has || !vergl;
    el.badgeR.hidden = !has;

    [el.tI, el.tA, el.tB].forEach(function (s) { s.max = Math.max(0, list.length - 1); });
    if (!has) { setHash(); return; }

    el.tI.value = state.i; el.tA.value = state.a; el.tB.value = state.b;
    el.first.textContent = list[0].label;
    el.last.textContent = list[list.length - 1].label;

    var ei = cur(), ea = cur("a"), eb = cur("b");
    el.tIval.textContent = ei.label; el.tI.setAttribute("aria-valuetext", ei.label + ", " + ei.sub);
    el.tAval.textContent = ea.label; el.tA.setAttribute("aria-valuetext", ea.label + ", " + ea.sub);
    el.tBval.textContent = eb.label; el.tB.setAttribute("aria-valuetext", eb.label + ", " + eb.sub);

    var right = vergl ? eb : ei;
    badge(el.badgeR, right);
    if (vergl) {
      badge(el.badgeL, ea);
      ensureMapB();
      if ((force || shown.b !== ea) && showOn(mapB, layersB, ea)) shown.b = ea;
      applySplit();
    }
    if ((force || shown.a !== right) && showOn(mapA, layersA, right)) shown.a = right;
    setHash();
  }

  function badge(node, e) {
    node.textContent = e.label;
    var s = document.createElement("small");
    s.textContent = e.sub;
    node.appendChild(s);
  }

  function ensureMapB() {
    if (mapB) { mapB.resize(); syncB(); return; }
    el.mapB.hidden = false;
    mapB = new maplibregl.Map({
      container: "mapB", style: baseStyle(), center: mapA.getCenter(), zoom: mapA.getZoom(),
      interactive: false, attributionControl: false, renderWorldCopies: false
    });
    mapB.on("load", function () { shown.b = null; render(true); });
    if (markerA) markerB = new maplibregl.Marker({ color: "#1673BD" }).setLngLat(markerA.getLngLat()).addTo(mapB);
  }
  function syncB() {
    if (mapB) mapB.jumpTo({ center: mapA.getCenter(), zoom: mapA.getZoom() });
  }
  mapA.on("move", syncB);

  function applySplit() {
    el.split.style.left = state.split + "%";
    el.mapB.style.clipPath = "inset(0 " + (100 - state.split) + "% 0 0)";
    el.knob.setAttribute("aria-valuenow", String(Math.round(state.split)));
  }

  function say(t) { el.status.textContent = t; }

  /* ---------- Bedienung ---------- */

  function debounce(fn, ms) {
    var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); };
  }
  var renderSoon = debounce(function () { render(false); }, 90);

  el.tI.addEventListener("input", function () { state.i = Number(el.tI.value); el.tIval.textContent = cur().label; renderSoon(); });
  el.tA.addEventListener("input", function () { state.a = Number(el.tA.value); el.tAval.textContent = cur("a").label; renderSoon(); });
  el.tB.addEventListener("input", function () { state.b = Number(el.tB.value); el.tBval.textContent = cur("b").label; renderSoon(); });

  function setMode(m) {
    state.mode = m;
    el.mReise.setAttribute("aria-pressed", String(m === "reise"));
    el.mVergl.setAttribute("aria-pressed", String(m === "vergl"));
    render(false);
  }
  el.mReise.addEventListener("click", function () { setMode("reise"); });
  el.mVergl.addEventListener("click", function () { setMode("vergl"); });

  function setKind(k) {
    if (state.kind === k) return;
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
    var tr = el.zoom.parentNode;
    el.zoom.style.setProperty("--len", Math.max(80, tr.clientHeight - 4) + "px");
  }
  window.addEventListener("resize", function () { sizeZoom(); if (mapB) mapB.resize(); });
  sizeZoom();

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
    if (mapA.getZoom() < 12) return;
    var c = mapA.getCenter();
    if (!state.place || dist(state.place, [c.lng, c.lat]) > 1500) loadYears(c.lng, c.lat);
  }, 600));
  function dist(p, q) {
    var dx = (p[0] - q[0]) * 111320 * Math.cos(p[1] * Math.PI / 180), dy = (p[1] - q[1]) * 110540;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* ---------- Adresssuche ---------- */

  var TYPES = { address: "Adresse", gg25: "Gemeinde", zipcode: "Postleitzahl", gazetteer: "Ort oder Flurname", district: "Bezirk", kantone: "Kanton", parcel: "Grundstück" };
  var ZOOMS = { address: 16.3, parcel: 16.3, gazetteer: 15, zipcode: 14, gg25: 13.5, district: 11, kantone: 9 };
  var hits = [], active = -1, lastQ = "";

  function plain(html) {
    var doc = new DOMParser().parseFromString(String(html).replace(/\s*<b>/, ", <b>"), "text/html"); return doc.body.textContent || "";
  }

  var search = debounce(function () {
    var q = el.q.value.trim();
    if (q.length < 2) { showHits([]); return; }
    lastQ = q;
    fetch(API + "/SearchServer?searchText=" + encodeURIComponent(q) + "&type=locations&sr=4326&limit=8&lang=de")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (q !== lastQ) return;
        showHits((j.results || []).map(function (h) { return h.attrs; }));
      })
      .catch(function () { say("Die Suche geht gerade nicht. Bitte später nochmals versuchen."); });
  }, 220);

  function showHits(list) {
    hits = list; active = -1;
    el.hits.innerHTML = "";
    list.forEach(function (h, n) {
      var li = document.createElement("li");
      li.id = "hit" + n; li.setAttribute("role", "option"); li.setAttribute("aria-selected", "false");
      li.textContent = plain(h.label);
      var s = document.createElement("small"); s.textContent = TYPES[h.origin] || ""; li.appendChild(s);
      li.addEventListener("click", function () { choose(n); });
      el.hits.appendChild(li);
    });
    el.hits.hidden = !list.length;
    el.q.setAttribute("aria-expanded", String(!!list.length));
  }

  function choose(n) {
    var h = hits[n];
    if (!h) return;
    el.q.value = plain(h.label);
    showHits([]);
    el.q.blur();
    var ll = [Number(h.lon), Number(h.lat)];
    var z = ZOOMS[h.origin] || 15;
    mapA.flyTo({ center: ll, zoom: z, duration: REDUCED ? 0 : 1400 });
    if (markerA) markerA.remove();
    if (markerB) markerB.remove();
    markerA = h.origin === "address" || h.origin === "parcel" ? new maplibregl.Marker({ color: "#1673BD" }).setLngLat(ll).addTo(mapA) : null;
    markerB = markerA && mapB ? new maplibregl.Marker({ color: "#1673BD" }).setLngLat(ll).addTo(mapB) : null;
    loadYears(ll[0], ll[1]);
  }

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
    if (hits.length) { choose(active >= 0 ? active : 0); return; }
    var q = el.q.value.trim();
    if (q.length < 2) return;
    fetch(API + "/SearchServer?searchText=" + encodeURIComponent(q) + "&type=locations&sr=4326&limit=8&lang=de")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        hits = (j.results || []).map(function (h) { return h.attrs; });
        if (hits.length) choose(0); else say("Diese Adresse haben wir nicht gefunden. Bitte mit Ort versuchen.");
      });
  });
  document.addEventListener("click", function (ev) { if (!el.form.contains(ev.target)) showHits([]); });

  /* ---------- Link zum Teilen (im Adressfeld des Browsers) ---------- */

  var pendingHash = null;
  function setHash() {
    if (!mapA.isStyleLoaded()) return;
    var c = mapA.getCenter(), p = new URLSearchParams();
    p.set("z", mapA.getZoom().toFixed(1)); p.set("lat", c.lat.toFixed(5)); p.set("lon", c.lng.toFixed(5));
    p.set("art", state.kind === "k" ? "karte" : "luftbild");
    if (state.lists[state.kind].length) {
      if (state.mode === "vergl") p.set("vergleich", cur("a").label + "," + cur("b").label);
      else p.set("jahr", cur().label);
    }
    history.replaceState(null, "", "#" + p.toString());
  }
  function restoreFromHash() {
    var p = new URLSearchParams(location.hash.slice(1));
    var lat = Number(p.get("lat")), lon = Number(p.get("lon")), z = Number(p.get("z"));
    if (!lat || !lon) return;
    pendingHash = p;
    if (p.get("art") === "luftbild") { state.kind = "l"; el.kK.setAttribute("aria-pressed", "false"); el.kL.setAttribute("aria-pressed", "true"); }
    if (p.get("vergleich")) setMode("vergl");
    mapA.jumpTo({ center: [lon, lat], zoom: z || 16 });
    loadYears(lon, lat);
  }
  function useHashSelection() {
    var p = pendingHash; pendingHash = null;
    var list = state.lists[state.kind];
    var byLabel = function (l, d) { var n = list.findIndex(function (e) { return e.label === l; }); return n >= 0 ? n : d; };
    state.i = byLabel(p.get("jahr"), list.length - 1);
    var v = (p.get("vergleich") || "").split(",");
    state.a = byLabel(v[0], 0); state.b = byLabel(v[1], list.length - 1);
    render(true);
  }

  /* ---------- Über diese Seite ---------- */
  el.aboutBtn.addEventListener("click", function () {
    if (el.about.showModal) el.about.showModal(); else el.about.setAttribute("open", "");
  });
})();
