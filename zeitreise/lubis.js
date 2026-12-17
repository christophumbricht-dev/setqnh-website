/* Zeitreise Schweiz: einzelne historische Luftbilder (LUBIS) von swisstopo.
   swisstopo stellt jedes entzerrte Foto als «Cloud Optimized GeoTIFF» bereit (data.geo.admin.ch, offen, CORS erlaubt).
   Wir lesen davon nur den Ausschnitt und die Auflösung, die gerade gebraucht werden (HTTP-Range), lassen die
   JPEG-Kacheln vom Browser dekodieren und legen das Ergebnis als Bild auf die Karte. Keine fremde Bibliothek. */
(function () {
  "use strict";

  var STAC = "https://data.geo.admin.ch/api/stac/v1/search";
  var COLLECTIONS = ["ch.swisstopo.lubis-luftbilder_schwarzweiss", "ch.swisstopo.lubis-luftbilder_farbe"];

  /* ---------- Schweizer Koordinaten (LV95) <-> WGS84, Näherungsformeln von swisstopo (etwa 1 m genau) ---------- */
  function toLV95(lon, lat) {
    var p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
    return [
      2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l,
      1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p
    ];
  }
  function toWGS(e, n) {
    var y = (e - 2600000) / 1e6, x = (n - 1200000) / 1e6;
    var l = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
    var p = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x * x * x;
    return [l * 100 / 36, p * 100 / 36];
  }

  /* ---------- Fotos an einem Ort suchen ---------- */
  // Pro Jahr ein Foto: das, dessen Bildmitte am nächsten beim Ort liegt (dort ist es am schärfsten).
  var found = {};
  function find(lon, lat) {
    var key = lon.toFixed(3) + "," + lat.toFixed(3);
    if (!found[key]) {
      found[key] = search(lon, lat);
      found[key].catch(function () { delete found[key]; });
    }
    return found[key];
  }
  function search(lon, lat) {
    var d = 0.0003;
    var url = STAC + "?collections=" + COLLECTIONS.join(",") + "&bbox=" + [lon - d, lat - d, lon + d, lat + d].join(",") + "&limit=100";
    var items = [];
    function page(u, n) {
      // swisstopo antwortet manchmal sehr langsam: nach 15 s aufgeben, die Seite läuft ohne Einzelfotos weiter
      var ac = window.AbortController ? new AbortController() : null;
      var timer = ac && setTimeout(function () { ac.abort(); }, 15000);
      return fetch(u, ac ? { signal: ac.signal } : {}).then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error("STAC " + r.status); return r.json(); }).then(function (j) {
        items = items.concat(j.features || []);
        var next = (j.links || []).filter(function (l) { return l.rel === "next"; })[0];
        if (next && n < 8) return page(next.href, n + 1);
      });
    }
    return page(url, 0).then(function () {
      var best = {};
      items.forEach(function (f) {
        var op = null;
        Object.keys(f.assets || {}).forEach(function (k) { if (/_op_2056\.tif$/.test(k)) op = f.assets[k].href; });
        if (!op || !f.properties || !f.properties.datetime) return;
        var y = Number(f.properties.datetime.slice(0, 4));
        // Der Ort muss im Bild liegen, möglichst weit weg vom Rand (dort ist das Foto am schärfsten und ganz)
        var ring = f.geometry && f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : null;
        if (!ring || !inside(lon, lat, ring)) return;
        var score = edgeDist(lon, lat, ring);
        if (score < 150) return;
        if (!best[y] || score > best[y].score) best[y] = { score: score, f: f, op: op };
      });
      return Object.keys(best).map(Number).sort(function (a, b) { return a - b; }).map(function (y) {
        var f = best[y].f, dt = f.properties.datetime.slice(0, 10).split("-");
        return {
          label: String(y), num: y, src: "lubis", url: best[y].op,
          date: dt[2] + "." + dt[1] + "." + dt[0], color: /farbe/.test(f.collection || ""),
          subKey: /farbe/.test(f.collection || "") ? "photo_rgb" : "photo_bw",
          layer: "lubis", time: f.id, maxz: 20
        };
      });
    });
  }

  function inside(x, y, ring) {
    var c = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function edgeDist(x, y, ring) { // kleinster Abstand zum Rand, in Metern ungefähr
    var k = Math.cos(y * Math.PI / 180), best = Infinity;
    for (var i = 0; i < ring.length - 1; i++) {
      var ax = ring[i][0] * k, ay = ring[i][1], bx = ring[i + 1][0] * k, by = ring[i + 1][1], px = x * k, py = y;
      var dx = bx - ax, dy = by - ay, t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1);
      t = Math.max(0, Math.min(1, t));
      best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return best * 111000;
  }

  /* ---------- GeoTIFF-Kopf lesen ---------- */
  var heads = {};
  function range(url, from, len) {
    return fetch(url, { headers: { Range: "bytes=" + from + "-" + (from + len - 1) } }).then(function (r) {
      if (r.status !== 206 && r.status !== 200) throw new Error("Range " + r.status);
      return r.arrayBuffer();
    });
  }
  var TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 11: 4, 12: 8, 16: 8 };
  function head(url) {
    if (heads[url]) return heads[url];
    heads[url] = range(url, 0, 65536).then(function (buf) {
      var chunks = [{ from: 0, buf: buf }];
      function bytes(off, len) { // aus dem bereits geladenen Kopf, sonst nachladen
        for (var i = 0; i < chunks.length; i++) {
          var c = chunks[i];
          if (off >= c.from && off + len <= c.from + c.buf.byteLength) return Promise.resolve(new DataView(c.buf, off - c.from, len));
        }
        return range(url, off, Math.max(len, 4096)).then(function (b) { chunks.push({ from: off, buf: b }); return new DataView(b, 0, len); });
      }
      var dv0 = new DataView(buf);
      var le = dv0.getUint16(0) === 0x4949;
      if (dv0.getUint16(2, le) !== 42) throw new Error("Kein klassisches TIFF");
      var ifds = [];
      function readIfd(off) {
        if (!off) return Promise.resolve();
        return bytes(off, 2).then(function (d) {
          var cnt = d.getUint16(0, le);
          return bytes(off + 2, cnt * 12 + 4);
        }).then(function (d) {
          var cnt = (d.byteLength - 4) / 12, tags = {}, waits = [];
          for (var i = 0; i < cnt; i++) {
            (function (p) {
              var tag = d.getUint16(p, le), typ = d.getUint16(p + 2, le), n = d.getUint32(p + 4, le);
              var size = (TYPE_SIZE[typ] || 1) * n;
              var get = function (v) {
                var out = [];
                for (var k = 0; k < n; k++) {
                  var q = k * (TYPE_SIZE[typ] || 1);
                  out.push(typ === 3 ? v.getUint16(q, le) : typ === 4 ? v.getUint32(q, le) : typ === 12 ? v.getFloat64(q, le) : typ === 16 ? Number(v.getBigUint64(q, le)) : v.getUint8(q));
                }
                return out;
              };
              if (tag === 347) { // JPEGTables: Rohbytes
                waits.push(bytes(d.getUint32(p + 8, le), n).then(function (v) { tags[tag] = new Uint8Array(v.buffer, v.byteOffset, n).slice(); }));
              } else if (size <= 4) {
                tags[tag] = get(new DataView(d.buffer, d.byteOffset + p + 8, 4));
              } else {
                waits.push(bytes(d.getUint32(p + 8, le), size).then(function (v) { tags[tag] = get(v); }));
              }
            })(i * 12);
          }
          var next = d.getUint32(cnt * 12, le);
          return Promise.all(waits).then(function () { ifds.push(tags); return readIfd(next); });
        });
      }
      return readIfd(dv0.getUint32(4, le)).then(function () {
        var t0 = ifds[0], scale = t0[33550], tie = t0[33922];
        if (!scale || !tie) throw new Error("Ohne Georeferenz");
        var levels = ifds.filter(function (t) { return t[322] && t[324] && !(t[254] && (t[254][0] & 4)); }).map(function (t) {
          return {
            w: t[256][0], h: t[257][0], tw: t[322][0], th: t[323][0], off: t[324], cnt: t[325],
            tables: t[347] || null, spp: (t[277] || [1])[0], photo: (t[262] || [1])[0],
            res: scale[0] * t0[256][0] / t[256][0]
          };
        });
        return { x0: tie[3] - tie[0] * scale[0], y0: tie[4] + tie[1] * scale[1], levels: levels, w: t0[256][0], h: t0[257][0], px: scale[0] };
      });
    });
    heads[url].catch(function () { delete heads[url]; });
    return heads[url];
  }

  /* ---------- JPEG-Kachel dekodieren ---------- */
  function tileBitmap(url, lv, idx) {
    var off = lv.off[idx], len = lv.cnt[idx];
    if (!len) return Promise.resolve(null);
    return range(url, off, len).then(function (b) {
      var data = new Uint8Array(b), parts;
      if (lv.tables && lv.tables.length > 4) {
        // Tabellen (ohne Ende-Marke) + Kachel (ohne Start-Marke) = ein vollständiges JPEG
        parts = [lv.tables.subarray(0, lv.tables.length - 2), data.subarray(2)];
      } else parts = [data];
      if (lv.photo === 2 && lv.spp === 3) {
        // RGB ohne Farbumrechnung: Adobe-Marke einfügen, sonst würde der Browser die Farben falsch umrechnen
        var adobe = new Uint8Array([0xFF, 0xEE, 0, 14, 0x41, 0x64, 0x6F, 0x62, 0x65, 0, 100, 0, 0, 0, 0, 0]);
        var first = parts[0];
        parts = [first.subarray(0, 2), adobe, first.subarray(2)].concat(parts.slice(1));
      }
      return createImageBitmap(new Blob(parts, { type: "image/jpeg" }));
    }).catch(function () { return null; });
  }

  /* ---------- Ausschnitt für die aktuelle Ansicht zeichnen ---------- */
  // bounds: [west, south, east, north] in WGS84. pxWidth: Bildschirmbreite in Gerätepixeln.
  function render(url, bounds, pxWidth) {
    return head(url).then(function (H) {
      var corners = [toLV95(bounds[0], bounds[1]), toLV95(bounds[2], bounds[1]), toLV95(bounds[2], bounds[3]), toLV95(bounds[0], bounds[3])];
      var e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
      corners.forEach(function (c) { e0 = Math.min(e0, c[0]); e1 = Math.max(e1, c[0]); n0 = Math.min(n0, c[1]); n1 = Math.max(n1, c[1]); });
      var mx = (e1 - e0) * 0.25, my = (n1 - n0) * 0.25; // etwas Rand, damit kleines Verschieben nicht sofort nachlädt
      e0 -= mx; e1 += mx; n0 -= my; n1 += my;
      // auf das Foto begrenzen
      var ix1 = H.x0 + H.w * H.px, iy0 = H.y0 - H.h * H.px;
      e0 = Math.max(e0, H.x0); e1 = Math.min(e1, ix1); n0 = Math.max(n0, iy0); n1 = Math.min(n1, H.y0);
      if (e1 <= e0 || n1 <= n0) return null;
      // gröbste Stufe, die noch scharf genug ist
      var want = (e1 - e0) / Math.min(2600, pxWidth * 1.5);
      var lv = H.levels[0];
      H.levels.forEach(function (l) { if (l.res <= want * 1.15 && l.res > lv.res) lv = l; });
      var c0 = Math.floor((e0 - H.x0) / lv.res), c1 = Math.ceil((e1 - H.x0) / lv.res);
      var r0 = Math.floor((H.y0 - n1) / lv.res), r1 = Math.ceil((H.y0 - n0) / lv.res);
      c0 = Math.max(0, c0); r0 = Math.max(0, r0); c1 = Math.min(lv.w, c1); r1 = Math.min(lv.h, r1);
      var tx0 = Math.floor(c0 / lv.tw), tx1 = Math.floor((c1 - 1) / lv.tw), ty0 = Math.floor(r0 / lv.th), ty1 = Math.floor((r1 - 1) / lv.th);
      var across = Math.ceil(lv.w / lv.tw);
      var jobs = [];
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) jobs.push([tx, ty]);
      var canvas = document.createElement("canvas");
      canvas.width = c1 - c0; canvas.height = r1 - r0;
      var ctx = canvas.getContext("2d");
      // höchstens 8 Kacheln gleichzeitig
      var i = 0;
      function worker() {
        if (i >= jobs.length) return Promise.resolve();
        var j = jobs[i++];
        return tileBitmap(url, lv, j[1] * across + j[0]).then(function (bmp) {
          if (bmp) { ctx.drawImage(bmp, j[0] * lv.tw - c0, j[1] * lv.th - r0); if (bmp.close) bmp.close(); }
          return worker();
        });
      }
      var ws = []; for (var k = 0; k < 8; k++) ws.push(worker());
      return Promise.all(ws).then(function () {
        // schwarzer Rand ausserhalb des Fotos wird durchsichtig
        var img = ctx.getImageData(0, 0, canvas.width, canvas.height), p = img.data;
        for (var q = 0; q < p.length; q += 4) if (p[q] < 6 && p[q + 1] < 6 && p[q + 2] < 6) p[q + 3] = 0;
        ctx.putImageData(img, 0, 0);
        var E0 = H.x0 + c0 * lv.res, E1 = H.x0 + c1 * lv.res, N1 = H.y0 - r0 * lv.res, N0 = H.y0 - r1 * lv.res;
        // als Leinwand übergeben (kein Umweg über PNG, das wäre am Handy langsam)
        return { canvas: canvas, coordinates: [toWGS(E0, N1), toWGS(E1, N1), toWGS(E1, N0), toWGS(E0, N0)], cover: [E0, N0, E1, N1], res: lv.res };
      });
    });
  }

  window.ZR_LUBIS = { find: find, render: render, toLV95: toLV95, toWGS: toWGS };
})();
