// CluPdraft test: a club tries the whole flow on the phone (club, event, drafts, photos, inbox, plan, feedback).
// Nothing is posted. Club and event data stay in this browser (localStorage); photos only in memory.
// The Edge Function «clupdraft» (QNH Core) calls Claude and keeps only the daily cost and the feedback.

const API = "https://ermlfcvlaxaruhxczfek.supabase.co/functions/v1/clupdraft";
const KEY = "clupdraft-test-v1";
const STEPS = ["start", "verein", "anlass", "entwurf", "fotos", "posteingang", "plan", "feedback", "danke"];
const KINDS = ["Turnverein", "Fussballclub", "Musikgesellschaft", "Chor", "Guggenmusik oder Fasnacht", "Frauen- oder Männerverein", "Dorf- oder Quartierverein", "Schützen", "Natur- und Vogelschutz", "Modellflug", "Anderer Verein"];

const app = document.getElementById("app");
const blank = () => ({
  step: "start", startedAt: Date.now(), times: {},
  club: { name: "", kind: "", place: "", anrede: "du", emojis: "wenige", about: "", regular: "", contact: "", hashtags: "" },
  event: { title: "", date: "", time: "", place: "", details: "" },
  drafts: null, tab: "instagram", approved: {}, rewrites: 0, edits: 0,
  review: null, notes: "", chosen: [], skipped: [], comments: [], replies: {}, sent: {}, feedback: {},
});
let S;
try { S = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) ?? "null") }; } catch { S = blank(); }
let photos = []; // { id, url, data } in memory only
let busy = null, err = null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: fine */ } };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (n) => (String(n).match(/\b\p{L}/gu) ?? ["?"]).slice(0, 2).join("").toUpperCase();
const handle = () => S.club.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 28) || "verein";
const tags = (list) => (list ?? []).map((t) => "#" + String(t).replace(/^#/, "")).join(" ");
const fmtDay = (iso, add = 0) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? ""); if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + add, 12));
  return d.toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
};

async function call(op, body, label) {
  busy = label; err = null; render();
  try {
    const r = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, club: S.club, event: S.event, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Die Verbindung hat nicht geklappt. Bitte nochmals versuchen.");
    return j;
  } catch (e) {
    err = e instanceof TypeError ? "Keine Verbindung. Bist du online? Bitte nochmals versuchen." : e.message;
    return null;
  } finally { busy = null; }
}

function go(step, fromHistory = false) {
  const now = Date.now();
  S.times[S.step] = (S.times[S.step] ?? 0) + Math.round((now - (S.enteredAt ?? now)) / 1000);
  S.step = step; S.enteredAt = now; err = null; save(); render(); window.scrollTo(0, 0);
  if (!fromHistory) history.pushState({ step }, "");
}
// the phone's back gesture moves one step back instead of leaving the page
window.addEventListener("popstate", (e) => { if (e.state?.step && STEPS.includes(e.state.step)) go(e.state.step, true); });

// ---------- views ----------
function shell(inner, dock = "") {
  const i = STEPS.indexOf(S.step), total = STEPS.length - 2;
  const show = i > 0 && i <= total;
  return `<header class="top"><div class="in"><img src="icon.svg" alt=""><b>CluPdraft</b>${show ? `<span class="step">Schritt ${i} von ${total}</span>` : `<span class="step">Test</span>`}</div>
    <div class="bar"><i style="width:${Math.max(0, Math.min(100, (i / (total + 1)) * 100))}%"></i></div></header>
    <main class="wrap">${err ? `<div class="err" role="alert">${esc(err)}</div>` : ""}${busy ? `<div class="card loading" role="status"><span class="spin"></span><span>${esc(busy)}</span></div>` : ""}${inner}
    <footer>Test von QNH GmbH. Es wird nichts veröffentlicht. <button class="quiet" data-a="privacy">Datenschutz</button> · <button class="quiet" data-a="reset">Neu anfangen</button></footer></main>
    ${dock ? `<div class="dock"><div class="in">${dock}</div></div>` : ""}`;
}

const back = (to) => `<button class="secondary" data-go="${to}" aria-label="Zurück">←</button>`;

