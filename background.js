// ============================================================
// MultiChat Agent - Background Service Worker
// Üzenetkezelő a side panel és a content script között,
// kezeli a tab capture-t és a scripting injection-t.
// ============================================================

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((e) => console.error(e));
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Csak a bővítmény saját oldalai (oldalsáv, beállítások) adhatnak parancsot. A weboldalakba
  // injektált content script nem küld ide semmit, így egy kompromittált keret se kérhessen fájlt,
  // navigálást vagy CDP-hívást.
  const own = chrome.runtime.getURL("");
  if (sender.id !== chrome.runtime.id || !String(sender.url || "").startsWith(own)) return false;
  handleMessage(msg).then(sendResponse).catch((err) => {
    console.error("[bg] error", err);
    sendResponse({ ok: false, error: err.message || String(err) });
  });
  return true; // async response
});

// RUTIN-ÜTEMEZÉS: minden ütemezett rutinhoz egy egyszeri alarm a következő esedékes időpontra.
// "run" módban egy háttérlapon megnyílik a futtató (sidepanel.html?run=<id>), az egy külön lapon
// visszajátssza a rutint, és értesít az eredményről. "remind" módban csak értesítés megy.
// Ha a Chrome az esedékes időpontban nem futott, indításkor egyszer pótolja (12 órán belül).
importScripts("schedule.js");
const RT_ALARM = "routine_";
const _hu = () => { try { return chrome.i18n.getMessage("uiLang") === "hu"; } catch (e) { return false; } };

function rtNotify(title, message) {
  try {
    chrome.notifications && chrome.notifications.create({
      type: "basic", iconUrl: chrome.runtime.getURL("icons/icon128.png"),
      title, message: String(message || "").slice(0, 250), priority: 2,
    }, () => void chrome.runtime.lastError);
  } catch (e) {}
}

async function fireRoutine(r, params = "") {
  const s = normalizeSchedule(r.schedule);
  if (!s) return;
  if (s.mode === "remind") {
    rtNotify("Mila ⏰", _hu() ? `Ideje futtatni: ${r.name}. Nyisd meg a Milát, és a 🔁 alól indítsd.` : `Time to run: ${r.name}. Open Mila and start it from 🔁.`);
    const d = await chrome.storage.local.get("routines");
    const list = d.routines || []; const x = list.find((y) => y.id === r.id);
    if (x && x.schedule) { x.schedule.last = { at: Date.now(), ok: true, remind: true }; await chrome.storage.local.set({ routines: list }); }
    return;
  }
  const url = chrome.runtime.getURL("sidepanel.html?run=" + encodeURIComponent(r.id) + params);
  try { await chrome.tabs.create({ url, active: false }); }
  catch (e) { try { await chrome.windows.create({ url, focused: false }); } catch (e2) { console.warn("[sched] cannot open runner", e2); } }
}

async function syncRoutineAlarms({ catchUp = false } = {}) {
  if (!chrome.alarms) return;
  const d = await chrome.storage.local.get("routines");
  const routines = d.routines || [];
  const all = await chrome.alarms.getAll();
  for (const a of all) if (a.name.startsWith(RT_ALARM)) await chrome.alarms.clear(a.name);
  const now = Date.now();
  for (const r of routines) {
    const s = normalizeSchedule(r.schedule);
    if (!s) continue;
    if (catchUp) {
      const prev = prevOccurrence(s, now);
      const last = Math.max((r.schedule.last && r.schedule.last.at) || 0, r.schedule.since || 0);
      if (prev && prev > last && now - prev < 12 * 3600e3) await fireRoutine(r);
    }
    const next = nextOccurrence(s, now);
    if (next) chrome.alarms.create(RT_ALARM + r.id, { when: next });
  }
}

if (chrome.alarms && chrome.alarms.onAlarm) {
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (!alarm || !alarm.name || !alarm.name.startsWith(RT_ALARM)) return;
    const id = alarm.name.slice(RT_ALARM.length);
    const d = await chrome.storage.local.get("routines");
    const r = (d.routines || []).find((x) => x.id === id);
    if (r) await fireRoutine(r);
    await syncRoutineAlarms();
  });
}
chrome.runtime.onStartup.addListener(() => { syncRoutineAlarms({ catchUp: true }).catch(console.warn); });
chrome.runtime.onInstalled.addListener(() => { syncRoutineAlarms().catch(console.warn); });
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.routines) syncRoutineAlarms().catch(console.warn);
});

