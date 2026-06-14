// ============================================================
// MultiChat Agent - Logger
// Strukturált logolás minden agent futásról.
// Eltárolva chrome.storage.local-ban, exportálható JSON-be.
// ============================================================

const LOG_KEY = "agentLogs";
const MAX_LOGS = 50;
let _currentRunId = null;

async function startAgentRun({ provider, model, task, tabUrl, tabTitle }) {
  _currentRunId = "run_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
  const run = {
    id: _currentRunId,
    startedAt: Date.now(),
    provider, model, task,
    tabUrl, tabTitle,
    steps: [],
    status: "running",
  };
  await _saveRun(run);
  return _currentRunId;
}

async function logStep(step) {
  if (!_currentRunId) return;
  const logs = await _getLogs();
  const idx = logs.findIndex((r) => r.id === _currentRunId);
  if (idx < 0) return;
  logs[idx].steps.push({ ...step, ts: Date.now() });
  await chrome.storage.local.set({ [LOG_KEY]: logs });
}

async function endAgentRun({ status, finalAnswer, error }) {
  if (!_currentRunId) return;
  const logs = await _getLogs();
  const idx = logs.findIndex((r) => r.id === _currentRunId);
  if (idx < 0) return;
  logs[idx].endedAt = Date.now();
  logs[idx].durationMs = logs[idx].endedAt - logs[idx].startedAt;
  logs[idx].status = status || "done";
  if (finalAnswer) logs[idx].finalAnswer = finalAnswer;
  if (error) logs[idx].error = error;
  // tartsuk meg a legutóbbi MAX_LOGS-t
  logs.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  await chrome.storage.local.set({ [LOG_KEY]: logs.slice(0, MAX_LOGS) });
  _currentRunId = null;
}

async function _getLogs() {
  const d = await chrome.storage.local.get(LOG_KEY);
  return d[LOG_KEY] || [];
}

async function _saveRun(run) {
  const logs = await _getLogs();
  logs.unshift(run);
  await chrome.storage.local.set({ [LOG_KEY]: logs.slice(0, MAX_LOGS) });
}

async function getAllAgentLogs() {
  return await _getLogs();
}

async function clearAgentLogs() {
  await chrome.storage.local.set({ [LOG_KEY]: [] });
}

function exportLogsAsJson(logs) {
  const json = JSON.stringify(logs, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `multichat-agent-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
