// ============================================================
// Mila — Rutinkönyvtár (Fázis 1)
// Felvétel az AI-futásból, mentés, visszajátszás locator-feloldással
// + auto-wait + write-gate. Pro-funkció. A sidepanel.js globálisaira épül
// (isPro, chatEl, L, escapeHtml, appendSystemMessage, appendErrorMessage,
//  askConfirm, isDestructiveText, autoSettle, OPT) — azonos page-scope.
// ============================================================

const ROUTINES_KEY = "routines";

async function getRoutines() {
  const d = await chrome.storage.local.get(ROUTINES_KEY);
  return d[ROUTINES_KEY] || [];
}
async function saveRoutineObj(r) {
  const list = await getRoutines();
  const i = list.findIndex((x) => x.id === r.id);
  if (i >= 0) list[i] = r; else list.push(r);
  await chrome.storage.local.set({ [ROUTINES_KEY]: list });
}
async function deleteRoutineObj(id) {
  const list = (await getRoutines()).filter((x) => x.id !== id);
  await chrome.storage.local.set({ [ROUTINES_KEY]: list });
}

function hostOf(url) { try { return new URL(url).host; } catch (e) { return ""; } }

// Profil: újrahasznosítható változó-értékek (Chrome-autofill módra), lokálisan.
async function getProfile() { const d = await chrome.storage.local.get("profile"); return d.profile || {}; }
async function saveProfile(map) { await chrome.storage.local.set({ profile: map }); }
function slugKey(s) { return (s || "").toString().toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40); }
async function getTabUrl(tabId) { try { const r = await chrome.runtime.sendMessage({ type: "GET_TAB_URL", tabId }); return (r && r.ok) ? r.url : ""; } catch (e) { return ""; } }

// A type-lépések beírt értékeiből változó-jelöltek (futáskor bekérendők).
function detectVariables(steps) {
  const vars = [];
  let n = 0;
  for (const s of steps) {
    if (s.action === "type" && (s.value || s.value === "")) {
      const key = "v" + (++n);
      const loc = s.locator || {};
      const label = (loc.placeholder || loc.ariaLabel || loc.text || s.text || ("Mező " + n)).toString().slice(0, 60);
      s.value = { var: key };
      vars.push({ key, label, source: "prompt", value: "" });
    }
  }
  return vars;
}

// ---- Mentés rutinként (a futás után jelenik meg) ----
function offerSaveRoutine(run) {
  if (!run || !run.steps || !run.steps.length) return;
  // A gomb FREE-ben is LÁTSZIK (🔒-tal) — a némán hiányzó Pro-funkcióról a user nem tudhat,
  // hogy létezik. Kattintásra Free-ben upsell-hint, Pro-ban a mentés-űrlap.
  const pro = (typeof isPro !== "function") || isPro();
  const bar = document.createElement("div");
  bar.className = "msg system";
  const label = `💾 ${L("Mentés rutinként", "Save as routine")} (${run.steps.length} ${L("lépés", "steps")})${pro ? "" : " — 🔒 Pro"}`;
  bar.innerHTML = `<button class="btn-secondary" id="saveRoutineBtn">${label}</button><span id="saveRoutineHint" style="margin-left:8px;font-size:12px;opacity:.8;"></span>`;
  chatEl.appendChild(bar);
  chatEl.scrollTop = chatEl.scrollHeight;
  bar.querySelector("#saveRoutineBtn").addEventListener("click", () => {
    if (pro) { openSaveRoutineForm(run); return; }
    bar.querySelector("#saveRoutineHint").textContent =
      L("A rutinkönyvtár Pro funkció — Beállítások (⚙) → legfelső kártya → Pro.", "The routine library is a Pro feature — Settings (⚙) → top card → Pro.");
  });
}

