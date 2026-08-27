import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const APP = document.querySelector("#app");
const APPLIANCES = [
  ["lavatrice", "Lavatrice", "🧺"],
  ["asciugatrice", "Asciugatrice", "♨️"],
  ["climatizzatore", "Climatizzatore", "❄️"],
  ["ventilatore", "Ventilatore", "🌀"],
  ["tv", "TV", "📺"],
  ["wifi", "Wi‑Fi", "📶"],
  ["frigorifero", "Frigorifero", "🧊"]
];
const EXTRA_OPTIONS = ["Vapore", "Prelavaggio", "Eco", "Antipiega"];
const WASHER_EXTRA_OPTIONS = ["Vapore", "Risciacquo extra", "Lavaggio intensivo", "Lavaggio delicato"];
const DRYNESS_LEVELS = [
  ["molto_asciutto", "Molto asciutto"],
  ["asciutto", "Asciutto"],
  ["poco_asciutto", "Poco asciutto"],
  ["da_stirare", "Da stirare"]
];
const unitMinutes = { minuti: 1, ore: 60, giorni: 1440 };

let supabase;
let activeUser;
let entries = [];
let editingId = null;

function isConfigured() {
  const config = window.APP_CONFIG;
  const key = config?.supabasePublishableKey || config?.supabaseAnonKey;
  return Boolean(config?.supabaseUrl?.startsWith("https://") && key && !key.includes("INCOLLA_"));
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" }[character]));
}

function applianceLabel(value) {
  const item = APPLIANCES.find(([id]) => id === value);
  return item ? `${item[2]} ${item[1]}` : value;
}

function drynessLabel(value) {
  return DRYNESS_LEVELS.find(([id]) => id === value)?.[1] || "";
}

function extraOptionsFor(appliance) {
  return appliance === "lavatrice" ? WASHER_EXTRA_OPTIONS : [];
}

function extraCheckboxes(appliance, selected = []) {
  const options = extraOptionsFor(appliance);
  if (!options.length) return '<p class="field-hint">Puoi indicare eventuali funzioni nel campo qui sotto.</p>';
  return options.map((name) => `<label><input type="checkbox" name="extra_functions" value="${name}" ${selected.includes(name) ? "checked" : ""} /> ${name}</label>`).join("");
}

function localDateTime(value = new Date()) {
  const offset = value.getTimezoneOffset();
  return new Date(value.getTime() - offset * 60000).toISOString().slice(0, 16);
}

function formatKwh(value) {
  return `${Number(value).toLocaleString("it-IT", { maximumFractionDigits: 3 })} kWh`;
}