async function handleMessage(msg) {
  switch (msg.type) {
    case "RUN_ROUTINE_NOW": {
      // „Futtatás most” az ütemezés űrlapjáról: ugyanazon az úton fut, mint az időzített.
      const d = await chrome.storage.local.get("routines");
      const r = (d.routines || []).find((y) => y.id === msg.id);
      if (!r) return { ok: false, error: "routine not found" };
      await fireRoutine({ ...r, schedule: { ...(r.schedule || {}), mode: "run" } }, `&ai=${msg.ai ? 1 : 0}&destr=${msg.destr ? 1 : 0}&test=1`);
      return { ok: true };
    }

    case "GET_ACTIVE_TAB":
      return { ok: true, tab: await getActiveTab() };

    case "CAPTURE_SCREENSHOT":
      return { ok: true, dataUrl: await captureScreenshot(msg.tabId) };

    case "ENSURE_CONTENT_SCRIPT":
      await ensureContentScript(msg.tabId);
      return { ok: true };

    case "RUN_IN_TAB": {
      // Üzenetet küld a content scriptnek, ha még nincs, először injekt
      await ensureContentScript(msg.tabId);
      // Ha frameId megadva, csak abba a frame-be küldjük
      if (typeof msg.frameId === "number") {
        const result = await chrome.tabs.sendMessage(msg.tabId, msg.payload, { frameId: msg.frameId });
        return { ok: true, result };
      }
      const result = await chrome.tabs.sendMessage(msg.tabId, msg.payload, { frameId: 0 });
      return { ok: true, result };
    }

    case "RUN_IN_ALL_FRAMES": {
      // get_page_state speciális: minden frame-ből összegyűjti az elemeket
      await ensureContentScript(msg.tabId);
      const frames = await getAllFrames(msg.tabId);
      const results = [];
      for (const f of frames) {
        try {
          const r = await chrome.tabs.sendMessage(msg.tabId, msg.payload, { frameId: f.frameId });
          results.push({ frameId: f.frameId, url: f.url, parentFrameId: f.parentFrameId, result: r });
        } catch (e) {
          // a frame nem hozzáférhető (pl. cross-origin sandbox) — átugorjuk
        }
      }
      return { ok: true, results };
    }

    case "NAVIGATE":
      await chrome.tabs.update(msg.tabId, { url: msg.url });
      return { ok: true };

    case "GO_BACK":
      await chrome.tabs.goBack(msg.tabId);
      return { ok: true };

    case "WAIT_FOR_LOAD":
      await waitForTabComplete(msg.tabId, msg.timeoutMs || 15000);
      return { ok: true };

    case "WIDGET_SET": {
      // CSOMAGOLT widget-műveletek a lap MAIN-world-jében (CKEditor/TinyMCE/Chosen/Select2/rejtett mezők).
      // Nincs tetszőleges kód: csak a lenti, a csomagban szállított widgetOp fut, a modell csak
      // a műveletet + célt + értéket adja meg. (Chrome Web Store MV3-kompatibilis.)
      try {
        const res = await chrome.scripting.executeScript({
          target: { tabId: msg.tabId, allFrames: msg.allFrames !== false },
          world: "MAIN",
          func: widgetOp,
          args: [String(msg.op || ""), String(msg.target || ""), msg.value === undefined ? null : msg.value],
        });
        const rs = res.map((f) => f.result).filter(Boolean);
        const ok = rs.filter((r) => r.ok);
        if (ok.length) return { ok: true, frames: ok.length, result: ok[0] };
        const real = rs.find((r) => !r.notFound);
        return { ok: false, error: real ? real.error : `Nem találtam a célt („${msg.target}”) egyetlen frame-ben sem.` };
      } catch (e) {
        return { ok: false, error: "WIDGET_SET hiba (lehet CSP/jogosultság): " + (e && e.message ? e.message : String(e)) };
      }
    }

    /* @dev-only:start */
    case "RUN_JS": {

      // A lap MAIN-world-jében futtatja a kódot (ott él a CKEDITOR, jQuery $, Chosen stb.) —

      // a content-script IZOLÁLT világából ezekhez nem férnénk hozzá. Minden frame-ben próbálja;

      // a jQuery/CKEDITOR nélküli frame egyszerűen hibát ad (elnyeljük), a jó frame lefuttatja.

      try {

        const res = await chrome.scripting.executeScript({

          target: { tabId: msg.tabId, allFrames: msg.allFrames !== false },

          world: "MAIN",

          func: (code) => {

            try {

              const r = (0, eval)(code);

              const s = r === undefined ? null : (typeof r === "object" ? (() => { try { return JSON.stringify(r).slice(0, 400); } catch (e) { return String(r); } })() : String(r).slice(0, 400));

              return { ok: true, result: s };

            } catch (e) { return { ok: false, error: e && e.message ? e.message : String(e) }; }

          },

          args: [String(msg.code || "")],

        });

        const okFrames = res.filter((f) => f.result && f.result.ok);

        const errFrames = res.filter((f) => f.result && !f.result.ok);

        if (okFrames.length) return { ok: true, ranInFrames: res.length, okFrames: okFrames.length, sample: okFrames[0].result.result };

        return { ok: false, error: errFrames.length ? errFrames[0].result.error : "A kód egyetlen frame-ben sem futott le." };

      } catch (e) {

        return { ok: false, error: "RUN_JS hiba (lehet CSP/jogosultság): " + (e && e.message ? e.message : String(e)) };

      }
    }
    /* @dev-only:end */

    // ====== CDP (Chrome DevTools Protocol) eszközök ======
    // Csak akkor használja az agent, ha a content script megoldás kudarcot vall
    // (pl. sandboxolt iframe, Shadow DOM, recaptcha, OAuth popup-szerű).

    case "DEBUGGER_ATTACH":
      await debuggerAttach(msg.tabId);
      return { ok: true };

    case "DEBUGGER_DETACH":
      await debuggerDetach(msg.tabId);
      return { ok: true };

    case "CDP_CLICK_AT":
      // Natív egér klikk koordinátán keresztül – minden iframe-ben működik
      await debuggerAttach(msg.tabId);
      await cdpClickAt(msg.tabId, msg.x, msg.y);
      return { ok: true };

    case "CDP_TYPE_TEXT":
      await debuggerAttach(msg.tabId);
      await cdpTypeText(msg.tabId, msg.text);
      return { ok: true };

    case "CDP_PRESS_KEY":
      await debuggerAttach(msg.tabId);
      await cdpPressKey(msg.tabId, msg.key);
      return { ok: true };

    case "CDP_QUERY_FULL_DOM":
      // Minden node (cross-origin iframe-ekben is) — kattintható elemek listázása
      await debuggerAttach(msg.tabId);
      return { ok: true, result: await cdpQueryFullDom(msg.tabId) };

    case "CDP_SCREENSHOT":
      // Háttérben lévő (nem látható) lapról is készít képet — ez teszi lehetővé,
      // hogy a felhasználó közben más lapon/ablakban dolgozzon.
      await debuggerAttach(msg.tabId);
      return { ok: true, dataUrl: await cdpScreenshot(msg.tabId, {
        maxEdge: msg.maxEdge || 0, jpeg: !!msg.jpeg, quality: msg.quality || 70,
      }) };

    case "GET_TAB_URL":
      try {
        const tab = await chrome.tabs.get(msg.tabId);
        return { ok: true, url: tab.url || "" };
      } catch (e) {
        return { ok: false, error: e.message };
      }

    case "DOWNLOAD_URL":
      // Biztonságos letöltés: a böngésző saját letöltője viszi a Letöltések mappába.
      try {
        const id = await chrome.downloads.download({
          url: msg.url,
          ...(msg.filename ? { filename: msg.filename } : {}),
          saveAs: !!msg.saveAs,
        });
        return { ok: true, downloadId: id };
      } catch (e) {
        return { ok: false, error: e.message };
      }

    case "UPLOAD_SET_FILE":
      // A megjelölt fájl-inputra natívan beállítja a fájlt (OS-dialógus NÉLKÜL).
      // A 'path' egy valódi lemez-elérési út (a sidepanel a Letöltésekbe mentette).
      try {
        await debuggerAttach(msg.tabId);
        const doc = await cdpSend(msg.tabId, "DOM.getDocument", { depth: 0 });
        const rootId = doc && doc.root && doc.root.nodeId;
        if (!rootId) return { ok: false, error: "Nem értem el a dokumentumot (CDP)." };
        const q = await cdpSend(msg.tabId, "DOM.querySelector", {
          nodeId: rootId,
          selector: '[data-mca-upload="1"]',
        });
        if (!q || !q.nodeId) {
          return { ok: false, error: "A megjelölt fájl-input nem található a fő dokumentumban (lehet, hogy iframe-ben van — ezt a feltöltés egyelőre nem támogatja)." };
        }
        await cdpSend(msg.tabId, "DOM.setFileInputFiles", {
          files: [msg.path],
          nodeId: q.nodeId,
        });
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e.message };
      }

    default:
      return { ok: false, error: "Ismeretlen üzenet típus: " + msg.type };
  }
}