function openSaveRoutineForm(run) {
  const wrap = document.createElement("div");
  wrap.className = "msg system";
  wrap.innerHTML = `
    <div class="rt-form">
      <strong>💾 ${L("Rutin mentése", "Save routine")}</strong>
      <input id="rtName" type="text" placeholder="${L("Rutin neve…", "Routine name…")}" />
      <div class="rt-hint">${run.steps.length} ${L("lépés rögzítve", "steps recorded")} · ${L("a type-mezők futáskor bekérhetők", "type fields can be prompted at run")}</div>
      <div class="rt-row">
        <button class="btn-primary" id="rtSave">${L("Mentés", "Save")}</button>
        <button class="btn-secondary" id="rtCancel">${L("Mégse", "Cancel")}</button>
      </div>
      <div id="rtMsg" class="rt-hint"></div>
    </div>`;
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;
  wrap.querySelector("#rtCancel").addEventListener("click", () => wrap.remove());
  wrap.querySelector("#rtSave").addEventListener("click", async () => {
    const name = (wrap.querySelector("#rtName").value || "").trim();
    if (!name) { wrap.querySelector("#rtMsg").textContent = L("Adj nevet a rutinnak.", "Enter a routine name."); return; }
    const steps = run.steps.map((s) => ({ ...s }));
    const variables = detectVariables(steps);
    const routine = {
      id: "rt_" + Date.now(),
      name,
      description: (run.task || "").slice(0, 140),
      startUrl: run.startUrl || "",
      matchUrl: hostOf(run.startUrl),
      variables, steps,
      createdAt: Date.now(), updatedAt: Date.now(), version: 1,
      stats: { runs: 0, lastRun: 0, healNeeded: false },
    };
    await saveRoutineObj(routine);
    wrap.innerHTML = `<div class="handoff-done">✓ ${L("Rutin mentve", "Routine saved")}: ${escapeHtml(name)}</div>`;
  });
}

// ÜTEMEZÉS (emlékeztető-lite): off → napi → heti → off. chrome.alarms + értesítés.
// MV3-korlát: a panel-zárt valódi headless futás nem megbízható → ez EMLÉKEZTETŐ
// (értesítés), a tényleges futást a user 1-katt indítja. (Teljes autonóm = v5/MCP.)
async function cycleSchedule(r) {
  const cur = (r.schedule && r.schedule.period) || "off";
  const next = cur === "off" ? "daily" : (cur === "daily" ? "weekly" : "off");
  r.schedule = next === "off" ? null : { period: next };
  await saveRoutineObj(r);
  const alarmName = "routine_" + r.id;
  try {
    if (chrome.alarms) {
      await chrome.alarms.clear(alarmName);
      if (next !== "off") {
        const periodInMinutes = next === "daily" ? 1440 : 10080;
        chrome.alarms.create(alarmName, { periodInMinutes, delayInMinutes: periodInMinutes });
      }
    }
  } catch (e) {}
  appendSystemMessage(`⏰ ${escapeHtml(r.name)}: ${next === "off" ? L("ütemezés ki", "schedule off") : (next === "daily" ? L("napi emlékeztető", "daily reminder") : L("heti emlékeztető", "weekly reminder"))}`);
  openRoutinesPanel();
}

