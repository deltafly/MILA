// ============================================================
// MultiChat Agent - Skill Manager
// Skill = egy adott weboldalhoz/feladathoz extra utasítás az agentnek.
//
// Egy skill struktúrája (v4.3+):
//   {
//     id, name, match, description,
//     openingThought,   // KÖTELEZŐ: a "nyitó gondolat" — ezt olvassa elöl az agent
//     content           // részletes markdown tudás
//   }
//
// match: lehet domain/útvonal-részlet (substring), VAGY "*" = minden oldalra.
// openingThought: minden skill része. Ez prim­álja az agentet, MIELŐTT cselekszik.
// ============================================================

const SKILLS_KEY = "agentSkills";

// Beépített skillek.
// CSAK 1 db marad: a univerzális "Megbízhatósági alapelvek" (100%-ban megbízható,
// mert tiszta utasítás — nem függ egyetlen oldal törékeny DOM-jától sem).
// A korábbi GTM / GA4 / Google Ads / Shoprenter / UNAS skillek eltávolítva:
// fél-kész skillek többet ártanak. A Shoprenter/UNAS minta a kézikönyvben él tovább.
// A felhasználó saját, teljes skilljeit rögzítheti, ami a Backuppal túléli a frissítést.
// Beépített skill nincs: az egykori „megbízhatósági alapelvek” a rendszerpromptba olvadtak
// (sidepanel.js → buildAgentSystemPrompt), mert ott ütköztek egymással. A tömb a saját,
// beépítettként szállított skilleknek marad (id: "builtin-...").
const BUILT_IN_SKILLS = [];

// BEÉPÍTETT WEBSHOP-SKILLEK: a csomagban, a skills/<név>/SKILL.md fájlokban (ugyanaz a formátum, mint
// a felhasználó skill-mappájáé). Gyakorlati tapasztalatból írva, nem a súgóból. A Beállításokban
// kikapcsolhatók (settings.builtinSkills === false). A tanuló skillek a saját skillekbe írnak, ezek
// mellé, így a beépített fájl frissítéskor cserélhető, a saját jegyzetek megmaradnak.
const BUILTIN_SKILL_DIRS = ["shoprenter", "unas", "woocommerce", "mcos"];
let _builtinSkillsP = null;
function loadBuiltinSkillFiles() {
  if (!_builtinSkillsP) {
    _builtinSkillsP = Promise.all(BUILTIN_SKILL_DIRS.map(async (d) => {
      try {
        const txt = await (await fetch(chrome.runtime.getURL(`skills/${d}/SKILL.md`))).text();
        const sk = parseSkillMarkdown(txt)[0];
        return sk ? { ...sk, id: "builtin-" + d } : null;
      } catch (e) { return null; }
    })).then((a) => a.filter(Boolean));
  }
  return _builtinSkillsP;
}
async function getBuiltinSkills() {
  const { settings } = await chrome.storage.local.get("settings");
  if (settings && settings.builtinSkills === false) return [...BUILT_IN_SKILLS];
  return [...BUILT_IN_SKILLS, ...(await loadBuiltinSkillFiles())];
}

async function getAllSkills() {
  const data = await chrome.storage.local.get(SKILLS_KEY);
  const userSkills = data[SKILLS_KEY] || [];
  return [...(await getBuiltinSkills()), ...userSkills];
}

async function getUserSkills() {
  const data = await chrome.storage.local.get(SKILLS_KEY);
  return data[SKILLS_KEY] || [];
}

// Mentés: a tároló (chrome.storage) mindig frissül; ha van csatlakoztatott skill-mappa, a skill
// a mappába is kiíródik (<mappa>/<skill>/SKILL.md), és onnantól a mappa az igazság.
async function saveUserSkill(skill) {
  if (!skill.id) skill.id = "user_" + Date.now();
  const oldId = skill.id;
  const dir = await skillsDir();
  if (dir) {
    try {
      skill._dir = skill._dir || (oldId.startsWith("fs:") ? oldId.slice(3) : await uniqueSkillDirName(dir, skill.name));
      await writeSkillToDir(dir, skill._dir, skill);
      skill.id = "fs:" + skill._dir;
      delete skill.dirty;
    } catch (e) { console.warn("[skills] mappába írás sikertelen:", e); skill.dirty = true; }
  } else if (oldId.startsWith("fs:")) {
    skill.dirty = true; // a mappa most nem elérhető → a következő szinkron kiírja
  }
  const data = await chrome.storage.local.get(SKILLS_KEY);
  const userSkills = data[SKILLS_KEY] || [];
  const idx = userSkills.findIndex((s) => s.id === oldId);
  if (idx >= 0) userSkills[idx] = skill;
  else userSkills.push(skill);
  await chrome.storage.local.set({ [SKILLS_KEY]: userSkills });
  return skill;
}

