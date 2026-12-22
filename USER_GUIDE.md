# Mila user guide

**License:** MIT (open source) · **Browser:** Chrome and other Chromium browsers (Edge, Brave) · Magyarul: [FELHASZNALOI_KEZIKONYV.md](FELHASZNALOI_KEZIKONYV.md)

## 1. What it is

Mila is a Chrome extension that puts an AI assistant in the side panel. It has two modes:

- **Chat:** talk to the model you pick, with images, PDFs and text files.
- **Agent:** Mila takes over a browser tab. It clicks, types, scrolls, navigates, reads, downloads and uploads files, and gets a task done in a web admin (a webshop, an ads manager, a CRM).

You use your own API key. Requests go from your browser straight to the provider you chose; there is no server in between. With a provider that has a free tier (Gemini, Groq, OpenRouter free models) it costs nothing.

## 2. Install

1. Download the latest release from [Releases](https://github.com/deltafly/MILA/releases) (`mila-dev-….zip`) and unzip it into a folder you will keep.
2. Open `chrome://extensions/` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped folder.
4. Click the Mila icon: the side panel opens.

A release has two packages. `mila-dev` is the full version. `mila-store` is the Chrome Web Store build: it leaves out the `run_js` tool (see section 5) and is otherwise the same.

### Updating without losing anything

Your settings (keys, skills, routines, chats) live in the browser's local storage. They survive an update if you:

1. unzip the new files into **the same folder**, overwriting the old ones,
2. then click **↻** on the Mila card in `chrome://extensions/`.

Removing the extension, or loading it from another folder, empties that storage. Make a backup first (section 9) and restore it after installing.

## 3. First start

If you have no key yet, a guided panel helps: pick Gemini or Groq, create a free key through the link, and paste it in. On first start Mila asks what to call you (you can skip it).

The panel starts in **Simple view**, which shows only free-tier models that work well as agents: Gemini 3.5 Flash-Lite, Gemini 3.1 Flash-Lite, Groq Qwen 3.8 27B and the OpenRouter Free router. The button at the right end of the model bar switches to **Advanced view** with every provider and model.

### Providers

| Provider | Free tier | Key looks like |
|---|---|---|
| Google Gemini | yes | `AIza…` |
| Groq | yes | `gsk_…` |
| OpenRouter | for `:free` models | `sk-or-…` |
| Anthropic (Claude) | no | `sk-ant-…` |
| OpenAI | no | `sk-…` |
| xAI Grok | no | `xai-…` |
| DeepSeek | no (cheap) | `sk-…` |
| Custom endpoint (LM Studio, Ollama or any OpenAI-compatible server) | free when local | optional |

Mila knows per model whether it can see images. For OpenRouter it downloads the live catalog daily, so new models get the right flags too. Anthropic and Gemini read PDFs natively.

Start with Gemini Flash-Lite or Groq. When a task is too hard for a free model, Claude Haiku 5.5 or a cheap tool-capable OpenRouter model is more reliable for a few cents.

## 4. Chat

**📋 Task templates** (top bar) lists ready tasks for the site you are on (for example "Shoprenter: change a price"), your saved prompts and tasks for any page. Parts written as `{{name}}` are asked for in a small form, then the task lands in the input in Agent mode; you start it with Send. **➕ Save current** saves the input as your own prompt; it can contain `{{name}}` parts too.

1. Pick the provider and model at the top.
2. Attach files with 📎, by dragging them in or pasting from the clipboard (image, PDF, TXT, MD, CSV, JSON).
3. 📄 adds the current page's text to the chat.
4. Type your message and press Enter.

Chats are saved automatically (the latest 20 by default, under ≡). ＋ starts a new chat, ⤓ exports the current one as Markdown. The ✨ prompt library keeps the instructions you use often.

## 5. Agent

1. Open the tab Mila should work on.
2. Switch the side panel to **Agent** mode. The target tab's title appears at the top: that is the tab Mila will drive.
3. Describe the task concretely, for example: *"Change the SEO description of the Arbor sofa to: …, then save."*
4. Mila works step by step and shows every step. **Stop** halts it at any time.

Once started, Mila stays on its own tab. You can keep working in other tabs or windows; it does not follow you.

### How it sees the page

Mila gets a numbered list of the page's clickable and editable elements, with their names and state (for example whether a checkbox is ticked), plus a screenshot when needed. When a dialog (modal) is open, its elements come first, because the page behind it cannot be used until it closes.

After every click, keystroke and navigation it also gets a short report: did the address change, did a dialog open, did an error or success message appear, did the page change. So it does not have to re-read the whole page after each step.

### Tools

| Tool | What it does |
|---|---|
| `get_page_state` | The page's element list, with a screenshot when needed |
| `click`, `type`, `scroll` | Click, type into or scroll a numbered element |
| `fill_form` | Fill several fields in one step and optionally click Save: one model call instead of one per field |
| `widget_set` | Sets stubborn fields through the page's own code: rich text editors (CKEditor 4/5, TinyMCE), enhanced dropdowns (Chosen, Select2), hidden or React-controlled inputs, checkboxes. The page state lists such hidden editors and dropdowns (with their options), so Mila can set them in one step |
| `navigate`, `go_back` | Open an address, go back |
| `read_text` | The page's full text (for summaries and extraction) |
| `read_structured` | The page's tables as rows (for extraction and export) |
| `download` | Download a file to the Downloads folder |
| `upload_file` | Upload a file you attached into a file field on the page |
| `save_data` | Save extracted data as CSV or JSON (the CSV opens correctly in Excel) |
| `list_folder` | List the work folder |
| `deep_click`, `deep_type`, `press_key` | Native mouse and keyboard events for hard pages (frames from another domain, Shadow DOM) |
| `wait` | Wait for loading |
| `request_human` | Hand over to you (sign-in, verification, a decision) |

The file and data tools (`read_structured`, `save_data`, `download`, `upload_file`, `list_folder`) are sent to the model only when the task is about files, exports or tables, or when the model asks for them with `more_tools`. Every model call carries the description of every tool, so leaving out the rarely needed ones makes each call cheaper.
| `done` | Finish with a summary |
| `run_js` | Run JavaScript on the page. **Only in the `mila-dev` package**; Chrome Web Store rules forbid running code the model wrote |

### When you need to step in

Mila does not solve captchas, sign in for you or pay. In those cases it stops, plays a sound, sends a notification and shows a **Done, continue ▶** button in the chat. Handle the step on the page, click the button, and Mila carries on.

It waits out Cloudflare checks that clear by themselves ("Just a moment…"). The interactive "I'm not a robot" box is left to you.

### Safeguards

- **Irreversible actions:** before clicking something that looks like delete, send or pay, Mila asks you. You can edit the watched words in Settings.
- **Site rule:** you can limit which sites the agent may work on (allow list or block list).
- **Getting stuck:** if Mila repeats itself without result, or clicks around one page without progress (a warning at 12 clicks, a stop at 30), it changes approach or stops cleanly. A run is capped at 80 steps (adjustable).
- **Monthly budget:** in Settings you can set an estimated monthly budget in HUF. Once it is reached, Mila starts no new runs. There is no budget by default.

### Plan mode and quiet mode

- **🗺 Plan:** Mila first writes a 3-6 step plan and starts only after you approve it.
- **🔇 Quiet:** instead of every step you see a status line and the result. Errors and hand-overs still show.

### The yellow bar

During a run Chrome shows a yellow bar: *"Mila started debugging this browser"*. Mila uses Chrome's debugging protocol to take screenshots of a background tab and send native input events. Chrome does not allow hiding the bar. It disappears when the run ends, after an error or a stop as well.

### Files

- **Download:** ask, for example, *"download the product image"*. The file goes to your Downloads folder.
- **Upload:** attach the file with 📎, then ask *"upload the attached image to the product"*. Mila puts it into the field without opening the file picker. It can upload only files you attached.
- **Work folder:** 📁 lets you pick a folder. Mila can see the files in it, upload from it, and saves `save_data` files there as well.

Uploading into a file field inside a frame from another domain does not work; Mila reports a clear error in that case.

## 6. Routines: show it once, then it runs by itself

After a successful agent run a **💾 Save as routine** button appears. A saved routine replays the recorded steps **without calling a model**, so it is fast and free.

- **Variables:** typed text becomes a variable. When you run the routine, Mila asks for the values and can remember them for next time.
- **Self-repair:** if the page changed and a step's element cannot be found, Mila uses the AI for that one step. At the end it offers to save the repaired step into the routine.
- **Start page:** if the routine does not begin with opening a page and you are on another site, Mila first opens the page where you recorded it.
- **Bulk run from CSV:** in the routine preview, **📄 Bulk from CSV** runs the routine once for every row of a table (for example 200 product prices). Save the table from Excel as CSV; the first row is the header, `;` and `,` both work. Mila suggests which column fills which field, you can change it, or give a fixed value for every row. If the table has a `url` column, each row starts on its own page (for example the product's edit link). Try **First row only** before running them all. Rows run without a model; only a stuck step calls the AI, and only if you leave that option on. At the end you get a summary and can download the table with a `mila_status` and `mila_error` column per row. "Ran through" means every step was carried out, so spot-check a few results on the site.
- **Library:** under 🔁 you can run, delete, import and export routines.
- **Schedule:** ⏰ in the library opens the schedule form. Pick the days and the time, and choose **Run on its own** or **Reminder only**.
  - A scheduled run opens the start page in a background tab, replays the steps with the variables' saved default values, and sends a notification at the end. If a step gets stuck, that tab stays open so you can look at it; on success it closes.
  - No model is called unless you tick **AI fix when a step gets stuck**. Delete/send-like steps are skipped unless you allow them in the form.
  - **▶ Test run now** runs it the same way right away, without changing the schedule.
  - It only runs while Chrome is open. If Chrome was closed at the scheduled time, it catches up once at the next start (within 12 hours). The library shows the schedule and the last result.
- **Checked saves:** before the last save click Mila snapshots the page text; after the run it looks for a new success or error message and reads the typed fields back. If the page reports an error (for example "the price is required"), the run counts as stuck; otherwise the message says whether the save was **checked**. In a bulk run the report and the result CSV (`mila_check` column) show which rows were checked.
- **History:** **📜 History** in the library lists every manual, bulk, scheduled and test run (the last 300): when, whether it got through, where it stopped, how many AI calls it needed and roughly what they cost, plus a per-routine summary. **⬇ CSV** downloads it. A routine that got stuck twice or more in a row is marked with ⚠️ in the list and in the notification, because the page has probably changed and the routine needs re-recording.

## 7. Skills: knowledge for a specific site

A skill is a Markdown note for the agent about one site: where the buttons are, what the workflow is, what to watch out for. On an admin you use regularly, this is the biggest quality gain.

Create one under **⚙ Settings → Skills → + New skill**.

| Field | Meaning |
|---|---|
| Name | The skill's name |
| Match | A URL fragment it applies to (for example `myshoprenter.hu`). `*` matches every site |
| Description | A short description |
| Opening thought | One or two sentences Mila reads at the start and keeps in mind throughout (required) |
| Content | The detailed note in Markdown |

A skill loads when the start tab matches, and also when Mila navigates to a matching page during a run. Match can list several fragments separated by `|`; any of them is enough.

### Built-in webshop skills

Mila ships four skills for webshop admins: **Shoprenter**, **UNAS**, **WordPress / WooCommerce** and **MCOS** (dajkashop). They come from hands-on work on these admins, not from their help pages: which URL opens which screen, which fields are CKEditor, Chosen or TipTap, what the Save button is called and what confirms a save, and the traps that cost data before (for example a Shoprenter list form that deletes a whole page, or import modes that delete every product missing from the file).

- They are read-only and are replaced when Mila updates. Your own notes go into your own skills (learning skills write there too), so nothing of yours is overwritten.
- The Shoprenter and MCOS notes are the most detailed. The UNAS notes cover menus, banners, texts and import but not the product editor; the WooCommerce notes are mostly standard wp-admin knowledge. Learning skills fill in the rest as you work.
- Turn them off under **⚙ Settings → 🧠 Skills → Built-in webshop skills**.

### Example

**Name:** Shoprenter admin · **Match:** `myshoprenter.hu`

**Opening thought:** Changes only take effect after the "Mentés" (Save) button at the top right. Look at the page again after every tab switch.

**Content:**

```markdown
## Editing a product
1. Termékek (Products) → click the product name.
2. Tabs: Alapadatok, Részletes, SEO, Variációk.
3. The description is a CKEditor: fill it with widget_set.
4. Save: the "Mentés" button at the top right.

## Image manager
- Opens in a dialog; after picking the image, "Beszúrás" (Insert) closes it.
```

Write in the exact labels of your own shop and your common workflows. When Mila gets something wrong, the run log (section 8) shows where, and you can refine the skill from that.

### Learning skills

After a hard run (at least five model calls, or a run that got stuck) Mila makes one extra, short model call and suggests notes about the site: where a control is, which field is an editor or an enhanced dropdown and the `widget_set` that worked, what confirms a save. You see them as a list with a checkbox per line; **Save to skill** writes the ticked ones into the site's skill under `## Learned notes` (with a skill folder, into its `SKILL.md`). If there is no skill for the site yet, one is created with the site's address as Match.

- Nothing is saved without your click, and lines containing an e-mail address, a key-like string or a long number are dropped.
- The same note is not added twice; the section keeps the last 30 notes.
- Turn it off under **⚙ Settings → 🤖 Agent → Learning skills**.

### Skill folder: skills as files

Under **⚙ Settings → Skills → 📁 Choose skill folder…** you can pick a folder on your computer. From then on every skill is a folder with a `SKILL.md` file in it:

```
my-skills/
  shoprenter-admin/SKILL.md
  wordpress/SKILL.md
```

- The folder survives reinstalling Mila or clearing the browser, and you can keep it in a synced folder (OneDrive, Google Drive) or in git.
- You can edit a `SKILL.md` in any text editor. Mila reads the folder at the start of every agent run, so the change applies to the next task.
- When you connect the folder, the skills you already had in Mila are written into it. Deleting a skill in Mila deletes its `SKILL.md` (files of your own in that folder are left alone).
- After restarting Chrome it may ask for permission again: click **🔓 Reconnect** in Settings. Until then Mila works from its last copy.

The `SKILL.md` format is the same as the `.md` export below, so you can also share a skill by copying its folder.

### Sharing

Skills export and import as `.md` files, one by one or as a pack. The file starts with frontmatter (`name`, `match`, `description`, `openingThought`) followed by the content. One file can hold several skills separated by a `<!-- ===SKILL=== -->` line. Importing keeps your existing skills.

## 8. Settings

Open them with ⚙. The page has five tabs (the address remembers the tab, e.g. `options.html#skills`):

| Tab | What is on it |
|---|---|
| **🔑 Providers & keys** | **🩺 Is everything OK?** at the top: checks each key with a free model-list call, the selected model, the MCP companion, the skill folder, scheduled routines and storage, and says what to fix. Below: API keys per provider (a ✓ shows which are set), providers with a free tier, and two folded parts: a custom OpenAI-compatible endpoint and the model lists (**Fetch** loads the available models and filters out those that cannot work as agents) |
| **🤖 Agent** | Extra system prompt, max steps per run, monthly budget; the agent site rule and the word list for irreversible actions; MCP servers (experimental, see section 10); folded: engine / optimization (token-saving switches and an optional OpenRouter route) |
| **🧠 Skills** | Skills and the skill folder (section 7) |
| **📊 Usage & log** | Monthly usage, average tokens per run, the run log (JSON export for debugging) and **🐞 Bug report** |
| **💾 Backup & data** | Backup to and restore from file, deleting all chats |

The bar at the bottom saves the first two tabs: it says when something is unsaved, and **Ctrl+S** saves too. If you try to close the page with unsaved changes, the browser asks first. Skills, the log and the backup save with their own buttons.

## 9. Backup

**⚙ Settings → 💾 Backup & data:**

- **Export to file:** a JSON file with your keys, model lists, system prompt and your skills; tick the box to include chats.
- **Import from file:** restores the settings and adds the skills to the ones you have.

If the file would change security settings (custom endpoint, extra system prompt, site rule, write gate, MCP, API keys) or add skills, Mila lists the changes and restores only after you confirm.

The backup file **contains your API keys unencrypted**. Do not put it in a shared place or send it by email.

Routines export separately from the 🔁 library.

**🐞 Bug report** (after every agent run in the side panel, and on the Usage & log tab) saves one JSON file to Downloads: the version, the health check, your settings without keys, the last three runs, routine history, the list of routines and skills, and the panel's error messages. It removes keys, tokens, email addresses, phone numbers and screenshots. The task text and bits read from pages can be in it, so look at it before you send it.

## 10. Let Claude or another MCP client drive Mila

The MCP companion (`companion/` in the repo, `mila-mcp-companion.zip` with the releases) is a small local server. Your MCP client starts it; you turn on the 🔌 bridge in the side panel (or tick **Settings → 🤖 Agent → Connect automatically while the side panel is open**). The status line at the top of that card shows whether Claude is connected right now, and what is missing if not. The bridge only works while the side panel is open. Then the client works in your browser with Mila's tools.

- **Claude Code:** `claude mcp add mila -- node C:\MILA\companion\server.js`. **Claude Desktop:** add the server in its config and restart it.
- **Pairing (once):** run `node C:\MILA\companion\server.js --print-token` and paste the token into **Settings → 🤖 Agent → Pairing token**. The companion accepts only a Mila that knows it, and Mila accepts only the real companion, so another extension or a program on the same port cannot get in between.
- **Tabs:** tools act on the user's active tab, unless Claude picked one with `switch_tab` or `open_tab` (`list_tabs` lists them); that tab stays the target even if you click elsewhere.
- **Approvals:** `save_site_note` and `run_routine` with delete/send-like steps ask you in the side panel first.
- Besides the page tools (`get_page_state`, `fill_form`, `widget_set`…), the client gets Mila's saved knowledge: `get_site_notes` returns the skills for the current site, `save_site_note` adds a note to your skill, `list_routines` and `run_routine` run your saved routines without a model, with the save check. `save_routine` saves the session as a routine.
- Web pages cannot connect to the local bridge. Details: `companion/README.md`.

## 11. Tips

- **Give Mila a skill** for the admins you use regularly.
- **Be concrete.** "Raise the campaign's daily budget by 10%" works better than "optimize the account".
- **Turn repeated work into a routine.** Do it once with the agent; after that it runs without a model.
- **Try with a free model, run with a stronger one** when the task is complex.
- **Watch the steps.** If it heads the wrong way, stop it and be more specific.

## 12. Limits

- How reliable the agent is depends on the model. Small free models sometimes send malformed tool calls.
- Only models that support it read images and PDFs.
- Chrome does not allow hiding the yellow debugging bar.
- Chrome sometimes warns about extensions installed in developer mode. That is normal.
- It does not work in Firefox: the side panel and debugger APIs are Chromium-specific.

## 13. FAQ

**Do I have to pay?** Mila is free. You pay the provider only if you use a paid key; Gemini and Groq work on their free tiers.

**Where does my API key go?** Into your browser's local storage, and only to the provider you chose. The code is open and can be checked. Details: [PRIVACY.md](PRIVACY.md).

**Do I lose my settings when updating?** No, if you overwrite the old folder and reload with ↻ (section 2).

**Can I work in another tab meanwhile?** Yes. Mila stays on its own tab.

**Why does it ask before clicking a button?** Because the button looked irreversible (delete, send, pay). If you allow it, Mila clicks; if not, it finds another way or leaves it to you.

---

*Mila · MIT license · Made by Molnár Barna*
