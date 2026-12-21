// ============================================================
// Mila — Rutinkönyvtár (Fázis 1)
// Felvétel az AI-futásból, mentés, visszajátszás locator-feloldással
// + auto-wait + write-gate. Pro-funkció. A sidepanel.js globálisaira épül
// (chatEl, L, escapeHtml, appendSystemMessage, appendErrorMessage,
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
      const sample = typeof s.value === "string" ? s.value : "";
      s.value = { var: key };
      vars.push({ key, label, source: "prompt", value: sample }); // a felvett érték az alapérték
    }
  }
  return vars;
}

// ---- Mentés rutinként (a futás után jelenik meg) ----
function offerSaveRoutine(run) {
  if (!run || !run.steps || !run.steps.length) return;
  const bar = document.createElement("div");
  bar.className = "msg system";
  const label = `💾 ${L("Mentés rutinként", "Save as routine")} (${run.steps.length} ${L("lépés", "steps")})`;
  bar.innerHTML = `<button class="btn-secondary" id="saveRoutineBtn">${label}</button><span id="saveRoutineHint" class="rt-hint" style="margin-left:8px"></span>`;
  chatEl.appendChild(bar);
  chatEl.scrollTop = chatEl.scrollHeight;
  bar.querySelector("#saveRoutineBtn").addEventListener("click", () => openSaveRoutineForm(run));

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

// ÜTEMEZÉS: a rutin magától lefut a megadott napokon és időpontban (vagy csak emlékeztet).
// Az időzítést a háttér-worker kezeli (background.js, chrome.alarms); itt az űrlap és a futtató van.
const DAY_LABELS = () => isHuUI() ? ["V", "H", "K", "Sze", "Cs", "P", "Szo"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function scheduleSummary(sched) {
  const s = normalizeSchedule(sched);
  if (!s) return "";
  const labels = DAY_LABELS();
  const days = s.days.length === 7 ? L("minden nap", "every day")
    : (s.days.length === 5 && [1, 2, 3, 4, 5].every((d) => s.days.includes(d))) ? L("hétköznap", "weekdays")
    : DAY_ORDER.filter((d) => s.days.includes(d)).map((d) => labels[d]).join(", ");
  const mode = s.mode === "remind" ? L("emlékeztető", "reminder") : L("fut", "runs");
  let last = "";
  if (s.last && s.last.at) {
    const t = new Date(s.last.at).toLocaleString(isHuUI() ? "hu-HU" : "en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    last = ` · ${L("utoljára", "last")} ${t} ${s.last.running ? "…" : (s.last.ok ? "✓" : "⚠️")}`;
  }
  return `⏰ ${days} ${s.time} (${mode})${last}`;
}

function openScheduleForm(r) {
  const s = normalizeSchedule(r.schedule) || { mode: "run", time: "07:00", days: [1, 2, 3, 4, 5], aiFallback: false, allowDestructive: false };
  const labels = DAY_LABELS();
  const wrap = document.createElement("div");
  wrap.className = "msg system";
  wrap.innerHTML = `<div class="rt-form sched-form">
    <strong>⏰ ${L("Ütemezés", "Schedule")}: ${escapeHtml(r.name)}</strong>
    <div class="rt-row">
      <label><input type="radio" name="scMode" value="run" ${s.mode === "run" && r.schedule ? "checked" : ""}> ${L("Futtatás magától", "Run on its own")}</label>
      <label><input type="radio" name="scMode" value="remind" ${s.mode === "remind" && r.schedule ? "checked" : ""}> ${L("Csak emlékeztető", "Reminder only")}</label>
      <label><input type="radio" name="scMode" value="off" ${!r.schedule ? "checked" : ""}> ${L("Ki", "Off")}</label>
    </div>
    <div class="rt-row"><label>${L("Időpont", "Time")} <input type="time" id="scTime" value="${escapeHtml(s.time)}"></label></div>
    <div class="rt-row sched-days">${DAY_ORDER.map((d) => `<label><input type="checkbox" data-day="${d}" ${s.days.includes(d) ? "checked" : ""}> ${labels[d]}</label>`).join("")}</div>
    <label class="sched-opt"><input type="checkbox" id="scAi" ${s.aiFallback ? "checked" : ""}> ${L("AI-javítás, ha egy lépés elakad (modellhívás, költséggel jár)", "AI fix when a step gets stuck (model call, costs money)")}</label>
    <label class="sched-opt"><input type="checkbox" id="scDestr" ${s.allowDestructive ? "checked" : ""}> ${L("Törlés/küldés jellegű lépés is lefuthat jóváhagyás nélkül", "Delete/send-like steps may run without approval")}</label>
    <div class="rt-hint">${L("A változók a mentett alapértéküket kapják. A rutin egy háttérlapon fut, a végén értesítést kapsz; ha elakad, a lap nyitva marad. Csak akkor fut, ha a Chrome nyitva van; ha az időpontban zárva volt, a következő indításkor (12 órán belül) pótolja.", "Variables use their saved default. The routine runs in a background tab and you get a notification at the end; if it gets stuck, the tab stays open. It only runs while Chrome is open; if Chrome was closed at that time, it catches up at the next start (within 12 hours).")}</div>
    <div class="rt-row">
      <button class="btn-primary" id="scSave">${L("Mentés", "Save")}</button>
      <button class="btn-secondary" id="scNow">▶ ${L("Próbafutás most", "Test run now")}</button>
      <button class="btn-secondary" id="scNo">${L("Mégse", "Cancel")}</button>
    </div></div>`;
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;
  wrap.querySelector("#scNo").addEventListener("click", () => wrap.remove());
  const read = () => {
    const mode = (wrap.querySelector('input[name="scMode"]:checked') || {}).value || "off";
    const days = [...wrap.querySelectorAll("input[data-day]")].filter((c) => c.checked).map((c) => +c.dataset.day);
    return { mode, time: wrap.querySelector("#scTime").value || "07:00", days, aiFallback: wrap.querySelector("#scAi").checked, allowDestructive: wrap.querySelector("#scDestr").checked };
  };
  wrap.querySelector("#scSave").addEventListener("click", async () => {
    const v = read();
    const fresh = (await getRoutines()).find((x) => x.id === r.id) || r;
    if (v.mode === "off") fresh.schedule = null;
    else {
      if (!v.days.length) { appendErrorMessage(L("Jelölj be legalább egy napot.", "Pick at least one day.")); return; }
      fresh.schedule = { ...v, since: Date.now(), last: (fresh.schedule && fresh.schedule.last) || null };
    }
    await saveRoutineObj(fresh); // a háttér-worker a tároló változásából újraidőzít
    wrap.remove();
    if (!fresh.schedule) appendSystemMessage(`⏰ ${fresh.name}: ${L("ütemezés kikapcsolva", "schedule off")}`);
    else {
      const next = nextOccurrence(fresh.schedule);
      const when = next ? new Date(next).toLocaleString(isHuUI() ? "hu-HU" : "en-GB", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
      appendSystemMessage(`${scheduleSummary(fresh.schedule)} · ${L("következő", "next")}: ${when}`);
    }
  });
  wrap.querySelector("#scNow").addEventListener("click", async () => {
    const v = read();
    // A próbafutás az űrlap AI- és jóváhagyás-kapcsolóival megy, az ütemezést nem módosítja.
    const res = await chrome.runtime.sendMessage({ type: "RUN_ROUTINE_NOW", id: r.id, ai: v.aiFallback, destr: v.allowDestructive });
    appendSystemMessage(res && res.ok ? L("▶ A próbafutás elindult egy háttérlapon; a végén értesítést kapsz.", "▶ Test run started in a background tab; you will get a notification at the end.")
      : L("A próbafutás nem indult el: ", "The test run did not start: ") + ((res && res.error) || ""));
  });
}

// A futtató: sidepanel.html?run=<id> egy háttérlapon. Saját munkalapot nyit, visszajátszik, rögzíti
// az eredményt, értesít, és bezárja magát (sikernél a munkalapot is).
async function runScheduledRoutine(id) {
  document.title = "Mila ⏰";
  const r0 = (await getRoutines()).find((x) => x.id === id);
  if (!r0) { window.close(); return; }
  const q = new URLSearchParams(location.search);
  const s = { ...(normalizeSchedule(r0.schedule) || { aiFallback: false, allowDestructive: false }) };
  if (q.has("ai")) s.aiFallback = q.get("ai") === "1";
  if (q.has("destr")) s.allowDestructive = q.get("destr") === "1";
  const started = Date.now();
  const mark = async (last, extra) => {
    const list = await getRoutines();
    const x = list.find((y) => y.id === id);
    if (!x) return null;
    if (x.schedule) x.schedule.last = last;
    if (extra) extra(x);
    await saveRoutineObj(x);
    return x;
  };
  await mark({ at: started, running: true });
  rtAiReset();
  appendSystemMessage(`⏰ ${L("Ütemezett rutin", "Scheduled routine")}: ${r0.name}`);
  const values = {};
  for (const v of r0.variables || []) values[v.key] = v.value != null ? v.value : "";
  let tab = null, res;
  try {
    tab = await chrome.tabs.create({ url: r0.startUrl || "about:blank", active: false });
    await settle(tab.id, 20000);
    try { await ensureRoutineStart(r0, tab.id); } catch (e) {}
    res = await replaySteps(r0, values, tab.id, { bulk: true, aiFallback: !!s.aiFallback, allowDestructive: s.allowDestructive === true });
    try { await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId: tab.id, frameId: 0, payload: { type: "HIGHLIGHT_OFF" } }); } catch (e) {}
  } catch (e) {
    res = { ok: false, stepNo: 0, error: (e && e.message) || String(e) };
  }
  const url = tab ? await getTabUrl(tab.id) : "";
  await mark({ at: started, ok: !!res.ok, stepNo: res.stepNo || 0, error: res.ok ? "" : String(res.error || "").slice(0, 200), url, secs: Math.round((Date.now() - started) / 1000) }, (x) => {
    x.stats = x.stats || {};
    if (res.ok) { x.stats.runs = (x.stats.runs || 0) + 1; x.stats.lastRun = Date.now(); }
    if (res.heals && res.heals.length) x.stats.healNeeded = true; // jóváhagyni csak kézi futásnál lehet
  });
  let streak = 0;
  try {
    const runs = await logRoutineRun({ routineId: id, name: r0.name, kind: q.get("test") === "1" ? "test" : "scheduled", check: res.check || "", at: started, secs: Math.round((Date.now() - started) / 1000), ok: !!res.ok, stepNo: res.ok ? 0 : res.stepNo, error: res.ok ? "" : String(res.error || "").slice(0, 200), url });
    streak = routineFailStreak(runs, id);
  } catch (e) {}
  const streakTxt = streak >= 2 ? L(` ${streak}. egymás utáni elakadás: az oldal valószínűleg megváltozott, érdemes a rutint újra felvenni.`, ` Stuck ${streak} times in a row: the page probably changed; consider re-recording the routine.`) : "";
  notifyUser(res.ok ? L(`✓ Rutin lefutott: ${r0.name}`, `✓ Routine done: ${r0.name}`) : L(`⚠️ Rutin elakadt: ${r0.name}`, `⚠️ Routine stuck: ${r0.name}`),
    res.ok ? (res.check === "verified" ? L(`Ellenőrizve: ${res.checkDetail}`, `Checked: ${res.checkDetail}`) : L("Minden lépés végrehajtva, a mentést nem lehetett ellenőrizni. Szúrópróbával nézd meg.", "Every step was carried out; the save could not be checked. Spot-check the result."))
      : L(`${res.stepNo}. lépés: ${res.error}. A lap nyitva maradt.`, `Step ${res.stepNo}: ${res.error}. The tab was left open.`) + streakTxt, { force: true });
  if (res.ok && tab) { try { await chrome.tabs.remove(tab.id); } catch (e) {} }
  setTimeout(async () => { try { const me = await chrome.tabs.getCurrent(); if (me) await chrome.tabs.remove(me.id); else window.close(); } catch (e) { window.close(); } }, 1500);
}

(() => {
  const id = new URLSearchParams(location.search).get("run");
  if (!id) return;
  (typeof MILA_READY !== "undefined" ? MILA_READY : Promise.resolve()).then(() => runScheduledRoutine(id))
    .catch((e) => console.error("[sched]", e));
})();

// ---- Rutin-előzmények ----
// Minden kézi, tömeges és ütemezett futás egy sort kap (utolsó 300): mikor, milyen módon, sikerült-e,
// hol akadt el, hány AI-hívás kellett és mennyibe került. Ebből jön az előzmény-nézet, a CSV-export
// és a figyelmeztetés, ha egy rutin többször egymás után elakad.
const RT_RUNS_KEY = "routineRuns";
let _rtAi = { calls: 0, costFt: 0 };
function rtAiReset() { _rtAi = { calls: 0, costFt: 0 }; }
function rtAiCount(model, resp, adapter) {
  try {
    const u = adapter.getUsage && adapter.getUsage(resp);
    if (!u) return;
    const ft = estimateCostFt(model, u.costIn != null ? u.costIn : u.in, u.out);
    _rtAi.calls++; _rtAi.costFt += ft;
    if (typeof addCredit === "function") addCredit(ft, u.in || 0, u.out || 0).catch(() => {});
  } catch (e) {}
}
async function getRoutineRuns() { const d = await chrome.storage.local.get(RT_RUNS_KEY); return d[RT_RUNS_KEY] || []; }
async function logRoutineRun(e) {
  const list = await getRoutineRuns();
  list.push({ ...e, aiCalls: _rtAi.calls, costFt: Math.round(_rtAi.costFt * 10) / 10 });
  await chrome.storage.local.set({ [RT_RUNS_KEY]: list.slice(-300) });
  return list;
}
// Hányszor akadt el egymás után (a legutóbbitól visszafelé) — 0, ha a legutóbbi sikerült.
function routineFailStreak(list, routineId) {
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const x = list[i];
    if (x.routineId !== routineId) continue;
    if (x.ok) break;
    n++;
  }
  return n;
}
const RT_KIND = () => ({ manual: L("kézi", "manual"), bulk: L("tömeges", "bulk"), scheduled: L("ütemezett", "scheduled"), test: L("próba", "test"), mcp: "MCP" });

async function showRoutineHistory(onlyId) {
  let runs = await getRoutineRuns();
  if (onlyId) runs = runs.filter((x) => x.routineId === onlyId);
  const wrap = document.createElement("div");
  wrap.className = "msg system";
  if (!runs.length) {
    wrap.innerHTML = `<div class="rt-form"><strong>📜 ${L("Rutin-előzmények", "Routine history")}</strong><div class="rt-hint">${L("Még nincs rögzített rutinfutás.", "No routine runs recorded yet.")}</div></div>`;
    chatEl.appendChild(wrap); chatEl.scrollTop = chatEl.scrollHeight; return;
  }
  const kinds = RT_KIND();
  const fmt = (t) => new Date(t).toLocaleString(isHuUI() ? "hu-HU" : "en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const by = new Map();
  for (const x of runs) {
    const a = by.get(x.routineId) || { name: x.name, n: 0, ok: 0, cost: 0, ai: 0 };
    a.n++; if (x.ok) a.ok++; a.cost += x.costFt || 0; a.ai += x.aiCalls || 0; a.name = x.name;
    by.set(x.routineId, a);
  }
  const summary = [...by.entries()].map(([id, a]) => {
    const streak = routineFailStreak(runs, id);
    return `<li><b>${escapeHtml(a.name)}</b>: ${a.n} ${L("futás", "runs")}, ${Math.round(a.ok / a.n * 100)}% ${L("sikeres", "ok")}, ${a.ai} ${L("AI-hívás", "AI calls")}, ~${a.cost.toFixed(1)} Ft${streak >= 2 ? ` · <span class="rt-warn">⚠️ ${streak}× ${L("egymás után elakadt", "stuck in a row")}</span>` : ""}</li>`;
  }).join("");
  const rows = runs.slice(-25).reverse().map((x) => `<tr>
      <td>${fmt(x.at)}</td><td>${escapeHtml(x.name || "")}</td><td>${kinds[x.kind] || x.kind}</td>
      <td>${x.ok ? (x.check === "verified" || (x.rows && x.verifiedRows === x.okRows) ? "✓✓" : "✓") : `⚠️ ${x.stepNo ? L(`${x.stepNo}. lépés`, `step ${x.stepNo}`) : ""}`}${x.rows ? ` · ${x.okRows}/${x.rows}` : ""}</td>
      <td>${x.secs != null ? x.secs + " s" : ""}</td><td>${x.aiCalls ? x.aiCalls + " AI · ~" + x.costFt + " Ft" : "–"}</td></tr>`).join("");
  wrap.innerHTML = `<div class="rt-form rt-history">
    <strong>📜 ${L("Rutin-előzmények", "Routine history")}</strong>
    <ul class="rt-hist-sum">${summary}</ul>
    <table><thead><tr><th>${L("Mikor", "When")}</th><th>${L("Rutin", "Routine")}</th><th>${L("Mód", "Kind")}</th><th>${L("Eredmény", "Result")}</th><th>${L("Idő", "Time")}</th><th>AI</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="rt-row"><button class="btn-secondary" data-act="csv">⬇ CSV</button><button class="btn-secondary" data-act="close">${L("Bezár", "Close")}</button></div>
  </div>`;
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;
  wrap.querySelector('[data-act="close"]').addEventListener("click", () => wrap.remove());
  wrap.querySelector('[data-act="csv"]').addEventListener("click", () => {
    const head = ["time", "routine", "kind", "ok", "checked", "step", "error", "rows", "ok_rows", "seconds", "ai_calls", "cost_huf", "url"];
    const lines = [head.join(";")].concat(runs.map((x) => [new Date(x.at).toISOString(), x.name, x.kind, x.ok ? 1 : 0, x.check === "verified" ? 1 : (x.rows ? (x.verifiedRows || 0) : 0), x.stepNo || "", x.error || "", x.rows || "", x.okRows || "", x.secs || "", x.aiCalls || 0, x.costFt || 0, x.url || ""].map((v) => csvCell(v, ";")).join(";")));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "mila-routine-history.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
}

// ---- Könyvtár UI ----
async function openRoutinesPanel() {
  const panel = document.getElementById("routinesPanel");
  const listEl = document.getElementById("routinesList");
  if (!panel || !listEl) return;
  let routines = await getRoutines();
  const runsAll = await getRoutineRuns();
  const q = ((document.getElementById("rtSearch") || {}).value || "").toLowerCase().trim();
  if (q) routines = routines.filter((r) => ((r.name || "") + " " + (r.description || "")).toLowerCase().includes(q));
  listEl.innerHTML = "";
  if (!routines.length) {
    listEl.innerHTML = `<li class="empty-state">${L("Még nincs mentett rutin. Futtass egy agent-feladatot, majd „Mentés rutinként”.", "No saved routines yet. Run an agent task, then 'Save as routine'.")}</li>`;
  } else {
    for (const r of routines) {
      const li = document.createElement("li");
      const streak = routineFailStreak(runsAll, r.id);
      const heal = streak >= 2 ? ` <span class="rt-warn" title="${L("egymás után elakadt", "stuck in a row")}">⚠️ ${streak}×</span>` : ((r.stats && r.stats.healNeeded) ? " ⚠️" : "");
      const sched = r.schedule ? ` · <span class="rt-sched-line">${escapeHtml(scheduleSummary(r.schedule))}</span>` : "";
      li.className = "rt-li";
      li.innerHTML = `
        <span class="rt-main"><span class="rt-title">${escapeHtml(r.name)}${heal}</span>
        <span class="history-date">${(r.steps || []).length} ${L("lépés", "steps")}${sched}</span></span>
        <button class="rt-sched-btn history-delete" data-id="${r.id}" title="${L("Ütemezés", "Schedule")}">⏰</button>
        <button class="rt-export-btn history-delete" data-id="${r.id}" title="Export .json">📤</button>
        <button class="history-delete" data-id="${r.id}" title="${L("Törlés", "Delete")}">✕</button>`;
      li.addEventListener("click", (e) => {
        if (e.target.classList.contains("history-delete")) return;
        panel.classList.add("hidden");
        previewRoutine(r); // előbb előnézet, onnan „▶ Futtatás"
      });
      li.querySelector(".rt-sched-btn").addEventListener("click", (e) => { e.stopPropagation(); panel.classList.add("hidden"); openScheduleForm(r); });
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
function stepHuman(s, vars) {
  if (s.action === "navigate") return `${L("Megnyitja", "Opens")}: ${s.url || ""}`;
  if (s.action === "click") return `${L("Rákattint", "Clicks")}: ${s.text || "—"}`;
  if (s.action === "type") {
    const v = (s.value && s.value.var) ? "«" + (((vars || []).find((x) => x.key === s.value.var) || {}).label || s.value.var) + "»" : (typeof s.value === "string" ? s.value : (s.text || ""));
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
  const steps = (r.steps || []).map((s) => `<li>${escapeHtml(stepHuman(s, r.variables))}</li>`).join("");
  const heal = (r.stats && r.stats.healNeeded) ? ` <span title="${L("egy korábbi futáskor egy lépés elavult", "a step was stale in a previous run")}">⚠️</span>` : "";
  wrap.innerHTML = `
    <div class="rt-form">
      <strong>👁 ${L("Rutin előnézet", "Routine preview")}: ${escapeHtml(r.name)}${heal}</strong>
      <ol style="margin:4px 0 0 16px;padding:0;font-size:13px;line-height:1.5">${steps}</ol>
      <div class="rt-row">
        <button class="btn-primary" id="rpRun">▶ ${L("Futtatás", "Run")}</button>
        <button class="btn-secondary" id="rpCsv" title="${L("A rutin a táblázat minden sorára lefut", "Runs the routine once for every row of a table")}">📄 ${L("Tömegesen CSV-ből", "Bulk from CSV")}</button>
        <button class="btn-secondary" id="rpNo">${L("Mégse", "Cancel")}</button>
      </div>
    </div>`;
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;
  wrap.querySelector("#rpNo").addEventListener("click", () => wrap.remove());
  wrap.querySelector("#rpCsv").addEventListener("click", () => { wrap.remove(); openBulkFromFile(r); });
  wrap.querySelector("#rpRun").addEventListener("click", () => {
    wrap.querySelector(".rt-form").innerHTML = `<span class="handoff-done">▶ ${L("Indítás…", "Starting…")}</span>`;
    runRoutine(r);
  });
}

// A visszajátszott lépés „szándéka" az AI-fallbackhez (természetes nyelvű cél).
function clickGoal(step) {
  return `Click this element: "${(step.text || "").slice(0, 80)}".`;
}
function typeGoal(step, text) {
  const loc = step.locator || {};
  const field = (loc.placeholder || loc.ariaLabel || loc.text || step.text || "the matching");
  return `Type this text into the "${field.toString().slice(0, 60)}" field: "${(text || "").slice(0, 80)}".`;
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
    // A rutin saját lapja számít (ütemezett futásnál háttérlap), nem a felhasználó aktív lapja.
    let tabInfo = { url: "", title: "" };
    try { const t = await chrome.tabs.get(tabId); tabInfo = { id: t.id, url: t.url, title: t.title }; } catch (e) {}
    const adapter = getAgentAdapter(provider);
    const system = (await buildAgentSystemPrompt(tabInfo)) +
      "\n\n# Scope\nDo ONLY this one sub-task of a saved routine, then call done(). Nothing else. Sub-task: " + goal;
    let messages = await adapter.buildInitialMessages(goal, []);
    // Szűk eszközkészlet: a javító lépés csak ezen a lapon dolgozhat (nincs navigate, feltöltés,
    // letöltés, deep_* vagy run_js), így egy oldalba rejtett utasítás sem vihet ki adatot felügyelet nélkül.
    const FALLBACK_TOOLS = new Set(["get_page_state", "click", "type", "fill_form", "scroll", "press_key", "widget_set", "wait", "read_text", "done", "request_human"]);
    const req = { model: pickFallbackModel(provider, model), apiKey, system, messages, tools: adapter.buildTools(AGENT_TOOLS.filter((t) => FALLBACK_TOOLS.has(t.name))) };
    let healLocator = null;
    appendSystemMessage(`🤖 ${L("AI-fallback erre a lépésre", "AI fallback for this step")}: ${(goal || "").slice(0, 80)}`);
    for (let i = 0; i < 5; i++) {
      if (typeof OPT !== "undefined" && OPT.pruneOldScreenshots && adapter.pruneScreenshots) {
        try { adapter.pruneScreenshots(messages); } catch (e) {}
      }
      const resp = await fallbackCall(adapter, req);
      rtAiCount(req.model, resp, adapter);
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
    appendSystemMessage(`⚠️ ${L("AI-javítás sikertelen", "AI fix failed")}: ${String(e.message || e).slice(0, 300)}`);
    return { ok: false };
  }
}

// Az AI-fallback modellje: a kiválasztott, kivéve ha épp rate-limit alatt van (a fő agent-futás
// ezt feljegyzi) — ilyenkor a szolgáltató egy szabad modellje.
function pickFallbackModel(provider, model) {
  try {
    if ((_modelCooldownUntil.get(model) || 0) <= Date.now()) return model;
    const free = availableModels(provider, Date.now());
    return free.find((m) => modelSupportsVision(provider, m)) || free[0] || model;
  } catch (e) { return model; }
}

// Az AI-fallback modellhívása a fő agent-hurok védelmeivel: rate-limitnél előbb másik szabad
// modellre vált (az ingyenes keret modellenként külön van), ha nincs ilyen, kivárja a legkorábbi
// felszabadulást; túl nagy kérésnél takarékos módra vált (kép nélkül, rövidebb elemlista).
async function fallbackCall(adapter, req) {
  const provider = providerSelect.value;
  let lean = false;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      if (lean && typeof shrinkForLowBudget === "function") shrinkForLowBudget(req.messages);
      try { _agentModel = req.model; } catch (e) {}
      return await withTimeout(adapter.call({ ...req, signal: undefined }), 90000, "AI-fallback");
    } catch (e) {
      if (!lean && typeof isRequestTooLarge === "function" && isRequestTooLarge(e)) { lean = true; continue; }
      const rate = e && (e.status === 429 || e.status === 503 || /\b(429|rate.?limit|quota|overloaded|too many requests)\b/i.test(e.message || ""));
      if (!rate || attempt === 6) throw e;
      const retryS = typeof parseRetrySeconds === "function" ? parseRetrySeconds(e) : 0;
      try { _modelCooldownUntil.set(req.model, Date.now() + Math.max(retryS * 1000, 60000)); } catch (x) {}
      const free = (typeof availableModels === "function" ? availableModels(provider, Date.now()) : []).filter((m) => m !== req.model);
      if (free.length) {
        const next = free.find((m) => modelSupportsVision(provider, m)) || free[0];
        appendSystemMessage(`🔄 ${L(`Rate-limit (${req.model}) → váltok: ${next}`, `Rate limit (${req.model}) → switching to ${next}`)}`);
        req.model = next;
        continue;
      }
      const soon = typeof soonestFreeAt === "function" ? soonestFreeAt(provider) - Date.now() : 0;
      const waitS = Math.min(65, Math.max(Math.ceil(soon / 1000), retryS + 1, 12));
      appendSystemMessage(`⏳ ${L(`Rate-limit, várok ${waitS} mp-et…`, `Rate limit, waiting ${waitS} s…`)}`);
      await new Promise((r) => setTimeout(r, waitS * 1000));
      try { const f = availableModels(provider, Date.now()); if (f.length && !f.includes(req.model)) req.model = f[0]; } catch (x) {}
    }
  }
}

// ---- Visszajátszás ----
// Egy futás (egy kitöltés) a rutin lépéseivel. Nem ír hibát a chatbe: eredményt ad vissza,
// így az egyszeri futás és a tömeges (CSV) futás ugyanazt a motort használja.
// ctx: { bulk, aiFallback (alap: true), allowDestructive (true/false/undefined = kérdez),
//        skipFirst (az első navigate lépést a CSV-sor URL-je helyettesíti), abort() }
// → { ok: true, heals } | { ok: false, stepNo, step, error, stopped }
async function replaySteps(routine, values, tabId, ctx = {}) {
  const heals = []; // {step, locator}: az AI-fallback által talált friss locatorok
  const sub = (v) => String(v).replace(/\{\{([\w.-]+)\}\}/g, (m, k) => (values[k] != null ? String(values[k]) : m));
  const useAi = ctx.aiFallback !== false;
  const fail = (stepNo, step, error) => ({ ok: false, stepNo, step, error: error || "" });
  // Elakadt lépés: AI-fallback (ha engedélyezett), különben hiba.
  const recover = async (stepNo, step, goal) => {
    if (!useAi) return fail(stepNo, step, L("az elem nem található", "element not found"));
    const fb = await aiFallbackStep(tabId, goal);
    if (!fb.ok) return fail(stepNo, step, L("az elem nem található, az AI sem találta", "element not found, the AI could not find it either"));
    if (fb.locator) heals.push({ step, locator: fb.locator });
    return null;
  };

  // ELLENŐRZÉS: az utolsó állapotváltó lépés (mentés) előtt pillanatkép a lap szövegéről;
  // a végén ebből látszik az új siker- vagy hibaüzenet, és visszaolvassuk a beírt mezőket.
  const saveIdx = (() => {
    for (let i = routine.steps.length - 1; i >= 0; i--) {
      const s = routine.steps[i];
      if (s.action === "click" || s.action === "press_key" || (s.action === "type" && s.submit)) return i;
    }
    return -1;
  })();
  let beforeText = null;

  let stepNo = 0;
  for (const step of routine.steps) {
    stepNo++;
    if (ctx.abort && ctx.abort()) return { ...fail(stepNo, step, L("leállítva", "stopped")), stopped: true };
    if (stepNo - 1 === saveIdx && ctx.verify !== false) beforeText = await pageTextForCheck(tabId);
    if (ctx.skipFirst && stepNo === 1) continue;
    try {
      if (step.action === "navigate") {
        await chrome.runtime.sendMessage({ type: "NAVIGATE", tabId, url: sub(step.url || "") });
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
        if (value && typeof value === "object" && !Array.isArray(value) && value.var) value = values[value.var] != null ? values[value.var] : "";
        try { value = Array.isArray(value) ? value.map(sub) : (value == null ? value : sub(value)); } catch (e) {}
        try { if (typeof sanitizeWidgetValue === "function") value = sanitizeWidgetValue(step.op, value); } catch (e) {}
        const r = await chrome.runtime.sendMessage({ type: "WIDGET_SET", tabId, op: step.op, target: step.target, value, allFrames: true });
        if (!r || !r.ok) {
          const err = (r && r.error) || L("ismeretlen", "unknown");
          if (ctx.bulk) return fail(stepNo, step, "widget_set: " + err);
          appendSystemMessage(L(`⚠️ ${stepNo}. lépés (widget_set) hiba: ${err}`, `Step ${stepNo} (widget_set) error: ${err}`));
        }
        await settle(tabId);
      /* @dev-only:start */
      } else if (step.action === "run_js") {
        // JS-injektálás a lap MAIN-world-jébe (CKEditor/Chosen/stb. widgetek beállítása).
        const r = await chrome.runtime.sendMessage({ type: "RUN_JS", tabId, code: sub(step.code || ""), allFrames: step.allFrames !== false });
        if (!r || !r.ok) {
          const err = (r && r.error) || L("ismeretlen", "unknown");
          if (ctx.bulk) return fail(stepNo, step, "run_js: " + err);
          appendSystemMessage(L(`⚠️ ${stepNo}. lépés (run_js) hiba: ${err}`, `Step ${stepNo} (run_js) error: ${err}`));
        }
        await settle(tabId);
      /* @dev-only:end */
      } else if (step.action === "click") {
        // write-gate: visszafordíthatatlan gyanús lépésnél jóváhagyás (tömegesnél előre, egyszer)
        if (ctx.allowDestructive !== true && typeof OPT !== "undefined" && OPT.writeGate && OPT.writeGate.enabled &&
            typeof isDestructiveText === "function" && isDestructiveText(step.text)) {
          const ok = ctx.allowDestructive === false ? false : await askConfirm(L(
            `Megerősítés egy lehetséges visszafordíthatatlan lépéshez: „${(step.text || "").slice(0, 60)}". Engedélyezed?`,
            `Confirm a possibly irreversible step: "${(step.text || "").slice(0, 60)}". Allow?`
          ));
          if (!ok) {
            if (ctx.bulk) return fail(stepNo, step, L("nem engedélyezett lépés", "step not allowed"));
            appendSystemMessage(L(`⏹️ ${stepNo}. lépés kihagyva (nem engedélyezted).`, `Step ${stepNo} skipped (declined).`));
            continue;
          }
        }
        const beforeUrl = step.expectNav ? await getTabUrl(tabId) : "";
        let usedFallback = false;
        const res = await replayResolveAct(tabId, { type: "LOCATOR_CLICK" }, step);
        if (!res.found) {
          usedFallback = true;
          const bad = await recover(stepNo, step, clickGoal(step));
          if (bad) return bad;
        }
        await settle(tabId);
        // POSTCONDITION: ha a lépés navigációt várt, de az URL nem változott, a locator
        // valószínűleg rossz elemet talált → AI-fallback (újra, helyesen).
        if (!usedFallback && step.expectNav) {
          const afterUrl = await getTabUrl(tabId);
          if (afterUrl && beforeUrl && afterUrl === beforeUrl) {
            if (!ctx.bulk) appendSystemMessage(L(`↻ ${stepNo}. lépés: a várt oldalváltás elmaradt — AI-fallback.`, `Step ${stepNo}: expected navigation didn't happen — AI fallback.`));
            const bad = await recover(stepNo, step, clickGoal(step));
            if (bad) return bad;
            await settle(tabId);
          }
        }
      } else if (step.action === "type") {
        const text = (step.value && step.value.var) ? String(values[step.value.var] ?? "") : (typeof step.value === "string" ? sub(step.value) : (step.text || ""));
        const res = await replayResolveAct(tabId, { type: "LOCATOR_TYPE", text, clear: step.clear !== false }, step);
        if (!res.found) {
          const bad = await recover(stepNo, step, typeGoal(step, text));
          if (bad) return bad;
        }
        if (step.submit) { try { await chrome.runtime.sendMessage({ type: "CDP_PRESS_KEY", tabId, key: "Enter" }); } catch (e) {} }
        await settle(tabId);
      } else {
        // Ismeretlen / ebben a buildben nem támogatott lépés (pl. run_js az áruházi buildben).
        if (ctx.bulk) return fail(stepNo, step, L(`a(z) ${step.action} lépés ebben a buildben nem támogatott`, `step ${step.action} is not supported in this build`));
        appendSystemMessage(L(`⚠️ ${stepNo}. lépés (${step.action}) ebben a Mila-buildben nem támogatott — kihagyva.`, `Step ${stepNo} (${step.action}) is not supported in this Mila build — skipped.`));
      }
    } catch (e) {
      return fail(stepNo, step, e.message);
    }
  }
  if (ctx.verify === false || beforeText === null) return { ok: true, heals, check: "none" };
  const chk = await verifyAfterRun(tabId, routine.steps, values, beforeText);
  if (chk.status === "failed") return { ...fail(saveIdx + 1, routine.steps[saveIdx], L("ellenőrzés: ", "check: ") + chk.detail), heals, check: "failed" };
  return { ok: true, heals, check: chk.status, checkDetail: chk.detail };
}

// ---- Mentés utáni ellenőrzés (modellhívás nélkül) ----
const CHECK_OK_RE = /(mentve|elmentve|megtörtént|sikeres|sikerült|frissítve|módosítva|közzétéve|saved|updated|success|published)/i;
const CHECK_ERR_RE = /(hiba|sikertelen|nem sikerült|kötelező|érvénytelen|nem menthető|error|failed|required|invalid|could not)/i;
async function pageTextForCheck(tabId) {
  try {
    const r = await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId, frameId: 0, payload: { type: "READ_TEXT", maxChars: 30000 } });
    return (r && r.ok && r.result && r.result.text) || "";
  } catch (e) { return ""; }
}
function normCheck(v) {
  const s = String(v == null ? "" : v).replace(/\s+/g, " ").trim().toLowerCase();
  const digits = s.replace(/[\s\u00a0.,]|ft|huf|eur|€|\$/g, "");
  return /^-?\d+$/.test(digits) ? digits : s;
}
async function verifyAfterRun(tabId, steps, values, beforeText) {
  const before = new Set(beforeText.split("\n").map((l) => l.trim()).filter(Boolean));
  const after = await pageTextForCheck(tabId);
  const fresh = after.split("\n").map((l) => l.trim()).filter((l) => l.length >= 3 && l.length <= 200 && !before.has(l));
  const errLine = fresh.find((l) => CHECK_ERR_RE.test(l) && !/\b0 (hiba|error)/i.test(l));
  if (errLine) return { status: "failed", detail: L(`az oldal hibát jelzett: „${errLine.slice(0, 120)}”`, `the page reported: "${errLine.slice(0, 120)}"`) };
  const okLine = fresh.find((l) => CHECK_OK_RE.test(l));
  let confirmed = 0, mismatch = null;
  for (const step of steps) {
    if (step.action !== "type" || step.submit) continue;
    const want = (step.value && step.value.var) ? String(values[step.value.var] ?? "") : (typeof step.value === "string" ? String(step.value).replace(/\{\{([\w.-]+)\}\}/g, (m, k) => (values[k] != null ? String(values[k]) : m)) : (step.text || ""));
    if (!want.trim()) continue;
    const r = await replayResolveAct(tabId, { type: "LOCATOR_READ" }, step);
    if (!r.found || !String(r.value || "").trim()) continue; // új oldal vagy kiürült űrlap: nem dönt
    if (normCheck(r.value) === normCheck(want)) confirmed++;
    else if (!mismatch) mismatch = { want, got: String(r.value).slice(0, 80) };
  }
  if (mismatch && !okLine) return { status: "failed", detail: L(`a mező „${mismatch.got}” értéket mutat, nem „${mismatch.want}”-t`, `the field shows "${mismatch.got}", not "${mismatch.want}"`) };
  if (okLine || confirmed) return { status: "verified", detail: okLine ? okLine.slice(0, 120) : L(`${confirmed} mező visszaolvasva`, `${confirmed} field(s) read back`) };
  return { status: "unverified", detail: "" };
}

// A rutin kezdőpontja: ha az első lépés nem navigáció, és a lap nem a rutin oldalán áll,
// előbb megnyitjuk a felvétel kezdő URL-jét (különben a lépések rossz oldalon futnának).
async function ensureRoutineStart(routine, tabId, url) {
  const target = url || routine.startUrl || "";
  if (!target) return;
  if (!url) {
    if ((routine.steps[0] || {}).action === "navigate") return;
    const cur = await getTabUrl(tabId);
    if (cur && hostOf(cur) === hostOf(target)) return;
  }
  await chrome.runtime.sendMessage({ type: "NAVIGATE", tabId, url: target });
  await settle(tabId, 15000);
}

// Önjavítás: a friss locator a lépés ELSŐ helyére kerül, a régi tartalék marad (alt).
function applyHeals(heals) {
  for (const h of heals) {
    const old = h.step.locator;
    h.step.locator = h.locator;
    h.step.alt = [old, ...(h.step.alt || [])].filter(Boolean).slice(0, 3);
  }
}

async function runRoutine(routine) {
  const values = await promptVariables(routine.variables || []);
  if (values === null) return; // mégse
  const tabRes = await chrome.runtime.sendMessage({ type: "GET_ACTIVE_TAB" });
  if (!tabRes || !tabRes.ok) { appendErrorMessage(L("Nincs használható lap.", "No usable tab.")); return; }
  const tabId = tabRes.tab.id;
  appendSystemMessage(`🔁 ${L("Rutin indul", "Running routine")}: ${routine.name}`);
  rtAiReset();
  const t0 = Date.now();
  try { await ensureRoutineStart(routine, tabId); } catch (e) {}

  const res = await replaySteps(routine, values, tabId, {});
  try { await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId, frameId: 0, payload: { type: "HIGHLIGHT_OFF" } }); } catch (e) {}
  try { await logRoutineRun({ routineId: routine.id, name: routine.name, kind: "manual", at: t0, secs: Math.round((Date.now() - t0) / 1000), ok: !!res.ok, check: res.check || "", stepNo: res.ok ? 0 : res.stepNo, error: res.ok ? "" : String(res.error || "").slice(0, 200), url: await getTabUrl(tabId) }); } catch (e) {}
  if (!res.ok) return haltRoutine(routine, res.stepNo, res.step, res.error);

  routine.stats = routine.stats || {};
  routine.stats.runs = (routine.stats.runs || 0) + 1;
  routine.stats.lastRun = Date.now();
  routine.stats.healNeeded = false;

  // ÖNJAVÍTÁS (jóváhagyással): ha az AI-fallback friss, működő locatorokat talált,
  // felajánljuk a rutin frissítését — így legközelebb már AI nélkül megy.
  const pendingHeals = res.heals;
  if (pendingHeals.length) {
    const ok = await askConfirm(L(
      `${pendingHeals.length} lépés locatora elavult volt — az AI megoldotta. Frissítsem a rutint a friss locatorokkal (legközelebb AI nélkül megy)?`,
      `${pendingHeals.length} step locator(s) were stale — AI handled them. Update the routine with the fresh locators (next run without AI)?`
    ));
    if (ok) { applyHeals(pendingHeals); routine.updatedAt = Date.now(); }
    else { routine.stats.healNeeded = true; }
  }

  try { await saveRoutineObj(routine); } catch (e) {}
  const chkTxt = res.check === "verified" ? ` · ✓ ${L("ellenőrizve", "checked")}: ${res.checkDetail}` : (res.check === "unverified" ? ` · ${L("mentés nem ellenőrizhető, nézd meg az oldalon", "save could not be checked, look at the page")}` : "");
  appendSystemMessage(`✓ ${L("Rutin kész", "Routine done")}: ${routine.name} (${routine.steps.length} ${L("lépés", "steps")}${pendingHeals.length ? ", " + pendingHeals.length + " " + L("AI-javítás", "AI-fix") : ""})${chkTxt}`);
}

async function settle(tabId, loadMs) {
  if (typeof autoSettle === "function") {
    try { await autoSettle(tabId, loadMs ? { loadMs } : undefined); return; } catch (e) {}
  }
  await new Promise((r) => setTimeout(r, 500));
}

// Locatort feloldja és cselekszik: előbb a top frame, majd minden frame; a fő locator után
// a tartalékokat (step.alt: korábbi önjavítás előtti/utáni változatok) is kipróbálja.
async function replayResolveAct(tabId, payload, step) {
  const locs = step ? [step.locator, ...(step.alt || [])].filter(Boolean) : [payload.locator];
  for (const locator of locs) {
    const p = { ...payload, locator };
    try {
      const r = await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId, frameId: 0, payload: p });
      if (r && r.ok && r.result && r.result.found) return r.result;
    } catch (e) {}
    try {
      const all = await chrome.runtime.sendMessage({ type: "RUN_IN_ALL_FRAMES", tabId, payload: p });
      for (const fr of (all && all.results) || []) {
        if (fr.result && fr.result.found) return fr.result;
      }
    } catch (e) {}
  }
  return { found: false };
}

