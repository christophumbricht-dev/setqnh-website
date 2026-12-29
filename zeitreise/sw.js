/* Zeitreise Schweiz: Speicher für Kartenbilder.
   Alte Karten und Luftbilder ändern sich nie. Darum hält dieser Speicher sie länger als der Browser
   (swisstopo erlaubt nur eine Stunde) und gibt sie beim nächsten Mal sofort heraus.
   Nur Kacheln von wmts.geo.admin.ch und die Programme dieser Seite. Jeden Monat ein frischer Speicher. */
"use strict";

var PREFIX = "zr-kacheln-";
var MAX = 4000; // etwa 120 MB

function cacheName() {
  var d = new Date();
  return PREFIX + d.getFullYear() + "-" + (d.getMonth() + 1);
}

self.addEventListener("install", function () { self.skipWaiting(); });

self.addEventListener("activate", function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== cacheName(); })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

var SHELL = "zr-seite";
function shell(req, url) {
  return caches.open(SHELL).then(function (cache) {
    return cache.match(req.url).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          cache.keys().then(function (keys) { // alte Fassungen derselben Datei wegräumen
            return Promise.all(keys.filter(function (k) { return new URL(k.url).pathname === url.pathname; }).map(function (k) { return cache.delete(k); }));
          }).then(function () { return cache.put(req.url, copy); }).catch(function () {});
        }
        return res;
      });
    });
  }).catch(function () { return fetch(req); });
}

var puts = 0, tidy = false;
function old() { // Speicher früherer Monate wegräumen, auch ohne neue Fassung dieser Datei
  return caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== cacheName(); }).map(function (k) { return caches.delete(k); })); });
}
function trim(cache) {
  return cache.keys().then(function (keys) {
    if (keys.length <= MAX) return;
    return Promise.all(keys.slice(0, keys.length - MAX).map(function (k) { return cache.delete(k); }));
  });
}

self.addEventListener("fetch", function (ev) {
  var req = ev.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  // Die Programme der Seite tragen eine Versionsnummer (?v=…) und ändern sich darum nie: beim zweiten Besuch sofort da.
  // index.html kommt immer frisch vom Server, eine neue Fassung ist also gleich sichtbar.
  if (url.origin === self.location.origin && /^\?v=[\w.]+$/.test(url.search)) { ev.respondWith(shell(req, url)); return; }
  if (url.hostname !== "wmts.geo.admin.ch") return;
  // «heute» (current) kann sich ändern: nur eine Woche lang aus dem Speicher
  if (!tidy) { tidy = true; ev.waitUntil(old().catch(function () {})); }
  var current = url.pathname.indexOf("/default/current/") > 0;
  ev.respondWith(caches.open(cacheName()).then(function (cache) {
    return cache.match(req.url).then(function (hit) {
      if (hit) {
        var age = Date.now() - Number(hit.headers.get("x-zr-zeit") || 0);
        if (!current || age < 7 * 864e5) return hit;
      }
      return fetch(req.url, { mode: "cors", credentials: "omit", signal: req.signal }).then(function (res) {
        if (res.ok && res.status === 200) {
          var copy = res.clone();
          ev.waitUntil(copy.blob().then(function (body) {
            var h = new Headers(copy.headers);
            h.set("x-zr-zeit", String(Date.now()));
            return cache.put(req.url, new Response(body, { status: 200, headers: h }));
          }).then(function () { if (++puts % 200 === 0) return trim(cache); }).catch(function () {}));
        }
        return res;
      }).catch(function (err) {
        if (hit) return hit;
        throw err;
      });
    });
  }).catch(function (err) { if (req.signal && req.signal.aborted) throw err; return fetch(req); }));
});
