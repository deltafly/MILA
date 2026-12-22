// Mila end-to-end tests: the real extension in headless Chromium, driven by a scripted mock model.
//
//   node tests/e2e/run.mjs [extensionDir]
//
// Needs Node 22+ (global WebSocket) and a Chromium that still accepts --load-extension
// (Chromium, Chrome for Testing or Playwright's Chromium; branded Chrome 137+ ignores the flag).
// Browser path: env CHROME_PATH, else common Chromium locations.
//
// How it works: a local HTTP server serves the fixture pages AND an OpenAI-compatible
// /v1/chat/completions endpoint. Mila is pointed at it as the "custom" provider. Each scenario
// script reads the conversation Mila sends and answers with the next tool call, exactly like a
// model would. The test then checks the fixture page's DOM and what Mila sent to the model.

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { scenarios as mockScenarios } from "./scenarios.mjs";
import { liveScenarios } from "./live-scenarios.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(process.argv[2] || path.join(here, "..", ".."));
const only = process.env.ONLY || "";
// SHARD=1/2 runs every 2nd scenario starting with the first, SHARD=2/2 the rest: start them side by side.
const [shardNo, shardCount] = (process.env.SHARD || "1/1").split("/").map(Number);
const UI_LANG = process.env.UI_LANG || "en";
// LIVE=provider/model (e.g. groq/qwen/qwen3.8-27b) runs the live scenarios against a real model.
// The key comes from MILA_LIVE_KEY and is only written into the throwaway browser profile.
const LIVE = process.env.LIVE || "";
const liveProvider = LIVE ? LIVE.split("/")[0] : "";
const liveModel = LIVE ? LIVE.slice(liveProvider.length + 1) : "";
if (LIVE && !process.env.MILA_LIVE_KEY) { console.error("LIVE needs MILA_LIVE_KEY"); process.exit(2); }
const scenarios = (LIVE ? liveScenarios : mockScenarios).filter((_, i) => i % shardCount === shardNo - 1);
const RUN_TIMEOUT = LIVE ? Number(process.env.LIVE_TIMEOUT || 600) * 1000 : 60000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const local = process.env.LOCALAPPDATA || "";
  const pw = path.join(local, "ms-playwright");
  const cands = [];
  if (fs.existsSync(pw)) {
    for (const d of fs.readdirSync(pw).filter((d) => d.startsWith("chromium-")).sort().reverse()) {
      cands.push(path.join(pw, d, "chrome-win64", "chrome.exe"), path.join(pw, d, "chrome-linux", "chrome"));
    }
  }
  cands.push("/usr/bin/chromium", "/usr/bin/chromium-browser");
  const hit = cands.find((p) => fs.existsSync(p));
  if (!hit) throw new Error("No Chromium found. Set CHROME_PATH.");
  return hit;
}

// ---------- mock model + fixture server ----------
let current = null; // { scenario, requests: [] }
function chatCompletion(body) {
  const req = { system: "", messages: body.messages || [], tools: (body.tools || []).map((t) => t.function?.name) };
  const sys = req.messages.find((m) => m.role === "system");
  req.system = sys ? String(sys.content) : "";
  current.requests.push(req);
  req.raw = JSON.stringify(body);
  let step;
  try { step = current.scenario.next(req, current); } catch (e) { step = { text: "SCRIPT ERROR: " + e.message }; current.scriptError = e.message; }
  if (step.httpError) return { __status: step.httpError.status, error: { message: step.httpError.message } };
  const msg = { role: "assistant", content: step.text || null };
  if (step.tool) {
    msg.tool_calls = [{ id: "call_" + current.requests.length, type: "function", function: { name: step.tool, arguments: JSON.stringify(step.args || {}) } }];
  }
  return { id: "mock", object: "chat.completion", model: "mock-agent", choices: [{ index: 0, message: msg, finish_reason: step.tool ? "tool_calls" : "stop" }], usage: { prompt_tokens: 100, completion_tokens: 10 } };
}
const server = http.createServer((q, s) => {
  if (q.method === "POST" && q.url.startsWith("/v1/chat/completions")) {
    let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => {
      const out = chatCompletion(JSON.parse(b || "{}"));
      const status = out.__status || 200; delete out.__status;
      s.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*" }); s.end(JSON.stringify(out));
    });
    return;
  }
  if (q.method === "OPTIONS") { s.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }); return s.end(); }
  const f = path.join(here, "fixtures", path.basename(q.url.split("?")[0]));
  if (fs.existsSync(f)) { s.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return s.end(fs.readFileSync(f)); }
  s.writeHead(404); s.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