// ---- Könyvtár UI ----
async function openRoutinesPanel() {
  const panel = document.getElementById("routinesPanel");
  const listEl = document.getElementById("routinesList");
  if (!panel || !listEl) return;
  if (typeof isPro === "function" && !isPro()) {
    listEl.innerHTML = `<li class="empty-state">${L("A rutinkönyvtár Pro funkció. Kapcsold be a Beállításokban (Csomag: Pro).", "The routine library is a Pro feature. Enable it in Settings (Tier: Pro).")}</li>`;
    panel.classList.remove("hidden");
    return;
  }
  let routines = await getRoutines();
  const q = ((document.getElementById("rtSearch") || {}).value || "").toLowerCase().trim();
  if (q) routines = routines.filter((r) => ((r.name || "") + " " + (r.description || "")).toLowerCase().includes(q));
  listEl.innerHTML = "";
  if (!routines.length) {
    listEl.innerHTML = `<li class="empty-state">${L("Még nincs mentett rutin. Futtass egy agent-feladatot, majd „Mentés rutinként”.", "No saved routines yet. Run an agent task, then 'Save as routine'.")}</li>`;
  } else {
    for (const r of routines) {
      const li = document.createElement("li");
      const heal = (r.stats && r.stats.healNeeded) ? " ⚠️" : "";
      const sched = r.schedule ? ` · ⏰ ${r.schedule.period === "daily" ? L("napi", "daily") : L("heti", "weekly")}` : "";
      li.innerHTML = `
        <span class="history-title">🔁 ${escapeHtml(r.name)}${heal}</span>
        <span class="history-date">${(r.steps || []).length} ${L("lépés", "steps")}${sched}</span>
        <button class="rt-sched-btn history-delete" data-id="${r.id}" title="${L("Ütemezés (emlékeztető)", "Schedule (reminder)")}">⏰</button>
        <button class="rt-export-btn history-delete" data-id="${r.id}" title="Export .json">📤</button>
        <button class="history-delete" data-id="${r.id}" title="${L("Törlés", "Delete")}">✕</button>`;
      li.addEventListener("click", (e) => {
        if (e.target.classList.contains("history-delete")) return;
        panel.classList.add("hidden");
        previewRoutine(r); // előbb előnézet, onnan „▶ Futtatás"
      });
      li.querySelector(".rt-sched-btn").addEventListener("click", (e) => { e.stopPropagation(); cycleSchedule(r); });
      li.querySelector(".rt-export-btn").addEventListener("click", (e) => { e.stopPropagation(); exportRoutine(r); });
      li.querySelectorAll(".history-delete")[2].addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!confirm(L("Törlöd ezt a rutint?", "Delete this routine?"))) return;
        await deleteRoutineObj(r.id);
        openRoutinesPanel();
      });
      listEl.appendChild(li);
    }
  }
  panel.classList.remove("hidden");
}

// Egy lépés ember által olvasható leírása (előnézethez).
function stepHuman(s) {
  if (s.action === "navigate") return `${L("Megnyitja", "Opens")}: ${s.url || ""}`;
  if (s.action === "click") return `${L("Rákattint", "Clicks")}: ${s.text || "—"}`;
  if (s.action === "type") {
    const v = (s.value && s.value.var) ? "«" + s.value.var + "»" : (typeof s.value === "string" ? s.value : (s.text || ""));
    const f = (s.locator && (s.locator.placeholder || s.locator.ariaLabel || s.locator.text)) || "";
    return `${L("Beír", "Types")}${f ? " (" + f + ")" : ""}: ${v}`;
  }
  if (s.action === "scroll") return `${L("Görget", "Scrolls")}: ${s.direction || ""}`;
  if (s.action === "press_key") return `${L("Billentyű", "Key")}: ${s.key || ""}`;
  if (s.action === "widget_set") return `Widget (${s.op}): ${s.target} = ${String(s.value == null ? "" : s.value).slice(0, 40)}`;
  if (s.action === "run_js") return `JS: ${(s.code || "").slice(0, 60)}…`;
  if (s.action === "go_back") return L("Vissza", "Back");
  return s.action || "?";
}

// RUTIN-ELŐNÉZET (dry-run): a lépések emberi listája futtatás ELŐTT (bizalom; importált
// rutinnál pláne). „▶ Futtatás" gombbal indul.
function previewRoutine(r) {
  const wrap = document.createElement("div");
  wrap.className = "msg system";
  const steps = (r.steps || []).map((s, i) => `<li>${i + 1}. ${escapeHtml(stepHuman(s))}</li>`).join("");
  const heal = (r.stats && r.stats.healNeeded) ? ` <span title="${L("egy korábbi futáskor egy lépés elavult", "a step was stale in a previous run")}">⚠️</span>` : "";
  wrap.innerHTML = `
    <div class="rt-form">
      <strong>👁 ${L("Rutin előnézet", "Routine preview")}: ${escapeHtml(r.name)}${heal}</strong>
      <ol style="margin:4px 0 0 16px;padding:0;font-size:13px;line-height:1.5">${steps}</ol>
      <div class="rt-row">
        <button class="btn-primary" id="rpRun">▶ ${L("Futtatás", "Run")}</button>
        <button class="btn-secondary" id="rpNo">${L("Mégse", "Cancel")}</button>
      </div>
    </div>`;
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;
  wrap.querySelector("#rpNo").addEventListener("click", () => wrap.remove());
  wrap.querySelector("#rpRun").addEventListener("click", () => {
    wrap.querySelector(".rt-form").innerHTML = `<span class="handoff-done">▶ ${L("Indítás…", "Starting…")}</span>`;
    runRoutine(r);
  });
}