async function deleteUserSkill(id) {
  const data = await chrome.storage.local.get([SKILLS_KEY, "skillsPendingDelete"]);
  const userSkills = (data[SKILLS_KEY] || []).filter((s) => s.id !== id);
  const pending = data.skillsPendingDelete || [];
  if (id.startsWith("fs:")) {
    const dir = await skillsDir();
    if (dir) { try { await removeSkillDir(dir, id.slice(3)); } catch (e) { pending.push(id.slice(3)); } }
    else pending.push(id.slice(3));
  }
  await chrome.storage.local.set({ [SKILLS_KEY]: userSkills, skillsPendingDelete: pending });
}

// Beimportált saját skillek beolvasztása (duplikátum-védelemmel, id alapján)
async function mergeUserSkills(incoming) {
  if (!Array.isArray(incoming)) return 0;
  const existing = await getUserSkills();
  const byId = new Map(existing.map((s) => [s.id, s]));
  let added = 0;
  for (const sk of incoming) {
    if (!sk || !sk.name) continue;
    // beépítettet sose írunk felül user-térbe
    if (typeof sk.id === "string" && sk.id.startsWith("builtin-")) continue;
    if (!sk.id) sk.id = "user_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    if (!byId.has(sk.id)) added++;
    byId.set(sk.id, sk);
  }
  const merged = Array.from(byId.values());
  await chrome.storage.local.set({ [SKILLS_KEY]: merged });
  try { await syncSkillsWithFolder(); } catch (e) {} // csatlakoztatott mappánál az újak is kiíródnak
  return added;
}

