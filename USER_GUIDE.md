# MultiChat Agent — User Guide

**Version:** 4.6.6 · **License:** MIT (open source) · **Platform:** Chrome / Chromium (Manifest V3)

---




## Mila, name and quiet mode

The assistant's name is Mila, and it introduces itself that way in both chat and agent mode. On first run it asks what to call you, stores the name and uses it when addressing you (skippable). The "Quiet" toggle next to the mode bar lets the agent work in the background without the step log: only a refreshing "Mila is working quietly" line and the final result are shown (errors and human handoff still appear). You get a short beep when a Cloudflare challenge is detected. Before a CDP click there is occasionally a slight, human-like mouse movement — this only softens the "motionless cursor" signal and is not an anti-bot bypass.

## Cloudflare and human verification

If a page shows a Cloudflare check, the agent handles it automatically. For the auto-clearing type (Just a moment… / Checking your browser) it waits until it passes. For the interactive "I am not a robot" checkbox it does NOT try to solve it: it pauses, plays a sound and shows a system notification, and a "Done — continue" button appears in the chat. Solve it yourself on the page with one click, then press the button and the agent resumes. It asks for the same handoff at logins, 2FA, or payment. You also get a sound and notification when a task finishes while you are working in another tab or window.

## Simple and Advanced view

The extension starts in **Simple view** by default: the model picker shows only free-tier, agent-ready models — **Gemini 3.5 Flash-Lite**, **Gemini 3.1 Flash-Lite**, **Groq Qwen 3.8 27B** (vision + tool) and the **OpenRouter Free router**. All other providers/models are hidden to avoid clutter. Use the button at the right of the model bar to switch to **Advanced** view, where every provider and model is available.

**First run (onboarding):** if you have no API key yet, a guided panel helps you: pick Gemini or Groq, open the keys page via the link, create a free key, paste it, and you're set.

## What is it?

MultiChat Agent is a free, open-source Chrome extension that puts an **AI assistant and a browser agent** into your browser's side panel. It does two things:

1. **Chat** — talk to any major AI provider's model, directly in the browser, with file upload.
2. **Agent** — the AI **takes control of a browser tab**: it clicks, types, scrolls, navigates, takes screenshots, reads text, and works inside the admin panels of websites for you.

The key difference from paid alternatives (Operator, Comet, Claude in Chrome — ~$200/month): here you use **your own API key**, so it runs with free or very cheap providers, and **your data never passes through a third-party server** — you communicate directly with your chosen provider's API.

---

## What is it good for? (typical use cases)

- **Automating web admin panels** — manage webshop admins, advertising and analytics interfaces with natural-language instructions.
- **Repetitive browser tasks** — form filling, copying data, multi-step navigation.
- **Page summary and research** — read and summarize a long article or documentation page.
- **Using multiple AIs in parallel** — same question to several models to compare answers; or a free model for routine work and an expensive one for hard tasks.
- **Developer / power-user work** — works even where plain automation fails (cross-origin iframes, Shadow DOM, anti-bot pages).

---

## Which AI providers does it work with?

Eight providers + a custom endpoint. You supply the key; several can be configured at once, and you can switch between them on the fly.

| Provider | Free tier | Chat | Agent | Image (vision) | PDF |
|---|---|---|---|---|---|
| **Groq** | ✅ Generous (Llama 3.3 70B) | ✅ | ✅ | ❌ | ❌ |
| **Google Gemini** | ✅ Free quota (15 req/min) | ✅ | ✅ | ✅ | ✅ |
| **OpenRouter** | ✅ `:free` models | ✅ | varies | varies | varies |
| **Anthropic (Claude)** | ❌ Paid | ✅ | ✅ | ✅ | ✅ |
| **OpenAI** | ❌ Paid | ✅ | ✅ | ✅ | ❌ |
| **xAI Grok** | ❌ Paid | ✅ | ✅ | ✅ | ❌ |
| **DeepSeek** | ❌ Paid (but cheap) | ✅ | ✅ | ❌ | ❌ |
| **Custom endpoint** (LM Studio / Ollama) | ✅ Local = free | ✅ | model-dependent | model-dependent | ❌ |

> **Tip to get started:** **Gemini Flash-Lite**, **Groq** and the **OpenRouter Free router** all start on a free tier and support agent mode. For more reliability at pennies: **Claude Haiku 5.5** ($0.10/$0.50 per M tokens) or **GLM 5.3 Flash** on OpenRouter.