// A visszajátszott lépés „szándéka" az AI-fallbackhez (természetes nyelvű cél).
function clickGoal(step) {
  return `Kattints erre az elemre: „${(step.text || "").slice(0, 80)}".`;
}
function typeGoal(step, text) {
  const loc = step.locator || {};
  const field = (loc.placeholder || loc.ariaLabel || loc.text || step.text || "a megfelelő");
  return `Írd be a(z) „${field.toString().slice(0, 60)}" mezőbe ezt a szöveget: „${(text || "").slice(0, 80)}".`;
}

// LÉPÉSENKÉNTI AI-FALLBACK: ha a locator nem oldható fel, egy korlátos (max 5 kör)
// AI-mini-agent megcsinálja CSAK ezt az egy lépést, a meglévő executeAgentTool-lal.
// Visszaadja az új locatort (önjavításhoz). A providert/modellt a fő választóból veszi.
async function aiFallbackStep(tabId, goal) {
  try {
    const provider = providerSelect.value;
    const model = modelSelect.value;
    const apiKey = getApiKey(provider);
    if (!apiKey && provider !== "custom") return { ok: false };
    try { _agentProvider = provider; _agentModel = model; } catch (e) {} // per-modell vision-döntéshez
    const tabRes = await chrome.runtime.sendMessage({ type: "GET_ACTIVE_TAB" });
    const tabInfo = (tabRes && tabRes.ok) ? tabRes.tab : { url: "", title: "" };
    const adapter = getAgentAdapter(provider);
    const system = (await buildAgentSystemPrompt(tabInfo)) +
      "\n\nKORLÁTOZÁS: MOST CSAK EZT AZ EGY RÉSZFELADATOT csináld meg, majd HÍVD a done()-t. Ne csinálj mást. Részfeladat: " + goal;
    let messages = await adapter.buildInitialMessages(goal, []);
    let healLocator = null;
    appendSystemMessage(`🤖 ${L("AI-fallback erre a lépésre", "AI fallback for this step")}: ${escapeHtml((goal || "").slice(0, 80))}`);
    for (let i = 0; i < 5; i++) {
      if (typeof OPT !== "undefined" && OPT.pruneOldScreenshots && adapter.pruneScreenshots) {
        try { adapter.pruneScreenshots(messages); } catch (e) {}
      }
      const resp = await withTimeout(adapter.call({ model, apiKey, system, messages, tools: adapter.buildTools(AGENT_TOOLS), signal: undefined }), 90000, "AI-fallback");
      const parsed = adapter.parseResponse(resp);
      const toolCalls = parsed.toolCalls || [];
      if (!toolCalls.length) break;
      messages.push(parsed.rawAssistantMessage);
      const exec = [];
      let done = false;
      for (const tc of toolCalls) {
        if (tc.name === "done") { done = true; exec.push({ id: tc.id, name: tc.name, result: { ok: true }, isError: false }); continue; }
        const execInput = { ...(tc.input || {}) };
        if (tc.name === "get_page_state") execInput._forceScreenshot = (i === 0);
        try {
          const result = await executeAgentTool(tc.name, execInput, tabId);
          exec.push({ id: tc.id, name: tc.name, result, isError: false });
          if (tc.name === "click" || tc.name === "type") {
            const e = _agentIndexMap.get(execInput.index);
            if (e && e.locator) healLocator = e.locator; // az új, működő locator → önjavítás
          }
        } catch (err) {
          exec.push({ id: tc.id, name: tc.name, result: { error: err.message }, isError: true });
        }
      }
      if (done) return { ok: true, locator: healLocator };
      messages.push(...adapter.buildToolResultMessages(exec));
    }
    return { ok: !!healLocator, locator: healLocator };
  } catch (e) {
    console.warn("[routine] AI-fallback hiba:", e);
    return { ok: false };
  }
}