function vStart() {
  return shell(`
    <h1>Social Media für euren Verein, fast von allein</h1>
    <p class="lead">Ihr tragt einen Anlass ein. CluPdraft schreibt daraus die Beiträge für Instagram und Facebook, sucht die besten Fotos aus und hilft beim Beantworten von Fragen. Ihr gebt alles frei.</p>
    <div class="card">
      <h3>So läuft der Test (etwa 10 Minuten)</h3>
      <ol class="plain">
        <li>Euren Verein kurz beschreiben</li>
        <li>Einen echten Anlass eintragen</li>
        <li>Die Ankündigung prüfen und freigeben</li>
        <li>Fotos hochladen, die KI wählt die besten für den Rückblick</li>
        <li>Fragen unter einem Beitrag beantworten</li>
        <li>Zum Schluss 6 kurze Fragen an euch</li>
      </ol>
    </div>
    <div class="note">Es ist ein Test: Nichts wird auf Instagram oder Facebook veröffentlicht. Eure Angaben bleiben auf diesem Gerät. Zum Schreiben gehen sie an die KI (Claude von Anthropic), die sie nicht zum Trainieren verwendet. <button class="quiet" data-a="privacy">Mehr dazu</button></div>`,
    `<button class="primary" data-go="verein">Test starten</button>`);
}

const radio = (name, value, label, cur) => `<label><input type="radio" name="${name}" value="${value}" ${cur === value ? "checked" : ""}><span>${label}</span></label>`;
function vVerein() {
  const c = S.club;
  return shell(`
    <h1>Euer Verein</h1>
    <p class="lead">Daraus lernt die KI, wie ihr klingt. Sie schreibt nur, was hier und beim Anlass steht.</p>
    <form class="card" data-f="club">
      <label>Name des Vereins<input name="name" value="${esc(c.name)}" required maxlength="120" autocomplete="organization"></label>
      <label>Art des Vereins<select name="kind" required><option value="">Bitte wählen</option>${KINDS.map((k) => `<option ${c.kind === k ? "selected" : ""}>${k}</option>`).join("")}</select></label>
      <label>Ort<input name="place" value="${esc(c.place)}" maxlength="80" placeholder="z. B. Untersiggenthal"></label>
      <label>Wie sprecht ihr die Leute an?<div class="seg">${radio("anrede", "du", "Du und ihr", c.anrede)}${radio("anrede", "Sie", "Sie", c.anrede)}</div></label>
      <label>Emojis<div class="seg">${radio("emojis", "keine", "Keine", c.emojis)}${radio("emojis", "wenige", "Wenige", c.emojis)}${radio("emojis", "gern", "Gern", c.emojis)}</div></label>
      <label>Was macht ihr? <span class="opt">(freiwillig)</span><textarea name="about" maxlength="600" placeholder="z. B. Turnen für alle, von der Jugi bis zur Männerriege">${esc(c.about)}</textarea></label>
      <label>Trainings oder Proben <span class="opt">(freiwillig, hilft bei Antworten)</span><input name="regular" value="${esc(c.regular)}" maxlength="400" placeholder="z. B. Jugi Mittwoch 17:30, Turnhalle"></label>
      <label>Website oder Kontakt <span class="opt">(freiwillig)</span><input name="contact" value="${esc(c.contact)}" maxlength="200" placeholder="z. B. www.tv-beispiel.ch"></label>
      <label>Eigene Hashtags <span class="opt">(freiwillig)</span><input name="hashtags" value="${esc(c.hashtags)}" maxlength="200" placeholder="z. B. #tvbeispiel"></label>
    </form>
    <p class="hint">Nur kurz ausprobieren? <button class="quiet" data-a="sample">Mit einem Beispielverein füllen</button></p>`,
    `${back("start")}<button class="primary" data-a="club-next">Weiter</button>`);
}

const eventKey = () => JSON.stringify([S.event, S.club]);
const eventChanged = () => S.draftKey !== eventKey();

function vAnlass() {
  const e = S.event, min = new Date().toISOString().slice(0, 10);
  return shell(`
    <h1>Ein Anlass</h1>
    <p class="lead">Am besten ein echter, der bald kommt. Später holt CluPdraft die Anlässe direkt aus eurem Kalender.</p>
    <form class="card" data-f="event">
      <label>Was findet statt?<input name="title" value="${esc(e.title)}" required maxlength="150" placeholder="z. B. Abendunterhaltung, Jahreskonzert, Heimspiel"></label>
      <div class="row"><label>Datum<input type="date" name="date" value="${esc(e.date)}" min="${min}" required></label>
      <label>Zeit <span class="opt">(freiwillig)</span><input type="time" name="time" value="${esc(e.time)}"></label></div>
      <label>Ort <span class="opt">(freiwillig)</span><input name="place" value="${esc(e.place)}" maxlength="150" placeholder="z. B. Mehrzweckhalle"></label>
      <label>Was sollten die Leute wissen? <span class="opt">(freiwillig)</span><textarea name="details" maxlength="1200" placeholder="z. B. Türöffnung 18:30, Festwirtschaft, Eintritt CHF 15, Vorverkauf auf der Website">${esc(e.details)}</textarea></label>
    </form>
    <p class="hint">Je mehr hier steht, desto besser der Text. Was fehlt, sagt euch die KI im nächsten Schritt.</p>`,
    S.drafts && !eventChanged() ? `${back("verein")}<button class="secondary" data-a="drafts" ${busy ? "disabled" : ""}>Neu schreiben</button><button class="primary" data-go="entwurf">Weiter zur Ankündigung</button>`
    : `${back("verein")}<button class="primary" data-a="drafts" ${busy ? "disabled" : ""}>${S.drafts ? "Mit den neuen Angaben neu schreiben" : "Beiträge schreiben lassen"}</button>`);
}