// ============================================================
// CDP (chrome.debugger) implementáció
// ============================================================
const _attachedTabs = new Set();

async function debuggerAttach(tabId) {
  if (_attachedTabs.has(tabId)) return;
  await new Promise((resolve, reject) => {
    chrome.debugger.attach({ tabId }, "1.3", () => {
      if (chrome.runtime.lastError) {
        // Ha már attached (pl. DevTools nyitva), nem hiba
        const msg = chrome.runtime.lastError.message || "";
        if (msg.includes("Another debugger is already attached") || msg.includes("Cannot attach")) {
          _attachedTabs.add(tabId);
          return resolve();
        }
        return reject(new Error("Debugger attach: " + msg));
      }
      _attachedTabs.add(tabId);
      resolve();
    });
  });
  // Engedélyezzük a szükséges domain-eket
  await cdpSend(tabId, "DOM.enable");
  await cdpSend(tabId, "Runtime.enable");
  await cdpSend(tabId, "Page.enable");
}

async function debuggerDetach(tabId) {
  if (!_attachedTabs.has(tabId)) return;
  await new Promise((resolve) => {
    chrome.debugger.detach({ tabId }, () => {
      _attachedTabs.delete(tabId);
      resolve();
    });
  });
}

// Detach ha a tab bezárul vagy navigál máshová
chrome.tabs.onRemoved.addListener((tabId) => {
  if (_attachedTabs.has(tabId)) {
    _attachedTabs.delete(tabId);
  }
});
chrome.debugger.onDetach.addListener((source, reason) => {
  if (source.tabId) _attachedTabs.delete(source.tabId);
});