async function haltRoutine(routine, stepNo, step, err) {
  routine.stats = routine.stats || {};
  routine.stats.healNeeded = true;
  try { await saveRoutineObj(routine); } catch (e) {}
  const what = step.text || step.url || step.action || "";
  appendErrorMessage(
    `⚠️ ${L(`A(z) ${stepNo}. lépést nem sikerült visszajátszani`, `Couldn't replay step ${stepNo}`)} ("${what.toString().slice(0, 60)}")` +
    (err ? ": " + err : "") + ". " +
    L("Az oldal valószínűleg megváltozott. Fejezd be Agent módban (írd be a feladatot), vagy vedd fel újra a rutint.",
      "The page likely changed. Finish in Agent mode (type the task), or re-record the routine.")
  );
}

// ---- Tömeges futtatás CSV-ből ----
// A rutin egyszer lefut a táblázat minden sorára, modellhívás nélkül (csak elakadáskor, ha
// engedélyezed, AI-javítással). A végén riport és letölthető eredmény-CSV.

// CSV-olvasó: idézőjeles mezők ("" = "), sortörés idézőjelen belül, BOM; elválasztó , ; vagy TAB
// (az első sor alapján — a magyar Excel ;-t ment).
function parseCsv(text) {
  text = String(text || "").replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/, 1)[0] || "";
  const count = (ch) => { let n = 0, q = false; for (const c of first) { if (c === '"') q = !q; else if (!q && c === ch) n++; } return n; };
  const delim = [";", "\t", ","].reduce((best, d) => (count(d) > count(best) ? d : best), ",");
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"' && field === "") q = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const nonEmpty = rows.filter((r) => r.some((x) => String(x).trim() !== ""));
  if (!nonEmpty.length) return { headers: [], rows: [], delim };
  const headers = nonEmpty[0].map((h, i) => String(h).trim() || ("col" + (i + 1)));
  const out = nonEmpty.slice(1).map((r) => {
    const o = {};
    headers.forEach((h, i) => { o[h] = r[i] != null ? String(r[i]) : ""; });
    return o;
  });
  return { headers, rows: out, delim };
}