// ---- Visszajátszás ----
async function runRoutine(routine) {
  if (typeof isPro === "function" && !isPro()) { appendErrorMessage(L("A rutinok Pro funkció.", "Routines are a Pro feature.")); return; }
  const values = await promptVariables(routine.variables || []);
  if (values === null) return; // mégse
  const tabRes = await chrome.runtime.sendMessage({ type: "GET_ACTIVE_TAB" });
  if (!tabRes || !tabRes.ok) { appendErrorMessage(L("Nincs használható lap.", "No usable tab.")); return; }
  const tabId = tabRes.tab.id;
  appendSystemMessage(`🔁 ${L("Rutin indul", "Running routine")}: ${escapeHtml(routine.name)}`);

  let stepNo = 0;
  const pendingHeals = []; // {step, locator} — AI-fallback által javított locatorok (jóváhagyásra)
  for (const step of routine.steps) {
    stepNo++;
    try {
      if (step.action === "navigate") {
        await chrome.runtime.sendMessage({ type: "NAVIGATE", tabId, url: step.url });
        await settle(tabId, 15000);
      } else if (step.action === "go_back") {
        await chrome.runtime.sendMessage({ type: "GO_BACK", tabId });
        await settle(tabId);
      } else if (step.action === "scroll") {
        await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId, frameId: 0, payload: { type: "SCROLL", direction: step.direction || "down", amount: step.amount || "page" } });
        await settle(tabId);
      } else if (step.action === "press_key") {
        await chrome.runtime.sendMessage({ type: "CDP_PRESS_KEY", tabId, key: step.key });
        await settle(tabId);
      } else if (step.action === "widget_set") {
        // Csomagolt widget-művelet (CKEditor/Chosen/Select2/rejtett mező) — {{var}} helyettesítés az értékben.
        let value = step.value;
        const sub = (v) => String(v).replace(/\{\{(\w+)\}\}/g, (m, k) => (values[k] != null ? String(values[k]) : m));
        try { value = Array.isArray(value) ? value.map(sub) : (value == null ? value : sub(value)); } catch (e) {}
        const r = await chrome.runtime.sendMessage({ type: "WIDGET_SET", tabId, op: step.op, target: step.target, value, allFrames: true });
        if (!r || !r.ok) appendSystemMessage(L(`⚠️ ${stepNo}. lépés (widget_set) hiba: ${(r && r.error) || "ismeretlen"}`, `Step ${stepNo} (widget_set) error: ${(r && r.error) || "unknown"}`));
        await settle(tabId);
      /* @dev-only:start */
      } else if (step.action === "run_js") {
        // JS-injektálás a lap MAIN-world-jébe (CKEditor/Chosen/stb. widgetek beállítása).
        // A {{var}} placeholdereket a rutin-változókkal helyettesítjük.
        let code = step.code || "";
        try { code = code.replace(/\{\{(\w+)\}\}/g, (m, v) => (values[v] != null ? String(values[v]) : m)); } catch (e) {}
        const r = await chrome.runtime.sendMessage({ type: "RUN_JS", tabId, code, allFrames: step.allFrames !== false });
        if (!r || !r.ok) appendSystemMessage(L(`⚠️ ${stepNo}. lépés (run_js) hiba: ${(r && r.error) || "ismeretlen"}`, `Step ${stepNo} (run_js) error: ${(r && r.error) || "unknown"}`));
        await settle(tabId);
      /* @dev-only:end */
      } else if (step.action === "click") {
        // write-gate: visszafordíthatatlan gyanús lépésnél jóváhagyás
        if (typeof OPT !== "undefined" && OPT.writeGate && OPT.writeGate.enabled &&
            typeof isDestructiveText === "function" && isDestructiveText(step.text)) {
          const ok = await askConfirm(L(
            `Megerősítés egy lehetséges visszafordíthatatlan lépéshez: „${(step.text || "").slice(0, 60)}". Engedélyezed?`,
            `Confirm a possibly irreversible step: "${(step.text || "").slice(0, 60)}". Allow?`
          ));
          if (!ok) { appendSystemMessage(L(`⏹️ ${stepNo}. lépés kihagyva (nem engedélyezted).`, `Step ${stepNo} skipped (declined).`)); continue; }
        }
        const beforeUrl = step.expectNav ? await getTabUrl(tabId) : "";
        let usedFallback = false;
        const res = await replayResolveAct(tabId, { type: "LOCATOR_CLICK", locator: step.locator });
        if (!res.found) {
          usedFallback = true;
          const fb = await aiFallbackStep(tabId, clickGoal(step));
          if (!fb.ok) return haltRoutine(routine, stepNo, step);
          if (fb.locator) pendingHeals.push({ step, locator: fb.locator });
        }
        await settle(tabId);
        // POSTCONDITION: ha a lépés navigációt várt, de az URL nem változott, a locator
        // valószínűleg rossz elemet talált → AI-fallback (újra, helyesen).
        if (!usedFallback && step.expectNav) {
          const afterUrl = await getTabUrl(tabId);
          if (afterUrl && beforeUrl && afterUrl === beforeUrl) {
            appendSystemMessage(L(`↻ ${stepNo}. lépés: a várt oldalváltás elmaradt — AI-fallback.`, `Step ${stepNo}: expected navigation didn't happen — AI fallback.`));
            const fb = await aiFallbackStep(tabId, clickGoal(step));
            if (!fb.ok) return haltRoutine(routine, stepNo, step);
            if (fb.locator) pendingHeals.push({ step, locator: fb.locator });
            await settle(tabId);
          }
        }
      } else if (step.action === "type") {
        const text = (step.value && step.value.var) ? (values[step.value.var] || "") : (typeof step.value === "string" ? step.value : (step.text || ""));
        const res = await replayResolveAct(tabId, { type: "LOCATOR_TYPE", locator: step.locator, text, clear: step.clear !== false });
        if (!res.found) {
          const fb = await aiFallbackStep(tabId, typeGoal(step, text));
          if (!fb.ok) return haltRoutine(routine, stepNo, step);
          if (fb.locator) pendingHeals.push({ step, locator: fb.locator });
        }
        if (step.submit) { try { await chrome.runtime.sendMessage({ type: "CDP_PRESS_KEY", tabId, key: "Enter" }); } catch (e) {} }
        await settle(tabId);
      } else {
        // Ismeretlen / ebben a buildben nem támogatott lépés (pl. run_js az áruházi buildben) → jelezzük, nem némán ugorjuk át.
        appendSystemMessage(L(`⚠️ ${stepNo}. lépés (${step.action}) ebben a Mila-buildben nem támogatott — kihagyva.`, `Step ${stepNo} (${step.action}) is not supported in this Mila build — skipped.`));
      }
    } catch (e) {
      return haltRoutine(routine, stepNo, step, e.message);
    }
  }

  // Highlight-overlay tisztítás a futás végén
  try { await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId, frameId: 0, payload: { type: "HIGHLIGHT_OFF" } }); } catch (e) {}

  routine.stats = routine.stats || {};
  routine.stats.runs = (routine.stats.runs || 0) + 1;
  routine.stats.lastRun = Date.now();
  routine.stats.healNeeded = false;

  // ÖNJAVÍTÁS (jóváhagyással): ha az AI-fallback friss, működő locatorokat talált,
  // felajánljuk a rutin frissítését — így legközelebb már AI nélkül megy.
  if (pendingHeals.length) {
    const ok = await askConfirm(L(
      `${pendingHeals.length} lépés locatora elavult volt — az AI megoldotta. Frissítsem a rutint a friss locatorokkal (legközelebb AI nélkül megy)?`,
      `${pendingHeals.length} step locator(s) were stale — AI handled them. Update the routine with the fresh locators (next run without AI)?`
    ));
    if (ok) { pendingHeals.forEach((p) => { p.step.locator = p.locator; }); routine.updatedAt = Date.now(); }
    else { routine.stats.healNeeded = true; }
  }

  try { await saveRoutineObj(routine); } catch (e) {}
  appendSystemMessage(`✓ ${L("Rutin kész", "Routine done")}: ${escapeHtml(routine.name)} (${routine.steps.length} ${L("lépés", "steps")}${pendingHeals.length ? ", " + pendingHeals.length + " " + L("AI-javítás", "AI-fix") : ""})`);
}

