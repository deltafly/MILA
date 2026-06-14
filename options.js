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
  setChk("optRouteEnabled", !!(o.route && o.route.enabled));
  setVal("optRoutePrimary", (o.route && o.route.primary) || "");
  setVal("optRouteFallback", (o.route && o.route.fallback) || "");
  setVal("optCreditCap", (o.creditFek && o.creditFek.capFt) || 1500);
  setVal("mcpServers", (s.mcpServers || []).map((x) => `${x.name}|${x.url}`).join("\n"));
  setVal("optMaxIter", s.maxAgentIterations || 80);
  await renderUsage();
  await renderSkills();
  await renderLogs();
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
      alert("Az Egyéni fejlécek mező nem érvényes JSON-objektum (pl. {\"x-api-key\": \"...\"}). Javítsd, vagy ürítsd ki. A mentés nem történt meg.");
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
  // Motor / optimalizálás (settings.opt) — a meglévő opt mezőket megőrizzük.
  const prevOpt = prev.opt || {};
  settings.opt = {
    ...prevOpt,
    domFirst: gChk("optDomFirst"),
    autoWait: gChk("optAutoWait"),
    pruneOldScreenshots: gChk("optPrune"),
    capScreenshot: gChk("optCap"),
    assumeVision: gChk("optAssumeVision"),
    route: { ...(prevOpt.route || {}), enabled: gChk("optRouteEnabled"), primary: gVal("optRoutePrimary"), fallback: gVal("optRouteFallback") },
    creditFek: { ...(prevOpt.creditFek || {}), capFt: parseInt(gVal("optCreditCap"), 10) || 1500 },
  };
  await chrome.storage.local.set({ settings });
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
  const all = await getAllSkills();
  const listEl = document.getElementById("skillsList");
  listEl.innerHTML = "";
  for (const sk of all) {
    const item = document.createElement("div");
    item.className = "skill-item" + (sk.id.startsWith("builtin-") ? " builtin" : "");
    item.innerHTML = `
      <div class="skill-info">
        <strong>${escapeHtmlOpt(sk.name)}</strong>
        ${sk.id.startsWith("builtin-") ? '<span class="skill-badge">beépített</span>' : ""}
        <div class="skill-meta">match: <code>${escapeHtmlOpt(sk.match)}</code> · ${escapeHtmlOpt(sk.description || "")}</div>
      </div>
      <div class="skill-actions">
        <button class="skill-export-btn btn-secondary" data-id="${sk.id}" data-i18n="optSkillExportOne" title=".md export">Export .md</button>
        <button class="skill-edit-btn" data-id="${sk.id}">${sk.id.startsWith("builtin-") ? "Megnéz" : "Szerkeszt"}</button>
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
  document.getElementById("skillEditorTitle").textContent = sk.id.startsWith("builtin-") ? "Beépített skill (csak olvasható)" : "Skill szerkesztése";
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
  document.getElementById("skillEditorTitle").textContent = "Új skill";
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
    alert("Név és match kötelező.");
    return;
  }
  if (!openingThought) {
    alert("A nyitó gondolat kötelező — ezt olvassa elöl az agent. Írd le egy-két mondatban, mit tartson észben ezen az oldalon.");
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
    listEl.innerHTML = '<div class="empty-logs">Még nincs agent futás logolva.</div>';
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
        <span class="log-meta">${escapeHtmlOpt(run.provider)} / ${escapeHtmlOpt(run.model)} · ${dur} · ${(run.steps || []).length} step</span>
      </summary>
      <div class="log-body">
        <div class="log-tab-info">📍 ${escapeHtmlOpt(run.tabUrl || "")}</div>
        ${run.finalAnswer ? `<div class="log-final"><strong>Eredmény:</strong> ${escapeHtmlOpt(run.finalAnswer)}</div>` : ""}
        ${run.error ? `<div class="log-err"><strong>Hiba:</strong> ${escapeHtmlOpt(run.error)}</div>` : ""}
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
    `<div>Havi managed keret (${escapeHtmlOpt(c.month || "—")}): <strong>${Math.round(c.spentFt || 0)} Ft</strong> · ${(c.tokensIn || 0)} in / ${(c.tokensOut || 0)} out token</div>` +
    `<div>Futások (utolsó ${rt.length}): átlag <strong>${avgIn}</strong> in / <strong>${avgOut}</strong> out token/futás</div>`;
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
    showBackupStatus("✓ Mentés letöltve. Tartsd biztonságos helyen (API-kulcsokat tartalmaz).", "ok");
  } catch (err) {
    showBackupStatus("❌ Mentés hiba: " + err.message, "err");
  }
}

async function doBackupImport(file) {
  if (!file) return;
  try {
    const restoreConversations = document.getElementById("backupInclChats").checked;
    const report = await importBackupFromFile(file, { restoreConversations });
    const parts = [];
    if (report.settings) parts.push("beállítások visszatöltve");
    parts.push(report.skillsAdded + " új skill");
    if (report.conversations) parts.push(report.conversations + " beszélgetés");
    showBackupStatus("✓ Kész: " + parts.join(", ") + ". Az oldal újratöltődik.", "ok");
    setTimeout(() => location.reload(), 1200);
  } catch (err) {
    showBackupStatus("❌ Visszatöltés hiba: " + err.message, "err");
  }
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
    showSkillStatus("✓ Skill exportálva: " + sk.name, "ok");
  } catch (err) {
    showSkillStatus("❌ Export hiba: " + err.message, "err");
  }
}

async function exportAllSkills() {
  try {
    const userSkills = await getUserSkills();
    if (!userSkills.length) {
      showSkillStatus("Nincs saját skilled az exporthoz. (A beépített skillt egyenként exportálhatod.)", "err");
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(skillsToMarkdownPack(userSkills), `multichat-skills-${stamp}.md`);
    showSkillStatus(`✓ ${userSkills.length} saját skill exportálva egy .md packbe.`, "ok");
  } catch (err) {
    showSkillStatus("❌ Export hiba: " + err.message, "err");
  }
}

function readFileText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Fájl olvasási hiba"));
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
      showSkillStatus("❌ Nem találtam érvényes skillt a fájl(ok)ban (hiányzó --- frontmatter / name).", "err");
      return;
    }
    showSkillStatus(`✓ ${added} skill importálva (${total} találat a fájl(ok)ban).`, "ok");
    await renderSkills();
  } catch (err) {
    showSkillStatus("❌ Import hiba: " + err.message, "err");
  }
}

document.getElementById("skillExportAllBtn").addEventListener("click", exportAllSkills);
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
    statusEl.textContent = `⚠ Hiányzik a(z) ${provider} API kulcs.`;
    statusEl.className = "fetch-status err";
    return;
  }

  statusEl.textContent = `🔄 ${provider} modellek lekérése...`;
  statusEl.className = "fetch-status";

  try {
    const raw = await listModelsForProvider(provider, apiKey);
    if (!raw.length) {
      statusEl.textContent = `❌ Nem érkezett vissza modell ${provider}-tól.`;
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
    statusEl.textContent =
      `✓ ${provider}: ${models.length} agent-képes modell betöltve` +
      (removed > 0 ? ` (${removed} nem-agent/duplikált modell kiszűrve)` : "") +
      `. Mentsd el lent a "Mentés" gombbal.`;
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

load();