---

## Installation

The extension is installed in developer mode (unpacked):

1. Download / unzip the project folder.
2. Open `chrome://extensions/`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the project folder.
5. Click the extension icon — the side panel opens.
6. Click the ⚙ (settings) icon and enter at least one API key.

---

## Updating (IMPORTANT — how not to lose your settings)

The extension's data (API keys, models, your own skills, conversations) lives in your browser's local storage (`chrome.storage.local`). Whether it survives an update **depends on how you update:**

- ✅ **Recommended — overwrite + reload:** unzip the new files into the **existing folder** (overwrite the old ones), then on `chrome://extensions/` click the **↻ (reload) icon** on the extension's card. Local storage is **preserved** — nothing is lost, no action needed.
- ⚠️ **Causes data loss — remove + reinstall, or load from a new folder:** storage is wiped and data is lost. In this case **make a Backup first** (see below), install, then **restore**.

> When in doubt, always Backup before updating — it's one click and saves you from surprises.

---

## Backup — settings + skills

At the bottom of the ⚙ settings page there is a **💾 Backup** section. This is the portable safety net for updates/reinstalls:

- **Export to file** — downloads a JSON file containing your API keys, model lists, system prompt and your own skills. (Checkbox: include conversations too.)
- **Restore from file** — loads a backup into a new/updated version. Settings are restored; your own skills are **merged** (by id, existing ones are not deleted).

> ⚠️ **Privacy:** the backup file contains your **API keys in plain (unencrypted) text.** Keep it private — don't upload it to shared locations, don't email it.

---

## Configuration (API keys)

