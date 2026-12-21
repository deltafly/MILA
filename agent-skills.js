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

async function getAllSkills() {
  const data = await chrome.storage.local.get(SKILLS_KEY);
  const userSkills = data[SKILLS_KEY] || [];
  return [...BUILT_IN_SKILLS, ...userSkills];
}

async function getUserSkills() {
  const data = await chrome.storage.local.get(SKILLS_KEY);
  return data[SKILLS_KEY] || [];
}

async function saveUserSkill(skill) {
  if (!skill.id) skill.id = "user_" + Date.now();
  const data = await chrome.storage.local.get(SKILLS_KEY);
  const userSkills = data[SKILLS_KEY] || [];
  const idx = userSkills.findIndex((s) => s.id === skill.id);
  if (idx >= 0) userSkills[idx] = skill;
  else userSkills.push(skill);
  await chrome.storage.local.set({ [SKILLS_KEY]: userSkills });
}

async function deleteUserSkill(id) {
  const data = await chrome.storage.local.get(SKILLS_KEY);
  const userSkills = (data[SKILLS_KEY] || []).filter((s) => s.id !== id);
  await chrome.storage.local.set({ [SKILLS_KEY]: userSkills });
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
  return added;
}

function skillMatchesUrl(match, url) {
  if (!match) return false;
  if (match === "*") return true; // univerzális skill
  return url.toLowerCase().includes(match.toLowerCase());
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