function post(kind, text, tagList, img = null) {
  const who = `<div class="who"><span class="avatar">${esc(initials(S.club.name))}</span>${esc(kind === "facebook" ? S.club.name : handle())}</div>`;
  const pic = img ?? `<div class="pic">${esc(S.event.title)}<small>${esc(fmtDay(S.event.date))}${S.event.time ? `, ${esc(S.event.time)}` : ""}</small></div>`;
  if (kind === "story") return `<div class="phone story">${who}<div class="pic">${esc(text)}</div></div>`;
  if (kind === "facebook") return `<div class="phone fb">${who}<div class="caption">${esc(text)}</div>${pic}</div>`;
  return `<div class="phone">${who}${pic}<div class="caption">${esc(text)}${tagList?.length ? `\n\n<span class="tags">${esc(tags(tagList))}</span>` : ""}</div></div>`;
}

function editor(key, text, tagList, img) {
  const ok = S.approved[key];
  const editing = S.editing === key;
  return `<div class="card">
    <p><span class="state ${ok ? "ok" : "open"}">${ok ? "Freigegeben" : "Wartet auf Freigabe"}</span></p>
    ${editing ? `<label>Text bearbeiten<textarea data-edit="${key}" rows="9">${esc(text)}</textarea></label>
      <div class="actions"><button class="primary" data-a="edit-done" data-k="${key}">Fertig</button></div>`
    : post(key.split(":")[1] ?? key, text, tagList, img)}
    ${!editing && !ok ? `<p class="hint" style="margin-top:8px">Nicht ganz passend? Tippe auf einen Wunsch, die KI schreibt neu:</p>
      <div class="chips">${["Kürzer", "Lockerer", "Förmlicher", "Mehr Emojis", "Ohne Emojis"].map((w) => `<button data-a="rewrite" data-k="${key}" data-w="${w}" ${busy ? "disabled" : ""}>${w}</button>`).join("")}</div>
      <p class="hint">Der Wunsch gilt nur für diesen Text. Neue Angaben (Zeit, Preis, Anmeldung) besser beim Anlass ergänzen, dann gelten sie überall.</p>
      <div class="row"><input data-wish="${key}" placeholder="Eigener Wunsch, z. B. «Erwähne die Tombola»" maxlength="300"><button class="secondary" style="flex:0 0 auto" data-a="rewrite" data-k="${key}" ${busy ? "disabled" : ""}>Neu</button></div>
      <div class="actions"><button class="secondary" data-a="edit" data-k="${key}">Selbst ändern</button><button class="primary" data-a="approve" data-k="${key}">Freigeben</button></div>`
    : !editing ? `<div class="actions"><button class="quiet" data-a="unapprove" data-k="${key}">Freigabe zurücknehmen</button></div>` : ""}
  </div>`;
}

// planned time for a post, or «right after approval» when that day is already past
function when(offset, time) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(S.event.date ?? "");
  const due = m ? Date.UTC(+m[1], +m[2] - 1, +m[3] + offset, 12) : 0;
  const label = offset === -1 ? "am Vortag" : offset < 0 ? `${-offset} Tage vorher` : "am Tag danach";
  return due && due < Date.now() ? `Geplant wäre ${label}. Der Tag ist schon vorbei, deshalb würde der Beitrag gleich nach der Freigabe erscheinen.` : `Erscheint ${label} (${esc(fmtDay(S.event.date, offset))}) um ${time}.`;
}