function cdpSend(tabId, method, params = {}) {
  return new Promise((resolve, reject) => {
    chrome.debugger.sendCommand({ tabId }, method, params, (result) => {
      if (chrome.runtime.lastError) return reject(new Error(`CDP ${method}: ${chrome.runtime.lastError.message}`));
      resolve(result);
    });
  });
}

async function cdpScreenshot(tabId, opts = {}) {
  // Page.captureScreenshot a renderelőből dolgozik, NEM a látható ablakfelületből,
  // ezért akkor is működik, ha a lap háttérben van (más fül/ablak aktív).
  const { maxEdge = 0, jpeg = false, quality = 70 } = opts;
  const params = { format: jpeg ? "jpeg" : "png", captureBeyondViewport: false };
  if (jpeg) params.quality = quality; // 0-100 (csak jpeg)
  // Felbontás-cap: a viewport méretéből számolt scale-lel csökkentjük a pixelszámot
  // (kevesebb image-token), capture-időben — így nincs utólagos canvas-feldolgozás.
  if (maxEdge > 0) {
    try {
      const m = await cdpSend(tabId, "Page.getLayoutMetrics");
      const vp = m.cssLayoutViewport || m.layoutViewport || {};
      const w = vp.clientWidth, h = vp.clientHeight;
      if (w && h) {
        const longEdge = Math.max(w, h);
        const scale = longEdge > maxEdge ? maxEdge / longEdge : 1;
        params.clip = { x: 0, y: 0, width: w, height: h, scale };
      }
    } catch (e) { /* clip nélkül is megy, csak nagyobb lesz a kép */ }
  }
  const res = await cdpSend(tabId, "Page.captureScreenshot", params);
  return "data:image/" + (jpeg ? "jpeg" : "png") + ";base64," + res.data;
}