function csvCell(v, delim) {
  const s = String(v == null ? "" : v);
  return /["\r\n]/.test(s) || s.includes(delim) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const URL_HEADERS = ["url", "link", "href", "cím", "cim", "oldal", "page"];
function normHeader(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ""); }

// Változó → oszlop tipp: kulcs, címke, részleges egyezés, végül sorrend szerint.
function guessMapping(variables, headers) {
  const used = new Set();
  const free = headers.filter((h) => !URL_HEADERS.includes(normHeader(h)));
  const map = {};
  for (const v of variables) {
    const keys = [v.key, v.label].map(normHeader).filter(Boolean);
    let hit = headers.find((h) => !used.has(h) && keys.includes(normHeader(h)));
    if (!hit) hit = headers.find((h) => !used.has(h) && normHeader(h).length > 2 && keys.some((k) => k.includes(normHeader(h)) || normHeader(h).includes(k)));
    if (hit) { map[v.key] = hit; used.add(hit); }
  }
  for (const v of variables) {
    if (map[v.key]) continue;
    const next = free.find((h) => !used.has(h));
    if (next) { map[v.key] = next; used.add(next); }
  }
  return map;
}

function pickCsvFile() {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0];
      resolve(f ? { name: f.name, text: await f.text() } : null);
    });
    inp.click();
  });
}