async function settle(tabId, loadMs) {
  if (typeof autoSettle === "function") {
    try { await autoSettle(tabId, loadMs ? { loadMs } : undefined); return; } catch (e) {}
  }
  await new Promise((r) => setTimeout(r, 500));
}

// Locatort feloldja és cselekszik: előbb a top frame, majd minden frame.
async function replayResolveAct(tabId, payload) {
  try {
    const r = await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId, frameId: 0, payload });
    if (r && r.ok && r.result && r.result.found) return r.result;
  } catch (e) {}
  try {
    const all = await chrome.runtime.sendMessage({ type: "RUN_IN_ALL_FRAMES", tabId, payload });
    for (const fr of (all && all.results) || []) {
      if (fr.result && fr.result.found) return fr.result;
    }
  } catch (e) {}
  return { found: false };
}

async function haltRoutine(routine, stepNo, step, err) {
  routine.stats = routine.stats || {};
  routine.stats.healNeeded = true;
  try { await saveRoutineObj(routine); } catch (e) {}
  const what = step.text || step.url || step.action || "";
  appendErrorMessage(
    `⚠️ ${L(`A(z) ${stepNo}. lépést nem sikerült visszajátszani`, `Couldn't replay step ${stepNo}`)} ("${escapeHtml(what.toString().slice(0, 60))}")` +
    (err ? ": " + escapeHtml(err) : "") + ". " +
    L("Az oldal valószínűleg megváltozott. Fejezd be Agent módban (írd be a feladatot), vagy vedd fel újra a rutint.",
      "The page likely changed. Finish in Agent mode (type the task), or re-record the routine.")
  );
}

