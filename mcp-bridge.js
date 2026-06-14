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
    if (!mcpSteps.length) return "Nincs rögzített állapotváltó lépés ebben a munkamenetben — nincs mit menteni.";
    const name = (input && input.name) || ("MCP rutin");
    const steps = mcpSteps.map((s) => ({ ...s }));
    const variables = (typeof detectVariables === "function") ? detectVariables(steps) : [];
    const routine = {
      id: "rt_" + Date.now(),
      name,
      description: (input && input.description) || "MCP-vezérelt munkamenetből mentve.",
      startUrl: mcpStartUrl || "",
      matchUrl: (typeof hostOf === "function") ? hostOf(mcpStartUrl) : "",
      variables, steps,
      createdAt: Date.now(), updatedAt: Date.now(), version: 1,
      stats: { runs: 0, lastRun: 0, healNeeded: false },
    };
    if (typeof saveRoutineObj === "function") await saveRoutineObj(routine);
    const n = steps.length;
    mcpSteps = [];
    note(`💾 MCP-rutin mentve: ${name} (${n} lépés) — visszajátszható a 🔁 könyvtárból ~0 tokenből.`);
    return `Routine saved: "${name}" (${n} steps). Replayable from Mila's routine library at ~0 tokens.`;
  }

  async function handleCall(call) {
    const { id, name } = call;
    const input = call.input || {};
    try {
      if (name === "save_routine") { await postResult(id, await doSaveRoutine(input), false); return; }
      const tab = await getActiveTab();
      if (!tab || !tab.id) { await postResult(id, "Nincs aktív lap a böngészőben.", true); return; }
      if (!mcpStartUrl) mcpStartUrl = tab.url || "";
      if (typeof executeAgentTool !== "function") { await postResult(id, "A Mila motor nem elérhető (executeAgentTool).", true); return; }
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
      note(`⚠️ MCP-híd nem indítható: ${e.message}. Fut a companion? (node server.js)`);
      es = null; return;
    }
    es.addEventListener("ready", () => {
      connected = true;
      mcpSteps = []; mcpStartUrl = "";
      note(`🔌 MCP-híd csatlakozott (${bridgeBase()}). A Claude/MCP-kliens mostantól vezérelheti Milát; a futás végén a save_routine tool elmenti rutinként.`);
      updateBtn();
    });
    es.addEventListener("call", (ev) => {
      try { handleCall(JSON.parse(ev.data)); } catch (e) { console.warn("[mcp-bridge] call-parse hiba:", e); }
    });
    es.onerror = () => {
      // Az EventSource magától újrapróbál; csak a státuszt frissítjük.
      if (connected) { connected = false; updateBtn(); note("⚠️ MCP-híd megszakadt — újracsatlakozás, ha a companion fut. (Kapcsold ki/be, ha leállítottad.)"); }
    };
    updateBtn();
  }

  function disconnect() {
    if (es) { try { es.close(); } catch (e) {} es = null; }
    connected = false; mcpSteps = []; mcpStartUrl = "";
    note("🔌 MCP-híd lecsatlakozott.");
    updateBtn();
  }

  function toggle() { if (connected || es) disconnect(); else connect(); }

  function updateBtn() {
    const b = document.getElementById("mcpBridgeBtn");
    if (!b) return;
    b.classList.toggle("active", connected);
    b.title = connected
      ? "MCP-híd: BE — a Claude/MCP-kliens vezérli Milát (kattints a kikapcsoláshoz)"
      : "MCP-híd: KI (kattints a bekapcsoláshoz) — a Claude/MCP-kliens vezérelheti Milát";
  }

  // Publikus API + gomb-bekötés
  window.milaMcpBridge = { connect, disconnect, toggle, isConnected: () => connected };
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("mcpBridgeBtn");
    if (b) b.addEventListener("click", toggle);
  });
})();
