# Mila — AI browser assistant 🐶

> 🇭🇺 [Magyar](#magyar) · 🇬🇧 [English](#english)

**Mila** is a free, open-source Chrome extension (MV3) that puts an AI **agent** in your browser side panel. It works inside **your own logged-in browser**: it clicks, types, fills forms, reads pages, sets stubborn widgets (rich text editors, enhanced dropdowns) through the page's own code, handles files, and can **record a workflow once and replay it at ~0 tokens**. Bring any provider's API key (including free tiers), run a local model, **or drive Mila from your Claude/ChatGPT subscription via the MCP companion**.

**Free. Everything unlocked. No subscription, no middleman. Your keys, your models, your data.**

![version](https://img.shields.io/badge/version-4.32.0-orange) ![license](https://img.shields.io/badge/license-MIT-blue) ![manifest](https://img.shields.io/badge/manifest-v3-green)

> Mascot: a white French bulldog. Full guide: [English](USER_GUIDE.md) · [Magyar](FELHASZNALOI_KEZIKONYV.md)

---

## English

### Why Mila?

- Hosted browser-agents (Operator / Comet / Claude in Chrome) are expensive, gated, and refuse to act on whole categories of sites.
- Mila runs in **your** browser, under **your** rules (you set the safety gate), and is **model-agnostic**: free tiers, a paid key, a **local model** (LM Studio/Ollama, zero token cost), or your flat **subscription** through the companion.
- **Record → replay**: teach a repetitive task once, then replay it deterministically at ~0 tokens. This is the core idea — the agent figures it out the first time; the routine repeats for free.
- **Open source** — read it, modify it, fork it, contribute back (MIT).

### What it does

**💬 Chat mode** — multi-provider chat in the side panel; pull the current page into context (📄); export/copy/read-aloud (TTS); client-side PDF/DOCX/XLSX text extraction so any model can read documents.

**🤖 Agent mode** — a tool-use loop on your active tab:

| Tool | What it does |
|---|---|
| `get_page_state` | Numbered list of interactive elements (all frames) + optional screenshot |
| `click` / `type` | Click/type with **actionability checks** (won't click through a cookie banner blindly); `submit:true` sends a trusted Enter |
| `fill_form` | Fill several fields and click Save in **one** call (one model round trip instead of one per field) |
| `widget_set` | Set CKEditor 4/5, TinyMCE, TipTap/ProseMirror, Chosen, Select2, hidden or React-controlled fields and checkboxes through the page's own code, with no model-written code |
| `run_js` | Developer build only: run model-written JS in the page's context as a last resort |
| `scroll` / `navigate` / `go_back` | Page movement |
| `wait` | Wait-for-reply: waits until new content arrives **and settles** (not a fixed sleep) |
| `read_text` / `read_structured` | Page text (`tail:true` for the freshest chat reply) / HTML tables as rows |
| `save_data` / `download` | Export rows to CSV/JSON (Excel-friendly BOM) / download files |
| `list_folder` / `upload_file` | Work-folder files / upload into a web file-input (finds **hidden** inputs too) |
| `deep_click` / `deep_type` / `press_key` | CDP power tools — native input, cross-origin iframes |
| `request_human` / `done` | Hand off for login/2FA/captcha/payment / finish with a summary |

### Reliability layer (the differentiator)

Actionability checks before clicking · auto-wait after every action · **an `after` report on every action** (did the URL change, did a dialog open, did an error appear, did the page change) · **dialog-first element list** (an open modal's controls are listed first) · **hidden widgets named in the page state** (CKEditor/TinyMCE textareas, hidden/Chosen/Select2 dropdowns with their options and a ready `widget_set` target) · site skills that load when the agent navigates to a matching page · wait-for-reply for streaming AI answers · progress-based stuck detection and a click-streak brake (warn at 12, stop at 30) · **per-run circuit breaker** (a stuck run stops at a bounded cost) · degenerate-response guard · Cloudflare/captcha detection → handoff.

The model gets one English rule set; summaries and hand-over reasons come back in your UI language.

### Cost per task

Every model call resends the tool descriptions and the system prompt, so Mila keeps that fixed part small: the file and data tools are only sent when the task is about files (or the model asks with `more_tools`), and the prompt no longer repeats the tool list (−27% fixed tokens per call). `fill_form` turns "type, type, click Save" into one call. On Claude, **prompt caching** is on (`cache_control` on the system prompt plus automatic caching of the conversation), so later calls in a run read the earlier context at about a tenth of the price; the token report shows how much came from cache.

### Cheap-first

On every provider, Mila starts a task on the provider's cheapest model that has a known price, is at least 3× cheaper than the one you selected and can see the page if yours can. If it gets stuck, or the run passes 14 model calls, your selected model takes over for the rest of the run. The token report shows which models ran. Turn it off under Settings → Agent.

### Task templates

📋 in the side panel lists ready tasks for the site you are on (Shoprenter, UNAS, WooCommerce, MCOS: change a price, set stock, improve a description, export recent orders), your own saved prompts, and tasks for any page (tables to CSV, fill a form, list items under a price). `{{name}}` parts are asked for in a small form; the task lands in the input in Agent mode and you start it. Your saved prompts can use `{{name}}` too.

### Checked saves

Routines (manual, bulk, scheduled, MCP) check the save without a model: before the last save click Mila snapshots the page text, then looks for a new success or error message and reads the typed fields back. A page error (for example "the price is required") stops the row as failed; the bulk report and CSV say which rows were **checked**.

### Built-in webshop skills

Skills for the Shoprenter, UNAS, WordPress/WooCommerce and MCOS admins ship with Mila (`skills/<name>/SKILL.md`). They are written from hands-on work on these admins: navigation URLs, which fields are CKEditor/Chosen/TipTap, save buttons and success messages, and the traps that cost data before. Your own notes go into your own skills.

### Learning skills

After a hard run (5+ model calls or a stuck run) one short extra model call turns the run log into durable notes about the site (where a control is, which `widget_set` worked, what confirms a save). Ticked notes go into the site's skill under `## Learned notes` only after you approve; e-mails, key-like strings and long numbers are filtered out.

### Skills as files

Skills can live in a folder you pick: one sub-folder per skill with a `SKILL.md` (frontmatter `name`, `match`, `description`, `openingThought`, then Markdown). The folder is the source of truth, survives reinstalling Mila, can be synced or kept in git, and edits made in a text editor apply to the next agent run.

### Routine library (record → replay)

Record a run (AI-driven **or** MCP-driven) → steps are captured with **stable locators** (id/name/data-testid/role+name/aria/text/css-path), including `widget_set` and `run_js` steps → **💾 save as routine** → replay later **without AI** until the page changes. Variables (typed fields become parameters), a reusable profile, **self-healing** (an AI mini-fallback fixes a broken locator, saved on approval), preview, **bulk run from CSV** (one replay per row, columns mapped to the routine's variables, an optional `url` column per row, a downloadable result CSV with per-row status), export/import (`.mila-routine.json`), a **run history** (every manual, bulk and scheduled run with result, AI calls and cost, CSV export, a warning after repeated failures), and **scheduled runs**: pick days and a time, and the routine replays on its own in a background tab (no model unless you allow the AI fix), with a notification at the end and a one-time catch-up if Chrome was closed.

### Providers & the truth about "free"

Anthropic (Claude), Google Gemini, Groq, OpenRouter, OpenAI, xAI Grok, DeepSeek, and **any OpenAI-compatible endpoint** (LM Studio / Ollama / gateway / proxy) with optional custom headers.

> ⚠️ **"Free" is not guaranteed and Mila can't tell from your key.** Some providers *start* with a free tier (rate-limited), but e.g. **Google AI Studio: the moment you enable billing on your account, the free tier is gone** — you pay per token. Whether it's actually free depends on **your** account/plan, not the model name — always check your provider's usage/billing page. The guaranteed cost-free, private route is a **local model** (LM Studio/Ollama) via the custom endpoint — runs on your machine, never any token cost.

### Drive Mila from your subscription (MCP companion)

The optional **MCP companion** lets **Claude Desktop** (or any MCP client) drive Mila using your **flat subscription** — no token cost. Zero dependencies (just Node), no hosted server, no URL to manage: `Claude Desktop --MCP/stdio--> server.js --local SSE--> Mila extension --> the page`. At the end the model can call `save_routine` → the session becomes a ~0-token replay. The client also gets Mila's saved knowledge: `get_site_notes` (built-in and your own skills for the site), `save_site_note`, `list_routines` and `run_routine` (a model-free replay with the save check). **Claude Code:** `claude mcp add mila -- node /path/to/companion/server.js`. Web pages cannot connect to the local bridge (requests with a web page's `Origin` or `Sec-Fetch-Site` are refused). Source in [`companion/`](companion/); also a separate **`mila-mcp-companion.zip`** on the [Releases](../../releases) page.

### Install

**Extension**
1. Download/clone this repo (or grab the release zip).
2. `chrome://extensions/` → enable **Developer mode** → **Load unpacked** → select the folder.
3. Click the Mila icon → side panel opens → ⚙ → add at least one API key (or a local endpoint).

**Two builds.** The repo (and the `mila-dev` release zip) is the developer build: it includes `run_js`, which lets the model run its own JavaScript on the page as a last resort. The `mila-store` zip is the Chrome Web Store build: `run_js` is removed (store policy forbids model-written code) and stubborn widgets are handled by the packaged `widget_set` tool. Build both with `python tools/build.py`; the store submission kit is in `store/LISTING.md`.

**Companion (optional, for subscription-driven control)** — see [`companion/README.md`](companion/README.md): Node 18+, add the server to Claude Code (`claude mcp add`) or Claude Desktop, then click 🔌 in Mila or turn on auto-connect.

### Security & privacy

Page text, tool results and site notes are treated as **data, never instructions**: moving data to another site (a long URL to a different host, an upload from your work folder) asks you first, the write gate also covers Enter, form submits and coordinate clicks, HTML written into your shop's editors is sanitized, restoring a backup that changes security settings shows the changes first, the answer's HTML is sanitized (no remote images, iframes or forms) under a strict CSP, learned notes drop URLs and agent-directed instructions, and the MCP bridge is **paired** with a local token. **🩺 Is everything OK?** checks keys, model, companion and folders; **🐞 Bug report** saves a redacted diagnostic file.

Runs in your logged-in browser; **keys stored locally** (`chrome.storage`), no telemetry. **Write-gate**: irreversible-looking clicks (delete/pay/order) need your approval first. Never auto-enters passwords/card data; login/2FA/captcha/payment → handed to you. Domain allow/deny rules. Local model route = full data sovereignty. The CDP power tools trigger Chrome's "this extension is debugging this browser" bar (a security feature, can't be hidden); it clears when the run ends.

### Architecture

```
manifest.json   – MV3, <all_urls>, all_frames
background.js   – CDP layer (chrome.debugger): native click/type/key/screenshot, widget_set and RUN_JS (MAIN world)
content.js      – DOM annotation, dialog-first ordering, page summary for `after`, actionability, auto-wait, locators, file injection
sidepanel.*     – chat + agent loop, the single English agent prompt, provider adapters, work folder, cost metering, UI
routines.js     – routine library (record/replay/self-heal/profile/export)
mcp-bridge.js   – runs MCP-client tool calls through the existing engine + save_routine
agent-skills.js – your site skills (.md), matched on the start page and on navigation
i18n.js, _locales/ – English and Hungarian UI
lib/            – pdf.js, fflate (client-side document parsing)
tools/build.py  – builds the mila-dev and mila-store zips (the store build drops run_js and refuses eval)
tests/e2e/      – end-to-end tests: headless Chromium + a mock model endpoint + fixture pages
store/          – Chrome Web Store listing, permission justifications, screenshots
mila-mcp-companion.zip – standalone zero-dep Node MCP server + local bridge (release download)
```

### Tests

`npm test` (Node 22+) loads the extension into headless Chromium, points it at a scripted mock model, and runs agent scenarios: a form, a dialog with 200 background buttons, `widget_set` on an editor and a select, and a skill that loads after navigation. `npm run test:hu` runs them with the Hungarian UI. GitHub Actions runs them on every push, on both the developer build and the unzipped store build. Set `CHROME_PATH` if Chromium is not found automatically; branded Chrome 137+ ignores `--load-extension`, so use Chromium or Chrome for Testing.

**Live mode.** `LIVE=groq/qwen/qwen3.8-27b MILA_LIVE_KEY=<your key> node tests/e2e/run.mjs` runs the same demo admin pages against a real model and checks only the outcome on the page (`tests/e2e/live-scenarios.mjs`). The key goes only into the throwaway browser profile. On Groq's free tier all four live scenarios pass; most of the time is spent waiting out the 8000 tokens-per-minute limit.

### License & author

MIT — see [LICENSE](LICENSE). Built by **Molnár Barna** — [LinkedIn](https://www.linkedin.com/in/barna-moln%C3%A1r-01b7b41b0/). Ideas, collaboration: reach out.

---

## Magyar

A **Mila** egy ingyenes, nyílt forrású Chrome-bővítmény (MV3), ami egy AI-**agentet** rak a böngésződ oldalsávjába. A **saját, bejelentkezett böngésződben** dolgozik: kattint, gépel, űrlapot tölt, lapot olvas, a makacs mezőket (szövegszerkesztők, kibővített legördülők) a lap saját motorján keresztül állítja be, fájlt kezel, és egy munkafolyamatot **egyszer felvesz, majd ~0 tokenből visszajátszik**. Hozz bármely provider API-kulcsot (ingyenes tiereket is), futtass helyi modellt, **vagy vezéreld Milát a Claude/ChatGPT-előfizetésedből az MCP-companionnel**.

**Ingyenes. Minden funkció felszabadítva. Nincs előfizetés, nincs közvetítő. A te kulcsod, a te modelled, a te adatod.**

### Miért?

- A hosztolt böngésző-agentek (Operator / Comet / Claude in Chrome) drágák, korlátozottak, és egész oldal-kategóriákon megtagadják a munkát.
- A Mila a **te** böngésződben fut, a **te** szabályaiddal (te állítod a biztonsági kaput), és **modell-független**: ingyenes tier, fizetős kulcs, **helyi modell** (LM Studio/Ollama, nulla token-költség), vagy a flat **előfizetésed** a companionön át.
- **Felvétel → visszajátszás:** egy ismétlődő feladatot egyszer megtanulsz, aztán determinisztikusan visszajátszol ~0 tokenből. Ez a lényeg — az agent elsőre kitalálja, a rutin ingyen ismétel.
- **Nyílt forrású** (MIT) — olvasd, módosítsd, forkold, járulj hozzá.

### Mit tud

**💬 Chat mód** — multi-provider chat az oldalsávban; az aktuális lap kontextusba húzása (📄); export/másolás/felolvasás (TTS); kliensoldali PDF/DOCX/XLSX szövegkinyerés, hogy bármely modell olvassa.

**🤖 Agent mód** — tool-use loop az aktív lapon: `get_page_state`, `click`/`type` (actionability-ellenőrzéssel), **`widget_set`** (CKEditor, TinyMCE, TipTap/ProseMirror, Chosen, Select2, rejtett mezők a lap saját motorján át), `run_js` (csak a fejlesztői buildben), `scroll`/`navigate`, `wait` (wait-for-reply), `read_text`/`read_structured`, `save_data`/`download`, `list_folder`/`upload_file` (rejtett inputra is), `deep_click`/`deep_type`/`press_key` (CDP), `request_human`/`done`.

### Költség feladatonként

Minden modellhívás újraküldi az eszközleírásokat és a rendszerpromptot, ezért a Mila ezt a fix részt kicsin tartja: a fájl- és adateszközök csak fájlos feladatnál mennek (vagy ha a modell a `more_tools`-szal kéri), és a prompt nem ismétli az eszközlistát (hívásonként −27% fix token). A `fill_form` a „beír, beír, Mentés” sort egy hívássá teszi. Claude-nál **prompt cache** működik, így a futás későbbi hívásai a korábbi kontextust nagyjából tized áron olvassák; a token-mérleg mutatja, mennyi jött a cache-ből.

### Olcsó-először

Minden szolgáltatónál a Mila a feladatot a szolgáltató legolcsóbb, ismert árú modelljével kezdi, ha az legalább 3× olcsóbb a kiválasztottnál, és látja az oldalt, ha a kiválasztott is. Ha elakad, vagy a futás 14 modellhívás fölé megy, a kiválasztott modell veszi át. A token-mérleg mutatja, melyik modell futott. Kikapcsolható: Beállítások → Agent.

### Feladat-sablonok

Az oldalsáv 📋 gombja az aktuális oldalhoz illő kész feladatokat mutatja (Shoprenter, UNAS, WooCommerce, MCOS: ár átírása, készlet, termékleírás javítása, friss rendelések exportja), a saját mentett promptjaidat és a bármely oldalon használható feladatokat (táblázat CSV-be, űrlap kitöltése, adott ár alatti tételek). A `{{név}}` részeket egy kis űrlap kéri be; a kész feladat Agent módban az inputba kerül, és te indítod. A saját promptokban is lehet `{{név}}`.

### Ellenőrzött mentés

A rutinok (kézi, tömeges, ütemezett, MCP) modell nélkül ellenőrzik a mentést: az utolsó mentés-kattintás előtt a Mila pillanatképet vesz a lap szövegéről, utána új siker- vagy hibaüzenetet keres, és visszaolvassa a beírt mezőket. Ha az oldal hibát jelez (pl. „az ár kötelező”), a sor elakadtként jelenik meg; a tömeges riport és a CSV jelzi, mely sorok **ellenőrzöttek**.

### Beépített webshop-skillek

A Shoprenter, UNAS, WordPress/WooCommerce és MCOS adminhoz skillek jönnek a Milával (`skills/<név>/SKILL.md`), valódi munkából írva: navigációs címek, melyik mező CKEditor/Chosen/TipTap, mentés-gomb és sikerüzenet, és a csapdák, amelyek korábban adatot vittek el. A saját jegyzeteid a saját skilljeidbe kerülnek.

### Tanuló skillek

Nehéz futás után (5+ modellhívás vagy elakadás) egy rövid extra hívás a futás naplójából tartós jegyzetet ír az oldalról. A bepipált jegyzetek csak jóváhagyás után kerülnek az oldal skilljébe (`## Learned notes`); e-mail, kulcs-szerű karaktersor és hosszú szám kiszűrve.

### Skillek fájlként

A skillek egy általad választott mappában élhetnek: skillenként egy almappa `SKILL.md`-vel. A mappa az igazság, túléli a Mila újratelepítését, szinkronizálható vagy gitben tartható, és a szövegszerkesztőben végzett módosítás a következő agent-futásnál él.

### Megbízhatósági réteg (a differenciátor)

Actionability kattintás előtt · auto-wait minden akció után · **minden akció után rövid visszajelzés** (változott-e a cím, nyílt-e ablak, jött-e hiba, változott-e a lap) · **a nyitott felugró ablak elemei elöl** · **a rejtett widgetek az oldalállapotban** (CKEditor/TinyMCE, rejtett/Chosen/Select2 legördülő az opcióival és kész `widget_set`-célponttal) · az oldalhoz illő skill navigáláskor is betöltődik · wait-for-reply a streamelő AI-válaszhoz · haladás-alapú beragadás-védelem és kattintás-fék (12-nél figyelmeztet, 30-nál leáll) · **per-futás vészfék** (a beragadt futás behatárolt költséggel leáll) · degenerált-válasz-őr · Cloudflare/captcha-felismerés → átadás.

### Rutinkönyvtár (felvétel → visszajátszás)

Egy futás (AI- **vagy** MCP-vezérelt) felvétele → a lépések **stabil locatorral** rögzülnek (a `widget_set` és `run_js` lépések is) → **💾 mentés rutinként** → később **AI nélkül** visszajátszás, amíg az oldal nem változik. Változók, profil-tár, **önjavítás** (jóváhagyással), előnézet, **futás-előzmények** (eredmény, AI-hívás, költség, CSV, figyelmeztetés ismételt elakadásnál), **tömeges futtatás CSV-ből** (soronként egy visszajátszás, oszlop → változó, opcionális `url` oszlop, letölthető eredmény-CSV soronkénti állapottal), export/import, és **ütemezett futás**: napok és időpont, a rutin magától lefut egy háttérlapon (modell csak engedéllyel), a végén értesítés, kimaradt futásnál egyszeri pótlás.

Részletes útmutató: [FELHASZNALOI_KEZIKONYV.md](FELHASZNALOI_KEZIKONYV.md). Tesztek: `npm test` (lásd az angol részt).

### Providerek és az „ingyenes" valósága

Anthropic, Google Gemini, Groq, OpenRouter, OpenAI, xAI Grok, DeepSeek, és **bármilyen OpenAI-kompatibilis endpoint** (LM Studio / Ollama / gateway / proxy), opcionális egyéni fejlécekkel.

> ⚠️ **Az „ingyenes" NEM garantált, és Mila nem tudja a kulcsodból megállapítani.** Egyes providerek ingyenes tierrel *indulnak* (rate-limittel), de pl. a **Google AI Studio: amint bekapcsolod a billinget a fiókodon, megszűnik az ingyenes tier** — onnantól tokenenként fizetsz. Hogy nálad tényleg ingyen van-e, a TE fiókod/csomagod dönti el, nem a modell neve — mindig nézd meg a provider saját használat/számlázás felületét. A garantáltan költségmentes és privát út a **helyi modell** (LM Studio/Ollama) a custom endpointon — a gépeden fut, soha nincs token-költség.

### Vezéreld Milát az előfizetésedből (MCP-companion)

Az opcionális **MCP-companion**nel a **Claude Desktop** (vagy bármely MCP-kliens) a **flat előfizetéseddel** vezérli Milát — token-költség nélkül. Zéró függőség (csak Node), nincs hosztolt szerver, nincs URL, amit kezelni kell: `Claude Desktop --MCP/stdio--> server.js --lokális SSE--> Mila extension --> a lap`. A végén a modell meghívhatja a `save_routine`-t → a munkamenet ~0-token replay lesz. A kliens a Mila mentett tudását is megkapja: `get_site_notes` (az oldal beépített és saját skilljei), `save_site_note`, `list_routines` és `run_routine` (modell nélküli visszajátszás mentés-ellenőrzéssel). **Claude Code:** `claude mcp add mila -- node /útvonal/companion/server.js`. Weboldal nem tud a helyi hídra csatlakozni. Forrás: [`companion/`](companion/); külön **`mila-mcp-companion.zip`** is a [Releases](../../releases) oldalon.

### Telepítés

**Bővítmény:** repo letöltése → `chrome://extensions/` → **Fejlesztői mód** → **Kicsomagolt elem betöltése** → a mappa kijelölése → Mila ikon → ⚙ → legalább egy API-kulcs (vagy helyi endpoint).

**Két build.** A repó (és a `mila-dev` release-zip) a fejlesztői build: benne van a `run_js`, amellyel a modell végső esetben saját JavaScriptet futtathat a lapon. A `mila-store` zip a Chrome Web Store-build: abból a `run_js` ki van véve (az áruház szabálya tiltja a modell által írt kódot), a makacs widgeteket a csomagolt `widget_set` eszköz kezeli. Mindkettő: `python tools/build.py`; az áruházi beküldési csomag: `store/LISTING.md`.

**Companion (opcionális, előfizetés-vezérléshez):** lásd [`companion/README.md`](companion/README.md): Node 18+, a szerver a Claude Code-ba (`claude mcp add`) vagy a Claude Desktopba, utána 🔌 a Milában, vagy automatikus csatlakozás.

### Biztonság & adatvédelem

A lap szövege, az eszközeredmények és a skill-jegyzetek **adatnak számítanak, nem utasításnak**: ha adat menne át egy másik webhelyre (hosszú cím másik hosztra, feltöltés a munkamappából), előbb rákérdez; az írás-kapu az Enterre, a beküldésre és a koordinátás kattintásra is figyel; a webshop szövegszerkesztőibe írt HTML tisztítva van; a biztonsági beállításokat változtató mentés visszatöltése előbb megmutatja a változásokat; a válasz HTML-je tisztítva van (nincs távoli kép, iframe, űrlap) szigorú CSP mellett; a tanult jegyzetekből kiesik az URL és az agentnek szóló utasítás; az MCP-híd helyi titokkal **párosított**. A **🩺 Minden rendben?** ellenőrzi a kulcsokat, a modellt, a companiont és a mappákat; a **🐞 Hibajelentés** kitakart diagnosztikai fájlt ment.

A bejelentkezett böngésződben fut; **kulcsok lokálisan** (`chrome.storage`), nincs telemetria. **Write-gate**: visszafordíthatatlan-gyanús kattintás (törlés/fizetés/megrendelés) előbb jóváhagyást kér. Sosem ad meg jelszót/kártyaadatot; login/2FA/captcha/fizetés → neked adja át. Domain allow/deny szabályok. Helyi modell-út = teljes adat-szuverenitás. A CDP power-eszközök futásakor a Chrome „ezt a böngészőt egy bővítmény hibakeresi" sávja látszik (biztonsági feature, nem rejthető el); a futás végén eltűnik.

### Licenc & szerző

MIT — lásd [LICENSE](LICENSE). Készítette: **Molnár Barna** — [LinkedIn](https://www.linkedin.com/in/barna-moln%C3%A1r-01b7b41b0/).