// Változó-bekérő mini-form profil-előtöltéssel + „megjegyzés legközelebbre".
// Promise<map | null> (null = mégse).
async function promptVariables(variables) {
  const vs = (variables || []).filter((v) => v.source !== "fixed");
  if (!vs.length) return {};
  const profile = await getProfile();
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "msg system";
    wrap.innerHTML = `
      <div class="rt-form">
        <strong>${L("Rutin paraméterek", "Routine parameters")}</strong>
        ${vs.map((v) => {
          const sk = slugKey(v.label);
          const pre = (profile[sk] != null ? profile[sk] : (v.value || ""));
          return `<label class="rt-var">${escapeHtml(v.label)}<input data-k="${escapeHtml(v.key)}" data-s="${escapeHtml(sk)}" type="text" value="${escapeHtml(pre)}" /></label>`;
        }).join("")}
        <label class="rt-hint rt-row" style="align-items:center"><input type="checkbox" id="rvRemember" checked /> ${L("Megjegyzés legközelebbre (profil)", "Remember for next time (profile)")}</label>
        <div class="rt-row">
          <button class="btn-primary" id="rvGo">${L("Indít", "Run")}</button>
          <button class="btn-secondary" id="rvNo">${L("Mégse", "Cancel")}</button>
        </div>
      </div>`;
    chatEl.appendChild(wrap);
    chatEl.scrollTop = chatEl.scrollHeight;
    wrap.querySelector("#rvNo").addEventListener("click", () => { wrap.remove(); resolve(null); });
    wrap.querySelector("#rvGo").addEventListener("click", async () => {
      const map = {};
      const remember = wrap.querySelector("#rvRemember").checked;
      const prof = await getProfile();
      wrap.querySelectorAll("input[data-k]").forEach((inp) => {
        const val = inp.value;
        map[inp.getAttribute("data-k")] = val;
        if (remember && val) prof[inp.getAttribute("data-s")] = val;
      });
      if (remember) { try { await saveProfile(prof); } catch (e) {} }
      wrap.querySelector(".rt-form").innerHTML = `<span class="handoff-done">▶ ${L("Indítás…", "Starting…")}</span>`;
      resolve(map);
    });
  });
}

