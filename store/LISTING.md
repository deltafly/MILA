# Chrome Web Store submission kit (Mila 4.20.0)

Everything the Developer Dashboard asks for, in the order it asks. Upload `dist/mila-store-<version>.zip`, built with `python tools/build.py store`. Never upload the dev zip: it contains `run_js`.

## 1. Package

- File: `dist/mila-store-4.20.0.zip`
- The build strips every `@dev-only` block and fails if `eval`, `new Function`, `RUN_JS` or a leftover marker remains in Mila's own code. `lib/pdf*.js` (Mozilla pdf.js) has a feature check for `new Function`; extension CSP blocks it and pdf.js falls back, which is standard for pdf.js in extensions.

## 2. Store listing

Category: Productivity / Tools (Workflow & planning works too).
Language: English as the default, Hungarian as an extra listing.

### Title
Taken from the manifest: `Mila — AI browser assistant` (hu: `Mila — AI böngésző-asszisztens`). The suffix matters: another extension in the store is called "Mila — AI Stock Analyzer".

### Summary (132 chars max, taken from the manifest `extDesc`)
en: Free AI agent in your side panel — clicks, types, fills forms and extracts data on the page you're on. Your keys, your data.
hu: Ingyenes AI-agent az oldalsávban — kattint, gépel, űrlapot tölt, adatot nyer ki az aktív lapon. A te kulcsod, a te adatod.

### Description (en)

Mila opens in Chrome's side panel and works on the tab you already have open, with your logins. Tell it what you need in plain words: fill in this form, copy the prices from this table into a CSV, change the category of these products, summarize this page. It reads the page, clicks, types and reports back.

You choose the model. Mila works with Anthropic, OpenAI, Google Gemini, Groq, xAI, DeepSeek and OpenRouter, and with any OpenAI-compatible endpoint, including a local model in LM Studio or Ollama. Several providers have free tiers, so you can start without a card. Your API keys stay in your browser and go only to the provider you picked.

Repetitive work gets cheaper over time. When a task works once, save it as a routine: Mila replays the recorded steps without calling the model, so the tenth run costs close to nothing. A routine can also remind you daily or weekly to run it.

Mila is careful with your pages. Before a click that looks irreversible (delete, pay, place order) it stops and asks you. Logins, two-factor codes, captchas and payments are always handed back to you. You can limit which sites the agent may act on.

It also handles admin screens that trip up simpler agents: open dialogs are put in focus, rich-text editors (CKEditor, TinyMCE) and enhanced dropdowns (Chosen, Select2) are set through the page's own API, and a run that keeps clicking without progress is stopped before it burns your budget.

Mila is free and open source (MIT): https://github.com/deltafly/MILA

### Description (hu)

A Mila a Chrome oldalsávjában nyílik meg, és azon a lapon dolgozik, amelyik már nyitva van, a te bejelentkezéseddel. Mondd el, mit kell csinálni: töltsd ki ezt az űrlapot, másold ki a táblázat árait CSV-be, módosítsd ezeknek a termékeknek a kategóriáját, foglald össze ezt az oldalt. Elolvassa a lapot, kattint, gépel, és beszámol az eredményről.

A modellt te választod. A Mila működik az Anthropic, az OpenAI, a Google Gemini, a Groq, az xAI, a DeepSeek és az OpenRouter modelljeivel, és bármilyen OpenAI-kompatibilis végponttal, akár LM Studióban vagy Ollamában futó helyi modellel is. Több szolgáltatónak van ingyenes kerete, így kártya nélkül is elindulhatsz. Az API-kulcsaid a böngésződben maradnak, és csak az általad választott szolgáltatóhoz kerülnek.

Az ismétlődő munka idővel olcsóbb lesz. Ha egy feladat egyszer sikerült, mentsd el rutinként: a Mila a felvett lépéseket modellhívás nélkül játssza vissza, így a tizedik futás szinte semmibe sem kerül. A rutin naponta vagy hetente emlékeztethet is a futtatásra.

A Mila vigyáz a lapjaidra. Ha egy kattintás visszafordíthatatlannak tűnik (törlés, fizetés, megrendelés), megáll és rákérdez. A bejelentkezést, a kétlépcsős kódot, a captchát és a fizetést mindig visszaadja neked. Azt is beállíthatod, mely oldalakon dolgozhat az agent.