// ---------- browser ----------
// Free port from the OS, so shards running side by side never attach to each other's browser.
const port = await new Promise((r) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "mila-e2e-"));
const proc = spawn(findChrome(), [
  `--user-data-dir=${prof}`, `--remote-debugging-port=${port}`, "--headless=new", "--no-first-run",
  "--no-default-browser-check", "--disable-features=DisableLoadExtensionCommandLineSwitch", `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`,
  `--lang=${UI_LANG}`, `--accept-lang=${UI_LANG}`, "--window-size=1280,900", "about:blank",
  // CI-ben (Linux konténer) a Chrome sandbox nem indul el.
  ...(process.env.CI ? ["--no-sandbox", "--disable-dev-shm-usage"] : []),
], { stdio: process.env.CI ? ["ignore", "ignore", "pipe"] : "ignore" });
let chromeErr = "";
// Ha egy CDP-hívásra soha nem jön válasz (pl. a böngésző összeomlott és a websocket bezárult), a Node
// üres eseményhurokkal csendben, 0-s kóddal kilépne: a CI-ben ez hamis zöld lenne. Ezt fogjuk el.
let suiteDone = false;
process.on("beforeExit", () => {
  if (suiteDone) return;
  console.error("\nE2E RUNNER STALLED: the event loop emptied before the suite finished (the browser probably crashed or a CDP call never answered).");
  if (chromeErr) console.error(chromeErr.slice(-1500));
  process.exit(3);
});
proc.on("exit", (code, sig) => { if (!suiteDone) console.error(`\n(browser process exited early: code ${code}, signal ${sig})`); });
if (proc.stderr) proc.stderr.on("data", (d) => { chromeErr = (chromeErr + d).slice(-3000); });

async function j(p, o) { for (let i = 0; i < 60; i++) { try { return await (await fetch(`http://127.0.0.1:${port}${p}`, o)).json(); } catch (e) { await sleep(250); } } throw new Error("DevTools not reachable"); }
async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl); await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  let n = 0; const pend = {}; const exceptions = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Runtime.exceptionThrown") exceptions.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
  ws.onclose = () => { for (const k of Object.keys(pend)) { pend[k]({ error: { message: "websocket closed" } }); delete pend[k]; } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++n; pend[i] = r; try { ws.send(JSON.stringify({ id: i, method, params })); } catch (e) { delete pend[i]; r({ error: { message: "websocket send failed: " + e.message } }); } });
  const evaluate = async (expression) => {
    const d = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text);
    return d.result?.result?.value;
  };
  await send("Runtime.enable");
  return { ws, send, evaluate, exceptions, close: () => ws.close() };
}
async function openTab(url) { const t = await j("/json/new?" + encodeURIComponent(url), { method: "PUT" }); return { t, c: await connect(t.webSocketDebuggerUrl) }; }