async function openBulkFromFile(routine) {
  const f = await pickCsvFile();
  if (!f) return;
  openBulkForm(routine, f.text, f.name);
}

// Oszlop-hozzárendelő űrlap. Visszaadja a wrap elemet (a tesztek is ezen keresztül indítják).
function openBulkForm(routine, csvText, fileName) {
  const parsed = parseCsv(csvText);
  const wrap = document.createElement("div");
  wrap.className = "msg system bulk-form";
  if (!parsed.rows.length) {
    wrap.innerHTML = `<div class="rt-form">❌ ${L("A fájlban nincs adatsor (az első sor a fejléc).", "The file has no data rows (the first row is the header).")}</div>`;
    chatEl.appendChild(wrap);
    return wrap;
  }
  const vars = (routine.variables || []).filter((v) => v.source !== "fixed");
  const guess = guessMapping(vars, parsed.headers);
  const urlGuess = parsed.headers.find((h) => URL_HEADERS.includes(normHeader(h))) || "";
  const opts = (sel) => [`<option value="">${L("— fix érték —", "— fixed value —")}</option>`]
    .concat(parsed.headers.map((h) => `<option value="${escapeHtml(h)}"${h === sel ? " selected" : ""}>${escapeHtml(h)}</option>`)).join("");
  const sample = parsed.rows[0];
  const hasDestructive = typeof isDestructiveText === "function" && (routine.steps || []).some((s) => s.action === "click" && isDestructiveText(s.text));
  wrap.innerHTML = `
    <div class="rt-form">
      <strong>📄 ${L("Tömeges futtatás", "Bulk run")}: ${escapeHtml(routine.name)}</strong>
      <div class="rt-hint">${escapeHtml(fileName || "CSV")} · ${parsed.rows.length} ${L("sor", "rows")} · ${parsed.headers.length} ${L("oszlop", "columns")}</div>
      ${vars.map((v) => `
        <label class="rt-var">${escapeHtml(v.label)}
          <select data-k="${escapeHtml(v.key)}">${opts(guess[v.key])}</select>
          <input data-fixed="${escapeHtml(v.key)}" type="text" value="${escapeHtml(v.value || "")}" placeholder="${L("érték minden sorra", "value for every row")}" ${guess[v.key] ? 'style="display:none"' : ""} />
        </label>`).join("")}
      <label class="rt-var">${L("Oldal minden sorhoz (URL-oszlop)", "Page for each row (URL column)")}
        <select data-url="1"><option value="">${L("— a rutin saját kezdőoldala —", "— the routine's own start page —")}</option>${parsed.headers.map((h) => `<option value="${escapeHtml(h)}"${h === urlGuess ? " selected" : ""}>${escapeHtml(h)}</option>`).join("")}</select>
      </label>
      <label class="rt-hint rt-row" style="align-items:center"><input type="checkbox" id="bkAi" checked /> ${L("Elakadáskor AI-javítás (modellhívás, csak ha kell)", "AI fix when a step gets stuck (model call, only when needed)")}</label>
      ${hasDestructive ? `<label class="rt-hint rt-row" style="align-items:center"><input type="checkbox" id="bkDestr" /> ${L("A rutinban visszafordíthatatlan lépés is van (pl. törlés). Minden sorra engedélyezem.", "The routine has an irreversible step (e.g. delete). Allow it for every row.")}</label>` : ""}
      <div class="rt-hint" id="bkSample"></div>
      <div class="rt-row">
        <button class="btn-primary" id="bkRun">▶ ${L("Mind", "All")} (${parsed.rows.length})</button>
        <button class="btn-secondary" id="bkFirst">${L("Csak az első sor (próba)", "First row only (test)")}</button>
        <button class="btn-secondary" id="bkNo">${L("Mégse", "Cancel")}</button>
      </div>
    </div>`;
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;

  const readMapping = () => {
    const mapping = {}, fixed = {};
    wrap.querySelectorAll("select[data-k]").forEach((s) => {
      const k = s.getAttribute("data-k");
      if (s.value) mapping[k] = s.value;
      else fixed[k] = wrap.querySelector(`input[data-fixed="${CSS.escape(k)}"]`).value;
    });
    const urlCol = wrap.querySelector("select[data-url]").value;
    return { mapping, fixed, urlCol };
  };
  const showSample = () => {
    const { mapping, fixed, urlCol } = readMapping();
    const parts = vars.map((v) => `${v.label}: ${mapping[v.key] ? sample[mapping[v.key]] : fixed[v.key]}`);
    if (urlCol) parts.unshift(`URL: ${sample[urlCol]}`);
    wrap.querySelector("#bkSample").textContent = L("1. sor: ", "Row 1: ") + parts.join(" · ").slice(0, 300);
  };
  wrap.querySelectorAll("select[data-k]").forEach((s) => s.addEventListener("change", () => {
    const inp = wrap.querySelector(`input[data-fixed="${CSS.escape(s.getAttribute("data-k"))}"]`);
    inp.style.display = s.value ? "none" : "";
    showSample();
  }));
  wrap.querySelectorAll("input[data-fixed], select[data-url]").forEach((x) => x.addEventListener("input", showSample));
  wrap.querySelector("select[data-url]").addEventListener("change", showSample);
  showSample();

  const start = (onlyFirst) => {
    const m = readMapping();
    const destr = wrap.querySelector("#bkDestr");
    const opts2 = { ...m, aiFallback: wrap.querySelector("#bkAi").checked, allowDestructive: destr ? destr.checked : undefined };
    wrap.querySelector(".rt-form").innerHTML = `<span class="handoff-done">▶ ${L("Indítás…", "Starting…")}</span>`;
    runRoutineBulk(routine, parsed, opts2, onlyFirst ? 1 : parsed.rows.length, fileName);
  };
  wrap.querySelector("#bkRun").addEventListener("click", () => start(false));
  wrap.querySelector("#bkFirst").addEventListener("click", () => start(true));
  wrap.querySelector("#bkNo").addEventListener("click", () => wrap.remove());
  return wrap;
}

