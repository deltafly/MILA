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
const BUILT_IN_SKILLS = [
  {
    id: "builtin-reliability",
    name: "Megbízhatósági alapelvek (univerzális)",
    match: "*",
    description: "Minden oldalon aktív. Megakadályozza a beragadást és az elavult oldalállapotból való következtetést.",
    openingThought:
      "MIELŐTT BÁRMIT TESZEL: a tényleges, AKTUÁLIS oldalállapotból dolgozz, sose a memóriádból. " +
      "Minden navigate, go_back, vagy olyan kattintás után, ami oldalt/nézetet vált, az ELSŐ dolgod egy új get_page_state. " +
      "Ha egy lépés nem azt eredményezte, amit vártál, az NEM ok a leállásra — nézd meg újra az állapotot és lépj tovább.",
    content: `# Általános megbízhatósági alapelvek (univerzális skill)

Ez a skill minden oldalon betöltődik. Nem oldal-specifikus tudás, hanem viselkedési keret.
CSAK irányelv — sosem ronthat el semmit. Ha a feladat oldal-specifikus, az adott oldal skillje felülírhatja a részleteket.

## 1. Állapot-fegyelem (a leggyakoribb hibaforrás)
- A get_page_state válasza egy PILLANATKÉP. Amint kattintasz, írsz, görgetsz vagy navigálsz, ELAVUL.
- Navigáció (navigate / go_back / link-kattintás / "Tovább" / "Mentés" / fül-váltás) UTÁN: az indexek és a szöveg már NEM érvényesek. Hívj új get_page_state-et, és csak az új listából dolgozz.
- Soha ne hivatkozz a "korábbi oldalon látott" elemre. Ami most a képernyőn van, az számít.

## 2. Ne ragadj be
- Ha egy gombnyomás nem a várt eredményt hozta (modal jött fel, semmi sem történt, hibaüzenet): ez NORMÁLIS. Készíts get_page_state-et, és reagálj arra, amit ténylegesen látsz — ne állj le, és ne ismételd ugyanazt a kattintást harmadszor is.
- Ha ugyanaz a click kétszer is "Nincs elem #X" hibát ad: próbáld a deep_click-et a koordináta (box.x + box.w/2, box.y + box.h/2) alapján.
- Ha egy modal/popup/cookie-sáv eltakarja a célt: előbb azzal foglalkozz (zárd be / fogadd el), aztán térj vissza.
- Ha 3-4 lépés után sem haladsz a cél felé, NE pörögj tovább vakon: foglald össze done()-ban, mit látsz, és kérdezd meg a felhasználót.

## 3. Olvasás / összefoglalás jellegű feladat
- Ha a feladat lényege olvasás, kutatás, összegzés vagy adatkinyerés: ne kattintgass feleslegesen. Egy get_page_state a tájékozódáshoz, majd read_text a teljes tartalomért, majd done() a strukturált válasszal.

## 4. Cselekvés ritmusa
- Egyszerre 1-2 akció, majd ellenőrzés get_page_state-tel. Ne fűzz össze sok vak lépést.
- A done()-t csak akkor hívd, ha a cél tényleg teljesült VAGY ha emberi beavatkozás kell (login, 2FA, captcha, fizetés, bizalmas adat).`,
  },
];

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
  let out = `### Skill: ${sk.name}\n`;
  if (sk.openingThought && sk.openingThought.trim()) {
    out += `\n> 🎯 NYITÓ GONDOLAT (ezt tartsd észben végig): ${sk.openingThought.trim()}\n`;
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
    out += "\n\n## ÁLTALÁNOS VISELKEDÉSI ALAPELVEK (minden oldalra)\n\n";
    for (const sk of universal) out += renderSkillBlock(sk);
  }
  if (specific.length) {
    out += "\n\n## RELEVÁNS SKILLEK EHHEZ AZ OLDALHOZ\n\n";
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
