const PROVIDERS = ["anthropic", "openai", "google", "groq", "xai", "deepseek", "openrouter", "custom"];

let editingSkillId = null; // null = új, "builtin-xxx" = beépített (csak olvasható), "user_xxx" = saját

async function load() {
  const data = await chrome.storage.local.get("settings");
  const s = data.settings || {};
  PROVIDERS.forEach((p) => {
    const keyEl = document.getElementById("key-" + p);
    if (keyEl) keyEl.value = (s.apiKeys && s.apiKeys[p]) || "";
    const modelsEl = document.getElementById("models-" + p);
    if (modelsEl) {
      const list = (s.models && s.models[p]) || [];
      modelsEl.value = list.join("\n");
    }
  });
  document.getElementById("customEndpoint").value = s.customEndpoint || "";
  const chEl = document.getElementById("customHeaders");
  if (chEl) chEl.value = typeof s.customHeaders === "object" ? JSON.stringify(s.customHeaders) : (s.customHeaders || "");
  document.getElementById("defaultSystemPrompt").value = s.defaultSystemPrompt || "";
  const dp = s.domainPolicy || {};
  const dm = document.getElementById("domainMode"); if (dm) dm.value = dp.mode || "off";
  const dl = document.getElementById("domainList"); if (dl) dl.value = (dp.list || []).join("\n");
  setVal("writeGateWords", (s.writeGateWords || []).join(", "));
  // Motor / optimalizálás (settings.opt)
  const o = s.opt || {};
  setChk("optDomFirst", o.domFirst !== false);
  setChk("optAutoWait", o.autoWait !== false);
  setChk("optPrune", o.pruneOldScreenshots !== false);
  setChk("optCap", o.capScreenshot !== false);
  setChk("optAssumeVision", !!o.assumeVision);
  setChk("optLearn", o.learnSkills !== false);
  setChk("optMcpAuto", !!s.mcpAutoConnect);
  setVal("optMcpPort", s.mcpBridgePort || "");
  setVal("optMcpToken", s.mcpBridgeToken || "");
  setChk("optCheapFirst", o.cheapFirst !== false);
  setChk("optRouteEnabled", !!(o.route && o.route.enabled));
  setVal("optRoutePrimary", (o.route && o.route.primary) || "");
  setVal("optRouteFallback", (o.route && o.route.fallback) || "");
  setVal("optCreditCap", (o.creditFek && (o.creditFek.budgetSet || o.creditFek.capFt !== 1500) && o.creditFek.capFt) || 0);
  setVal("mcpServers", (s.mcpServers || []).map((x) => `${x.name}|${x.url}`).join("\n"));
  setVal("optMaxIter", s.maxAgentIterations || 80);
  await renderUsage();
  try { await syncSkillsWithFolder(); } catch (e) {}
  await renderSkillsFolder();
  await renderSkills();
  await renderLogs();
}

// Skill-mappa állapota és gombjai (csatlakoztatás, újraengedélyezés, leválasztás).
async function renderSkillsFolder() {
  const st = await skillsDirStatus();
  const btn = document.getElementById("skillDirBtn");
  const off = document.getElementById("skillDirOffBtn");
  const msg = document.getElementById("skillDirStatus");
  if (!btn) return;
  off.classList.toggle("hidden", !st.connected);
  if (!st.connected) {
    btn.textContent = t("optSkillDirConnect");
    msg.textContent = t("optSkillDirNone");
  } else if (!st.granted) {
    btn.textContent = t("optSkillDirReconnect", [st.name]);
    msg.textContent = t("optSkillDirNoPerm");
  } else {
    const n = (await getUserSkills()).length;
    btn.textContent = t("optSkillDirChange");
    msg.textContent = t("optSkillDirOn", [st.name, String(n)]);
  }
}
async function onSkillDirClick() {
  try {
    const st = await skillsDirStatus();
    const r = (st.connected && !st.granted) ? await syncSkillsWithFolder({ prompt: true }) : await connectSkillsFolder();
    if (r && r.ok) showSkillStatus(t("optSkillDirSynced", [String(r.count), String(r.migrated || 0)]), "ok");
  } catch (e) {
    if (!e || e.name !== "AbortError") showSkillStatus(String((e && e.message) || e), "err");
  }
  await renderSkillsFolder();
  await renderSkills();
}