async function cdpClickAt(tabId, x, y) {
  // Némi emberszerű egérmozgás a kattintás előtt (kb. felében, pár köztes pont,
  // kis véletlen szórással). NEM minden lépésnél, és nem captcha-megkerülő —
  // csak a "mozdulatlan kurzor" gyanújelet tompítja. Az agent amúgy is gyorsabb.
  try {
    if (Math.random() < 0.5) {
      const steps = 2 + Math.floor(Math.random() * 2); // 2-3 köztes pont
      const sx = x - (30 + Math.random() * 60);
      const sy = y - (20 + Math.random() * 50);
      for (let i = 1; i <= steps; i++) {
        const t = i / (steps + 1);
        const jx = (Math.random() - 0.5) * 6;
        const jy = (Math.random() - 0.5) * 6;
        await cdpSend(tabId, "Input.dispatchMouseEvent", {
          type: "mouseMoved",
          x: Math.round(sx + (x - sx) * t + jx),
          y: Math.round(sy + (y - sy) * t + jy),
          button: "none", buttons: 0,
        });
        await new Promise((r) => setTimeout(r, 20 + Math.random() * 60));
      }
    }
  } catch (e) { /* a mozgás opcionális; a kattintás mindenképp lemegy */ }
  // Natív egér esemény – iframe-en belül is működik
  await cdpSend(tabId, "Input.dispatchMouseEvent", {
    type: "mouseMoved", x, y, button: "none", buttons: 0,
  });
  await cdpSend(tabId, "Input.dispatchMouseEvent", {
    type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1,
  });
  await cdpSend(tabId, "Input.dispatchMouseEvent", {
    type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1,
  });
}

async function cdpTypeText(tabId, text) {
  // Karakterenként natív billentyű esemény
  for (const ch of text) {
    await cdpSend(tabId, "Input.insertText", { text: ch });
  }
}

async function cdpPressKey(tabId, key) {
  // Speciális billentyűk: Enter, Tab, Escape, stb.
  const keyMap = {
    // Enter/Tab: a `text` mezővel a keyDown beforeinput/keypress-t is kivált (Puppeteer-minta)
    // → a React/ProseMirror chat-mezők (pl. claude.ai) megbízhatóan submitálnak/regisztrálnak.
    Enter: { code: "Enter", key: "Enter", text: "\r", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 },
    Tab: { code: "Tab", key: "Tab", text: "\t", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 },
    Escape: { code: "Escape", key: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 },
    Backspace: { code: "Backspace", key: "Backspace", windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8 },
    ArrowDown: { code: "ArrowDown", key: "ArrowDown", windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40 },
    ArrowUp: { code: "ArrowUp", key: "ArrowUp", windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 },
    ArrowLeft: { code: "ArrowLeft", key: "ArrowLeft", windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 },
    ArrowRight: { code: "ArrowRight", key: "ArrowRight", windowsVirtualKeyCode: 39, nativeVirtualKeyCode: 39 },
  };
  const k = keyMap[key];
  if (!k) throw new Error("Ismeretlen speciális billentyű: " + key);
  const { text, ...kUp } = k; // a text csak a keyDown-ra kell, a keyUp-ra nem
  await cdpSend(tabId, "Input.dispatchKeyEvent", { type: "keyDown", ...k });
  await cdpSend(tabId, "Input.dispatchKeyEvent", { type: "keyUp", ...kUp });
}

