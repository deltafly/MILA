// ============================================================
// MultiChat Agent - Backup / Restore
// "Tulajdonságok mentése": a felhasználó beállításait és saját
// skilljeit egyetlen JSON fájlba menti, és vissza tudja tölteni
// egy frissített (újratelepített) verzióba.
//
// MIÉRT KELL: a chrome.storage.local törlődhet a bővítmény
// eltávolításakor / új mappából való újratelepítéskor. Ez a fájl
// a hordozható biztonsági mentés.
//
// ⚠️ A mentés TARTALMAZZA az API-kulcsokat OLVASHATÓ formában.
//    Kezeld bizalmasan (ne töltsd fel sehová, ne küldd el).
// ============================================================

const BACKUP_FORMAT = "multichat-agent-backup";
const BACKUP_VERSION = 1;

// Mit mentünk. A "conversations" és "agentLogs" opcionális (méret).
async function buildBackup({ includeConversations = false, includeLogs = false } = {}) {
  const keys = ["settings", "agentSkills", "lastUsed"];
  if (includeConversations) keys.push("conversations");
  if (includeLogs) keys.push("agentLogs");
  const data = await chrome.storage.local.get(keys);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    extensionVersion: chrome.runtime.getManifest().version,
    data: {
      settings: data.settings || {},
      agentSkills: data.agentSkills || [],
      lastUsed: data.lastUsed || null,
      ...(includeConversations ? { conversations: data.conversations || [] } : {}),
      ...(includeLogs ? { agentLogs: data.agentLogs || [] } : {}),
    },
  };
}

function downloadJson(obj, filename) {
  const json = JSON.stringify(obj, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function exportBackup({ includeConversations = false, includeLogs = false } = {}) {
  const backup = await buildBackup({ includeConversations, includeLogs });
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, "-");
  downloadJson(backup, `multichat-agent-backup-${stamp}.json`);
  return backup;
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Fájl olvasási hiba"));
    r.readAsText(file);
  });
}

// Visszatöltés. Stratégia:
//  - settings: beolvasztás (a mentett kulcsok/modellek felülírják az aktuálisat)
//  - agentSkills: beolvasztás id alapján (duplikátum-védelemmel) — semmit nem törlünk
//  - lastUsed: átveszi, ha van
//  - conversations/agentLogs: csak ha a fájlban van ÉS a hívó kéri
// Biztonsági szempontból érzékeny beállítások: ezeket egy idegen (vagy megváltoztatott) mentésfájl
// csendben átírhatná (pl. saját végpont → a kéréseid máshová mennek; rendszerprompt / skill → az agent
// viselkedése; domainszabály / írás-kapu kikapcsolása; MCP-szerver vagy -híd). Visszatöltés előtt listázzuk.
function backupSecurityChanges(cur, inc, skillsIn) {
  const out = [];
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const s = inc || {};
  const chk = (key, label) => { if (key in s && !same(cur[key], s[key])) out.push({ key, label, value: s[key] }); };
  chk("customEndpoint", "Custom endpoint / Saját végpont");
  chk("customHeaders", "Custom endpoint headers / Saját végpont fejlécei");
  chk("defaultSystemPrompt", "Extra system prompt / Kiegészítő rendszerprompt");
  chk("domainPolicy", "Agent site rule / Agent oldalszabálya");
  chk("writeGateWords", "Write-gate words / Írás-kapu szavai");
  chk("mcpServers", "MCP servers / MCP-szerverek");
  chk("mcpAutoConnect", "MCP bridge auto-connect / MCP-híd automatikus csatlakozás");
  chk("mcpBridgePort", "MCP bridge port");
  chk("mcpBridgeToken", "MCP pairing token / párosító titok");
  if (s.opt && "writeGate" in s.opt && !same((cur.opt || {}).writeGate, s.opt.writeGate)) out.push({ key: "opt.writeGate", label: "Write gate on/off / Írás-kapu be/ki", value: s.opt.writeGate });
  const keyChanges = Object.keys(s.apiKeys || {}).filter((p) => s.apiKeys[p] && s.apiKeys[p] !== (cur.apiKeys || {})[p]);
  if (keyChanges.length) out.push({ key: "apiKeys", label: "API keys replaced / Lecserélt API-kulcsok", value: keyChanges.join(", ") });
  if (Array.isArray(skillsIn) && skillsIn.length) out.push({ key: "skills", label: "Skills to add (they steer the agent) / Hozzáadandó skillek (irányítják az agentet)", value: skillsIn.map((k) => k && k.name).filter(Boolean).slice(0, 20).join(", ") });
  return out;
}

async function importBackupFromFile(file, { restoreConversations = false, restoreLogs = false, confirmChanges = null } = {}) {
  const text = await readFileAsText(file);
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error("Nem érvényes JSON fájl.");
  }
  if (!parsed || parsed.format !== BACKUP_FORMAT || !parsed.data) {
    throw new Error("Nem MultiChat Agent mentés fájl (hiányzó formátum-jelölő).");
  }
  const d = parsed.data;
  const report = { settings: false, skillsAdded: 0, lastUsed: false, conversations: 0, logs: 0 };

  // Jóváhagyás a biztonsági szempontból érzékeny változásokra, mielőtt bármit írnánk.
  if (typeof confirmChanges === "function") {
    const cur0 = (await chrome.storage.local.get("settings")).settings || {};
    const changes = backupSecurityChanges(cur0, d.settings, d.agentSkills);
    if (changes.length && !(await confirmChanges(changes))) {
      const err = new Error("cancelled"); err.cancelled = true; throw err;
    }
  }

  // settings — beolvasztás
  if (d.settings && typeof d.settings === "object") {
    const cur = (await chrome.storage.local.get("settings")).settings || {};
    const mergedKeys = { ...(cur.apiKeys || {}), ...(d.settings.apiKeys || {}) };
    const mergedModels = { ...(cur.models || {}), ...(d.settings.models || {}) };
    const merged = {
      ...cur,
      ...d.settings,
      apiKeys: mergedKeys,
      models: mergedModels,
    };
    await chrome.storage.local.set({ settings: merged });
    report.settings = true;
  }

  // agentSkills — beolvasztás (mergeUserSkills az agent-skills.js-ből)
  if (Array.isArray(d.agentSkills) && typeof mergeUserSkills === "function") {
    report.skillsAdded = await mergeUserSkills(d.agentSkills);
  }

  // lastUsed
  if (d.lastUsed) {
    await chrome.storage.local.set({ lastUsed: d.lastUsed });
    report.lastUsed = true;
  }

  // conversations / logs — csak kérésre, és csak ha van a fájlban
  if (restoreConversations && Array.isArray(d.conversations)) {
    const cur = (await chrome.storage.local.get("conversations")).conversations || [];
    const ids = new Set(cur.map((c) => c && c.id));
    const add = d.conversations.filter((c) => c && !ids.has(c.id));
    await chrome.storage.local.set({ conversations: [...add, ...cur] });
    report.conversations = add.length;
  }
  if (restoreLogs && Array.isArray(d.agentLogs)) {
    await chrome.storage.local.set({ agentLogs: d.agentLogs });
    report.logs = d.agentLogs.length;
  }

  return report;
}