function formatDuration(minutes) {
  if (minutes >= 1440 && minutes % 1440 === 0) return `${minutes / 1440} g`;
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60} h`;
  return `${minutes} min`;
}

function consumptionRate(entry) {
  return entry.duration_minutes ? Number(entry.kwh) / (entry.duration_minutes / 60) : 0;
}

function renderSetup() {
  APP.innerHTML = `
    <section class="setup-page">
      <div class="brand-mark">⚡</div>
      <h1>Consumi Casa</h1>
      <p class="lead">L'app è pronta. Colleghiamola ora al tuo archivio privato online.</p>
      <ol class="setup-steps">
        <li>Crea un progetto gratuito su <a href="https://supabase.com" target="_blank" rel="noreferrer">Supabase</a>.</li>
        <li>Nel progetto, apri <strong>SQL Editor</strong>, incolla il contenuto di <code>supabase-schema.sql</code> e premi “Run”.</li>
        <li>In <strong>Project Settings → API</strong>, copia “Project URL” e “anon public key”.</li>
        <li>Copia <code>config.example.js</code>, rinominalo in <code>config.js</code> e incolla i due valori.</li>
      </ol>
      <p class="hint">Dopo aver salvato <code>config.js</code>, aggiorna questa pagina. I tuoi dati saranno separati e leggibili solo dal tuo account.</p>
    </section>`;
}

function renderAuth(message = "", messageKind = "") {
  APP.innerHTML = `
    <section class="auth-page">
      <div class="brand"><span>⚡</span><div><strong>Consumi Casa</strong><small>I tuoi consumi, con chiarezza.</small></div></div>
      <section class="card auth-card">
        <h1>Accedi</h1>
        <p>Entra con il tuo account GitHub: non servono password da creare né email da attendere.</p>
        ${message ? `<p class="message ${messageKind === "success" ? "success" : "error"}">${escapeHtml(message)}</p>` : ""}
        <button class="primary github-button" id="github-login" type="button"><span aria-hidden="true">◉</span> Accedi con GitHub</button>
        <p class="auth-note">L'app userà GitHub solo per riconoscerti. Non accederà ai tuoi repository.</p>
      </section>
    </section>`;
  document.querySelector("#github-login").addEventListener("click", signInWithGithub);
}

function stats() {
  const total = entries.reduce((sum, entry) => sum + Number(entry.kwh), 0);
  const hour = entries.reduce((sum, entry) => sum + consumptionRate(entry), 0) / (entries.length || 1);
  const latest = entries[0] ? new Date(entries[0].measured_at).toLocaleDateString("it-IT") : "—";
  return { total, hour, latest };
}

function recordForm(entry = {}) {
  const appliance = entry.appliance || "lavatrice";
  const duration = Number(entry.duration_minutes || 60);
  let durationValue = duration;
  let durationUnit = "minuti";
  if (duration % 1440 === 0) { durationValue = duration / 1440; durationUnit = "giorni"; }
  else if (duration % 60 === 0) { durationValue = duration / 60; durationUnit = "ore"; }
  const extras = entry.extra_functions || [];
  return `
    <form id="record-form" class="record-form">
      <div class="form-heading"><div><h2>${editingId ? "Modifica rilevazione" : "Nuova rilevazione"}</h2><p>Registra il valore mostrato dal lettore.</p></div>${editingId ? '<button class="text-action" type="button" id="cancel-edit">Annulla</button>' : ""}</div>
      <div class="form-grid">
        <label>Elettrodomestico
          <select name="appliance" id="appliance" required>${APPLIANCES.map(([id, label, emoji]) => `<option value="${id}" ${appliance === id ? "selected" : ""}>${emoji} ${label}</option>`).join("")}</select>
        </label>
        <label>Data e ora della lettura<input name="measured_at" type="datetime-local" required value="${entry.measured_at ? localDateTime(new Date(entry.measured_at)) : localDateTime()}" /></label>
        <label>kWh letti<input name="kwh" type="number" required min="0.001" step="0.001" inputmode="decimal" placeholder="es. 0,85" value="${entry.kwh ?? ""}" /></label>
        <label>Durata<input name="duration_value" type="number" required min="1" step="0.01" inputmode="decimal" value="${durationValue}" /></label>
        <label class="compact-label">Unità di durata<select name="duration_unit">${Object.keys(unitMinutes).map((unit) => `<option value="${unit}" ${durationUnit === unit ? "selected" : ""}>${unit[0].toUpperCase() + unit.slice(1)}</option>`).join("")}</select></label>
        <label>Programma usato<input name="program" type="text" maxlength="80" placeholder="es. Cotone 40°" value="${escapeHtml(entry.program || "")}" /></label>
      </div>
      <div id="machine-options" class="machine-options ${["lavatrice", "asciugatrice"].includes(appliance) ? "" : "hidden"}">
        <h3>Dettagli del ciclo</h3>
        <div class="form-grid">
          <label class="washer-only ${appliance === "lavatrice" ? "" : "hidden"}">Temperatura<input name="temperature_c" type="number" min="0" max="100" step="1" inputmode="numeric" placeholder="es. 40" value="${entry.temperature_c ?? ""}" /></label>
          <fieldset><legend>Carico</legend><div class="inline-options"><label><input type="radio" name="load_size" value="pieno" ${entry.load_size === "pieno" ? "checked" : ""} /> Pieno</label><label><input type="radio" name="load_size" value="mezzo" ${entry.load_size === "mezzo" ? "checked" : ""} /> Mezzo carico</label></div></fieldset>
        </div>
        <label class="dryer-only ${appliance === "asciugatrice" ? "" : "hidden"}">Livello di asciugatura<select name="dryness_level"><option value="">Non specificato</option>${DRYNESS_LEVELS.map(([id, label]) => `<option value="${id}" ${entry.dryness_level === id ? "selected" : ""}>${label}</option>`).join("")}</select></label>
        <fieldset><legend>Funzioni extra</legend><div class="check-options">${EXTRA_OPTIONS.map((name) => `<label><input type="checkbox" name="extra_functions" value="${name}" ${extras.includes(name) ? "checked" : ""} /> ${name}</label>`).join("")}</div></fieldset>
        <label>Altre funzioni<input name="extra_custom" type="text" maxlength="100" placeholder="Separa più funzioni con una virgola" value="${escapeHtml(extras.filter((name) => !EXTRA_OPTIONS.includes(name)).join(", "))}" /></label>
        <fieldset><legend>Funzioni extra</legend><div id="extra-options" class="check-options">${extraCheckboxes(appliance, extras)}</div></fieldset>
        <label>Altre funzioni<input name="extra_custom" type="text" maxlength="100" placeholder="Separa più funzioni con una virgola" value="${escapeHtml(extras.filter((name) => !extraOptionsFor(appliance).includes(name)).join(", "))}" /></label>
      </div>
      <label>Note<textarea name="notes" rows="3" maxlength="500" placeholder="Qualsiasi dettaglio utile per confrontare i risultati">${escapeHtml(entry.notes || "")}</textarea></label>
      <button class="primary" type="submit">${editingId ? "Salva modifiche" : "Salva rilevazione"}</button>
    </form>`;
}

function entryCard(entry) {
  const details = [entry.program, entry.temperature_c !== null && entry.temperature_c !== undefined ? `${entry.temperature_c}°` : "", entry.load_size ? (entry.load_size === "pieno" ? "Carico pieno" : "Mezzo carico") : "", ...(entry.extra_functions || [])].filter(Boolean);
  const details = [entry.program, entry.temperature_c !== null && entry.temperature_c !== undefined ? `${entry.temperature_c}°` : "", entry.dryness_level ? drynessLabel(entry.dryness_level) : "", entry.load_size ? (entry.load_size === "pieno" ? "Carico pieno" : "Mezzo carico") : "", ...(entry.extra_functions || [])].filter(Boolean);
  return `<article class="entry-card">
    <div class="entry-main"><div class="entry-title"><strong>${applianceLabel(entry.appliance)}</strong><time>${new Date(entry.measured_at).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" })}</time></div>
    <div class="entry-value">${formatKwh(entry.kwh)}</div><p>${formatDuration(entry.duration_minutes)} · <strong>${formatKwh(consumptionRate(entry))}/h</strong></p>
    ${details.length ? `<p class="tags">${details.map((detail) => `<span>${escapeHtml(detail)}</span>`).join("")}</p>` : ""}${entry.notes ? `<p class="notes">${escapeHtml(entry.notes)}</p>` : ""}</div>
    <div class="entry-actions"><button type="button" data-edit="${entry.id}" aria-label="Modifica rilevazione">Modifica</button><button type="button" data-delete="${entry.id}" class="danger" aria-label="Elimina rilevazione">Elimina</button></div>
  </article>`;
}

function renderDashboard() {
  const summary = stats();
  APP.innerHTML = `
    <header class="topbar"><a class="brand" href="#"><span>⚡</span><div><strong>Consumi Casa</strong><small>Il tuo archivio personale</small></div></a><button type="button" class="logout" id="logout">Esci</button></header>
    <section class="dashboard">
      <div class="welcome"><div><p class="eyebrow">BENTORNATO</p><h1>Monitora la tua energia.</h1><p>Ogni lettura aiuta a capire quali abitudini e programmi consumano meno.</p></div></div>
      <section class="stats" aria-label="Riepilogo consumi">
        <article><small>TOTALE REGISTRATO</small><strong>${formatKwh(summary.total)}</strong><span>${entries.length} rilevazion${entries.length === 1 ? "e" : "i"}</span></article>
        <article><small>MEDIA ORARIA</small><strong>${formatKwh(summary.hour)}</strong><span>calcolata sulle letture</span></article>
        <article><small>ULTIMA LETTURA</small><strong>${summary.latest}</strong><span>${entries[0] ? applianceLabel(entries[0].appliance) : "Nessun dato"}</span></article>
      </section>
      <section class="workspace"><div class="form-card card">${recordForm(editingId ? entries.find((entry) => entry.id === editingId) : {})}</div>
      <section class="workspace"><div class="form-card card">${recordForm({})}</div>
      <div class="history"><div class="section-title"><div><h2>Storico delle rilevazioni</h2><p>${entries.length ? "Dalla più recente alla meno recente" : "Inizia inserendo la prima lettura"}</p></div></div>
      <div id="entry-list">${entries.length ? entries.map(entryCard).join("") : `<div class="empty-state"><span>📈</span><h3>Ancora nessuna rilevazione</h3><p>Inserisci il primo valore letto dal misuratore per iniziare a creare il tuo storico.</p></div>`}</div></div></section>
    </section>`;
  bindDashboardEvents();
}

function bindDashboardEvents() {
  document.querySelector("#logout").addEventListener("click", async () => { await supabase.auth.signOut(); });
  bindRecordForm();
  document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => { editingId = button.dataset.edit; renderEditPage(); }));
  document.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => deleteEntry(button.dataset.delete)));
}

function bindRecordForm() {
  document.querySelector("#record-form").addEventListener("submit", saveEntry);
  document.querySelector("#appliance").addEventListener("change", (event) => {
    const appliance = event.target.value;
    const isMachine = ["lavatrice", "asciugatrice"].includes(event.target.value);
    const isMachine = ["lavatrice", "asciugatrice"].includes(appliance);
    document.querySelector("#machine-options").classList.toggle("hidden", !isMachine);
    document.querySelector(".washer-only").classList.toggle("hidden", event.target.value !== "lavatrice");
    document.querySelector(".washer-only").classList.toggle("hidden", appliance !== "lavatrice");
    document.querySelector(".dryer-only").classList.toggle("hidden", appliance !== "asciugatrice");
    document.querySelector("#extra-options").innerHTML = extraCheckboxes(appliance);
  });
  document.querySelector("#cancel-edit")?.addEventListener("click", () => { editingId = null; renderDashboard(); });
  document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => { editingId = button.dataset.edit; renderDashboard(); window.scrollTo({ top: 0, behavior: "smooth" }); }));
  document.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => deleteEntry(button.dataset.delete)));
}

function renderEditPage() {
  const entry = entries.find((item) => item.id === editingId);
  if (!entry) { editingId = null; renderDashboard(); return; }
  APP.innerHTML = `
    <header class="topbar"><a class="brand" href="#"><span>⚡</span><div><strong>Consumi Casa</strong><small>Il tuo archivio personale</small></div></a><button type="button" class="logout" id="logout">Esci</button></header>
    <main class="edit-page"><button class="back-button" id="back-to-history" type="button">← Torna allo storico</button><div class="card edit-card">${recordForm(entry)}</div></main>`;
  document.querySelector("#logout").addEventListener("click", async () => { await supabase.auth.signOut(); });
  document.querySelector("#back-to-history").addEventListener("click", () => { editingId = null; renderDashboard(); });
  bindRecordForm();
}

async function signInWithGithub() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: window.location.href.split(/[?#]/)[0] }
  });
  if (error) renderAuth("Non è stato possibile aprire GitHub per l'accesso. Controlla la configurazione e riprova.");
}

async function saveEntry(event) {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  const form = new FormData(event.currentTarget);
  const durationMinutes = Math.round(Number(form.get("duration_value")) * unitMinutes[form.get("duration_unit")]);
  const appliance = form.get("appliance");
  const extras = [...form.getAll("extra_functions"), ...String(form.get("extra_custom") || "").split(",").map((item) => item.trim()).filter(Boolean)];
  const payload = {
    appliance,
    measured_at: new Date(form.get("measured_at")).toISOString(),
    kwh: Number(form.get("kwh")),
    duration_minutes: durationMinutes,
    program: form.get("program").trim() || null,
    temperature_c: appliance === "lavatrice" && form.get("temperature_c") ? Number(form.get("temperature_c")) : null,
    dryness_level: appliance === "asciugatrice" ? form.get("dryness_level") || null : null,
    load_size: ["lavatrice", "asciugatrice"].includes(appliance) ? form.get("load_size") || null : null,
    extra_functions: ["lavatrice", "asciugatrice"].includes(appliance) ? extras : [],
    notes: form.get("notes").trim() || null
  };
  if (!Number.isFinite(payload.kwh) || payload.kwh <= 0 || durationMinutes <= 0) return;
  button.disabled = true; button.textContent = "Salvataggio…";
  const query = editingId ? supabase.from("consumption_entries").update(payload).eq("id", editingId) : supabase.from("consumption_entries").insert(payload);
  const { error } = await query;
  if (error) { alert("Non è stato possibile salvare: " + error.message); button.disabled = false; button.textContent = "Riprova"; return; }
  editingId = null;
  await loadEntries();
}

async function deleteEntry(id) {
  if (!confirm("Vuoi eliminare questa rilevazione? L'operazione non si può annullare.")) return;
  const { error } = await supabase.from("consumption_entries").delete().eq("id", id);
  if (error) { alert("Non è stato possibile eliminare la rilevazione."); return; }
  if (editingId === id) editingId = null;
  await loadEntries();
}

async function loadEntries() {
  const { data, error } = await supabase.from("consumption_entries").select("*").order("measured_at", { ascending: false });
  if (error) { APP.innerHTML = `<section class="setup-page"><h1>Problema nel caricamento</h1><p>${escapeHtml(error.message)}</p></section>`; return; }
  entries = data || [];
  renderDashboard();
}

async function initialise() {
  if (!isConfigured()) { renderSetup(); return; }
  supabase = createClient(window.APP_CONFIG.supabaseUrl, window.APP_CONFIG.supabasePublishableKey || window.APP_CONFIG.supabaseAnonKey);
  const { data: { session } } = await supabase.auth.getSession();
  activeUser = session?.user;
  supabase.auth.onAuthStateChange((_event, sessionChanged) => {
    activeUser = sessionChanged?.user;
    if (activeUser) loadEntries(); else renderAuth();
  });
  if (activeUser) await loadEntries(); else renderAuth();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./service-worker.js");
}

initialise();