Azokat az admin felületeket is kezeli, amelyeken az egyszerűbb agentek elakadnak: a nyitott dialógust fókuszba teszi, a rich-text szerkesztőket (CKEditor, TinyMCE) és a kibővített legördülőket (Chosen, Select2) a lap saját API-ján keresztül állítja be, és ha egy futás haladás nélkül kattintgat, leállítja, mielőtt elégetné a keretedet.

A Mila ingyenes és nyílt forrású (MIT): https://github.com/deltafly/MILA

### Graphics
- Icon 128×128: `store/assets/icon128.png` (same as the package icon)
- Small promo tile 440×280 (required): `store/assets/promo-small-440x280.png` (source: `promo-small.html`)
- Screenshots 1280×800: `store/assets/1-onboarding-en.png` (en listing), `1-onboarding-hu.png` (hu listing). These are real captures of the extension UI next to a demo admin page.
- Recommended before submitting: add 1 or 2 screenshots of a real agent run from your own machine (Agent tab, a task on a demo shop, the step list visible). A run needs an API key, so it could not be captured in the build environment. The store accepts up to 5.

## 3. Privacy practices tab

### Single purpose
Mila is a browser assistant that carries out tasks the user describes in the side panel (reading, clicking, typing and extracting data) on the user's own open tab, using an AI model the user selects.

### Permission justifications
| Permission | Why Mila needs it |
|---|---|
| `sidePanel` | Mila's whole interface lives in the side panel. |
| `activeTab` | Lets Mila act on the tab the user is working in when they start a task. |
| `tabs` | Finds the tab a task targets, reads its URL and title, opens result tabs and follows navigation during a task. |
| `scripting` | Injects Mila's packaged content script to read the page and perform clicks and typing, and runs Mila's packaged widget functions (for rich-text editors and dropdowns) in the page. No remote or user-supplied code is executed. |
| `webNavigation` | Lists the frames of a page so Mila can work inside iframes (embedded editors, admin dialogs). |
| `debugger` | Used only during a user-started task, on the target tab, to send trusted mouse and keyboard events and to reach cross-origin iframes and shadow DOM that content scripts cannot. Chrome shows its debugging banner while this is active. Detached when the task ends. |
| `downloads` | Saves files the user asks for (CSV/JSON exports, a product image) to the Downloads folder. |
| `notifications` | Tells the user when a task finishes or needs their input, and reports the result of a scheduled routine run (or its reminder). |
| `alarms` | Starts a routine at the days and time the user scheduled (or shows its reminder). Only routines the user recorded and scheduled are run. |
| `storage` | Keeps settings, API keys, routines and chat history locally on the device. |
| Host permission `<all_urls>` | The user decides which site to work on; Mila cannot know it in advance. An optional allow/deny list in Settings limits the sites the agent may act on. |

### Remote code
Answer: No, I am not using remote code. All JavaScript ships in the package. When the AI model wants to set a widget, it sends data (operation, target field, value) that packaged functions use; the model never sends code that Mila executes.

### Data usage
Mila has no server of its own and collects nothing for the developer. The form asks about data the extension handles, so declare:
- Website content: yes. The content of the page the user is working on is sent to the AI provider the user chose, only while a user-started task runs, to perform that task.
- Everything else (personally identifiable info, health, financial, authentication info, personal communications, location, web history, user activity): not collected. API keys are stored locally and used only to authenticate to the user's chosen provider.

Then tick all three certifications: no selling or transfer to third parties outside the approved use, no use unrelated to the single purpose, no use for creditworthiness or lending.

### Privacy policy URL
https://github.com/deltafly/MILA/blob/main/PRIVACY.md

## 4. Notes for the reviewer (Distribution → test instructions)

Mila needs an AI provider key to run tasks. A free Groq or Google AI Studio key works: paste it in the side panel's welcome screen, switch to the Agent tab, open any public page and ask, for example, "list the headings on this page". The `debugger` permission is attached only while such a task runs on that tab.

## 5. Developer account checklist
- One-time registration fee and identity verification in the Developer Dashboard.
- Trader or non-trader declaration (EU DSA). Mila is free with no payments, so non-trader is the usual choice for a personal developer; if you publish under your company, declare trader and provide the company details.
- Verified contact email on the account.