function vEntwurf() {
  const d = S.drafts;
  if (!d) return shell(`<p>Noch keine Entwürfe.</p>`, `${back("anlass")}`);
  const tab = S.tab;
  const k = `ann:${tab}`;
  const text = tab === "story" ? d.reminder.story : tab === "facebook" ? d.announcement.facebook : d.announcement.caption;
  const allOk = ["ann:instagram", "ann:facebook", "ann:story"].every((x) => S.approved[x]);
  return shell(`
    <h1>Die Ankündigung</h1>
    <p class="lead">So würde CluPdraft euren Anlass ankündigen. Prüfen, eventuell ändern, freigeben.</p>
    ${d.missing?.length ? `<div class="warn"><b>Tipp der KI, das fehlt noch:</b><ul class="plain">${d.missing.map((m) => `<li>${esc(m)}</li>`).join("")}</ul><button class="quiet" data-go="anlass">Beim Anlass ergänzen</button></div>` : ""}
    <div class="tabs" role="tablist">${[["instagram", "Instagram"], ["facebook", "Facebook"], ["story", "Story"]].map(([t, l]) =>
      `<button role="tab" aria-selected="${tab === t}" data-a="tab" data-t="${t}">${l}${S.approved[`ann:${t}`] ? " ✓" : ""}</button>`).join("")}</div>
    <p class="hint">${when(tab === "story" ? -1 : -7, tab === "story" ? "12:00" : "18:00")}${tab === "story" ? "" : " Das Bild ist hier ein Platzhalter, im echten Betrieb wählt ihr ein Foto."}</p>
    ${editor(k, text, tab === "instagram" ? d.announcement.hashtags : null)}`,
    `${back("anlass")}<button class="primary" data-go="fotos">${allOk ? "Weiter zu den Fotos" : "Weiter (Rest später)"}</button>`);
}

function vFotos() {
  const chosen = new Set(S.chosen.map((c) => c.id));
  const why = Object.fromEntries([...S.chosen, ...S.skipped].map((c) => [c.id, c.why]));
  const order = S.chosen.map((c) => c.id);
  const img = S.review && order.length ? `<div class="carousel">${order.map((id) => photos.find((p) => p.id === id)).filter(Boolean).map((p) => `<img src="${p.url}" alt="">`).join("")}</div><div class="dots">${order.length} Bilder, wischen</div>` : null;
  return shell(`
    <h1>Der Rückblick</h1>
    <p class="lead">Nach dem Anlass laden Mitglieder ihre Fotos hoch (später per QR-Code, ohne Konto). Die KI wählt die besten und schreibt den Rückblick.</p>
    <div class="note">Stellt euch vor, der Anlass ist vorbei. Nehmt für den Test einfach Fotos von einem früheren Anlass.</div>
    ${!photos.length ? `<div class="card">
      <label class="check"><input type="checkbox" data-a="consent" ${S.consent ? "checked" : ""}> Die Leute auf den Fotos sind einverstanden, dass ich sie für diesen Test verwende.</label>
      <label>Fotos wählen <span class="opt">(2 bis 20, gern auch unscharfe dabei)</span><input type="file" accept="image/*" multiple data-a="files" ${S.consent ? "" : "disabled"}></label>
      ${S.consent ? "" : `<p class="hint">Zuerst das Häkchen oben setzen.</p>`}
      <p class="hint">Die Fotos werden auf dem Handy verkleinert, nur für die Auswahl an die KI geschickt und nirgends gespeichert. Keine Fotos zur Hand? <button class="quiet" data-go="posteingang">Schritt überspringen</button></p>
    </div>` : `<div class="card">
      <h3>${photos.length} Fotos ${S.chosen.length ? `· ${S.chosen.length} ausgewählt` : ""}</h3>
      ${S.picked && !S.chosen.length ? `<div class="warn">Die KI fand keine passenden Fotos vom Anlass (Gründe unter den Bildern). Ihr könnt trotzdem selbst welche nehmen: auf «nehmen» tippen.</div>` : ""}
      ${S.picked && S.chosen.length ? `<p class="hint">Die Zahl zeigt die Reihenfolge im Karussell. Mit «weg» und «nehmen» ändert ihr die Auswahl.</p>` : ""}
      <div class="grid">${photos.map((p) => `<figure class="${S.picked && !chosen.has(p.id) ? "off" : ""}"><img src="${p.url}" alt="Foto ${p.id}">
        ${chosen.has(p.id) ? `<span class="n">${order.indexOf(p.id) + 1}</span>` : ""}
        ${S.picked ? `<button data-a="toggle" data-id="${p.id}">${chosen.has(p.id) ? "weg" : "nehmen"}</button>` : ""}
        ${why[p.id] ? `<figcaption>${esc(why[p.id])}</figcaption>` : ""}</figure>`).join("")}</div>
      ${!S.picked ? `<button class="primary" data-a="pick" ${busy ? "disabled" : ""}>Beste Fotos auswählen lassen</button>` : ""}
      <p class="hint"><button class="quiet" data-a="clear-photos">Andere Fotos wählen</button></p>
    </div>`}
    ${S.chosen.length ? `<div class="card"><label>Was war besonders? <span class="opt">(freiwillig, wird im Text verwendet)</span><textarea data-a="notes" maxlength="800" placeholder="z. B. voller Saal, Ehrung für 40 Jahre Mitgliedschaft, Dank an die Helfer">${esc(S.notes)}</textarea></label>
      <button class="${S.review ? "secondary" : "primary"}" style="width:100%" data-a="review" ${busy ? "disabled" : ""}>${S.review ? "Rückblick neu schreiben" : "Rückblick schreiben lassen"}</button></div>` : ""}
    ${S.review ? editor("rev:instagram", S.review.caption, S.review.hashtags, img) : ""}`,
    `${back("entwurf")}<button class="primary" data-go="posteingang">${S.review ? "Weiter" : "Ohne Rückblick weiter"}</button>`);
}