async function save() {
  // MERGE: a meglévő beállításokat megtartjuk (userName, uiMode, silentMode, opt, …),
  // csak az ezen az oldalon kezelt mezőket írjuk felül. (Korábban felülírta az egészet.)
  const prevData = await chrome.storage.local.get("settings");
  const prev = prevData.settings || {};
  // Egyéni fejlécek validálása (custom endpoint): ha van tartalom, érvényes JSON-objektum legyen.
  const customHeadersRaw = ((document.getElementById("customHeaders") || {}).value || "").trim();
  if (customHeadersRaw) {
    try {
      const parsed = JSON.parse(customHeadersRaw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("nem objektum");
    } catch (e) {
      alert(t("msgBadHeadersJson"));
      return;
    }
  }
  const apiKeys = {};
  const models = {};
  PROVIDERS.forEach((p) => {
    const keyEl = document.getElementById("key-" + p);
    if (keyEl && keyEl.value.trim()) apiKeys[p] = keyEl.value.trim();
    const modelsEl = document.getElementById("models-" + p);
    if (modelsEl) {
      const list = modelsEl.value.split("\n").map((s) => s.trim()).filter(Boolean);
      if (list.length) models[p] = list;
    }
  });
  const settings = {
    ...prev,
    apiKeys, models,
    customEndpoint: document.getElementById("customEndpoint").value.trim(),
    customHeaders: customHeadersRaw,
    defaultSystemPrompt: document.getElementById("defaultSystemPrompt").value,
    maxAgentIterations: parseInt(gVal("optMaxIter"), 10) || 80,
    domainPolicy: {
      mode: (document.getElementById("domainMode") || {}).value || "off",
      list: ((document.getElementById("domainList") || {}).value || "").split("\n").map((x) => x.trim()).filter(Boolean),
    },
    writeGateWords: (gVal("writeGateWords") || "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean),
    mcpServers: (gVal("mcpServers") || "").split("\n").map((l) => {
      const i = l.indexOf("|");
      if (i < 0) return null;
      const name = l.slice(0, i).trim(), url = l.slice(i + 1).trim();
      return (name && url) ? { name, url, enabled: true } : null;
    }).filter(Boolean),
  };
  settings.mcpAutoConnect = gChk("optMcpAuto");
  { const tok = String(gVal("optMcpToken") || "").trim(); if (tok) settings.mcpBridgeToken = tok; else delete settings.mcpBridgeToken; }
  { const port = parseInt(gVal("optMcpPort"), 10); if (port >= 1024 && port <= 65535) settings.mcpBridgePort = port; else delete settings.mcpBridgePort; }
  // Motor / optimalizálás (settings.opt) — a meglévő opt mezőket megőrizzük.
  const prevOpt = prev.opt || {};
  settings.opt = {
    ...prevOpt,
    domFirst: gChk("optDomFirst"),
    autoWait: gChk("optAutoWait"),
    pruneOldScreenshots: gChk("optPrune"),
    capScreenshot: gChk("optCap"),
    assumeVision: gChk("optAssumeVision"),
    learnSkills: gChk("optLearn"),
    cheapFirst: gChk("optCheapFirst"),
    route: { ...(prevOpt.route || {}), enabled: gChk("optRouteEnabled"), primary: gVal("optRoutePrimary"), fallback: gVal("optRouteFallback") },
    creditFek: { ...(prevOpt.creditFek || {}), capFt: Math.max(0, parseInt(gVal("optCreditCap"), 10) || 0), budgetSet: true },
  };
  await chrome.storage.local.set({ settings });
  setDirty(false);
  refreshSummaries();
  showStatus(t("msgSaved"));
}

function showStatus(msg) {
  const el = document.getElementById("saveStatus");
  el.textContent = msg;
  setTimeout(() => (el.textContent = ""), 2000);
}

async function clearHistory() {
  if (!confirm(t("msgConfirmClearChats"))) return;
  await chrome.storage.local.set({ conversations: [] });
  alert(t("msgCleared"));
}

// ============================================================
// SKILLS
// ============================================================
async function renderSkills() {
  const bt = document.getElementById("optBuiltinSkills");
  if (bt && !bt._wired) {
    bt._wired = true;
    bt.addEventListener("change", async () => {
      const { settings: cur } = await chrome.storage.local.get("settings");
      await chrome.storage.local.set({ settings: { ...(cur || {}), builtinSkills: bt.checked } });
      renderSkills();
    });
  }
  if (bt) { const { settings: cur } = await chrome.storage.local.get("settings"); bt.checked = !(cur && cur.builtinSkills === false); }
  const all = await getAllSkills();
  const listEl = document.getElementById("skillsList");
  listEl.innerHTML = "";
  for (const sk of all) {
    const item = document.createElement("div");
    item.className = "skill-item" + (sk.id.startsWith("builtin-") ? " builtin" : "");
    item.innerHTML = `
      <div class="skill-info">
        <strong>${escapeHtmlOpt(sk.name)}</strong>
        ${sk.id.startsWith("builtin-") ? '<span class="skill-badge">' + t("skillBuiltinBadge") + '</span>' : ""}
        <div class="skill-meta">match: <code>${escapeHtmlOpt(sk.match)}</code> · ${escapeHtmlOpt(sk.description || "")}</div>
      </div>
      <div class="skill-actions">
        <button class="skill-export-btn btn-secondary" data-id="${escapeHtmlOpt(sk.id)}" data-i18n="optSkillExportOne" title=".md export">Export .md</button>
        <button class="skill-edit-btn" data-id="${escapeHtmlOpt(sk.id)}">${sk.id.startsWith("builtin-") ? t("skillView") : t("skillEdit")}</button>
      </div>
    `;
    item.querySelector(".skill-edit-btn").addEventListener("click", () => editSkill(sk));
    item.querySelector(".skill-export-btn").addEventListener("click", () => exportSingleSkill(sk));
    listEl.appendChild(item);
  }
}

function editSkill(sk) {
  editingSkillId = sk.id;
  document.getElementById("skillEditor").classList.remove("hidden");
  document.getElementById("skillEditorTitle").textContent = sk.id.startsWith("builtin-") ? t("skillBuiltinTitle") : t("skillEditTitle");
  document.getElementById("skillName").value = sk.name || "";
  document.getElementById("skillMatch").value = sk.match || "";
  document.getElementById("skillDescription").value = sk.description || "";
  document.getElementById("skillOpeningThought").value = sk.openingThought || "";
  document.getElementById("skillContent").value = sk.content || "";
  const isBuiltin = sk.id.startsWith("builtin-");
  ["skillName", "skillMatch", "skillDescription", "skillOpeningThought", "skillContent"].forEach((id) => {
    document.getElementById(id).readOnly = isBuiltin;
  });
  document.getElementById("saveSkillBtn").style.display = isBuiltin ? "none" : "";
  document.getElementById("deleteSkillBtn").classList.toggle("hidden", isBuiltin || sk.id === "new");
}

function newSkill() {
  editingSkillId = "new";
  document.getElementById("skillEditor").classList.remove("hidden");
  document.getElementById("skillEditorTitle").textContent = t("skillNewTitle");
  ["skillName", "skillMatch", "skillDescription", "skillOpeningThought", "skillContent"].forEach((id) => {
    document.getElementById(id).value = "";
    document.getElementById(id).readOnly = false;
  });
  document.getElementById("saveSkillBtn").style.display = "";
  document.getElementById("deleteSkillBtn").classList.add("hidden");
}

async function saveSkillFromForm() {
  const name = document.getElementById("skillName").value.trim();
  const match = document.getElementById("skillMatch").value.trim();
  const description = document.getElementById("skillDescription").value.trim();
  const openingThought = document.getElementById("skillOpeningThought").value.trim();
  const content = document.getElementById("skillContent").value;
  if (!name || !match) {
    alert(t("msgSkillNameMatch"));
    return;
  }
  if (!openingThought) {
    alert(t("msgSkillOpening"));
    return;
  }
  const skill = {
    id: editingSkillId === "new" ? "user_" + Date.now() : editingSkillId,
    name, match, description, openingThought, content,
  };
  await saveUserSkill(skill);
  document.getElementById("skillEditor").classList.add("hidden");
  editingSkillId = null;
  await renderSkills();
}

async function deleteSkillFromForm() {
  if (!editingSkillId || editingSkillId === "new" || editingSkillId.startsWith("builtin-")) return;
  if (!confirm(t("msgConfirmDeleteSkill"))) return;
  await deleteUserSkill(editingSkillId);
  document.getElementById("skillEditor").classList.add("hidden");
  editingSkillId = null;
  await renderSkills();
}

function cancelSkillEdit() {
  document.getElementById("skillEditor").classList.add("hidden");
  editingSkillId = null;
}

// ============================================================
// LOGS
// ============================================================
async function renderLogs() {
  const logs = await getAllAgentLogs();
  const listEl = document.getElementById("logsList");
  listEl.innerHTML = "";
  if (!logs.length) {
    listEl.innerHTML = '<div class="empty-logs">' + t("logsEmpty") + '</div>';
    return;
  }
  for (const run of logs.slice(0, 20)) {
    const dur = run.durationMs ? Math.round(run.durationMs / 1000) + "s" : "—";
    const statusClass = run.status === "error" ? "log-error" : run.status === "done" ? "log-ok" : "log-running";
    const item = document.createElement("details");
    item.className = "log-item " + statusClass;
    item.innerHTML = `
      <summary>
        <span class="log-status">${run.status === "error" ? "❌" : run.status === "done" ? "✓" : "⏳"}</span>
        <span class="log-task">${escapeHtmlOpt((run.task || "—").slice(0, 80))}</span>
        <span class="log-meta">${escapeHtmlOpt(run.provider)} / ${escapeHtmlOpt(run.model)} · ${dur} · ${t("logSteps", [String((run.steps || []).length)])}</span>
      </summary>
      <div class="log-body">
        <div class="log-tab-info">📍 ${escapeHtmlOpt(run.tabUrl || "")}</div>
        ${run.finalAnswer ? `<div class="log-final"><strong>${t("logResult")}</strong> ${escapeHtmlOpt(run.finalAnswer)}</div>` : ""}
        ${run.error ? `<div class="log-err"><strong>${t("logError")}</strong> ${escapeHtmlOpt(run.error)}</div>` : ""}
        <ol class="log-steps">
          ${(run.steps || []).map(s => `
            <li class="log-step log-step-${s.type}">
              <strong>${escapeHtmlOpt(s.type)}</strong>${s.name ? " (" + escapeHtmlOpt(s.name) + ")" : ""}:
              <pre>${escapeHtmlOpt((s.text || s.summary || JSON.stringify(s.input || s.error || "", null, 2) || "").slice(0, 800))}</pre>
            </li>
          `).join("")}
        </ol>
      </div>
    `;
    listEl.appendChild(item);
  }
}

async function doExportLogs() {
  const logs = await getAllAgentLogs();
  if (!logs.length) {
    alert(t("msgNoLogs"));
    return;
  }
  exportLogsAsJson(logs);
}

async function doClearLogs() {
  if (!confirm(t("msgConfirmClearLogs"))) return;
  await clearAgentLogs();
  await renderLogs();
}

// HASZNÁLATI DASHBOARD: havi managed keret + futások token-átlaga (lokális adat).
async function renderUsage() {
  const el = document.getElementById("usageBody");
  if (!el) return;
  const d = await chrome.storage.local.get(["credit", "recentRunTokens"]);
  const c = d.credit || {};
  const rt = Array.isArray(d.recentRunTokens) ? d.recentRunTokens : [];
  const avgIn = rt.length ? Math.round(rt.reduce((s, x) => s + (x.in || 0), 0) / rt.length) : 0;
  const avgOut = rt.length ? Math.round(rt.reduce((s, x) => s + (x.out || 0), 0) / rt.length) : 0;
  el.innerHTML =
    `<div>${t("usageMonth", [escapeHtmlOpt(c.month || "—"), String(Math.round(c.spentFt || 0)), String(c.tokensIn || 0), String(c.tokensOut || 0)])}</div>` +
    `<div>${t("usageRuns", [String(rt.length), String(avgIn), String(avgOut)])}</div>`;
}

function gChk(id) { const e = document.getElementById(id); return !!(e && e.checked); }
function gVal(id) { const e = document.getElementById(id); return e ? e.value.trim() : ""; }
function setChk(id, v) { const e = document.getElementById(id); if (e) e.checked = !!v; }
function setVal(id, v) { const e = document.getElementById(id); if (e) e.value = v; }

function escapeHtmlOpt(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

document.getElementById("saveBtn").addEventListener("click", save);
document.getElementById("clearHistory").addEventListener("click", clearHistory);

// Skills events
document.getElementById("addSkillBtn").addEventListener("click", newSkill);
document.getElementById("saveSkillBtn").addEventListener("click", saveSkillFromForm);
document.getElementById("cancelSkillBtn").addEventListener("click", cancelSkillEdit);
document.getElementById("deleteSkillBtn").addEventListener("click", deleteSkillFromForm);

// Logs events
document.getElementById("refreshLogsBtn").addEventListener("click", renderLogs);
document.getElementById("exportLogsBtn").addEventListener("click", doExportLogs);
document.getElementById("bugReportBtn").addEventListener("click", async (e) => {
  const btn = e.currentTarget; btn.disabled = true;
  const st = document.getElementById("bugStatus");
  try {
    const r = await milaDiag.saveBugReport();
    alertInline(st, t("optBugSaved", [r.filename]) + " " + milaDiag.bugNote());
  } catch (err) { alertInline(st, "⚠ " + (err.message || err)); }
  btn.disabled = false;
});
function alertInline(el, text) { if (el) { el.textContent = text; el.classList.add("hint"); } }
document.getElementById("healthBtn").addEventListener("click", async (e) => {
  const btn = e.currentTarget; btn.disabled = true;
  const status = document.getElementById("healthStatus");
  status.textContent = t("optHealthRunning");
  // A még nem mentett kulcsokat is nézzük (a mezők aktuális értéke).
  const keys = {};
  PROVIDERS.forEach((p) => { const v = (document.getElementById("key-" + p)?.value || "").trim(); if (v) keys[p] = v; });
  const prev = (await chrome.storage.local.get("settings")).settings || {};
  const custom = (document.getElementById("customEndpoint")?.value || "").trim();
  try {
    const rows = await milaDiag.healthCheck({ keys, settings: { ...prev, apiKeys: keys, customEndpoint: custom || prev.customEndpoint } });
    milaDiag.renderHealth(document.getElementById("healthList"), rows);
    const bad = rows.filter((r) => r.level === "err").length, warn = rows.filter((r) => r.level === "warn").length;
    status.textContent = bad ? t("optHealthBad", [String(bad)]) : warn ? t("optHealthWarn", [String(warn)]) : t("optHealthOk");
  } catch (err) { status.textContent = "⚠ " + (err.message || err); }
  btn.disabled = false;
});
document.getElementById("clearLogsBtn").addEventListener("click", doClearLogs);

// ============================================================
// BACKUP / RESTORE
// ============================================================
function showBackupStatus(msg, kind) {
  const el = document.getElementById("backupStatus");
  el.textContent = msg;
  el.className = "fetch-status" + (kind ? " " + kind : "");
}

async function doBackupExport() {
  try {
    const includeConversations = document.getElementById("backupInclChats").checked;
    await exportBackup({ includeConversations });
    showBackupStatus(t("backupSaved"), "ok");
  } catch (err) {
    showBackupStatus(t("backupError") + err.message, "err");
  }
}

async function doBackupImport(file) {
  if (!file) return;
  try {
    const restoreConversations = document.getElementById("backupInclChats").checked;
    const report = await importBackupFromFile(file, { restoreConversations, confirmChanges: showImportReview });
    const parts = [];
    if (report.settings) parts.push(t("restoreSettings"));
    parts.push(t("restoreSkills", [String(report.skillsAdded)]));
    if (report.conversations) parts.push(t("restoreChats", [String(report.conversations)]));
    showBackupStatus(t("restoreDone", [parts.join(", ")]), "ok");
    setTimeout(() => location.reload(), 1200);
  } catch (err) {
    if (err && err.cancelled) { showBackupStatus(t("restoreCancelled"), "err"); return; }
    showBackupStatus(t("restoreError") + err.message, "err");
  }
}

// A visszatöltendő fájl érzékeny változásainak listája, Visszatöltés / Mégse gombbal.
function showImportReview(changes) {
  return new Promise((resolve) => {
    const box = document.getElementById("importReview");
    const fmt = (v) => { const s = typeof v === "string" ? v : JSON.stringify(v); return s.length > 160 ? s.slice(0, 160) + "…" : s; };
    box.innerHTML = `<p><strong>${escapeHtmlOpt(t("importReviewTitle"))}</strong></p><p class="hint">${escapeHtmlOpt(t("importReviewIntro"))}</p>
      <ul>${changes.map((c) => `<li><strong>${escapeHtmlOpt(c.label)}</strong>: <code>${escapeHtmlOpt(fmt(c.value))}</code></li>`).join("")}</ul>
      <div class="actions-row"><button type="button" class="btn-primary" id="importReviewOk">${escapeHtmlOpt(t("importReviewOk"))}</button>
      <button type="button" class="btn-secondary" id="importReviewNo">${escapeHtmlOpt(t("importReviewNo"))}</button></div>`;
    box.classList.remove("hidden");
    const done = (ok) => { box.classList.add("hidden"); box.innerHTML = ""; resolve(ok); };
    box.querySelector("#importReviewOk").addEventListener("click", () => done(true));
    box.querySelector("#importReviewNo").addEventListener("click", () => done(false));
    box.scrollIntoView({ block: "center" });
  });
}

document.getElementById("backupExportBtn").addEventListener("click", doBackupExport);
document.getElementById("backupImportBtn").addEventListener("click", () =>
  document.getElementById("backupImportInput").click()
);
document.getElementById("backupImportInput").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  doBackupImport(file);
  e.target.value = ""; // reset, hogy ugyanaz a fájl újra választható legyen
});

// ============================================================
// SKILL .md IMPORT / EXPORT (megosztható packok)
// ============================================================
function downloadText(text, filename, mime) {
  const blob = new Blob([text], { type: (mime || "text/markdown") + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function slugify(s) {
  return (s || "skill").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "skill";
}

function showSkillStatus(msg, kind) {
  const el = document.getElementById("skillStatus");
  if (!el) return;
  el.textContent = msg;
  el.className = "fetch-status" + (kind ? " " + kind : "");
}

function exportSingleSkill(sk) {
  try {
    downloadText(skillToMarkdown(sk), slugify(sk.name) + ".md");
    showSkillStatus(t("skillExported") + sk.name, "ok");
  } catch (err) {
    showSkillStatus("❌ Export hiba: " + err.message, "err");
  }
}

async function exportAllSkills() {
  try {
    const userSkills = await getUserSkills();
    if (!userSkills.length) {
      showSkillStatus(t("skillNoneToExport"), "err");
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(skillsToMarkdownPack(userSkills), `multichat-skills-${stamp}.md`);
    showSkillStatus(t("skillsExported", [String(userSkills.length)]), "ok");
  } catch (err) {
    showSkillStatus("❌ Export hiba: " + err.message, "err");
  }
}

function readFileText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error(t("fileReadError")));
    r.readAsText(file);
  });
}

async function importSkillFiles(files) {
  if (!files || !files.length) return;
  try {
    let total = 0, added = 0;
    for (const file of files) {
      const text = await readFileText(file);
      const skills = parseSkillMarkdown(text);
      if (skills.length) {
        total += skills.length;
        added += await mergeUserSkills(skills);
      }
    }
    if (total === 0) {
      showSkillStatus(t("skillNoneFound"), "err");
      return;
    }
    showSkillStatus(t("skillsImported", [String(added), String(total)]), "ok");
    await renderSkills();
  } catch (err) {
    showSkillStatus("❌ Import hiba: " + err.message, "err");
  }
}

document.getElementById("skillExportAllBtn").addEventListener("click", exportAllSkills);
document.getElementById("skillDirBtn").addEventListener("click", onSkillDirClick);
document.getElementById("skillDirOffBtn").addEventListener("click", async () => {
  if (!confirm(t("optSkillDirDisconnectConfirm"))) return;
  await disconnectSkillsFolder();
  await renderSkillsFolder();
});
document.getElementById("skillImportBtn").addEventListener("click", () =>
  document.getElementById("skillImportInput").click()
);
document.getElementById("skillImportInput").addEventListener("change", (e) => {
  const files = Array.from(e.target.files || []);
  importSkillFiles(files);
  e.target.value = "";
});

// Fetch model list events
document.querySelectorAll(".btn-fetch").forEach((btn) => {
  btn.addEventListener("click", () => fetchModelList(btn.dataset.provider));
});

// ============================================================
// MODELL LISTA LEKÉRDEZÉS
// ============================================================
// Kiszűri azokat a modelleket, amik agentként/chatként NEM használhatók:
// kép-generálás, TTS/audio, videó, embedding, moderáció, valamint a
// generateContent-en nem hívható agent-only modellek (deep-research, antigravity),
// és a külön protokollt igénylő computer-use (a mostani harness nem ezt hívja).
function isAgentUsableModel(name) {
  const n = String(name || "").toLowerCase();
  if (!n) return false;
  const deny = [
    "-image", "image-preview", "imagen", "nano-banana", "dall-e", "gpt-image",
    "-tts", "tts-", "-audio", "audio-", "realtime", "whisper", "transcribe", "speech", "voice",
    "veo", "sora",
    "embedding", "embed-", "text-embedding",
    "moderation", "-guard", "guard-", "safety",
    "deep-research", "antigravity",
    "computer-use",
    "aqa", "rerank",
  ];
  return !deny.some((d) => n.includes(d));
}

async function fetchModelList(provider) {
  const statusEl = document.getElementById("fetchStatus");
  const keyEl = document.getElementById("key-" + provider);
  const apiKey = (keyEl?.value || "").trim();

  if (!apiKey && provider !== "custom") {
    statusEl.textContent = t("fetchNoKey", [provider]);
    statusEl.className = "fetch-status err";
    return;
  }

  statusEl.textContent = t("fetchLoading", [provider]);
  statusEl.className = "fetch-status";

  try {
    const raw = await listModelsForProvider(provider, apiKey);
    if (!raw.length) {
      statusEl.textContent = t("fetchNone", [provider]);
      statusEl.className = "fetch-status err";
      return;
    }
    // Szűrés (nem-agent modellek ki) + duplikátumok eltávolítása
    const seen = new Set();
    const models = raw.filter((m) => {
      if (!isAgentUsableModel(m)) return false;
      if (seen.has(m)) return false;
      seen.add(m);
      return true;
    });
    const removed = raw.length - models.length;
    const textarea = document.getElementById("models-" + provider);
    textarea.value = models.join("\n");
    setDirty(true);
    refreshSummaries();
    statusEl.textContent =
      t("fetchLoaded", [provider, String(models.length)]) +
      (removed > 0 ? t("fetchFiltered", [String(removed)]) : "") +
      t("fetchSaveHint");
    statusEl.className = "fetch-status ok";
  } catch (err) {
    statusEl.textContent = `❌ ${provider} hiba: ${err.message}`;
    statusEl.className = "fetch-status err";
  }
}

// Custom endpoint fejlécek a Fetch-hez: Bearer-kulcs (ha van) + egyéni JSON-fejlécek,
// amelyek felülírhatják az Authorization-t (gateway-auth). Tükrözi a sidepanel logikáját.
function buildCustomHeaders(apiKey) {
  const headers = {};
  if (apiKey) headers.Authorization = "Bearer " + apiKey;
  const raw = ((document.getElementById("customHeaders") || {}).value || "").trim();
  if (raw) { try { Object.assign(headers, JSON.parse(raw)); } catch (e) {} }
  if (!headers.Authorization && !headers.authorization) headers.Authorization = "Bearer no-key";
  return headers;
}

async function listModelsForProvider(provider, apiKey) {
  const customEndpoint = document.getElementById("customEndpoint").value.trim();

  switch (provider) {
    case "anthropic": {
      const res = await fetch("https://api.anthropic.com/v1/models", {
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
      });
      if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
      const d = await res.json();
      return (d.data || []).map((m) => m.id).sort();
    }
    case "openai":
    case "groq":
    case "xai":
    case "deepseek":
    case "openrouter":
    case "custom": {
      let url;
      if (provider === "openai") url = "https://api.openai.com/v1/models";
      else if (provider === "groq") url = "https://api.groq.com/openai/v1/models";
      else if (provider === "xai") url = "https://api.x.ai/v1/models";
      else if (provider === "deepseek") url = "https://api.deepseek.com/v1/models";
      else if (provider === "openrouter") url = "https://openrouter.ai/api/v1/models";
      else if (provider === "custom") {
        // A base lehet ".../v1" vagy teljes ".../v1/chat/completions" — a /models-hez az alap kell.
        const base = (customEndpoint || "http://localhost:1234/v1").replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
        url = base + "/models";
      }
      const res = await fetch(url, {
        headers: provider === "custom" ? buildCustomHeaders(apiKey) : { Authorization: "Bearer " + (apiKey || "no-key") },
      });
      if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
      const d = await res.json();
      return (d.data || []).map((m) => m.id).sort();
    }
    case "google": {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
      const d = await res.json();
      // Csak a generateContent-et támogató modellek, "models/" prefixet levesszük
      return (d.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m) => m.name.replace(/^models\//, ""))
        .sort();
    }
    default:
      throw new Error("Ismeretlen provider: " + provider);
  }
}

// ============================================================
// FÜLEK, MENTETLEN-JELZÉS, ÖSSZEFOGLALÓK
// A beállítások öt fülön vannak; a cím (#agent, #skills …) a fület is megjegyzi, így a lap
// újratöltése vagy egy közvetlen link ugyanoda visz. A Mentés-sáv a „Szolgáltatók” és az
// „Agent” fül mezőire vonatkozik (a skillek, a napló és a mentés saját gombbal ment).
const TABS = ["providers", "agent", "skills", "logs", "data"];
const SAVED_TABS = new Set(["providers", "agent"]);
let _dirty = false;
let _tab = "providers";

function showTab(name, { focus = false } = {}) {
  if (!TABS.includes(name)) name = "providers";
  _tab = name;
  for (const k of TABS) {
    const btn = document.getElementById("tabbtn-" + k);
    const pan = document.getElementById("tab-" + k);
    const on = k === name;
    btn.setAttribute("aria-selected", on ? "true" : "false");
    btn.tabIndex = on ? 0 : -1;
    pan.hidden = !on;
  }
  if (focus) document.getElementById("tabbtn-" + name).focus();
  if (location.hash.slice(1) !== name) history.replaceState(null, "", "#" + name);
  updateSaveBar();
  refreshBridgeStatus();
}
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => showTab(btn.dataset.tab));
  btn.addEventListener("keydown", (e) => {
    const i = TABS.indexOf(btn.dataset.tab);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      showTab(TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length], { focus: true });
    }
  });
});
window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));

