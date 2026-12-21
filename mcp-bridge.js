// ============================================================
// Mila MCP-híd (extension-oldal) — "A" út
// ------------------------------------------------------------
// A companion (mila-mcp-companion/server.js) SSE-n tolja ide a Claude/MCP-kliens
// tool-hívásait; mi a MEGLÉVŐ executeAgentTool-on futtatjuk őket az aktív lapon,
// és az eredményt POST-tal küldjük vissza. Az állapotváltó lépéseket rögzítjük,
// hogy a 'save_routine' a végén ~0-token replay-rutint mentsen.
//
// Page-scope: a sidepanel.js globálisaira épül (settings, executeAgentTool,
// recordStepForRoutine, detectVariables, saveRoutineObj, hostOf, appendSystemMessage).
// FONTOS: ne fusson egyszerre belső agent-futással — közös _agentIndexMap.
// ============================================================
(function () {
  const PORT_DEFAULT = 8766;
  function bridgeBase() {
    const p = (typeof settings !== "undefined" && settings.mcpBridgePort) || PORT_DEFAULT;
    return "http://127.0.0.1:" + p;
  }
  // Párosító titok (a companion `node server.js --print-token` parancsa írja ki). A titok nem megy át
  // a dróton: HMAC-cel igazoljuk magunkat, és a companiontól is HMAC-et várunk, mielőtt hívást fogadnánk.
  function bridgeToken() { return String((typeof settings !== "undefined" && settings.mcpBridgeToken) || "").trim(); }
  async function hmacHex(msg) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(bridgeToken()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
    return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let verified = false;
  let wantOn = false;

  let es = null;             // EventSource
  let connected = false;
  let mcpSteps = [];         // rutin-felvétel az MCP-vezérelt munkamenethez
  let mcpStartUrl = "";

  function note(huEn) { try { if (typeof appendSystemMessage === "function") appendSystemMessage(huEn); } catch (e) {} }

  async function getActiveTab() {
    try { const r = await chrome.runtime.sendMessage({ type: "GET_ACTIVE_TAB" }); return (r && r.ok) ? r.tab : null; }
    catch (e) { return null; }
  }

  // ---- Több lap: az MCP-kliens kijelölhet egy céllapot (switch_tab / open_tab). Amíg az a lap él,
  // minden eszköz azon dolgozik, akkor is, ha a felhasználó közben másik lapra kattint.
  let targetTabId = null;
  const isWorkable = (t) => t && t.id != null && /^(https?|file):/i.test(t.url || "");
  async function getTargetTab() {
    if (targetTabId != null) {
      try {
        const t = await chrome.tabs.get(targetTabId);
        if (isWorkable(t)) return { id: t.id, url: t.url, title: t.title, windowId: t.windowId };
      } catch (e) {}
      targetTabId = null; // bezárták: vissza az aktív lapra
    }
    return await getActiveTab();
  }
  function waitTabComplete(tabId, maxMs = 20000) {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (done) return; done = true; chrome.tabs.onUpdated.removeListener(onUpd); clearTimeout(tm); resolve(); };
      const onUpd = (id, info) => { if (id === tabId && info.status === "complete") finish(); };
      const tm = setTimeout(finish, maxMs);
      chrome.tabs.onUpdated.addListener(onUpd);
      chrome.tabs.get(tabId).then((t) => { if (t && t.status === "complete") finish(); }).catch(finish);
    });
  }
  async function doListTabs() {
    const tabs = await chrome.tabs.query({});
    const cur = await getTargetTab();
    const rows = tabs.filter(isWorkable).map((t) => ({
      tab_id: t.id, title: (t.title || "").slice(0, 120), url: t.url, active: !!t.active, window: t.windowId,
      target: !!(cur && cur.id === t.id),
    }));
    return JSON.stringify({ target_tab_id: cur ? cur.id : null, pinned: targetTabId != null, tabs: rows });
  }
  async function doSwitchTab(input) {
    const id = Number(input.tab_id);
    let t; try { t = await chrome.tabs.get(id); } catch (e) { throw new Error(`No tab with id ${input.tab_id}. Call list_tabs.`); }
    if (!isWorkable(t)) throw new Error("That tab is not a web page Mila can work on (chrome://, extension or blank page).");
    targetTabId = t.id;
    if (input.activate !== false) {
      try { await chrome.tabs.update(t.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); } catch (e) {}
    }
    note(L(`🔌 MCP: céllap → ${t.title || t.url}`, `🔌 MCP: target tab → ${t.title || t.url}`));
    return `Target tab is now ${t.id}: ${t.title || ""} (${t.url}). All tools act on this tab until you switch again.`;
  }
  async function doOpenTab(input) {
    const url = String(input.url || "").trim();
    if (!/^https?:\/\//i.test(url)) throw new Error("open_tab needs a full http(s):// URL.");
    const cur = await getTargetTab().catch(() => null);
    const t = await chrome.tabs.create({ url, active: input.activate !== false, windowId: cur && cur.windowId != null ? cur.windowId : undefined });
    targetTabId = t.id;
    await waitTabComplete(t.id);
    const t2 = await chrome.tabs.get(t.id).catch(() => t);
    note(L(`🔌 MCP: új lap megnyitva → ${url}`, `🔌 MCP: opened a new tab → ${url}`));
    return `Opened tab ${t2.id}: ${t2.title || ""} (${t2.url || url}). It is now the target tab; call get_page_state.`;
  }

  async function postResult(id, result, isError) {
    try {
      await fetch(bridgeBase() + "/bridge/result", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Mila-Auth": await hmacHex("result:" + id) },
        body: JSON.stringify({ id, result, isError: !!isError }),
      });
    } catch (e) { console.warn("[mcp-bridge] eredmény-POST hiba:", e); }
  }

  async function doSaveRoutine(input) {
    if (!mcpSteps.length) return "No state-changing steps were recorded in this session, so there is nothing to save.";
    const name = (input && input.name) || ("MCP rutin");
    const steps = mcpSteps.map((s) => ({ ...s }));
    const variables = (typeof detectVariables === "function") ? detectVariables(steps) : [];
    const routine = {
      id: "rt_" + Date.now(),
      name,
      description: (input && input.description) || L("MCP-vezérelt munkamenetből mentve.", "Saved from an MCP-driven session."),
      startUrl: mcpStartUrl || "",
      matchUrl: (typeof hostOf === "function") ? hostOf(mcpStartUrl) : "",
      variables, steps,
      createdAt: Date.now(), updatedAt: Date.now(), version: 1,
      stats: { runs: 0, lastRun: 0, healNeeded: false },
    };
    if (typeof saveRoutineObj === "function") await saveRoutineObj(routine);
    const n = steps.length;
    mcpSteps = [];
    note(L(`💾 MCP-rutin mentve: ${name} (${n} lépés). A 🔁 könyvtárból modellhívás nélkül visszajátszható.`, `💾 MCP routine saved: ${name} (${n} steps). Replay it from the 🔁 library without model calls.`));
    return `Routine saved: "${name}" (${n} steps). Replayable from Mila's routine library at ~0 tokens.`;
  }

  // Rutinok és skillek a vezérlő modellnek (Claude Code / Desktop): a mentett tudás itt is használható.
  async function doListRoutines() {
    const list = (typeof getRoutines === "function") ? await getRoutines() : [];
    return list.map((r) => ({
      id: r.id, name: r.name, startUrl: r.startUrl || "", steps: (r.steps || []).length,
      variables: (r.variables || []).map((v) => ({ key: v.key, label: v.label, default: v.value })),
      schedule: r.schedule && r.schedule.mode && r.schedule.mode !== "off" && typeof scheduleSummary === "function" ? scheduleSummary(r.schedule) : "",
      last: r.last ? { ok: !!r.last.ok, at: new Date(r.last.at).toISOString(), error: r.last.error || "" } : null,
    }));
  }
  async function doRunRoutine(input, tab) {
    const key = String(input.routine || "").trim();
    const list = (typeof getRoutines === "function") ? await getRoutines() : [];
    const r = list.find((x) => x.id === key) || list.find((x) => x.name === key) || list.find((x) => x.name.toLowerCase() === key.toLowerCase());
    if (!r) throw new Error(`No routine "${key}". Call list_routines for the names.`);
    const values = {};
    for (const v of r.variables || []) values[v.key] = (input.values && input.values[v.key] != null) ? String(input.values[v.key]) : (v.value != null ? v.value : "");
    note(L(`🔌 MCP: rutin indul: ${r.name}`, `🔌 MCP: running routine ${r.name}`));
    if (typeof rtAiReset === "function") rtAiReset();
    const t0 = Date.now();
    try { await ensureRoutineStart(r, tab.id); } catch (e) {}
    let allowDestructive = false;
    if (input.allow_destructive === true) {
      // A vezérlő modell nem dönthet egyedül törlés/küldés jellegű lépésekről: a felhasználó hagyja jóvá itt.
      allowDestructive = (typeof askConfirm === "function") && await askConfirm(L(
        `A Claude Code a(z) „${r.name}” rutint törlés/küldés jellegű lépésekkel együtt futtatná. Engeded?`,
        `Claude Code wants to run the routine "${r.name}" including delete/send-like steps. Allow it?`));
    }
    const res = await replaySteps(r, values, tab.id, { bulk: true, aiFallback: false, allowDestructive });
    try { await chrome.runtime.sendMessage({ type: "RUN_IN_TAB", tabId: tab.id, frameId: 0, payload: { type: "HIGHLIGHT_OFF" } }); } catch (e) {}
    try { await logRoutineRun({ routineId: r.id, name: r.name, kind: "mcp", at: t0, secs: Math.round((Date.now() - t0) / 1000), ok: !!res.ok, check: res.check || "", stepNo: res.ok ? 0 : res.stepNo, error: res.ok ? "" : String(res.error || "").slice(0, 200), url: tab.url || "" }); } catch (e) {}
    return res.ok
      ? { ok: true, routine: r.name, checked: res.check === "verified", check: res.checkDetail || "" }
      : { ok: false, routine: r.name, stoppedAtStep: res.stepNo, error: res.error || "" };
  }

  async function handleCall(call) {
    const { id, name } = call;
    let input = call.input || {};
    try {
      if (name === "save_routine") { await postResult(id, await doSaveRoutine(input), false); return; }
      if (name === "list_routines") { await postResult(id, await doListRoutines(), false); return; }
      if (name === "list_tabs") { await postResult(id, await doListTabs(), false); return; }
      if (name === "switch_tab") { await postResult(id, await doSwitchTab(input), false); return; }
      if (name === "open_tab") { await postResult(id, await doOpenTab(input), false); return; }
      const tab = await getTargetTab();
      if (!tab || !tab.id) { await postResult(id, "No active tab in the browser.", true); return; }
      if (name === "get_site_notes") {
        const ctx = (typeof buildSkillContext === "function") ? await buildSkillContext(tab.url || "") : "";
        await postResult(id, ctx.trim() || `No skill notes for ${tab.url || "this page"}.`, false); return;
      }
      if (name === "save_site_note") {
        // A skillbe írt jegyzet minden későbbi futásba bekerül, ezért a felhasználó hagyja jóvá
        // (egy oldalba rejtett utasítás így nem válhat tartós szabállyá).
        const lines = (Array.isArray(input.notes) ? input.notes : [String(input.notes || "")]).map((x) => String(x).trim()).filter(Boolean).slice(0, 8);
        if (!lines.length) { await postResult(id, "Nothing to save.", false); return; }
        let host = ""; try { host = new URL(tab.url).hostname; } catch (e) {}
        const okNote = (typeof askConfirm === "function") && await askConfirm(L(
          `A Claude Code jegyzetet írna a(z) ${host} skilljébe:\n• ${lines.join("\n• ")}\nMented?`,
          `Claude Code wants to add notes to the ${host} skill:\n• ${lines.join("\n• ")}\nSave them?`));
        if (!okNote) { await postResult(id, "The user did not approve these notes; nothing was saved.", false); return; }
        input = { ...input, notes: lines };
        const r = await appendLearnedNotes(tab.url || "", Array.isArray(input.notes) ? input.notes : [String(input.notes || "")]);
        if (!r.added) { await postResult(id, "Nothing saved: the notes were empty, duplicates, or contained personal data.", false); return; }
        note(L(`🔌 MCP: ${r.added} jegyzet mentve a(z) „${r.skill.name}” skillbe.`, `🔌 MCP: ${r.added} note(s) saved to the "${r.skill.name}" skill.`));
        await postResult(id, `Saved ${r.added} note(s) to the skill "${r.skill.name}" (duplicates and lines with personal data are dropped).`, false); return;
      }
      if (name === "run_routine") { await postResult(id, await doRunRoutine(input, tab), false); return; }
      if (!mcpStartUrl) mcpStartUrl = tab.url || "";
      if (typeof executeAgentTool !== "function") { await postResult(id, "The Mila engine is not available (executeAgentTool).", true); return; }
      let result = await executeAgentTool(name, input, tab.id);
      // A lapállapot elején jelezzük, melyik lapon dolgozunk (több lapnál ez a tájékozódás alapja).
      if (name === "get_page_state") {
        if (typeof result === "string") result = `[tab ${tab.id}] ` + result;
        else if (result && typeof result === "object" && !Array.isArray(result)) result = { tab_id: tab.id, ...result };
      }
      // Állapotváltó lépés rögzítése a save_routine-hoz (a get_page_state tölti az index-térképet).
      try { if (typeof recordStepForRoutine === "function") recordStepForRoutine(mcpSteps, name, input); } catch (e) {}
      await postResult(id, result, false);
    } catch (e) {
      await postResult(id, (e && e.message) || String(e), true);
    }
  }

  let authFails = 0;
  let connGen = 0;
  function connect() {
    if (connected || es) return;
    wantOn = true;
    if (!bridgeToken()) {
      note(L("⚠️ Az MCP-hídhoz párosító titok kell. Futtasd: node <companion-mappa>\\server.js --print-token, és másold be: Beállítások → 🤖 Agent → Claude Code / MCP-híd.",
        "⚠️ The MCP bridge needs a pairing token. Run: node <companion folder>/server.js --print-token and paste it into Settings → 🤖 Agent → Claude Code / MCP bridge."));
      return;
    }
    es = "pending"; verified = false;
    const gen = ++connGen;
    (async () => {
      const nonce = Array.from(crypto.getRandomValues(new Uint8Array(18))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const proof = await hmacHex("client:" + nonce);
      if (es !== "pending" || gen !== connGen) return; // közben lecsatlakoztattak vagy újraindult a csatlakozás
      openStream(`${bridgeBase()}/bridge/events?n=${nonce}&p=${proof}`, nonce);
    })();
  }

  function openStream(url, nonce) {
    try {
      es = new EventSource(url);
    } catch (e) {
      note(L(`⚠️ Az MCP-híd nem indítható: ${e.message}. Fut a companion? (node server.js)`, `⚠️ Could not start the MCP bridge: ${e.message}. Is the companion running? (node server.js)`));
      es = null; return;
    }
    targetTabId = null;
    es.addEventListener("ready", async (ev) => {
      // A companion igazolja magát; ha nem tudja (hamis szerver a porton), nem fogadunk tőle semmit.
      let d = {}; try { d = JSON.parse(ev.data || "{}"); } catch (e) {}
      if (!d.server || d.server !== await hmacHex("server:" + nonce)) {
        try { es.close(); } catch (e) {} es = null; connected = false; verified = false; updateBtn();
        note(L("⛔ Az MCP-hídon nem a párosított companion válaszolt (rossz titok, vagy egy másik program foglalja a portot). Lecsatlakoztam.",
          "⛔ The program on the MCP bridge port is not your paired companion (wrong token, or another program holds the port). Disconnected."));
        return;
      }
      verified = true; authFails = 0;
      connected = true;
      mcpSteps = []; mcpStartUrl = "";
      note(L(`🔌 MCP-híd csatlakozott (${bridgeBase()}). A Claude/MCP-kliens mostantól vezérelheti Milát; a futás végén a save_routine tool elmenti rutinként.`, `🔌 MCP bridge connected (${bridgeBase()}). Your Claude/MCP client can now drive Mila; at the end, the save_routine tool saves the session as a routine.`));
      updateBtn();
    });
    es.addEventListener("call", (ev) => {
      if (!verified) return;
      try { handleCall(JSON.parse(ev.data)); } catch (e) { console.warn("[mcp-bridge] call-parse hiba:", e); }
    });
    es.onerror = () => {
      // Újracsatlakozáskor a nonce már felhasznált → a szerver 401-et ad; friss nonce-szal nyitunk újra.
      if (es && es.readyState === 2) {
        const was = connected;
        es = null; connected = false; verified = false; updateBtn();
        if (!was && ++authFails >= 3) {
          wantOn = false; authFails = 0;
          note(L("⛔ A companion elutasította a párosítást (a Milában megadott titok nem egyezik). Másold be újra: node server.js --print-token.",
            "⛔ The companion refused the pairing (the token in Mila does not match). Paste it again: node server.js --print-token."));
          return;
        }
        setTimeout(() => { if (!es && wantOn) connect(); }, 2000);
        return;
      }
      // Az EventSource magától újrapróbál; csak a státuszt frissítjük.
      if (connected) { connected = false; updateBtn(); note(L("⚠️ Az MCP-híd megszakadt. Újracsatlakozik, ha a companion fut (ha leállítottad, kapcsold ki és be).", "⚠️ MCP bridge disconnected. It reconnects when the companion runs (if you stopped it, toggle it off and on).")); }
    };
    updateBtn();
  }

  function disconnect() {
    wantOn = false; connGen++;
    if (es && es !== "pending") { try { es.close(); } catch (e) {} }
    es = null; verified = false;
    connected = false; mcpSteps = []; mcpStartUrl = "";
    note(L("🔌 Az MCP-híd lecsatlakozott.", "🔌 MCP bridge disconnected."));
    updateBtn();
  }

  function toggle() { if (connected || es) disconnect(); else { wantOn = true; connect(); } }

  function updateBtn() {
    const b = document.getElementById("mcpBridgeBtn");
    if (!b) return;
    b.classList.toggle("active", connected);
    b.title = connected
      ? L("MCP-híd: BE. A Claude/MCP-kliens vezérli Milát (kattints a kikapcsoláshoz)", "MCP bridge: ON. Your Claude/MCP client drives Mila (click to turn off)")
      : L("MCP-híd: KI (kattints a bekapcsoláshoz). Bekapcsolva a Claude/MCP-kliens vezérelheti Milát", "MCP bridge: OFF (click to turn on). When on, your Claude/MCP client can drive Mila");
  }

  // Publikus API + gomb-bekötés
  window.milaMcpBridge = { connect, disconnect, toggle, isConnected: () => connected, targetTabId: () => targetTabId };
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("mcpBridgeBtn");
    if (b) b.addEventListener("click", toggle);
    updateBtn();
    // Automatikus csatlakozás (Beállítások → Agent): így a Claude Code / Desktop kattintás nélkül eléri Milát,
    // amíg az oldalsáv nyitva van. Ha a companion nem fut, az EventSource csendben újrapróbál.
    (async () => {
      try {
        if (typeof MILA_READY !== "undefined") await MILA_READY;
        const { settings: st } = await chrome.storage.local.get("settings");
        if (st && st.mcpAutoConnect) { wantOn = true; connect(); }
      } catch (e) {}
    })();
  });
})();
