/* Kurze Hinweise beim Darüberfahren mit der Maus (Laptop), in der gewählten Sprache.
   Sie erklären, was ein Knopf macht. Am Handy erscheinen sie nicht, dort stehen die Namen unter den Symbolen. */
(function () {
  var TIPS = {
    de: { playBtn: "Alle Jahre nacheinander zeigen", shareBtn: "Link zu diesem Bild teilen", discoverBtn2: "Orte, an denen sich viel verändert hat",
          hideBtn: "Bedienung ausblenden, nur das Bild zeigen", prev: "Ein Jahr zurück", next: "Ein Jahr vor", zIn: "Näher heran", zOut: "Weiter weg",
          badge: "Jahr aus der Liste wählen", kK: "Alte Karten zeigen", kL: "Luftbilder zeigen", orderBtn: "Diesen Ausschnitt als Bild bestellen",
          mReise: "Durch die Jahre schieben", mVergl: "Zwei Jahre nebeneinander vergleichen" },
    fr: { playBtn: "Montrer toutes les années à la suite", shareBtn: "Partager le lien de cette image", discoverBtn2: "Lieux qui ont beaucoup changé",
          hideBtn: "Masquer les commandes, image seule", prev: "Une année en arrière", next: "Une année en avant", zIn: "Plus près", zOut: "Plus loin",
          badge: "Choisir l'année dans la liste", kK: "Afficher les anciennes cartes", kL: "Afficher les images aériennes", orderBtn: "Commander ce cadrage en image",
          mReise: "Faire défiler les années", mVergl: "Comparer deux années côte à côte" },
    it: { playBtn: "Mostrare tutti gli anni di seguito", shareBtn: "Condividere il link di questa immagine", discoverBtn2: "Luoghi molto cambiati",
          hideBtn: "Nascondere i comandi, solo l'immagine", prev: "Un anno indietro", next: "Un anno avanti", zIn: "Più vicino", zOut: "Più lontano",
          badge: "Scegliere l'anno dall'elenco", kK: "Mostrare le carte storiche", kL: "Mostrare le immagini aeree", orderBtn: "Ordinare questo riquadro come quadro",
          mReise: "Scorrere gli anni", mVergl: "Confrontare due anni affiancati" }
  };
  function set(el, txt) { if (el && txt && el.getAttribute("data-tip") !== txt) { el.setAttribute("data-tip", txt); el.removeAttribute("title"); } }
  function apply() {
    var t = TIPS[(document.documentElement.lang || "de").slice(0, 2)] || TIPS.de;
    ["playBtn", "shareBtn", "discoverBtn2", "hideBtn", "zIn", "zOut", "kK", "kL", "orderBtn", "mReise", "mVergl"].forEach(function (id) { set(document.getElementById(id), t[id]); });
    Array.prototype.forEach.call(document.querySelectorAll(".step"), function (b) { set(b, b.getAttribute("data-d") === "-1" ? t.prev : t.next); });
    set(document.getElementById("badgeR"), t.badge); set(document.getElementById("badgeL"), t.badge);
  }
  apply();
  if (window.MutationObserver) new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  document.addEventListener("zr-ready", apply);
  setTimeout(apply, 1500); // der Bestellknopf kommt erst mit order.js
})();

/* Laptop: Jahr wählen als Walze, mittig über der weissen Jahreszahl */
(function () {
  var d = document.getElementById("pick"), list = document.getElementById("pickList");
  if (!d || !list) return;
  var wide = window.matchMedia("(min-width:1100px) and (min-height:600px)");
  var from = null, ROW = 44;
  ["badgeL", "badgeR"].forEach(function (id) {
    var b = document.getElementById(id);
    if (b) b.addEventListener("click", function () { from = b; }, true);
  });
  function shade() {
    var mid = list.scrollTop + list.clientHeight / 2;
    Array.prototype.forEach.call(list.children, function (b) {
      var k = (b.offsetTop + ROW / 2 - mid) / ROW, a = Math.min(Math.abs(k), 3.5);
      b.style.transform = "perspective(240px) rotateX(" + (-k * 16) + "deg) scale(" + (1 - a * 0.07) + ")";
      b.style.opacity = String(Math.max(0.12, 1 - a * 0.24));
      b.classList.toggle("mid", a < 0.5);
    });
  }
  var raf = 0;
  list.addEventListener("scroll", function () { if (!d.classList.contains("wheel") || raf) return; raf = requestAnimationFrame(function () { raf = 0; shade(); }); });
  function place() {
    if (!d.open) { d.classList.remove("wheel"); d.style.left = d.style.top = ""; return; }
    if (!wide.matches || !from || from.hidden) return;
    d.classList.add("wheel");
    var r = from.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight;
    var x = Math.round(r.left + r.width / 2 - w / 2);
    x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
    var y = r.top > window.innerHeight / 2 ? r.top - h - 10 : r.bottom + 10;
    d.style.left = x + "px"; d.style.top = Math.max(8, Math.round(y)) + "px";
    var cur = list.querySelector("[aria-current]");
    list.scrollTop = cur ? cur.offsetTop - (list.clientHeight - ROW) / 2 : 0;
    shade();
    if (cur) cur.focus({ preventScroll: true });
  }
  new MutationObserver(place).observe(d, { attributes: true, attributeFilter: ["open"] });
  d.addEventListener("click", function (e) { if (e.target === d && d.classList.contains("wheel")) d.close(); });
})();

/* Laptop: «Alte Karten / Luftbilder» oben neben «Zeitreise / Vergleich», damit unten mehr Platz bleibt */
(function () {
  var kind = document.getElementById("kindSeg"), top = document.querySelector(".topstack");
  if (!kind || !top) return;
  var home = document.createComment("kindSeg"), wide = window.matchMedia("(min-width:1100px) and (min-height:600px)");
  function sync() {
    if (wide.matches) { if (kind.parentNode !== top) { if (!home.parentNode) kind.parentNode.insertBefore(home, kind); top.appendChild(kind); } }
    else if (home.parentNode && kind.parentNode === top) home.parentNode.insertBefore(kind, home);
  }
  // erst verschieben, wenn der Bestellknopf hinter dem Umschalter eingesetzt ist
  var tries = 0;
  (function wait() { if (document.getElementById("orderBtn") || ++tries > 40) { sync(); (wide.addEventListener ? wide.addEventListener("change", sync) : wide.addListener(sync)); } else setTimeout(wait, 150); })();
})();

/* Jedes Fenster bekommt oben rechts ein X. Ein Tippen neben das Fenster schliesst es auch. */
(function () {
  var LBL = { de: "Schliessen", fr: "Fermer", it: "Chiudi" };
  var X = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  function lang() { return LBL[(document.documentElement.lang || "de").slice(0, 2)] || LBL.de; }
  function add(d) {
    if (d.querySelector(":scope > .dlg-x")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "dlg-x"; b.innerHTML = X; b.setAttribute("aria-label", lang());
    b.addEventListener("click", function () { d.close(); });
    d.insertBefore(b, d.firstChild);
    d.addEventListener("click", function (e) {
      if (e.target !== d || d.classList.contains("wheel")) return;
      var r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
  }
  function all() { Array.prototype.forEach.call(document.querySelectorAll("dialog"), add); }
  all();
  new MutationObserver(all).observe(document.body, { childList: true });
  new MutationObserver(function () { Array.prototype.forEach.call(document.querySelectorAll(".dlg-x"), function (b) { b.setAttribute("aria-label", lang()); }); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