// Cross-origin iframe DOM bejárás CDP-vel
async function cdpQueryFullDom(tabId) {
  // Lekér minden frame-et a Page domain-ből
  const { frameTree } = await cdpSend(tabId, "Page.getFrameTree");
  const frames = [];
  function walkFrame(node, depth = 0) {
    frames.push({
      frameId: node.frame.id,
      url: node.frame.url,
      name: node.frame.name,
      parentId: node.frame.parentId,
      depth,
    });
    for (const child of node.childFrames || []) walkFrame(child, depth + 1);
  }
  walkFrame(frameTree);

  // Minden frame-ből kiszedünk kattintható elemeket Runtime.evaluate-tel
  // (a content script ezt nem tudja cross-origin frame-ekben)
  const elementScript = `
    (() => {
      const sels = [
        "a[href]", "button", "input:not([type=hidden])", "textarea", "select",
        "[role=button]", "[role=link]", "[role=textbox]", "[role=combobox]",
        "[role=checkbox]", "[role=radio]", "[role=menuitem]", "[role=tab]",
        "[onclick]", "[tabindex]:not([tabindex='-1'])",
        "[contenteditable]:not([contenteditable=false])",
      ];
      const all = Array.from(document.querySelectorAll(sels.join(",")));
      const out = [];
      let idx = 0;
      for (const el of all) {
        const r = el.getBoundingClientRect();
        const s = window.getComputedStyle(el);
        if (r.width < 2 || r.height < 2) continue;
        if (s.display === "none" || s.visibility === "hidden") continue;
        if (r.bottom < 0 || r.top > window.innerHeight) continue;
        const text = ((el.innerText || el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 120))
          || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "";
        out.push({
          i: idx++,
          tag: el.tagName.toLowerCase(),
          text,
          x: Math.round(r.left + r.width / 2),
          y: Math.round(r.top + r.height / 2),
          box: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
          href: el.getAttribute("href") || undefined,
        });
        if (idx > 100) break;
      }
      return { url: location.href, title: document.title, elements: out };
    })();
  `;

  const allElements = [];
  let baseIdx = 0;
  for (const f of frames) {
    try {
      // Mindenhol kiértékeljük az adott frame kontextusában
      const ctxs = await cdpSend(tabId, "Page.createIsolatedWorld", {
        frameId: f.frameId,
        worldName: "MultiChat",
        grantUniveralAccess: false,
      });
      const executionContextId = ctxs.executionContextId;
      const evalResult = await cdpSend(tabId, "Runtime.evaluate", {
        expression: elementScript,
        contextId: executionContextId,
        returnByValue: true,
      });
      if (evalResult.result && evalResult.result.value) {
        const v = evalResult.result.value;
        for (const el of v.elements || []) {
          el.global_i = baseIdx + el.i;
          el.frame_url = v.url;
          el.frame_depth = f.depth;
          allElements.push(el);
        }
        baseIdx += (v.elements || []).length;
      }
    } catch (e) {
      // sandbox / nem hozzáférhető frame – kihagyjuk
    }
  }
  return { frames, elements: allElements };
}

async function getActiveTab() {
  // Az aktív tab az aktuális ablakban — de szűrjük a saját bővítményünk tabjeit (options),
  // chrome:// és about:blank URL-eket, mert ezekkel nem tud dolgozni az agent.
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const ownPrefix = "chrome-extension://" + chrome.runtime.id;

  // Először az aktív tabot próbáljuk, ha az használható
  for (const tab of tabs) {
    if (isUsableTab(tab, ownPrefix)) {
      return { id: tab.id, url: tab.url, title: tab.title, windowId: tab.windowId };
    }
  }
  // Ha nem használható, az utoljára aktív, használható tabot keressük az adott ablakban
  const winId = tabs[0]?.windowId;
  const allTabs = await chrome.tabs.query(winId !== undefined ? { windowId: winId } : {});
  // utolsó accessTime szerint rendezzük
  allTabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  for (const tab of allTabs) {
    if (isUsableTab(tab, ownPrefix)) {
      return { id: tab.id, url: tab.url, title: tab.title, windowId: tab.windowId };
    }
  }
  throw new Error("Nincs használható lap. Nyiss meg egy webhelyet, ahol az agent dolgozni tud.");
}

function isUsableTab(tab, ownPrefix) {
  if (!tab || !tab.url) return false;
  if (tab.url.startsWith(ownPrefix)) return false;
  if (tab.url.startsWith("chrome://")) return false;
  if (tab.url.startsWith("chrome-extension://")) return false;
  if (tab.url.startsWith("edge://")) return false;
  if (tab.url.startsWith("about:")) return false;
  if (tab.url === "" || tab.url === "about:blank") return false;
  return true;
}

async function captureScreenshot(tabId) {
  // tabId opcionális – ha nincs, az aktív ablak látható lapjáról készít képet
  let windowId;
  if (tabId) {
    const tab = await chrome.tabs.get(tabId);
    windowId = tab.windowId;
  }
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  return dataUrl;
}

