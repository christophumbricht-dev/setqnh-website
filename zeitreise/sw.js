/* Zeitreise Schweiz: Speicher für Kartenbilder.
   Alte Karten und Luftbilder ändern sich nie. Darum hält dieser Speicher sie länger als der Browser
   (swisstopo erlaubt nur eine Stunde) und gibt sie beim nächsten Mal sofort heraus.
   Nur Kacheln von wmts.geo.admin.ch, sonst nichts. Jeden Monat ein frischer Speicher. */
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

var puts = 0;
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
  if (url.hostname !== "wmts.geo.admin.ch") return;
  // «heute» (current) kann sich ändern: nur eine Woche lang aus dem Speicher
  var current = url.pathname.indexOf("/default/current/") > 0;
  ev.respondWith(caches.open(cacheName()).then(function (cache) {
    return cache.match(req.url).then(function (hit) {
      if (hit) {
        var age = Date.now() - Number(hit.headers.get("x-zr-zeit") || 0);
        if (!current || age < 7 * 864e5) return hit;
      }
      return fetch(req.url, { mode: "cors", credentials: "omit" }).then(function (res) {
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
  }).catch(function () { return fetch(req); }));
});