let _bulkRunning = false;
async function runRoutineBulk(routine, parsed, opts, limit, fileName) {
  if (_bulkRunning) { appendErrorMessage(L("Már fut egy tömeges futtatás.", "A bulk run is already running.")); return; }
  const tabRes = await chrome.runtime.sendMessage({ type: "GET_ACTIVE_TAB" });
  if (!tabRes || !tabRes.ok) { appendErrorMessage(L("Nincs használható lap.", "No usable tab.")); return; }
  const tabId = tabRes.tab.id;
  const rows = parsed.rows.slice(0, limit);
  const firstIsNav = (routine.steps[0] || {}).action === "navigate";
  // Kezdőoldal soronként: URL-oszlop, különben a rutin saját kezdete (navigate lépés vagy a
  // felvétel kezdő URL-je, végső esetben a mostani lap).
  const fallbackStart = routine.startUrl || (await getTabUrl(tabId));
  _bulkRunning = true;
  let stop = false;
  const results = [];
  const heals = [];
  const box = document.createElement("div");
  box.className = "msg system bulk-progress";
  box.innerHTML = `<div class="rt-form"><strong>📄 ${escapeHtml(routine.name)}</strong><div class="rt-hint" id="bkStat"></div><div class="rt-row"><button class="btn-secondary" id="bkStop">⏹ ${L("Leállítás", "Stop")}</button></div></div>`;
  chatEl.appendChild(box);
  chatEl.scrollTop = chatEl.scrollHeight;
  box.querySelector("#bkStop").addEventListener("click", () => { stop = true; box.querySelector("#bkStop").disabled = true; });
  const stat = (i) => {
    const ok = results.filter((r) => r.ok).length, bad = results.length - ok;
    box.querySelector("#bkStat").textContent = `${i}/${rows.length} · ✓ ${ok} · ✗ ${bad}` + (heals.length ? ` · 🤖 ${heals.length}` : "");
  };
  stat(0);
  const t0 = Date.now();
  try {
    for (let i = 0; i < rows.length; i++) {
      if (stop) break;
      const row = rows[i];
      const values = { ...row };
      for (const v of routine.variables || []) {
        values[v.key] = opts.mapping[v.key] ? (row[opts.mapping[v.key]] ?? "") : (opts.fixed[v.key] ?? v.value ?? "");
      }
      const rowUrl = opts.urlCol ? String(row[opts.urlCol] || "").trim() : "";
      let res;
      try {
        if (rowUrl) await ensureRoutineStart(routine, tabId, rowUrl);
        else if (!firstIsNav && fallbackStart) await ensureRoutineStart(routine, tabId, fallbackStart);
        res = await replaySteps(routine, values, tabId, {
          bulk: true, aiFallback: opts.aiFallback, allowDestructive: opts.allowDestructive === true ? true : false,
          skipFirst: !!rowUrl && firstIsNav, abort: () => stop,
        });
      } catch (e) { res = { ok: false, stepNo: 0, error: e.message }; }
      if (res.stopped) break;
      if (res.ok && res.heals.length) {
        // A friss locator a további sorokra azonnal él (a régi tartalék marad); mentés a végén, jóváhagyással.
        applyHeals(res.heals);
        heals.push(...res.heals);
      }
      results.push({ row, ok: res.ok, check: res.check || "", error: res.ok ? "" : `${L("lépés", "step")} ${res.stepNo}: ${res.error || ""}` });
      stat(i + 1);
    }
  } finally {
    _bulkRunning = false;
    try { await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId, frameId: 0, payload: { type: "HIGHLIGHT_OFF" } }); } catch (e) {}
  }

  const okN = results.filter((r) => r.ok).length, badN = results.length - okN;
  const verN = results.filter((r) => r.ok && r.check === "verified").length;
  try { await logRoutineRun({ routineId: routine.id, name: routine.name, kind: "bulk", verifiedRows: verN, at: t0, secs: Math.round((Date.now() - t0) / 1000), ok: badN === 0 && results.length > 0, rows: results.length, okRows: okN, error: badN ? (results.find((r) => !r.ok) || {}).error || "" : "" }); } catch (e) {}
  routine.stats = routine.stats || {};
  routine.stats.runs = (routine.stats.runs || 0) + okN;
  routine.stats.lastRun = Date.now();
  if (heals.length) {
    const ok = await askConfirm(L(
      `${heals.length} lépésnél az AI talált új elemet. Mentsem a rutinba (legközelebb AI nélkül megy)?`,
      `The AI found a new element for ${heals.length} step(s). Save it into the routine (next run without AI)?`));
    if (ok) routine.updatedAt = Date.now();
    else {
      // Visszaállítás: a futás közbeni javítás csak erre a futásra szólt.
      for (const h of heals) { const alt = h.step.alt || []; h.step.locator = alt[0] || h.step.locator; h.step.alt = alt.slice(1); }
    }
  }
  try { await saveRoutineObj(routine); } catch (e) {}

  const secs = Math.round((Date.now() - t0) / 1000);
  const fails = results.filter((r) => !r.ok).slice(0, 5)
    .map((r) => `<li>${escapeHtml(Object.values(r.row).slice(0, 2).join(" · ").slice(0, 60))}: ${escapeHtml(r.error.slice(0, 120))}</li>`).join("");
  const headers = parsed.headers.concat(["mila_status", "mila_check", "mila_error"]);
  const d = parsed.delim;
  const csvOut = "\uFEFF" + [headers.map((h) => csvCell(h, d)).join(d)]
    .concat(results.map((r) => parsed.headers.map((h) => csvCell(r.row[h], d)).concat([r.ok ? "ok" : "error", r.ok ? (r.check === "verified" ? "verified" : "unverified") : "", csvCell(r.error, d)]).join(d)))
    .join("\r\n");
  const notRun = rows.length - results.length;
  box.innerHTML = `
    <div class="rt-form">
      <strong>${badN || notRun ? "⚠️" : "✓"} ${L("Tömeges futtatás kész", "Bulk run finished")}: ${escapeHtml(routine.name)}</strong>
      <div class="rt-hint" id="bkStat">${L(`${okN} sor lefutott (${verN} ellenőrizve), ${badN} elakadt`, `${okN} rows ran through (${verN} checked), ${badN} got stuck`)}${notRun ? L(`, ${notRun} nem indult el (leállítva)`, `, ${notRun} not started (stopped)`) : ""} · ${secs} s</div>
      ${fails ? `<ul style="margin:4px 0 0 16px;padding:0;font-size:12px">${fails}</ul>` : ""}
      <div class="rt-hint">${L("„Ellenőrizve”: mentés után megjelent a sikerüzenet, vagy a beírt érték visszaolvasva. A többi sornál minden lépés lefutott, de a mentést nem lehetett ellenőrizni: ott érdemes szúrópróbát tenni.", "\"Checked\": a success message appeared after saving, or the typed value was read back. The other rows ran every step but the save could not be checked: spot-check those.")}</div>
      <div class="rt-row"><button class="btn-secondary" id="bkDl">⬇ ${L("Eredmény (CSV)", "Results (CSV)")}</button></div>
    </div>`;
  box.querySelector("#bkDl").addEventListener("click", () => {
    const blob = new Blob([csvOut], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = rtSlug((fileName || routine.name).replace(/\.\w+$/, "")) + "-mila-result.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  chatEl.scrollTop = chatEl.scrollHeight;
  return { ok: okN, failed: badN, notRun, results, csv: csvOut };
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
  const hist = document.getElementById("rtHistoryBtn");
  if (hist) hist.addEventListener("click", () => { document.getElementById("routinesPanel").classList.add("hidden"); showRoutineHistory(); });
  const expAll = document.getElementById("rtExportAllBtn");
  if (expAll) expAll.addEventListener("click", exportAllRoutines);
  const rtSearch = document.getElementById("rtSearch");
  if (rtSearch) rtSearch.addEventListener("input", openRoutinesPanel);
})();