let failed = 0;
const results = [];
try {
  // Mila azonosítása: több bővítmény service workere is lehet background.js (pl. beépített
  // komponensek) → azt választjuk, amelyiknek a sidepanel.html-je megnyílik, és Mila az.
  let extId;
  for (let i = 0; i < 60 && !extId; i++) {
    const cands = [...new Set((await j("/json/list")).filter((x) => /^chrome-extension:\/\/[a-p]{32}\/background\.js$/.test(x.url)).map((x) => new URL(x.url).host))];
    for (const id of cands) {
      const probe = await openTab(`chrome-extension://${id}/sidepanel.html`);
      await sleep(600);
      const ok = await probe.c.evaluate(`!!(window.chrome && chrome.storage && typeof handleSend === "function")`).catch(() => false);
      probe.c.close(); await fetch(`http://127.0.0.1:${port}/json/close/${probe.t.id}`).catch(() => {});
      if (ok) { extId = id; break; }
    }
    if (!extId) await sleep(300);
  }
  if (!extId) throw new Error("Mila did not load (no extension with a working sidepanel.html)");

  for (const sc of scenarios) {
    if (only && !sc.name.includes(only)) continue;
    current = { scenario: sc, requests: [], scratch: {} };
    const page = await openTab(`${base}/${sc.fixture}`);
    await sleep(500);
    const panel = await openTab(`chrome-extension://${extId}/sidepanel.html`);
    const prov = LIVE ? liveProvider : "custom", model = LIVE ? liveModel : "mock-agent";
    const seed = LIVE
      ? { uiMode: "advanced", tipShown: true, userNameAsked: true, apiKeys: { [prov]: process.env.MILA_LIVE_KEY }, opt: sc.opt || {} }
      : { uiMode: "advanced", tipShown: true, userNameAsked: true, customEndpoint: `${base}/v1`, models: { custom: sc.models || ["mock-agent"] }, opt: sc.opt || {} };
    await panel.c.evaluate(`chrome.storage.local.set({ settings: ${JSON.stringify(seed)}, lastUsed: { provider: ${JSON.stringify(prov)}, model: ${JSON.stringify(model)} }, ...${JSON.stringify(sc.storage || {})} })`);
    await panel.c.send("Page.enable"); await panel.c.send("Page.reload"); await sleep(1500);
    if (sc.setup) await sc.setup({ panel: panel.c, base });
    let runError = null;
    const t0 = Date.now();
    try {
      await panel.c.evaluate(`(async () => {
        setMode("agent"); providerSelect.value = ${JSON.stringify(prov)}; populateModels(${JSON.stringify(prov)});
        if (![...modelSelect.options].some((o) => o.value === ${JSON.stringify(model)})) modelSelect.add(new Option(${JSON.stringify(model)}, ${JSON.stringify(model)}));
        modelSelect.value = ${JSON.stringify(model)};
        inputEl.value = ${JSON.stringify(sc.task)};
        await Promise.race([handleSend(), new Promise((_, x) => setTimeout(() => x(new Error("agent run timed out")), ${RUN_TIMEOUT}))]);
      })()`);
    } catch (e) { runError = e.message; }
    const i18nInfo = await panel.c.evaluate(`({ ui: chrome.i18n.getUILanguage(), loc: chrome.i18n.getMessage("@@ui_locale"), hu: isHuUI(), send: chrome.i18n.getMessage("btnSend"), nav: navigator.language })`).catch((e) => e.message);
    const chatText = await panel.c.evaluate(`document.getElementById("chat")?.innerText || ""`).catch(() => "");
    const checks = [];
    const expect = (ok, label) => checks.push({ ok: !!ok, label });
    if (runError) expect(false, "run finished: " + runError);
    if (current.scriptError) expect(false, "scenario script: " + current.scriptError);
    try { await sc.check({ page: page.c, panel: panel.c, base, requests: current.requests, chatText, expect, scratch: current.scratch }); } catch (e) { expect(false, "check threw: " + e.message); }
    const pageEx = page.c.exceptions.filter((x) => !/favicon/.test(x));
    expect(panel.c.exceptions.length === 0, "no exceptions in side panel" + (panel.c.exceptions.length ? ": " + panel.c.exceptions[0].slice(0, 200) : ""));
    if (process.env.DUMP_DIR) fs.writeFileSync(path.join(process.env.DUMP_DIR, sc.name.replace(/\W+/g, "_") + ".json"), JSON.stringify(current.requests, null, 2));
    const bad = checks.filter((c) => !c.ok);
    if (bad.length) failed++;
    if (LIVE) {
      const steps = (chatText.match(/\b(?:TOOL|ESZKÖZ): /g) || []).length;
      fs.mkdirSync(path.join(here, "live-logs"), { recursive: true });
      fs.writeFileSync(path.join(here, "live-logs", sc.name.replace(/\W+/g, "_") + ".txt"), chatText);
      // Tanuló skillek: a jegyzet-javaslat a futás után érkezik; élesben megvárjuk és naplózzuk.
      if (process.env.LEARN_WAIT) {
        let notes = null;
        for (let i = 0; i < 240 && !notes; i++) {
          notes = await panel.c.evaluate(`(() => { const b = document.querySelector(".learn-box"); return b ? b.innerText : null; })()`).catch(() => null);
          if (!notes) await new Promise((r) => setTimeout(r, 500));
        }
        fs.writeFileSync(path.join(here, "live-logs", sc.name.replace(/\W+/g, "_") + ".learn.txt"), notes || "(no notes)");
        console.log("      learned notes:\n" + (notes || "(none)").split("\n").map((l) => "        " + l).join("\n"));
      }
      console.log(`      ${steps} tool calls, ${Math.round((Date.now() - t0) / 1000)} s`);
    }
    results.push({ name: sc.name, calls: current.requests.length, checks, pageEx });
    console.log(`${bad.length ? "FAIL" : "ok  "}  ${sc.name}  (${current.requests.length} model calls)`);
    for (const c of checks) if (!c.ok || process.env.VERBOSE) console.log(`      ${c.ok ? "✓" : "✗"} ${c.label}`);
    if (bad.length && chatText) console.log("      chat: " + chatText.replace(/\s+/g, " ").slice(-400));
    if (bad.length) console.log("      i18n: " + JSON.stringify(i18nInfo));
    panel.c.close(); page.c.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${panel.t.id}`).catch(() => {});
    await fetch(`http://127.0.0.1:${port}/json/close/${page.t.id}`).catch(() => {});
  }
} catch (e) {
  console.error("HARNESS ERROR:", e.message); failed++;
  if (chromeErr) console.error("chrome stderr (tail):\n" + chromeErr);
} finally {
  proc.kill(); server.close(); await sleep(500);
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {}
}
console.log(failed ? `\n${failed} scenario(s) failed` : `\nall ${results.length} scenarios passed`);
suiteDone = true;
process.exit(failed ? 1 : 0);