// ---- Export / Import (megoszthatóság — a marketplace magja) ----
// A rutin megosztható: NINCS benne API-kulcs vagy PII (a type-értékek változók,
// a tényleges adat a profilban/futáskori bekérésben él, ami NEM kerül a fájlba).
function rtDownload(text, filename) {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
function rtSlug(s) { return (s || "routine").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "routine"; }
function sanitizeRoutineForExport(r) {
  return { name: r.name, description: r.description || "", startUrl: r.startUrl || "", matchUrl: r.matchUrl || "", variables: r.variables || [], steps: r.steps || [], version: r.version || 1 };
}
function exportRoutine(r) {
  rtDownload(JSON.stringify({ type: "mila-routine", version: 1, routine: sanitizeRoutineForExport(r) }, null, 2), rtSlug(r.name) + ".mila-routine.json");
}
async function exportAllRoutines() {
  const list = await getRoutines();
  if (!list.length) { appendSystemMessage(L("Nincs exportálható rutin.", "No routines to export.")); return; }
  rtDownload(JSON.stringify({ type: "mila-routines", version: 1, routines: list.map(sanitizeRoutineForExport) }, null, 2), "mila-routines.json");
  appendSystemMessage(`✓ ${list.length} ${L("rutin exportálva.", "routine(s) exported.")}`);
}
async function importRoutineFiles(files) {
  if (typeof isPro === "function" && !isPro()) { appendErrorMessage(L("A rutinok Pro funkció.", "Routines are a Pro feature.")); return; }
  if (!files || !files.length) return;
  let added = 0;
  for (const f of files) {
    try {
      const data = JSON.parse(await f.text());
      const incoming = data.routines ? data.routines : (data.routine ? [data.routine] : (Array.isArray(data) ? data : [data]));
      for (const r of incoming) {
        if (!r || !r.name || !Array.isArray(r.steps)) continue;
        await saveRoutineObj({
          id: "rt_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          name: r.name, description: r.description || "", startUrl: r.startUrl || "",
          matchUrl: r.matchUrl || hostOf(r.startUrl), variables: r.variables || [], steps: r.steps,
          createdAt: Date.now(), updatedAt: Date.now(), version: r.version || 1,
          stats: { runs: 0, lastRun: 0, healNeeded: false },
        });
        added++;
      }
    } catch (e) { console.warn("[routine] import hiba:", e); }
  }
  appendSystemMessage(added ? `✓ ${added} ${L("rutin importálva.", "routine(s) imported.")}` : L("❌ Nem találtam érvényes rutint a fájl(ok)ban.", "❌ No valid routine found in the file(s)."));
  openRoutinesPanel();
}

// Gomb-bekötés (a script a DOM után tölt be)
(function () {
  const btn = document.getElementById("routinesBtn");
  if (btn) btn.addEventListener("click", openRoutinesPanel);
  const close = document.getElementById("closeRoutinesBtn");
  if (close) close.addEventListener("click", () => document.getElementById("routinesPanel").classList.add("hidden"));
  const imp = document.getElementById("rtImportBtn");
  if (imp) imp.addEventListener("click", () => document.getElementById("rtImportInput").click());
  const impIn = document.getElementById("rtImportInput");
  if (impIn) impIn.addEventListener("change", (e) => { importRoutineFiles(Array.from(e.target.files || [])); e.target.value = ""; });
  const expAll = document.getElementById("rtExportAllBtn");
  if (expAll) expAll.addEventListener("click", exportAllRoutines);
  const rtSearch = document.getElementById("rtSearch");
  if (rtSearch) rtSearch.addEventListener("input", openRoutinesPanel);
})();