The ⚙ icon takes you to the options page. Enter a key per provider (stored as a password field, in your browser's local storage — it goes nowhere):

- Anthropic: `sk-ant-...`
- OpenAI: `sk-...`
- Google Gemini: `AIza...`
- Groq: `gsk_...`
- xAI: `xai-...`
- DeepSeek: `sk-...`
- OpenRouter: `sk-or-...`
- Custom endpoint: optional key + your URL

For each provider you can set which models appear in the dropdown (the **Fetch** button queries the API for available models; from 4.6.1 it automatically filters out models that can't be used as an agent — image generation, TTS/audio, embedding, computer-use, deep-research, antigravity — and removes duplicates). The max number of agent iterations is also adjustable (default: 50).

---

## Chat mode — usage

1. Choose the provider and model at the top.
2. (Optional) attach a file with the 📎 icon or drag & drop, or paste an image from the clipboard.
   - Supported: image (vision), PDF (Anthropic/Gemini native), TXT/MD/CSV/JSON.
3. Type your message → Enter.
4. The response streams in with Markdown formatting.

Conversations are saved automatically; the **3 most recent** are kept (History/≡ button). Start a new chat with the ＋ button — the oldest saved one may then drop off.

---

## Agent mode — usage

1. Open the tab you want the agent to work on (e.g. an admin panel).
2. Click the extension icon → side panel → 🤖 **Agent** toggle.
3. The target tab's title appears at the top with a green dot (showing which tab it controls).
4. Type the task, e.g.: *"Fill in the product's SEO field and save it."*
5. The agent works step by step — you see every step (thinking → tool use → result).

### Parallel work — the agent runs in the background (new in 4.4.0)

After you start it, the agent works on its **own, pinned tab** and **does not follow you** when you switch to another tab/window. So while it's working, you can keep using the browser for other things — the agent continues on its tab in the background.

> **The yellow bar:** because the agent can take screenshots of a backgrounded tab (via the Chrome DevTools Protocol), Chrome shows a yellow bar on the agent's tab: *"this browser is being debugged"*. From 4.4.0 this is shown **for the whole agent run** (previously only for the power tools). It's Chrome's security indicator, **cannot be hidden**, and disappears automatically when the run ends. This is normal, not an error — it's the price of background operation.

### What the agent "sees" and can do

The agent gets a **numbered element map** of the page (clickable/typeable elements are numbered), plus a screenshot. Its tools:

| Tool | What it does |
|---|---|
| `get_page_state` | Page state: URL, title, scroll, numbered element list + screenshot. Always starts here before deciding. |
| `click` | Click a numbered element (works in same-origin iframes too). |
| `type` | Type text into a field. |
| `scroll` | Scroll. |
| `navigate` / `go_back` | Open a new URL / go back. |
| `read_text` | Read the page's full text content (for summarizing). |
| `download` | Download a file to the Downloads folder (by URL or by an element's index — e.g. a product image, an export CSV). |
| `upload_file` | Upload a file the user attached in the side panel into a web file field (without the OS dialog). Only an attached file can be uploaded. |
| `wait` | Wait (e.g. for loading). |
| `done` | Finish the task with a summary. |

### Power-user tools (CDP)

For hard pages — **cross-origin iframes, Shadow DOM, anti-bot interfaces** — three extra tools that send native mouse and keyboard events through the Chrome DevTools Protocol:

- `deep_click(x, y)` — native click at pixel coordinates
- `deep_type(text)` — native typing into the focused element
- `press_key(key)` — Enter, Tab, Escape, arrows, etc.

The agent uses these on its own only when plain `click`/`type` failed, or when the element is in a cross-origin iframe.

---

## File download and upload (4.6.0)

**Download.** You can ask the agent to download a file (e.g. *"download this product image"* or *"save the export CSV"*). It goes to your **Downloads** folder via the browser's own downloader.

**Upload (e.g. a product image to a webshop).** This works, but there's one important step for security:

1. **Attach the file to the side panel** with the 📎 icon (or drag & drop).
2. Ask the agent, e.g.: *"upload the attached image to the product"*.
3. The agent finds the file-upload field and sets the attached file on it **without opening the OS file dialog**, then (if needed) clicks the Save/Upload button.

> **Security:** the agent can **only upload the file you manually attached** — it has no access to arbitrary files on your disk. For the upload, a temporary copy of the attached file is placed in the Downloads folder (the native upload requires a real file path).

> **Limit (beta):** upload supports file fields in the main page; if the field is inside a cross-origin iframe, it doesn't work yet (it returns a clear error). Upload is timing-sensitive, so test it live on your own webshop.

---

## Stuck-protection (4.5.0)

The agent has several built-in safeguards so it doesn't get stuck or work from stale data:

- **Fresh state after navigation.** When the page changes (new URL, going back, a click-triggered navigation), the agent won't click/type on the old, stale element indices — it must take a fresh `get_page_state` first. (This fixes the previous "searches in the old page's data" bug.)
- **Automatic native fallback.** If a plain click or type fails (e.g. a custom widget, an overlay), the agent automatically retries with a native (CDP) click/type at the element's coordinates — so it doesn't get stuck on a single button.
- **Repeat / "just looking" detection.** If the agent would repeat the same action with no result, or spends several rounds only looking at the page, it first gets told to change strategy, then the run stops in a controlled way — it doesn't spin through all iterations pointlessly.
- **Per-tool timeout.** If a step hangs (an unresponsive page), that step fails on a timeout instead of freezing the whole run.

---

## Skills (site-specific knowledge packs)

A skill is a markdown knowledge pack that gives the agent extra instructions for a given website (or for every site). When you're on a page a skill matches (by URL), the agent automatically loads its knowledge.

### Parts of a skill

| Field | Meaning |
|---|---|
| **name** | The skill's name. |
| **match** | The URL fragment it matches (e.g. `myshoprenter.hu`). `*` = matches **every page** (universal skill). |
| **description** | Short description. |
| **openingThought** | **Required.** The agent reads this **first**, before acting — it primes its thinking on that page. Rendered as a highlighted block in the system prompt. |
| **content** | The detailed markdown knowledge (where the buttons are, what the workflow is). |

### Built-in skill (4.4.x)

- **Reliability principles (universal, `match: *`)** — active on every page. A pure behavioral frame that prevents the most common mistakes: it works from a fresh `get_page_state` after navigation (not stale data) and doesn't get stuck on an unexpected button press.

> This is the **only** built-in skill. The previous GTM / GA4 / Google Ads / Shoprenter / UNAS built-in skills were removed: half-finished skills did more harm than good and put uncertainty into the interface instead of "100%". Instead, record your own complete skills — they survive updates via Backup.

### Example: what a good skill looks like (a template for your own)

Below is a *template* (deliberately incomplete) showing how a skill is structured. Copy it into Skills → **+ New skill**, fill in your own interface's details, and save:

**Name:** `Shoprenter Admin`
**Match:** `myshoprenter.hu`
**Opening thought (required):**
> This is a Shoprenter admin. Save is almost always the top-right "Save" button, and changes only take effect after it. Orient with `get_page_state`, start from the left menu, and refresh state after every tab/page change.

**Content (markdown):**
```
# Shoprenter Admin

## Orientation
- Left menu: Products, Categories, Orders, Settings.
- Top-right gear: Modules / Settings.

## Editing a product
1. Products → click the product.
2. Tabs on top: Basic, Detailed, SEO, Variants.
3. Save: top-right "Save" button. Changes only take effect after Save.

## What to specify in your own skill
- The exact menu labels and order in your shop.
- Your frequent workflows step by step (promo, filling the SEO field).
- Where the buttons are exactly (by label), so the agent doesn't guess.
```

> You can build UNAS, WordPress, Google Ads, etc. skills the same way. The key: **concrete labels and a step sequence**, plus a good opening thought. The run-log export (below) shows where the agent erred — use it to refine.

### Recording your own skill

In ⚙ settings → Skills, use **+ New skill** to create your own. Give it a name, a match, an **opening thought** (required) and content. Your own skills stay in your browser's local storage and can be carried into an updated version via **Backup**.

> **This is what makes the agent smart on a specific interface.** If you tell it where the buttons are and what the workflow is, it works far more reliably. The run-log export (below) shows where it went wrong — use it to refine the skill.

---

### Sharing skills — .md import / export (4.5.0)

Skills can be exported and imported as portable `.md` files — so they can be shared (or even sold as packs):

- **Export .md** (per skill) — saves a given skill as a `.md` file.
- **Export all (.md)** — bundles your own skills into a single pack.
- **Import .md** — drop in one or more `.md` files; the extension reads the frontmatter format (`name / match / description / openingThought` + markdown body) and merges them into your own skills (without deleting existing ones). One file can contain several skills (separated by the `<!-- ===SKILL=== -->` line).

The `.md` format is exactly what you see above under "Example: what a good skill looks like" — so what you build there is exportable and shareable.

---

## Logging (agent run log)

Every step of every agent run is logged (thinking, tool use, result, error) and **exportable as JSON** (⚙ settings → Agent run log). Useful for:

- debugging (where the agent got stuck),
- documenting the workflow,
- refining skills (you see where it erred and can sharpen the skill).

---

## Tips for reliable operation

- **Give the agent a skill for the admin panels you use often** — this is the biggest quality jump.
- **Make the task concrete.** "Raise the campaign budget by 10%" beats "optimize the account".
- **Watch the steps.** You see every step; if it heads the wrong way, hit Stop and clarify.
- **Test with a free model, go live with a paid one.** Try the flow free on Gemini Flash 2.5 / Groq, and switch to a stronger model if it's complex.
- **Backup before updating** — especially if you update via "remove + reinstall".

---

## Limits worth knowing

- **Vision/PDF isn't available on every provider** (see the table) — to analyze an image or PDF, use Gemini or Anthropic.
- **The yellow debug bar** is shown for the whole agent run from 4.4.0 (because of background operation), and cannot be hidden (Chrome security feature).
- **Agent reliability is model-dependent.** Stronger, tool-use-mature models (Claude, GPT-4o, Gemini 2.5+) are more stable; smaller free models sometimes produce bad tool calls.
- **Backup is manual.** A developer-mode extension cannot automatically carry its data into a new installation — hence the export/import.
- **Developer-mode install** — Chrome sometimes warns about developer-mode extensions; this is normal.

---

## FAQ

**Do I have to pay for it?** The extension is free (MIT license). You only pay for AI provider usage if you supply a paid key — but it works on Gemini/Groq free tiers.

**Will my settings be lost on update?** No, if you overwrite the old folder and reload with the ↻ icon. If you remove and reinstall, yes — so make a **Backup** first, then restore.

**Can I work in another tab meanwhile?** Yes (from 4.4.0). The agent works on its own pinned tab in the background and doesn't follow you when you switch tabs/windows.

**Is it safe to enter my API key?** The key stays in your browser's local storage and only goes to your chosen provider. It's open source, so the code is auditable. (The Backup file, however, contains it in plain text — keep that private.)

**Does it work in other browsers?** In Chromium-based browsers (Chrome, Edge, Brave). Not Firefox, because Manifest V3 + sidePanel + debugger API are Chromium-specific.

---

*MultiChat Agent v4.6.6 · Open source (MIT) · By Molnár Barna · Your key, your model, your data.*
