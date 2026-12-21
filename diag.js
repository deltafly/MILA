// ============================================================
// Mila diagnosztika: állapot-ellenőrzés ("Minden rendben?") és egykattintásos hibajelentés.
// Az oldalsáv és a beállítások oldal is betölti. A hibajelentés egy JSON-fájl a Letöltésekbe:
// verzió, beállítások KULCSOK NÉLKÜL, az utolsó futások naplója, rutin-előzmények, skillek listája,
// az állapot-ellenőrzés eredménye és a felület hibái. Kitakarja a kulcsokat, tokeneket,
// e-mail-címeket és telefonszámokat; képernyőképeket nem tesz bele.
// ============================================================
(function () {
  const DIAG_ERR_KEY = "diagErrors";
  const MAX_ERRS = 50;

  function dHu() {
    try {
      const l = (chrome.i18n.getUILanguage() || navigator.language || "").toLowerCase();
      return l.startsWith("hu");
    } catch (e) { return false; }
  }
  const dL = (hu, en) => (dHu() ? hu : en);

  // ---------- hibanapló: a felület JS-hibái (oldalsáv és beállítások) ----------
  const errBuf = [];
  let flushTm = null;
  function pushErr(kind, msg, where) {
    const text = String(msg || "").slice(0, 600);
    if (!text) return;
    errBuf.push({ ts: Date.now(), page: location.pathname.replace(/^\//, ""), kind, msg: text, where: String(where || "").slice(0, 200) });
    if (errBuf.length > MAX_ERRS) errBuf.splice(0, errBuf.length - MAX_ERRS);
    clearTimeout(flushTm);
    flushTm = setTimeout(async () => {
      try {
        const d = await chrome.storage.local.get(DIAG_ERR_KEY);
        const all = (d[DIAG_ERR_KEY] || []).concat(errBuf.splice(0));
        await chrome.storage.local.set({ [DIAG_ERR_KEY]: all.slice(-MAX_ERRS) });
      } catch (e) {}
    }, 800);
  }
  window.addEventListener("error", (e) => pushErr("error", e.message, `${e.filename || ""}:${e.lineno || ""}`));
  window.addEventListener("unhandledrejection", (e) => pushErr("promise", (e.reason && (e.reason.stack || e.reason.message)) || String(e.reason)));
  const origErr = console.error.bind(console);
  console.error = (...a) => { try { pushErr("console", a.map((x) => (x && x.stack) || (typeof x === "object" ? JSON.stringify(x) : String(x))).join(" ")); } catch (e) {} origErr(...a); };

  // ---------- kitakarás ----------
  const SECRET_RES = [
    /sk-ant-[A-Za-z0-9_\-]{10,}/g, /sk-or-v1-[A-Za-z0-9]{10,}/g, /sk-(?:proj-)?[A-Za-z0-9_\-]{16,}/g,
    /gsk_[A-Za-z0-9]{16,}/g, /xai-[A-Za-z0-9]{16,}/g, /AIza[0-9A-Za-z_\-]{20,}/g,
    /Bearer\s+[A-Za-z0-9._\-]{16,}/gi, /eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}/g,
    /([?&](?:key|api_key|apikey|token|access_token|password|pass|pwd|secret)=)[^&#\s"']+/gi,
  ];
  const EMAIL_RE = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;
  const PHONE_RE = /(?:\+36|\b06)[\s\-/]?\(?\d{1,2}\)?[\s\-/]?\d{3}[\s\-/]?\d{3,4}\b/g;
  function redactStr(s, exact) {
    let out = String(s);
    for (const v of exact) if (v && v.length >= 8) out = out.split(v).join("[key]");
    for (const re of SECRET_RES) out = out.replace(re, (m, p1) => (p1 && /[?&]/.test(p1) ? p1 + "[redacted]" : "[key]"));
    out = out.replace(EMAIL_RE, "[email]").replace(PHONE_RE, "[phone]");
    return out;
  }
  // Mély másolat: stringek kitakarva és vágva, képek (data URL / base64) kidobva.
  function scrub(v, exact, depth = 0) {
    if (depth > 12) return "[…]";
    if (v == null || typeof v === "number" || typeof v === "boolean") return v;
    if (typeof v === "string") {
      if (/^data:image\//.test(v) || (v.length > 2000 && /^[A-Za-z0-9+/=\s]+$/.test(v.slice(0, 400)))) return "[image]";
      const r = redactStr(v, exact);
      return r.length > 2500 ? r.slice(0, 2500) + ` …[+${r.length - 2500} chars]` : r;
    }
    if (Array.isArray(v)) return v.slice(0, 200).map((x) => scrub(x, exact, depth + 1));
    if (typeof v === "object") {
      const o = {};
      for (const [k, x] of Object.entries(v)) {
        if (/^(apiKeys?|password|pass|pwd|secret|token|authorization|customHeaders|screenshot|image|dataUrl|base64)$/i.test(k)) { o[k] = x ? "[removed]" : x; continue; }
        o[k] = scrub(x, exact, depth + 1);
      }
      return o;
    }
    return String(v);
  }

  // ---------- állapot-ellenőrzés ----------
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  async function getJson(url, headers, ms = 9000) {
    const res = await withTimeout(fetch(url, { headers: headers || {} }), ms);
    let body = null; try { body = await res.json(); } catch (e) {}
    return { status: res.status, ok: res.ok, body };
  }
  const OAI_BASE = { openai: "https://api.openai.com/v1", groq: "https://api.groq.com/openai/v1", xai: "https://api.x.ai/v1", deepseek: "https://api.deepseek.com/v1" };
  const PNAME = { anthropic: "Anthropic (Claude)", openai: "OpenAI", google: "Google Gemini", groq: "Groq", xai: "xAI", deepseek: "DeepSeek", openrouter: "OpenRouter", custom: dL("Saját végpont", "Custom endpoint") };

  // Kulcs-próba ingyenes, modell-listázó hívással (nem generál, nem kerül pénzbe).
  async function checkKey(provider, key, settings) {
    try {
      if (provider === "anthropic") {
        const r = await getJson("https://api.anthropic.com/v1/models?limit=1000", { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" });
        return { ok: r.ok, status: r.status, models: r.ok ? (r.body?.data || []).map((m) => m.id) : null, err: r.body?.error?.message };
      }
      if (OAI_BASE[provider]) {
        const r = await getJson(OAI_BASE[provider] + "/models", { Authorization: "Bearer " + key });
        return { ok: r.ok, status: r.status, models: r.ok ? (r.body?.data || []).map((m) => m.id) : null, err: r.body?.error?.message };
      }
      if (provider === "google") {
        const r = await getJson("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=" + encodeURIComponent(key));
        return { ok: r.ok, status: r.status, models: r.ok ? (r.body?.models || []).map((m) => String(m.name).replace(/^models\//, "")) : null, err: r.body?.error?.message };
      }
      if (provider === "openrouter") {
        // A /models nyilvános (rossz kulccsal is 200), ezért a kulcsot a /key végpont igazolja.
        const r = await getJson("https://openrouter.ai/api/v1/key", { Authorization: "Bearer " + key });
        let models = null;
        if (r.ok) { try { const m = await getJson("https://openrouter.ai/api/v1/models"); models = (m.body?.data || []).map((x) => x.id); } catch (e) {} }
        const lim = r.body?.data;
        return { ok: r.ok, status: r.status, models, err: r.body?.error?.message, credit: lim && lim.limit_remaining != null ? lim.limit_remaining : null };
      }
      if (provider === "custom") {
        const base = String(settings.customEndpoint || "http://localhost:1234/v1").replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
        const r = await getJson(base + "/models", key ? { Authorization: "Bearer " + key } : {}, 5000);
        return { ok: r.ok, status: r.status, models: r.ok ? (r.body?.data || []).map((m) => m.id) : null, err: r.body?.error?.message };
      }
    } catch (e) {
      return { ok: false, status: 0, err: e.message === "timeout" ? dL("nem válaszolt 9 mp alatt", "no answer within 9 s") : e.message };
    }
    return { ok: false, status: 0, err: "unknown provider" };
  }
  function keyHint(provider, r) {
    if (r.status === 401 || r.status === 403) return dL("A kulcs érvénytelen vagy visszavonták. Másold be újra a szolgáltató oldaláról.", "The key is invalid or revoked. Paste it again from the provider's site.");
    if (r.status === 402) return dL("Elfogyott a kredit ennél a szolgáltatónál.", "This provider is out of credit.");
    if (r.status === 429) return dL("A szolgáltató most korlátoz (rate limit). Pár perc múlva próbáld újra.", "The provider is rate limiting right now. Try again in a few minutes.");
    if (!r.status) return provider === "custom" ? dL("A végpont nem érhető el. Fut az LM Studio / Ollama, és jó a cím?", "The endpoint is not reachable. Is LM Studio / Ollama running, and is the address right?") : dL("Nincs kapcsolat a szolgáltatóval (hálózat, tűzfal vagy proxy).", "No connection to the provider (network, firewall or proxy).");
    return "";
  }

  async function milaHealthCheck(opts = {}) {
    const out = [];
    const add = (level, title, detail, fix) => out.push({ level, title, detail: detail || "", fix: fix || "" });
    const st = await chrome.storage.local.get(["settings", "lastUsed", "routines", "credit"]);
    const settings = opts.settings || st.settings || {};
    const keys = { ...(settings.apiKeys || {}), ...(opts.keys || {}) };
    const lastUsed = st.lastUsed || {};
    const ver = chrome.runtime.getManifest().version;

    // 1) Verzió + frissítés (GitHub nyilvános API, adat nélkül).
    if (opts.network === false) add("info", `Mila ${ver}`, "");
    else try {
      const r = await getJson(`https://api.github.com/repos/deltafly/MILA/releases/latest`, {}, 6000);
      const latest = String(r.body?.tag_name || "").replace(/^v/, "");
      const cmp = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
      if (latest && cmp(latest, ver) > 0) add("warn", dL(`Mila ${ver}: van újabb (${latest})`, `Mila ${ver}: a newer version exists (${latest})`), "", dL("Töltsd le a GitHub-kiadásból, írd felül a mappát, és a chrome://extensions oldalon nyomj frissítést.", "Download it from the GitHub release, overwrite the folder and press reload on chrome://extensions."));
      else add("ok", dL(`Mila ${ver}`, `Mila ${ver}`), latest ? dL("Ez a legfrissebb kiadás.", "This is the latest release.") : "");
    } catch (e) { add("info", `Mila ${ver}`, dL("A frissítést most nem sikerült ellenőrizni.", "Could not check for updates right now.")); }

    // 2) Kulcsok (ingyenes listázó hívással).
    const provs = Object.keys(PNAME).filter((p) => p === "custom" ? !!(settings.customEndpoint || keys.custom) : !!keys[p]);
    if (!provs.length) add("err", dL("Nincs API-kulcs megadva", "No API key set"), "", dL("A Szolgáltatók fülön adj meg legalább egy kulcsot. Ingyenes kezdéshez a Groq vagy a Google Gemini jó.", "Add at least one key on the Providers tab. Groq or Google Gemini are good free starting points."));
    const listed = {};
    if (opts.network !== false) {
      await Promise.all(provs.map(async (p) => {
        const r = await checkKey(p, keys[p] || "", settings);
        listed[p] = r.models;
        if (r.ok) add("ok", dL(`${PNAME[p]}: a kulcs működik`, `${PNAME[p]}: key works`), (r.models ? dL(`${r.models.length} modell elérhető`, `${r.models.length} models available`) : "") + (r.credit != null ? dL(` · maradék kredit: ${r.credit}`, ` · credit left: ${r.credit}`) : ""));
        else add("err", dL(`${PNAME[p]}: a kulcs nem működik`, `${PNAME[p]}: key does not work`), `${r.status || ""} ${String(r.err || "").slice(0, 160)}`.trim(), keyHint(p, r));
      }));
    }

    // 3) A kiválasztott modell.
    if (lastUsed.provider && lastUsed.model) {
      const p = lastUsed.provider, m = lastUsed.model;
      const hasKey = p === "custom" ? provs.includes("custom") : !!keys[p];
      if (!hasKey) add("err", dL(`Kiválasztott modell: ${m}`, `Selected model: ${m}`), dL(`A(z) ${PNAME[p] || p} szolgáltatóhoz nincs kulcs.`, `There is no key for ${PNAME[p] || p}.`), dL("Adj meg kulcsot, vagy válassz másik modellt az oldalsávban.", "Add a key, or pick another model in the side panel."));
      else if (Array.isArray(listed[p]) && listed[p].length && !listed[p].includes(m)) add("warn", dL(`Kiválasztott modell: ${m}`, `Selected model: ${m}`), dL("A szolgáltató listáján nincs ilyen modell (megszűnhetett vagy elírás).", "The provider does not list this model (retired or a typo)."), dL("Válassz másikat az oldalsávban, vagy a Szolgáltatók fülön kérd le újra a modellistát.", "Pick another one in the side panel, or fetch the model list again on the Providers tab."));
      else add("ok", dL(`Kiválasztott modell: ${m}`, `Selected model: ${m}`), PNAME[p] || p);
    }

    // 4) MCP-híd (Claude Code / Desktop).
    const port = Number(settings.mcpBridgePort) || 8766;
    if (settings.mcpAutoConnect && !String(settings.mcpBridgeToken || "").trim()) add("warn", dL("MCP-híd: nincs párosító titok", "MCP bridge: no pairing token"), dL("Az automatikus csatlakozás be van kapcsolva, de titok nélkül a híd nem kapcsolódik.", "Auto-connect is on, but the bridge won't connect without a token."), dL("Futtasd: node C:\\MILA\\companion\\server.js --print-token, és másold be az Agent fülön.", "Run: node /path/to/companion/server.js --print-token and paste it on the Agent tab."));
    try {
      const r = await getJson(`http://127.0.0.1:${port}/bridge/health`, {}, 2000);
      if (r.ok && r.body) {
        add(r.body.browserConnected ? "ok" : "warn", dL(`MCP-companion fut (${r.body.version || "?"}, port ${port})`, `MCP companion running (${r.body.version || "?"}, port ${port})`),
          r.body.browserConnected ? dL("A Mila csatlakozva van, a Claude Code / Desktop vezérelheti.", "Mila is connected; Claude Code / Desktop can drive it.") : dL("A Mila nincs rácsatlakozva.", "Mila is not connected to it."),
          r.body.browserConnected ? "" : dL("Kattints az oldalsáv 🔌 gombjára, vagy kapcsold be az automatikus csatlakozást (Agent fül).", "Click 🔌 in the side panel, or turn on auto-connect (Agent tab)."));
        if (r.body.version && String(r.body.version) < "0.3.0") add("warn", dL("Régi MCP-companion", "Old MCP companion"), String(r.body.version), dL("Töltsd le az új mila-mcp-companion.zip-et a kiadásból, és írd felül a companion mappát.", "Download the new mila-mcp-companion.zip from the release and overwrite the companion folder."));
      }
    } catch (e) {
      add("info", dL("MCP-companion most nem fut", "MCP companion is not running now"), dL("Ez rendben van: a Claude Code / Desktop indítja, amikor használja.", "That's fine: Claude Code / Desktop starts it when it needs it."));
    }

    // 5) Skill-mappa.
    try {
      if (typeof skillsDirStatus === "function") {
        const s = await skillsDirStatus();
        if (!s.connected) add("info", dL("Skill-mappa: nincs kiválasztva", "Skill folder: not chosen"), dL("A skillek a böngészőben vannak; mappába mentéshez Skillek fül → 📁.", "Skills live in the browser; to keep them in a folder use Skills tab → 📁."));
        else if (s.granted) add("ok", dL(`Skill-mappa: ${s.name}`, `Skill folder: ${s.name}`), dL("Írható.", "Writable."));
        else add("warn", dL(`Skill-mappa: ${s.name}`, `Skill folder: ${s.name}`), dL("A Chrome újra engedélyt kér (újraindítás után ez normális).", "Chrome is asking for permission again (normal after a restart)."), dL("Skillek fül → 🔓 Újracsatlakozás.", "Skills tab → 🔓 Reconnect."));
      }
    } catch (e) {}

    // 6) Ütemezett rutinok.
    try {
      const rts = st.routines || [];
      const sched = rts.filter((r) => r.schedule && r.schedule.enabled);
      if (sched.length) {
        const alarms = await chrome.alarms.getAll();
        const names = new Set(alarms.map((a) => a.name));
        const missing = sched.filter((r) => !names.has("routine_" + r.id));
        const next = alarms.filter((a) => a.name.startsWith("routine_")).sort((a, b) => a.scheduledTime - b.scheduledTime)[0];
        if (missing.length) add("warn", dL(`${missing.length} ütemezett rutin nincs időzítve`, `${missing.length} scheduled routine(s) not armed`), missing.map((r) => r.name).join(", ").slice(0, 200), dL("Nyisd meg a rutint, és mentsd el újra az ütemezést.", "Open the routine and save its schedule again."));
        else add("ok", dL(`${sched.length} ütemezett rutin`, `${sched.length} scheduled routine(s)`), next ? dL(`Következő: ${new Date(next.scheduledTime).toLocaleString("hu-HU")}`, `Next: ${new Date(next.scheduledTime).toLocaleString()}`) : "");
      }
    } catch (e) {}

    // 7) Tárhely és havi keret.
    try {
      const used = await chrome.storage.local.getBytesInUse(null);
      const quota = chrome.storage.local.QUOTA_BYTES || 10485760;
      const pct = Math.round((used / quota) * 100);
      if (pct >= 80) add("warn", dL(`Tárhely: ${pct}% foglalt`, `Storage: ${pct}% used`), `${(used / 1048576).toFixed(1)} / ${(quota / 1048576).toFixed(0)} MB`, dL("Töröld a régi beszélgetéseket vagy a futásnaplót (Használat és napló fül).", "Delete old chats or the run log (Usage & log tab)."));
    } catch (e) {}
    try {
      const cap = settings.opt?.creditFek?.capFt || 0;
      const spent = st.credit?.spentFt || 0;
      if (cap > 0 && spent >= cap) add("warn", dL("Elérted a havi keretet", "Monthly budget reached"), `${Math.round(spent)} / ${cap} Ft`, dL("Az agent addig nem indul. Emeld vagy kapcsold ki az Agent fülön (0 = nincs keret).", "The agent won't start. Raise it or turn it off on the Agent tab (0 = no budget)."));
    } catch (e) {}

    const order = { err: 0, warn: 1, ok: 2, info: 3 };
    out.sort((a, b) => order[a.level] - order[b.level]);
    return out;
  }

  function renderHealth(container, rows) {
    const icon = { ok: "✓", warn: "⚠", err: "✗", info: "ℹ" };
    container.textContent = "";
    for (const r of rows) {
      const li = document.createElement("div");
      li.className = "health-row health-" + r.level;
      const ic = document.createElement("span"); ic.className = "health-ic"; ic.textContent = icon[r.level] || "•";
      const body = document.createElement("div"); body.className = "health-body";
      const tt = document.createElement("div"); tt.className = "health-title"; tt.textContent = r.title; body.appendChild(tt);
      if (r.detail) { const d = document.createElement("div"); d.className = "health-detail"; d.textContent = r.detail; body.appendChild(d); }
      if (r.fix) { const f = document.createElement("div"); f.className = "health-fix"; f.textContent = "→ " + r.fix; body.appendChild(f); }
      li.append(ic, body);
      container.appendChild(li);
    }
  }

  // ---------- hibajelentés ----------
  async function buildBugReport() {
    const all = await chrome.storage.local.get(null);
    const settings = all.settings || {};
    const exact = Object.values(settings.apiKeys || {}).filter(Boolean).map(String);
    if (settings.customHeaders && typeof settings.customHeaders === "object") for (const v of Object.values(settings.customHeaders)) if (v) exact.push(String(v));
    const health = await milaHealthCheck({ settings }).catch((e) => [{ level: "err", title: "health check failed", detail: e.message }]);
    const keyPresence = {};
    for (const [p, v] of Object.entries(settings.apiKeys || {})) keyPresence[p] = !!v;
    const { apiKeys, customHeaders, ...restSettings } = settings;
    const skills = (typeof getAllSkills === "function" ? await getAllSkills().catch(() => []) : (all.agentSkills || [])).map((s) => ({
      name: s.name, match: s.match, builtin: !!s.builtin || String(s.id || "").startsWith("builtin-"), enabled: s.enabled !== false,
      learnedNotes: (String(s.content || "").split("## Learned notes")[1] || "").split("\n").filter((l) => /^\s*-\s/.test(l)).length,
    }));
    const routines = (all.routines || []).map((r) => ({
      id: r.id, name: r.name, steps: (r.steps || []).length, actions: (r.steps || []).map((s) => s.action),
      variables: (r.variables || []).map((v) => v.key), startHost: (() => { try { return new URL(r.startUrl).host; } catch (e) { return ""; } })(),
      schedule: r.schedule ? { enabled: !!r.schedule.enabled, days: r.schedule.days, time: r.schedule.time } : null, stats: r.stats || {},
    }));
    const report = {
      kind: "mila-bug-report", version: chrome.runtime.getManifest().version, createdAt: new Date().toISOString(),
      browser: navigator.userAgent, uiLanguage: (() => { try { return chrome.i18n.getUILanguage(); } catch (e) { return ""; } })(),
      keys: keyPresence, lastUsed: all.lastUsed || null, settings: restSettings,
      health, uiErrors: all[DIAG_ERR_KEY] || [],
      runs: (all.agentLogs || []).slice(-3), routineRuns: (all.routineRuns || []).slice(-30), routines, skills,
      storageBytes: await chrome.storage.local.getBytesInUse(null).catch(() => null),
    };
    return scrub(report, exact);
  }
  async function saveBugReport() {
    const rep = await buildBugReport();
    const json = JSON.stringify(rep, null, 2);
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    const filename = `mila-hibajelentes-${rep.version}-${stamp}.json`;
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    try {
      await chrome.downloads.download({ url, filename, saveAs: false });
    } catch (e) {
      const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return { filename, bytes: json.length, runs: rep.runs.length, errors: rep.uiErrors.length };
  }
  const BUG_NOTE = () => dL(
    "Kulcsok, tokenek, e-mail-címek, telefonszámok és képernyőképek nélkül. A feladat szövege és az oldalról olvasott részletek benne lehetnek: küldés előtt belenézhetsz.",
    "Without keys, tokens, email addresses, phone numbers or screenshots. The task text and bits read from the page may be in it: you can look before sending.");

  window.milaDiag = { healthCheck: milaHealthCheck, renderHealth, buildBugReport, saveBugReport, bugNote: BUG_NOTE, redact: (s) => redactStr(s, []) };
})();