function vPosteingang() {
  return shell(`
    <h1>Fragen und Kommentare</h1>
    <p class="lead">Alle Kommentare von Instagram und Facebook an einem Ort. Die KI schlägt eine Antwort vor, ihr schickt sie ab.</p>
    <div class="card">
      ${!S.comments.length ? `<p>Holt euch drei typische Kommentare zu eurem Anlass, oder schreibt selbst eine Frage, die ihr oft bekommt.</p>
        <button class="primary" data-a="comments" ${busy ? "disabled" : ""}>Beispiel-Kommentare holen</button>` : ""}
      ${S.comments.map((c, i) => `<div class="comment"><p class="q"><b>${esc(c.name)}</b>${esc(c.text)}</p>
        ${S.sent[i] ? `<p><span class="state ok">Gesendet (im Test)</span></p><p class="hint">${esc(S.replies[i]?.reply)}</p>`
        : S.replies[i] ? `<label>Antwort<textarea data-reply="${i}" rows="4">${esc(S.replies[i].reply)}</textarea></label>
          ${S.replies[i].check ? `<div class="warn"><b>Vor dem Senden prüfen:</b> ${esc(S.replies[i].check)}</div>` : ""}
          <div class="actions"><button class="secondary" data-a="reply" data-i="${i}" ${busy ? "disabled" : ""}>Neuer Vorschlag</button><button class="primary" data-a="send" data-i="${i}">Senden</button></div>`
        : `<button class="secondary" data-a="reply" data-i="${i}" ${busy ? "disabled" : ""}>Antwort vorschlagen</button>`}</div>`).join("")}
      <div class="comment"><label>Eigene Frage ausprobieren<input data-own placeholder="z. B. Gibt es noch Tickets an der Abendkasse?" maxlength="500"></label>
        <button class="secondary" data-a="own" style="width:100%">Hinzufügen</button></div>
    </div>`,
    `${back("fotos")}<button class="primary" data-go="plan">Weiter</button>`);
}

function vPlan() {
  const items = [
    ["ann:instagram", "Ankündigung Instagram", fmtDay(S.event.date, -7), "18:00"],
    ["ann:facebook", "Ankündigung Facebook", fmtDay(S.event.date, -7), "18:00"],
    ["ann:story", "Erinnerung Story", fmtDay(S.event.date, -1), "12:00"],
    ["rev:instagram", "Rückblick mit Fotos", fmtDay(S.event.date, 1), "18:00"],
  ].filter(([k]) => k !== "rev:instagram" || S.review);
  return shell(`
    <h1>Euer Plan für diesen Anlass</h1>
    <p class="lead">So würde CluPdraft die Beiträge planen. Freigegebene gehen von allein zur richtigen Zeit raus, die anderen warten auf euch.</p>
    <div class="card"><ul class="plain plan">${items.map(([k, l, d, t]) => `<li><b>${l}</b><br>${esc(d)}, ${t} · <span class="state ${S.approved[k] ? "ok" : "open"}">${S.approved[k] ? "freigegeben" : "wartet"}</span></li>`).join("")}</ul></div>
    <div class="note">Im echten Betrieb bekommt die Person, die freigibt, eine Mitteilung aufs Handy, sobald ein Entwurf bereit ist. Ist 24 Stunden vor dem Termin noch nichts freigegeben, kommt eine Erinnerung. Ohne Freigabe geht nichts raus.</div>`,
    `${back("posteingang")}<button class="primary" data-go="feedback">Weiter zu den 6 Fragen</button>`);
}