function setDirty(v) { _dirty = !!v; updateSaveBar(); }
function updateSaveBar() {
  const bar = document.getElementById("saveBar");
  if (!bar) return;
  bar.hidden = !(SAVED_TABS.has(_tab) || _dirty);
  bar.classList.toggle("dirty", _dirty);
  document.getElementById("dirtyNote").textContent = t(_dirty ? "optUnsaved" : "optAllSaved");
  document.getElementById("saveBtn").disabled = !_dirty;
}
for (const k of SAVED_TABS) {
  const pan = document.getElementById("tab-" + k);
  const mark = (e) => { if (e.target.closest && e.target.closest("summary")) return; setDirty(true); refreshSummaries(); };
  pan.addEventListener("input", mark);
  pan.addEventListener("change", mark);
}
window.addEventListener("beforeunload", (e) => { if (_dirty) { e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (_dirty) save(); }
});

// „✓ beállítva” a kulcsok mellett, és rövid állapot a lenyitható kártyák fejlécében.
function refreshSummaries() {
  PROVIDERS.forEach((p) => {
    const keyEl = document.getElementById("key-" + p);
    const label = keyEl && keyEl.closest("label");
    const title = label && label.querySelector("span");
    if (!title) return;
    let badge = title.querySelector(".key-state");
    if (!badge) { badge = document.createElement("span"); badge.className = "key-state"; title.appendChild(badge); }
    badge.textContent = keyEl.value.trim() ? t("optKeySet") : "";
  });
  const note = (cardId, text) => {
    const sum = document.querySelector(`#${cardId} > summary`);
    if (!sum) return;
    let n = sum.querySelector(".fold-note");
    if (!n) { n = document.createElement("span"); n.className = "fold-note"; sum.appendChild(n); }
    n.textContent = text;
  };
  const ep = gVal("customEndpoint");
  note("customCard", ep ? ep : t("optFoldOff"));
  const own = PROVIDERS.filter((p) => gVal("models-" + p)).length;
  note("modelsCard", own ? t("optModelsOwn", [String(own)]) : t("optModelsBuiltin"));
  const def = ["optDomFirst", "optAutoWait", "optPrune", "optCap"].every(gChk) && !gChk("optAssumeVision") && !gChk("optRouteEnabled");
  note("engineCard", def ? t("optEngineDefault") : t("optEngineChanged"));
}

