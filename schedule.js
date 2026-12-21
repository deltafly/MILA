// ============================================================
// Rutin-ütemezés: időpont-számítás (a háttér-workerben és az oldalsávban is ez fut).
// schedule = { mode: "run" | "remind", time: "HH:MM", days: [0..6] (0 = vasárnap),
//              aiFallback, allowDestructive, last: { at, ok, stepNo, error } }
// Régi formátum ({ period: "daily" | "weekly" }) emlékeztetőként értelmezve.
// ============================================================
function normalizeSchedule(s, now = Date.now()) {
  if (!s) return null;
  if (s.period && !s.mode) {
    const d = new Date(now);
    const hhmm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    return { mode: "remind", time: hhmm, days: s.period === "weekly" ? [d.getDay()] : [0, 1, 2, 3, 4, 5, 6] };
  }
  const days = Array.isArray(s.days) && s.days.length ? s.days.filter((x) => x >= 0 && x <= 6) : [0, 1, 2, 3, 4, 5, 6];
  const time = /^\d{1,2}:\d{2}$/.test(s.time || "") ? s.time : "07:00";
  return { ...s, mode: s.mode === "remind" ? "remind" : "run", time, days };
}

function _schedAt(dayStart, time) {
  const [h, m] = time.split(":").map((x) => parseInt(x, 10));
  const d = new Date(dayStart); d.setHours(h, m, 0, 0); return d.getTime();
}

// A következő esedékes időpont `from` UTÁN (helyi idő szerint).
function nextOccurrence(s, from = Date.now()) {
  s = normalizeSchedule(s, from); if (!s) return null;
  const base = new Date(from); base.setHours(0, 0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const day = new Date(base); day.setDate(base.getDate() + i);
    if (!s.days.includes(day.getDay())) continue;
    const at = _schedAt(day, s.time);
    if (at > from) return at;
  }
  return null;
}

// A legutóbbi esedékes időpont `from` ELŐTT (vagy pontosan akkor) — a kimaradt futás pótlásához.
function prevOccurrence(s, from = Date.now()) {
  s = normalizeSchedule(s, from); if (!s) return null;
  const base = new Date(from); base.setHours(0, 0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const day = new Date(base); day.setDate(base.getDate() - i);
    if (!s.days.includes(day.getDay())) continue;
    const at = _schedAt(day, s.time);
    if (at <= from) return at;
  }
  return null;
}