const scale = (name, cur) => `<div class="scale">${Array.from({ length: 10 }, (_, i) => `<label><input type="radio" name="${name}" value="${i + 1}" ${String(cur) === String(i + 1) ? "checked" : ""}><span>${i + 1}</span></label>`).join("")}</div>`;
function vFeedback() {
  const f = S.feedback;
  return shell(`
    <h1>Eure Meinung</h1>
    <p class="lead">6 Fragen, etwa 2 Minuten. Das hilft uns am meisten.</p>
    <form class="card" data-f="feedback">
      <label>1. Wie nützlich wäre CluPdraft für euren Verein?${scale("useful", f.useful)}<span class="scale-ends"><span>gar nicht</span><span>sehr</span></span></label>
      <label>2. Wie gut waren die Texte der KI?${scale("texts", f.texts)}<span class="scale-ends"><span>schlecht</span><span>sehr gut</span></span></label>
      <label>3. Was wäre euch CluPdraft pro Monat wert?<div class="seg">${["nichts", "CHF 5", "CHF 8", "CHF 12", "CHF 15 oder mehr"].map((v) => radio("price", v, v, f.price)).join("")}</div></label>
      <label>Wer entscheidet bei euch über so eine Ausgabe? <span class="opt">(freiwillig)</span><div class="seg">${["Vorstand", "Präsident oder Präsidentin", "Generalversammlung", "weiss nicht"].map((v) => radio("decides", v, v, f.decides)).join("")}</div></label>
      <label>4. Was hat gefehlt oder gestört?<textarea name="missing" maxlength="1500">${esc(f.missing)}</textarea></label>
      <label>5. Was hat euch am besten gefallen?<textarea name="best" maxlength="1500">${esc(f.best)}</textarea></label>
      <label>6. Wer macht bei euch heute Social Media? <span class="opt">(freiwillig)</span><input name="today" value="${esc(f.today)}" maxlength="300" placeholder="z. B. Aktuarin, niemand, ein junges Mitglied"></label>
      <label>Möchtet ihr beim Pilot mitmachen? Dann eine E-Mail für die Rückfrage <span class="opt">(freiwillig)</span><input type="email" name="email" value="${esc(f.email)}" maxlength="200" autocomplete="email"></label>
    </form>`,
    `${back("plan")}<button class="primary" data-a="send-feedback" ${busy ? "disabled" : ""}>Absenden</button>`);
}

function vDanke() {
  return shell(`
    <h1>Merci vielmal!</h1>
    <p class="lead">Eure Rückmeldung ist angekommen. Sie hilft, CluPdraft für Vereine richtig zu bauen.</p>
    <div class="card"><h3>Wie geht es weiter?</h3><p>Geplant ist ein Pilot mit 10 bis 20 Vereinen, voraussichtlich ab Frühling 2027. Dann erscheinen die freigegebenen Beiträge wirklich auf euren Kanälen.</p></div>
    <p><button class="quiet" data-a="reset">Nochmals mit einem anderen Anlass testen</button></p>`);
}

function render() {
  const v = { start: vStart, verein: vVerein, anlass: vAnlass, entwurf: vEntwurf, fotos: vFotos, posteingang: vPosteingang, plan: vPlan, feedback: vFeedback, danke: vDanke }[S.step] ?? vStart;
  app.innerHTML = v();
  // waiting sign and errors sit at the top: bring them into view (the tap may have been far down)
  if (busy || err) app.querySelector(".loading, .err")?.scrollIntoView({ block: "center", behavior: "smooth" });
}

function privacy() {
  const d = document.createElement("dialog");
  d.innerHTML = `<h2>Datenschutz beim Test</h2>
    <ul class="plain">
      <li>Was ihr eintippt, bleibt im Speicher dieses Browsers. «Neu anfangen» löscht es.</li>
      <li>Zum Schreiben schickt die Seite eure Angaben über eine Funktion von QNH (Supabase, Europa) an Claude von Anthropic (USA). Anthropic verwendet diese Daten laut seinen Bedingungen nicht zum Trainieren und bewahrt sie bis zu 30 Tage auf (zum Beispiel gegen Missbrauch), dann werden sie gelöscht. Bei QNH werden die Texte nicht gespeichert.</li>
      <li>Fotos werden auf dem Handy verkleinert, nur für die Auswahl und den Rückblick geschickt und nicht gespeichert. Gesichter werden nicht erkannt.</li>
      <li>Gespeichert werden bei QNH nur: die Kosten der KI pro Tag und eure Antworten auf die 6 Fragen, mit der Art des Vereins und wie lange die Schritte gedauert haben. Die E-Mail nur, wenn ihr sie angebt.</li>
      <li>Keine Cookies, kein Tracking, keine Werbung. Verantwortlich und Kontakt, auch zum Löschen eurer Rückmeldung: Christoph Umbricht, QNH GmbH (in Gründung), hello@setqnh.ch.</li>
    </ul>
    <form method="dialog"><button class="primary">OK</button></form>`;
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.showModal();
}

// ---------- photos ----------
async function shrink(file, max = 640) {
  // older Safari does not know the option: fall back to the plain call
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file)).catch(() => null);
  if (!bmp) return null;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const url = c.toDataURL("image/jpeg", 0.72);
  return { url, data: url.split(",")[1] };
}

// ---------- events ----------
function readForm(name) {
  const f = app.querySelector(`[data-f="${name}"]`);
  return f ? Object.fromEntries(new FormData(f)) : null;
}
function keepForms() {
  const c = readForm("club"); if (c) Object.assign(S.club, c);
  const e = readForm("event"); if (e) Object.assign(S.event, e);
  const f = readForm("feedback"); if (f) Object.assign(S.feedback, f);
  for (const t of app.querySelectorAll("[data-reply]")) if (S.replies[t.dataset.reply]) S.replies[t.dataset.reply].reply = t.value;
  save();
}