// MCP-HÍD ÁLLAPOTA: a híd az oldalsávban él, ezért csak annak nyitott állapotában működik. Itt derül ki,
// hogy éppen melyik láncszem hiányzik (titok, nyitott oldalsáv, companion, 🔌 gomb).
async function bridgeStatusKey() {
  const { settings: s = {} } = await chrome.storage.local.get("settings");
  if (!String(s.mcpBridgeToken || "").trim()) return "optBridgeNoToken";
  const panels = chrome.runtime.getContexts
    ? await chrome.runtime.getContexts({ documentUrls: [chrome.runtime.getURL("sidepanel.html")] }) : null;
  if (panels && !panels.length) return "optBridgePanelClosed";
  try {
    const r = await fetch(`http://127.0.0.1:${Number(s.mcpBridgePort) || 8766}/bridge/health`, { signal: AbortSignal.timeout(2000) });
    const h = await r.json();
    return h.browserConnected ? "optBridgeConnected" : "optBridgeNotConnected";
  } catch (e) { return "optBridgeNoCompanion"; }
}
let _bridgeBusy = false;
async function refreshBridgeStatus() {
  if (_bridgeBusy || _tab !== "agent" || document.hidden) return;
  _bridgeBusy = true;
  try {
    const text = t(await bridgeStatusKey());
    const el = document.getElementById("bridgeStatus");
    if (el.textContent !== text) el.textContent = text; // role=status: csak változáskor olvassa fel
  } catch (e) {} finally { _bridgeBusy = false; }
}
setInterval(refreshBridgeStatus, 4000);
document.addEventListener("visibilitychange", refreshBridgeStatus);

showTab(location.hash.slice(1) || "providers");
load().then(() => {
  setDirty(false);
  if (gVal("customEndpoint")) document.getElementById("customCard").open = true;
  refreshSummaries();
  // Az i18n a DOMContentLoaded-kor írja át a feliratokat (a jelvényeket is törölné); ha az később fut, újrarajzolunk.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { refreshSummaries(); updateSaveBar(); });
});