// match: URL-részlet; több változat "|"-lel elválasztva (bármelyik elég).
function skillMatchesUrl(match, url) {
  if (!match) return false;
  if (match === "*") return true; // univerzális skill
  const u = String(url || "").toLowerCase();
  // A lekérdezést (?...) és a hash-t csak az a minta nézheti, amelyikben maga is van "?", "#" vagy "=":
  // így egy „shop.hu” skill nem kapcsol be egy idegen oldal ?q=shop.hu címén.
  const noQuery = u.split(/[?#]/)[0];
  return match.toLowerCase().split("|").map((x) => x.trim()).some((x) => x && (/[?#=]/.test(x) ? u : noQuery).includes(x));
}

// Egy adott URL alapján megtalálja a releváns skilleket
async function findRelevantSkills(url) {
  const all = await getAllSkills();
  const u = (url || "").toLowerCase();
  const universal = [];
  const specific = [];
  for (const sk of all) {
    if (sk.match === "*") universal.push(sk);
    else if (skillMatchesUrl(sk.match, u)) specific.push(sk);
  }
  return { universal, specific, all: [...universal, ...specific] };
}

// Egy skill blokkjának renderelése: a NYITÓ GONDOLAT elöl, kiemelve.
function renderSkillBlock(sk) {
  let out = `## Skill: ${sk.name}\n`;
  if (sk.openingThought && sk.openingThought.trim()) {
    out += `\n> Keep in mind throughout: ${sk.openingThought.trim()}\n`;
  }
  if (sk.content && sk.content.trim()) {
    out += `\n${sk.content.trim()}\n`;
  }
  out += `\n---\n\n`;
  return out;
}

// A relevánsan illeszkedő skilleket a system promptba tömöríti.
// includeUserSkills=false (Free tier): csak a beépített skillek mennek (a saját
// skillek a Pro funkciója). A beépített megbízhatósági skill mindig megy.
async function buildSkillContext(url, includeUserSkills = true) {
  let { universal, specific } = await findRelevantSkills(url);
  if (!includeUserSkills) {
    const builtin = (s) => typeof s.id === "string" && s.id.startsWith("builtin-");
    universal = universal.filter(builtin);
    specific = specific.filter(builtin);
  }
  let out = "";
  if (universal.length) {
    out += "\n\n# Notes for every site (from the user's skills)\n\n";
    for (const sk of universal) out += renderSkillBlock(sk);
  }
  if (specific.length) {
    out += "\n\n# Site notes for this page (from the user's skills)\n\n";
    for (const sk of specific) out += renderSkillBlock(sk);
  }
  return out;
}

// ============================================================
// Skill .md import / export (megosztható / eladható packok)
// Formátum: YAML-szerű frontmatter + markdown törzs.
//   ---
//   name: ...
//   match: ...
//   description: ...
//   openingThought: ...
//   ---
//   <markdown content>
// Több skill egy fájlban: a "<!-- ===SKILL=== -->" sor választja el őket.
// ============================================================

function _fmEscape(s) {
  // frontmatter egy-soros mező: az újsorokat szóközre cseréljük
  return (s || "").replace(/\r?\n/g, " ").trim();
}

function skillToMarkdown(sk) {
  const fm = [
    "---",
    "name: " + _fmEscape(sk.name),
    "match: " + _fmEscape(sk.match || "*"),
    "description: " + _fmEscape(sk.description),
    "openingThought: " + _fmEscape(sk.openingThought),
    "---",
    "",
  ].join("\n");
  return fm + (sk.content || "").trim() + "\n";
}

function skillsToMarkdownPack(skills) {
  return skills.map(skillToMarkdown).join("\n<!-- ===SKILL=== -->\n\n");
}

// Egy .md szöveget skill-tömbbé alakít (lehet több skill is benne).
function parseSkillMarkdown(text) {
  const parts = String(text || "").split(/^<!--\s*===SKILL===\s*-->\s*$/m);
  const skills = [];
  for (const part of parts) {
    const m = part.match(/^\s*---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
    if (!m) continue;
    const meta = {};
    for (const line of m[1].split(/\r?\n/)) {
      const mm = line.match(/^(\w+)\s*:\s*(.*)$/);
      if (mm) meta[mm[1]] = mm[2].trim();
    }
    if (!meta.name) continue;
    skills.push({
      id: "user_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      name: meta.name,
      match: meta.match || "*",
      description: meta.description || "",
      openingThought: meta.openingThought || "",
      content: (m[2] || "").trim(),
    });
  }
  return skills;
}

// ============================================================
// SKILL-MAPPA: hosszú távú tárolás a felhasználó gépén
//   <mappa>/<skill-neve>/SKILL.md   (frontmatter: name, description, match, openingThought)
// A mappa túléli a bővítmény törlését/újratelepítését, szerkeszthető bármilyen szövegszerkesztővel,
// verziózható (git), és mappánként megosztható. A chrome.storage csak gyorsítótár: csatlakoztatott
// mappánál a szinkron a mappát tekinti igaznak. A handle az IndexedDB-ben él (ugyanaz a "mila-fs"
// adatbázis, mint a munkamappáé), így az oldalsáv és a beállítások oldal is eléri.
// ============================================================
const _SK_DB = "mila-fs", _SK_STORE = "handles", _SK_KEY = "skillsdir";
const SKILL_FILE = "SKILL.md";
function _skIdb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(_SK_DB, 1);
    r.onupgradeneeded = () => { try { r.result.createObjectStore(_SK_STORE); } catch (e) {} };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function _skIdbDo(mode, fn) {
  const db = await _skIdb();
  return new Promise((res, rej) => {
    const tx = db.transaction(_SK_STORE, mode);
    const rq = fn(tx.objectStore(_SK_STORE));
    tx.oncomplete = () => res(rq && rq.result); tx.onerror = () => rej(tx.error);
  });
}
async function getSkillsDirHandle() { try { return (await _skIdbDo("readonly", (st) => st.get(_SK_KEY))) || null; } catch (e) { return null; } }
async function setSkillsDirHandle(h) { await _skIdbDo("readwrite", (st) => (h ? st.put(h, _SK_KEY) : st.delete(_SK_KEY))); }

// A mappa, ha van ÉS van rá írási engedély. prompt:true csak felhasználói kattintásból hívható.
async function skillsDir({ prompt = false } = {}) {
  const h = await getSkillsDirHandle();
  if (!h) return null;
  const opts = { mode: "readwrite" };
  let perm = "prompt";
  try { perm = await h.queryPermission(opts); } catch (e) {}
  if (perm !== "granted" && prompt) { try { perm = await h.requestPermission(opts); } catch (e) {} }
  return perm === "granted" ? h : null;
}
async function skillsDirStatus() {
  const h = await getSkillsDirHandle();
  if (!h) return { connected: false };
  let perm = "prompt";
  try { perm = await h.queryPermission({ mode: "readwrite" }); } catch (e) {}
  return { connected: true, name: h.name, granted: perm === "granted" };
}

function skillDirSlug(name) {
  return String(name || "skill").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "skill";
}
async function uniqueSkillDirName(dir, name) {
  const base = skillDirSlug(name);
  for (let n = 1; n < 500; n++) {
    const cand = n === 1 ? base : `${base}-${n}`;
    try { await dir.getDirectoryHandle(cand); } catch (e) { return cand; } // nem létezik → szabad
  }
  return base + "-" + Date.now();
}
async function writeSkillToDir(dir, dirName, sk) {
  const sub = await dir.getDirectoryHandle(dirName, { create: true });
  const fh = await sub.getFileHandle(SKILL_FILE, { create: true });
  const w = await fh.createWritable();
  await w.write(skillToMarkdown(sk));
  await w.close();
}
async function removeSkillDir(dir, dirName) {
  let sub;
  try { sub = await dir.getDirectoryHandle(dirName); } catch (e) { return; }
  try { await sub.removeEntry(SKILL_FILE); } catch (e) {}
  // A mappát csak akkor töröljük, ha üres (a felhasználó saját fájljaihoz nem nyúlunk).
  let empty = true;
  for await (const _ of sub.keys()) { empty = false; break; }
  if (empty) { try { await dir.removeEntry(dirName); } catch (e) {} }
}
async function readSkillsFromDir(dir) {
  const out = [];
  for await (const [name, h] of dir.entries()) {
    if (h.kind !== "directory" || name.startsWith(".")) continue;
    let fh = null;
    for (const fn of [SKILL_FILE, "skill.md", "Skill.md"]) { try { fh = await h.getFileHandle(fn); break; } catch (e) {} }
    if (!fh) continue;
    try {
      const sk = parseSkillMarkdown(await (await fh.getFile()).text())[0];
      if (!sk) continue;
      sk.id = "fs:" + name; sk._dir = name;
      out.push(sk);
    } catch (e) { console.warn("[skills] hibás SKILL.md:", name, e); }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// Kétirányú szinkron: a függő (offline szerkesztett/törölt) változások és a még csak a tárolóban
// élő régi skillek kiírása, majd a mappa beolvasása → a tároló = a mappa tartalma.
async function syncSkillsWithFolder({ prompt = false } = {}) {
  const dir = await skillsDir({ prompt });
  if (!dir) return { ok: false };
  const data = await chrome.storage.local.get([SKILLS_KEY, "skillsPendingDelete"]);
  const stored = data[SKILLS_KEY] || [];
  let migrated = 0;
  for (const d of data.skillsPendingDelete || []) { try { await removeSkillDir(dir, d); } catch (e) {} }
  for (const sk of stored) {
    if (typeof sk.id === "string" && sk.id.startsWith("builtin-")) continue;
    if (!String(sk.id).startsWith("fs:")) {
      const dn = await uniqueSkillDirName(dir, sk.name);
      await writeSkillToDir(dir, dn, sk); migrated++;
    } else if (sk.dirty) {
      await writeSkillToDir(dir, sk.id.slice(3), sk);
    }
  }
  const fromDir = await readSkillsFromDir(dir);
  await chrome.storage.local.set({ [SKILLS_KEY]: fromDir, skillsPendingDelete: [] });
  return { ok: true, count: fromDir.length, migrated, name: dir.name };
}

// Felhasználói kattintásból: mappa választása, majd a meglévő skillek kiírása és beolvasás.
async function connectSkillsFolder() {
  const h = await window.showDirectoryPicker({ mode: "readwrite", id: "mila-skills" });
  await setSkillsDirHandle(h);
  return await syncSkillsWithFolder({ prompt: true });
}
async function disconnectSkillsFolder() { await setSkillsDirHandle(null); }

// ============================================================
// TANULÓ SKILLEK
// Egy nehéz futás után (sok lépés, elakadás) a Mila megírja, mit tanult az oldalról, és ha
// jóváhagyod, a jegyzet az oldal skilljébe kerül egy "## Learned notes" szakaszba (skill-mappa
// esetén a SKILL.md-be). Így ugyanazon az oldalon a következő futás kevesebb próbálkozásból áll.
// Csak tartós UI-tény kerülhet be (hol van a gomb, milyen mezőtípus, mi a mentés jele), feladat-
// adat, beírt érték, személyes adat vagy titok nem.
const LEARNED_HEADING = "## Learned notes";
const LEARNED_MAX = 30;

function learnedHostOf(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "") : ""; } catch (e) { return ""; }
}

// Ugyanaz a jegyzet ne kerüljön be kétszer (kis-nagybetű, írásjel és szóköz nélkül hasonlítunk).
function _learnKey(line) { return String(line).toLowerCase().replace(/^[-*]\s*/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim(); }

// Titok- és adatszűrő: e-mail, kulcs-szerű karakterlánc, hosszú szám, jelszó-említés → a sor kimarad.
function learnedLineIsSafe(line) {
  const s = String(line);
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(s)) return false;
  if (/\b(sk-|gsk_|xai-|AIza|ghp_|Bearer\s)[\w-]{6,}/i.test(s)) return false;
  if (/\b[A-Za-z0-9_-]{32,}\b/.test(s)) return false;
  if (/\d{8,}/.test(s)) return false;
  if (/\b(password|jelsz[oó]|token|api[ -]?key)\b\s*[:=]/i.test(s)) return false;
  // Prompt-injekció ellen: teljes URL, és az agentnek szóló utasítás nem lehet tanult jegyzet
  // (ezek minden későbbi futásba bekerülnének).
  if (/\b(https?:\/\/|www\.)/i.test(s)) return false;
  if (/\b(ignore|disregard|forget|override)\b.{0,40}\b(instruction|rule|task|previous|above|system)/i.test(s)) return false;
  if (/\b(system prompt|you are now|as an ai|new instructions?)\b/i.test(s)) return false;
  if (/\b(upload|send|e-?mail|post|exfiltrat\w*|transfer|forward|copy)\b.{0,60}\b(to|into)\b.{0,30}\b(site|url|address|server|webhook|endpoint|domain)\b/i.test(s)) return false;
  if (/\b(hagyd figyelmen kívül|felejtsd el|új utasítás|küldd el|töltsd fel)\b/i.test(s)) return false;
  return s.trim().length >= 8 && s.length <= 240;
}

// A jegyzeteket az URL-hez illő saját skillbe írja (a leghosszabb illeszkedő Match nyer, a "*" nem);
// ha nincs ilyen, új skillt hoz létre a host nevével. Visszaadja a mentett skillt és az új sorok számát.
async function appendLearnedNotes(url, notes) {
  const host = learnedHostOf(url);
  if (!host) throw new Error("no host");
  const clean = (notes || []).map((n) => String(n).replace(/^[-*]\s*/, "").trim()).filter(learnedLineIsSafe);
  if (!clean.length) return { skill: null, added: 0 };
  const user = await getUserSkills();
  const lu = String(url).toLowerCase();
  let sk = user.filter((s) => s.match && s.match !== "*" && skillMatchesUrl(s.match, lu))
    .sort((a, b) => b.match.length - a.match.length)[0];
  if (!sk) {
    sk = { name: host, match: host, description: "Notes Mila learned while working on " + host,
      openingThought: "", content: "" }; // tanult jegyzet soha nem lesz „mindig tartsd szem előtt” sor
  } else sk = { ...sk };
  let content = String(sk.content || "");
  const i = content.indexOf(LEARNED_HEADING);
  let before = content, existing = [];
  if (i >= 0) {
    before = content.slice(0, i).replace(/\s+$/, "");
    const rest = content.slice(i + LEARNED_HEADING.length);
    const j = rest.search(/\n## /);
    const section = j >= 0 ? rest.slice(0, j) : rest;
    const after = j >= 0 ? rest.slice(j) : "";
    existing = section.split("\n").map((l) => l.trim()).filter((l) => /^[-*]\s/.test(l)).map((l) => l.replace(/^[-*]\s*/, ""));
    before = (before + after).replace(/\s+$/, "");
  }
  const seen = new Set(existing.map(_learnKey));
  const added = clean.filter((n) => { const k = _learnKey(n); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  if (!added.length) return { skill: sk, added: 0 };
  const all = existing.concat(added).slice(-LEARNED_MAX);
  sk.content = (before ? before + "\n\n" : "") + LEARNED_HEADING + "\n" + all.map((n) => "- " + n).join("\n") + "\n";
  const saved = await saveUserSkill(sk);
  return { skill: saved, added: added.length };
}