async function ensureContentScript(tabId) {
  // Bejönnek a frame-ek is: minden frame-be injektáljuk a content scriptet.
  // Frame-enként pingelünk; ahol nem felel, oda inejektálunk.
  // (Chrome korlátja: cross-origin frame-ekbe a content script csak akkor megy be,
  // ha van rá host_permission. A <all_urls> miatt van.)
  try {
    // Top frame gyors check
    const pong = await chrome.tabs.sendMessage(tabId, { type: "PING" }, { frameId: 0 });
    if (pong && pong.ok) {
      // Mégis kiterjesztjük az összes frame-re az inject-et, hátha új iframe-ek vannak
      try {
        await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          files: ["content.js"],
        });
      } catch (e) { /* ok */ }
      return;
    }
  } catch (e) { /* nincs ott */ }
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ["content.js"],
  });
}

// Üzenetküldés egy konkrét frame-be (alapért. top = 0)
async function sendToFrame(tabId, frameId, payload) {
  return await chrome.tabs.sendMessage(tabId, payload, { frameId });
}

// Lekérdezi az összes elérhető frame-et és sorba küld nekik egy lekérdező üzenetet
async function getAllFrames(tabId) {
  try {
    const frames = await chrome.webNavigation?.getAllFrames?.({ tabId });
    return frames || [{ frameId: 0 }];
  } catch (e) {
    return [{ frameId: 0 }];
  }
}

function waitForTabComplete(tabId, timeoutMs) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      chrome.tabs.onUpdated.removeListener(listener);
      resolve(); // timeout esetén is feloldjuk, nem akadunk meg
    }, timeoutMs);

    const listener = (id, info) => {
      if (id === tabId && info.status === "complete") {
        if (done) return;
        done = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };

    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) {
        clearTimeout(timer);
        return reject(chrome.runtime.lastError);
      }
      if (tab.status === "complete") {
        clearTimeout(timer);
        return resolve();
      }
      chrome.tabs.onUpdated.addListener(listener);
    });
  });
}