app.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.dataset.a === "notes") { S.notes = t.value; save(); }
  if (t.closest("form")) keepForms();
});
app.addEventListener("change", async (ev) => {
  const t = ev.target;
  if (t.closest("form")) keepForms();
  if (t.dataset.a === "consent") { S.consent = t.checked; save(); render(); }
  if (t.dataset.a === "files") {
    if (!S.consent) { err = "Bitte zuerst bestätigen, dass die Leute auf den Fotos einverstanden sind."; t.value = ""; render(); return; }
    const files = [...t.files].filter((f) => f.type.startsWith("image/")).slice(0, 20);
    if (files.length < 2) { err = "Bitte mindestens 2 Fotos wählen."; render(); return; }
    busy = `${files.length} Fotos werden vorbereitet …`; render();
    const out = [];
    for (const [i, f] of files.entries()) { const s = await shrink(f); if (s) out.push({ id: String(i + 1), ...s }); }
    photos = out; S.chosen = []; S.skipped = []; S.picked = false; S.review = null; delete S.approved["rev:instagram"];
    busy = null; err = out.length < 2 ? "Diese Fotos konnte das Handy nicht lesen. Bitte JPEG- oder HEIC-Fotos aus der Galerie wählen." : null; render();
  }
});

app.addEventListener("click", async (ev) => {
  const b = ev.target.closest("button, [data-go]");
  if (!b) return;
  if (b.dataset.go) { ev.preventDefault(); keepForms(); go(b.dataset.go); return; }
  const a = b.dataset.a, k = b.dataset.k;
  if (!a || b.type === "submit" && !a) return;
  ev.preventDefault();
  keepForms();
  if (a === "privacy") return privacy();
  if (a === "reset") { if (confirm("Alles löschen und neu anfangen?")) { localStorage.removeItem(KEY); S = blank(); photos = []; err = null; render(); } return; }
  if (a === "sample") {
    Object.assign(S.club, { name: "Turnverein Beispiel", kind: "Turnverein", place: "Untersiggenthal", anrede: "du", emojis: "wenige",
      about: "Turnen für alle, von der Jugi bis zur Männerriege", regular: "Jugi Mittwoch 17:30, Aktive Dienstag 20:00, Turnhalle", contact: "www.tv-beispiel.ch", hashtags: "#tvbeispiel" });
    save(); render(); return;
  }
  if (a === "club-next") {
    const miss = [!S.club.name.trim() && "den Namen", !S.club.kind && "die Art des Vereins"].filter(Boolean);
    if (miss.length) { err = `Bitte noch angeben: ${miss.join(" und ")}.`; mark(!S.club.name.trim() ? "name" : "kind"); return; }
    go("anlass"); return;
  }
  if (a === "drafts") {
    const miss = [!S.event.title.trim() && "was stattfindet", !S.event.date && "das Datum"].filter(Boolean);
    if (miss.length) { err = `Bitte noch angeben: ${miss.join(" und ")}.`; mark(miss.length === 2 ? "title" : !S.event.title.trim() ? "title" : "date"); return; }
    const changes = Object.keys(S.approved).some((x) => x.startsWith("ann:")) || S.rewrites || S.edits;
    if (S.drafts && changes && !confirm("Neu schreiben ersetzt die bisherige Ankündigung samt Freigaben und Änderungen. Weiter?")) return;
    const j = await call("drafts", {}, "Die KI schreibt die Ankündigung, etwa 10 Sekunden …");
    if (j) { S.drafts = j; S.draftKey = eventKey(); S.approved = Object.fromEntries(Object.entries(S.approved).filter(([x]) => !x.startsWith("ann:"))); S.tab = "instagram"; go("entwurf"); } else render();
    return;
  }
  if (a === "tab") { S.tab = b.dataset.t; S.editing = null; save(); render(); return; }
  if (a === "approve") { S.approved[k] = Date.now(); save();
    const next = ["ann:instagram", "ann:facebook", "ann:story"].find((x) => !S.approved[x]);
    if (k.startsWith("ann:") && next) S.tab = next.split(":")[1];
    render(); app.querySelector(".tabs, h1")?.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
  if (a === "unapprove") { delete S.approved[k]; save(); render(); return; }
  if (a === "edit") { S.editing = k; render(); return; }
  if (a === "edit-done") {
    const v = app.querySelector(`[data-edit="${k}"]`)?.value ?? "";
    setText(k, v); S.edits++; S.editing = null; save(); render(); return;
  }
  if (a === "rewrite") {
    const wish = b.dataset.w || app.querySelector(`[data-wish="${k}"]`)?.value || "anders formulieren";
    const kind = k.endsWith("facebook") ? "facebook" : k.endsWith("story") ? "story" : "instagram";
    const j = await call("rewrite", { kind, previous: getText(k), feedback: wish }, "Die KI schreibt neu …");
    if (j) { setText(k, j.text, j.hashtags); S.rewrites++; save(); }
    render(); app.querySelector(".err, .phone, textarea")?.scrollIntoView({ block: "start", behavior: "smooth" }); return;
  }
  if (a === "pick") {
    const j = await call("photos", { photos: photos.map((p) => ({ id: p.id, data: p.data })) }, `Die KI schaut ${photos.length} Fotos an, etwa 15 Sekunden …`);
    if (j) { S.chosen = j.chosen; S.skipped = j.skipped; S.picked = true; save(); }
    render(); return;
  }
  if (a === "toggle") {
    const id = b.dataset.id, i = S.chosen.findIndex((c) => c.id === id);
    if (i >= 0) S.chosen.splice(i, 1);
    else if (S.chosen.length < 10) S.chosen.push({ id, why: "von euch gewählt" });
    save(); render(); return;
  }
  if (a === "clear-photos") { photos = []; S.picked = false; S.chosen = []; S.skipped = []; S.review = null; save(); render(); return; }
  if (a === "review") {
    const sel = S.chosen.map((c) => photos.find((p) => p.id === c.id)).filter(Boolean).slice(0, 5);
    const j = await call("review", { notes: S.notes, photos: sel.map((p) => ({ id: p.id, data: p.data })) }, "Die KI schreibt den Rückblick …");
    if (j) { S.review = j; delete S.approved["rev:instagram"]; save(); }
    render(); return;
  }
  if (a === "comments") {
    const j = await call("comments", {}, "Kommentare werden geholt …");
    if (j) { S.comments = [...S.comments, ...j.comments]; save(); }
    render(); return;
  }
  if (a === "own") {
    const v = app.querySelector("[data-own]")?.value.trim();
    if (v) { S.comments.push({ name: "Eure Frage", text: v }); save(); render(); }
    return;
  }
  if (a === "reply") {
    const i = b.dataset.i;
    const j = await call("reply", { comment: S.comments[i].text }, "Die KI schlägt eine Antwort vor …");
    if (j) { S.replies[i] = j; save(); }
    render(); return;
  }
  if (a === "send") { S.sent[b.dataset.i] = Date.now(); save(); render(); return; }
  if (a === "send-feedback") {
    const f = S.feedback;
    if (!f.useful || !f.price) { err = "Bitte mindestens Frage 1 und 3 beantworten."; render(); return; }
    if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) { err = "Die E-Mail-Adresse sieht nicht vollständig aus."; mark("email"); return; }
    S.times[S.step] = (S.times[S.step] ?? 0) + Math.round((Date.now() - (S.enteredAt ?? Date.now())) / 1000);
    const summary = {
      approved: Object.keys(S.approved).length, rewrites: S.rewrites, edits: S.edits, photos: photos.length,
      chosen: S.chosen.length, review: !!S.review, comments: S.comments.length, replies_sent: Object.keys(S.sent).length,
      anrede: S.club.anrede, emojis: S.club.emojis, seconds: S.times, minutes_total: Math.round((Date.now() - S.startedAt) / 60000),
    };
    const j = await call("feedback", { club_kind: S.club.kind, answers: f, summary }, "Wird gesendet …");
    if (j) go("danke"); else render();
  }
});

// show the error and put the cursor into the first missing field
function mark(name) {
  render();
  const el = app.querySelector(`[name="${name}"]`);
  if (el) { el.setAttribute("aria-invalid", "true"); el.focus({ preventScroll: true }); }
}

function getText(k) {
  const d = S.drafts;
  if (k === "ann:instagram") return d.announcement.caption;
  if (k === "ann:facebook") return d.announcement.facebook;
  if (k === "ann:story") return d.reminder.story;
  if (k === "rev:instagram") return S.review.caption;
  return "";
}
function setText(k, v, hashtags) {
  const d = S.drafts;
  if (k === "ann:instagram") { d.announcement.caption = v; if (hashtags?.length) d.announcement.hashtags = hashtags; }
  if (k === "ann:facebook") d.announcement.facebook = v;
  if (k === "ann:story") d.reminder.story = v;
  if (k === "rev:instagram") { S.review.caption = v; if (hashtags?.length) S.review.hashtags = hashtags; }
}

// photos are not kept across reloads: go back to the upload if they are gone
if (!photos.length) { S.chosen = []; S.skipped = []; S.picked = false; }
S.enteredAt = Date.now();
history.replaceState({ step: S.step }, "");
render();
