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

  let es = null;             // EventSource
  let connected = false;
  let mcpSteps = [];         // rutin-felvétel az MCP-vezérelt munkamenethez
  let mcpStartUrl = "";

  function note(huEn) { try { if (typeof appendSystemMessage === "function") appendSystemMessage(huEn); } catch (e) {} }

  async function getActiveTab() {
    try { const r = await chrome.runtime.sendMessage({ type: "GET_ACTIVE_TAB" }); return (r && r.ok) ? r.tab : null; }
    catch (e) { return null; }
  }

  async function postResult(id, result, isError) {
    try {
      await fetch(bridgeBase() + "/bridge/result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

  async function handleCall(call) {
    const { id, name } = call;
    const input = call.input || {};
    try {
      if (name === "save_routine") { await postResult(id, await doSaveRoutine(input), false); return; }
      const tab = await getActiveTab();
      if (!tab || !tab.id) { await postResult(id, "No active tab in the browser.", true); return; }
      if (!mcpStartUrl) mcpStartUrl = tab.url || "";
      if (typeof executeAgentTool !== "function") { await postResult(id, "The Mila engine is not available (executeAgentTool).", true); return; }
      const result = await executeAgentTool(name, input, tab.id);
      // Állapotváltó lépés rögzítése a save_routine-hoz (a get_page_state tölti az index-térképet).
      try { if (typeof recordStepForRoutine === "function") recordStepForRoutine(mcpSteps, name, input); } catch (e) {}
      await postResult(id, result, false);
    } catch (e) {
      await postResult(id, (e && e.message) || String(e), true);
    }
  }

  function connect() {
    if (connected || es) return;
    try {
      es = new EventSource(bridgeBase() + "/bridge/events");
    } catch (e) {
      note(L(`⚠️ Az MCP-híd nem indítható: ${e.message}. Fut a companion? (node server.js)`, `⚠️ Could not start the MCP bridge: ${e.message}. Is the companion running? (node server.js)`));
      es = null; return;
    }
    es.addEventListener("ready", () => {
      connected = true;
      mcpSteps = []; mcpStartUrl = "";
      note(L(`🔌 MCP-híd csatlakozott (${bridgeBase()}). A Claude/MCP-kliens mostantól vezérelheti Milát; a futás végén a save_routine tool elmenti rutinként.`, `🔌 MCP bridge connected (${bridgeBase()}). Your Claude/MCP client can now drive Mila; at the end, the save_routine tool saves the session as a routine.`));
      updateBtn();
    });
    es.addEventListener("call", (ev) => {
      try { handleCall(JSON.parse(ev.data)); } catch (e) { console.warn("[mcp-bridge] call-parse hiba:", e); }
    });
    es.onerror = () => {
      // Az EventSource magától újrapróbál; csak a státuszt frissítjük.
      if (connected) { connected = false; updateBtn(); note(L("⚠️ Az MCP-híd megszakadt. Újracsatlakozik, ha a companion fut (ha leállítottad, kapcsold ki és be).", "⚠️ MCP bridge disconnected. It reconnects when the companion runs (if you stopped it, toggle it off and on).")); }
    };
    updateBtn();
  }

  function disconnect() {
    if (es) { try { es.close(); } catch (e) {} es = null; }
    connected = false; mcpSteps = []; mcpStartUrl = "";
    note(L("🔌 Az MCP-híd lecsatlakozott.", "🔌 MCP bridge disconnected."));
    updateBtn();
  }

  function toggle() { if (connected || es) disconnect(); else connect(); }

  function updateBtn() {
    const b = document.getElementById("mcpBridgeBtn");
    if (!b) return;
    b.classList.toggle("active", connected);
    b.title = connected
      ? L("MCP-híd: BE. A Claude/MCP-kliens vezérli Milát (kattints a kikapcsoláshoz)", "MCP bridge: ON. Your Claude/MCP client drives Mila (click to turn off)")
      : L("MCP-híd: KI (kattints a bekapcsoláshoz). Bekapcsolva a Claude/MCP-kliens vezérelheti Milát", "MCP bridge: OFF (click to turn on). When on, your Claude/MCP client can drive Mila");
  }

  // Publikus API + gomb-bekötés
  window.milaMcpBridge = { connect, disconnect, toggle, isConnected: () => connected };
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("mcpBridgeBtn");
    if (b) b.addEventListener("click", toggle);
    updateBtn();
  });
})();