// ============================================================
// widgetOp — a WIDGET_SET csomagolt műveletei. ÖNÁLLÓ függvény (executeScript a lap MAIN world-jébe
// sorosítja), ezért nem hivatkozhat külső változóra. Visszatérés: {ok, ...} | {ok:false, notFound|error}.
// ============================================================
function widgetOp(op, target, value) {
  const jq = window.jQuery || null;
  const NF = { ok: false, notFound: true, error: "nincs ilyen cél ebben a frame-ben" };
  const all = (sel) => { try { return Array.from(document.querySelectorAll(sel)); } catch (e) { return null; } };
  const fire = (el, ...types) => types.forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
  const setNative = (el, v) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const d = Object.getOwnPropertyDescriptor(proto, "value");
    if (d && d.set) d.set.call(el, v); else el.value = v;
  };
  const truthy = (v) => v === true || /^(1|true|igen|yes|on|be)$/i.test(String(v));
  const short = (v) => String(v == null ? "" : v).slice(0, 300);

  // CKEditor 4 (CKEDITOR.instances) vagy 5 (elem.ckeditorInstance) keresése név / id / name / CSS alapján.
  const findCk = () => {
    const C = window.CKEDITOR;
    if (C && C.instances) {
      if (C.instances[target]) return { v: 4, ed: C.instances[target] };
      for (const k in C.instances) {
        const e = C.instances[k].element && C.instances[k].element.$;
        if (e && (e.id === target || e.name === target)) return { v: 4, ed: C.instances[k] };
      }
    }
    const els = all(target) || [];
    for (const el of els) {
      const cand = el.ckeditorInstance ? el : (el.parentElement && el.parentElement.querySelector(".ck-editor__editable"));
      if (cand && cand.ckeditorInstance) return { v: 5, ed: cand.ckeditorInstance };
    }
    return null;
  };

  switch (op) {
    case "ckeditor": {
      const f = findCk();
      if (!f) return NF;
      f.ed.setData(String(value == null ? "" : value));
      if (f.v === 4) { try { f.ed.updateElement(); } catch (e) {} }
      return { ok: true, set: "CKEditor " + f.v, length: String(value || "").length };
    }
    case "tinymce": {
      const T = window.tinymce;
      if (!T) return NF;
      const ed = T.get(target) || (T.get ? (T.get() || []).find((x) => x.getElement && x.getElement() && (x.getElement().name === target)) : null);
      if (!ed) return NF;
      ed.setContent(String(value == null ? "" : value));
      try { ed.save(); } catch (e) {}
      return { ok: true, set: "TinyMCE " + ed.id };
    }
    case "prosemirror": {
      // TipTap / ProseMirror (contenteditable). A TipTap a szerkesztőt a .ProseMirror elemre teszi (dom.editor).
      let pm = null;
      const els = target ? all(target) : [];
      if (els === null) return { ok: false, error: "Érvénytelen CSS-szelektor: " + target };
      for (const el of els) { pm = el.classList.contains("ProseMirror") ? el : el.querySelector(".ProseMirror"); if (pm) break; }
      if (!pm && !target) pm = document.querySelector(".ProseMirror");
      if (!pm) return NF;
      const html = String(value == null ? "" : value);
      if (pm.editor && pm.editor.commands && pm.editor.commands.setContent) {
        pm.editor.commands.setContent(html, { emitUpdate: true });
        return { ok: true, set: "TipTap", length: html.length };
      }
      pm.focus();
      const r = document.createRange(); r.selectNodeContents(pm);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      document.execCommand("insertHTML", false, html);
      return { ok: true, set: "ProseMirror (paste)", length: html.length };
    }
    case "select":
    case "chosen":
    case "select2": {
      const els = all(target);
      if (els === null) return { ok: false, error: "Érvénytelen CSS-szelektor: " + target };
      const sels = els.filter((e) => e instanceof HTMLSelectElement);
      if (!sels.length) return NF;
      const wanted = (Array.isArray(value) ? value : [value]).map((v) => String(v).trim().toLowerCase());
      const picked = [];
      for (const sel of sels) {
        const got = [];
        for (const o of sel.options) {
          const hit = wanted.includes(String(o.value).trim().toLowerCase()) || wanted.includes(String(o.text).trim().toLowerCase());
          if (sel.multiple) o.selected = hit; else if (hit && !got.length) { sel.value = o.value; }
          if (hit && (sel.multiple || !got.length)) got.push(o.text.trim());
        }
        picked.push(...got);
        if (!got.length) {
          const opts = Array.from(sel.options).slice(0, 25).map((o) => `${o.value}=${o.text.trim()}`).join(", ");
          return { ok: false, error: `Nincs ilyen opció (${wanted.join("|")}). Elérhetők: ${opts}` };
        }
        fire(sel, "input", "change");
        // A natív input/change a jQuery-kezelőket is eléri → csak a plugin UI-frissítő eseménye kell külön.
        if (jq && op === "chosen") jq(sel).trigger("chosen:updated").trigger("liszt:updated");
      }
      return { ok: true, selected: picked.slice(0, 10) };
    }
    case "input": {
      const els = all(target);
      if (els === null) return { ok: false, error: "Érvénytelen CSS-szelektor: " + target };
      if (!els.length) return NF;
      for (const el of els) {
        if (el.isContentEditable) { el.focus(); el.innerText = String(value == null ? "" : value); fire(el, "input"); continue; }
        setNative(el, String(value == null ? "" : value));
        fire(el, "input", "change");
      }
      return { ok: true, count: els.length };
    }
    case "checkbox": {
      const els = all(target);
      if (els === null) return { ok: false, error: "Érvénytelen CSS-szelektor: " + target };
      if (!els.length) return NF;
      const want = truthy(value);
      for (const el of els) {
        if (el.checked !== want) { el.checked = want; fire(el, "input", "change"); }
      }
      return { ok: true, checked: want, count: els.length };
    }
    case "read": {
      const f = findCk();
      if (f) return { ok: true, value: short(f.ed.getData()) };
      const els = all(target);
      if (!els || !els.length) return NF;
      const el = els[0];
      if (el instanceof HTMLSelectElement) return { ok: true, value: short(Array.from(el.selectedOptions).map((o) => o.text.trim()).join(", ")) };
      if ("value" in el && el.value !== undefined) return { ok: true, value: short(el.type === "checkbox" ? el.checked : el.value) };
      return { ok: true, value: short(el.innerText || el.textContent) };
    }
    default:
      return { ok: false, error: "Ismeretlen widget-művelet: " + op + " (ckeditor | tinymce | prosemirror | select | chosen | select2 | input | checkbox | read)" };
  }
}
