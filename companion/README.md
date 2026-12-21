# Mila MCP companion

Lets **Claude Code**, **Claude Desktop** or any other MCP client drive Mila in your own Chrome, with your own logins, using your subscription. No API key here, no hosted server, no dependencies: only Node 18+.

```
Claude Code / Claude Desktop
   │  MCP over stdio (the client starts "node server.js")
   ▼
server.js  (this companion)
   │  local bridge on 127.0.0.1:8766 (SSE + POST)
   ▼
Mila side panel  (the browser connects out to the bridge)
   │
   ▼  the page
```

## Install

1. Node.js 18 or newer: `node -v`.
2. Keep this folder in a permanent place, for example `C:\MILA\companion`.
3. Add it to your client:
   - **Claude Code:** `claude mcp add mila -- node C:\MILA\companion\server.js`
   - **Claude Desktop:** Settings → Developer → Edit Config (`%APPDATA%\Claude\claude_desktop_config.json`):
     ```json
     { "mcpServers": { "mila": { "command": "node", "args": ["C:\\MILA\\companion\\server.js"] } } }
     ```
     Then restart Claude Desktop.
4. In Chrome, open the Mila side panel and click **🔌**. To skip the click, turn on **Settings → 🤖 Agent → Connect automatically while the side panel is open**.

## Tools

| Tool | What it does |
|---|---|
| `get_page_state`, `click`, `type`, `fill_form`, `scroll`, `navigate`, `go_back`, `wait`, `press_key` | Work on the active tab, the same engine as Mila's own agent |
| `widget_set` | Set CKEditor, TinyMCE, TipTap, Chosen, Select2, hidden fields through the page's own code |
| `read_text`, `read_structured`, `save_data`, `download` | Read the page, save CSV/JSON to Downloads |
| `list_folder`, `upload_file` | Files from Mila's work folder |
| `get_site_notes` | Mila's skills for the current site (built-in webshop skills and your own, with learned notes) |
| `save_site_note` | Append a durable note to your skill for the site |
| `list_routines`, `run_routine` | Your saved routines; a routine replays without any model and checks the save |
| `save_routine` | Save what was done in this session as a routine |
| `run_js` | Developer build of Mila only |

## Safety

- The bridge listens only on 127.0.0.1. Web pages cannot connect to it: requests that carry a web page's `Origin` or a `Sec-Fetch-Site` other than `none` are refused, so an open site cannot read or answer tool calls. Set `MILA_EXTENSION_ID` to accept only one extension id.
- `run_routine` refuses delete/send-like steps unless `allow_destructive` is true.
- Don't run a Mila agent task in the side panel and an MCP session at the same time (they share the element list).

## Settings

- Port: `MILA_BRIDGE_PORT` for the companion and **Bridge port** in Mila's settings (default 8766).
- One browser connection at a time; the latest one wins.

## Troubleshooting

- The client doesn't list `mila`: wrong path, or Node is not on PATH. The companion logs to stderr (the client's MCP log).
- "No Mila browser is connected": open the side panel and click 🔌, or turn on auto-connect.
- Port in use: another client already started a companion. Use one client at a time, or give each its own port.

---

## Magyarul

Ezzel a **Claude Code**, a **Claude Desktop** vagy más MCP-kliens a saját Chrome-odban vezérli a Milát, a saját belépéseiddel, az előfizetésedből. Itt nincs API-kulcs és nincs hosztolt szerver, csak Node 18+ kell.

1. Claude Code: `claude mcp add mila -- node C:\MILA\companion\server.js`. Claude Desktop: a fenti JSON a konfigurációba, utána újraindítás.
2. A Chrome-ban nyisd meg a Mila oldalsávot, és kattints a **🔌** gombra, vagy kapcsold be: **Beállítások → 🤖 Agent → Automatikus csatlakozás**.
3. A kliens innentől látja az oldalt, használja a Mila skilljeit (`get_site_notes`), jegyzetet írhat a skillbe (`save_site_note`), és a mentett rutinjaidat modell nélkül lefuttathatja (`run_routine`), mentés utáni ellenőrzéssel.

A híd csak a 127.0.0.1-en figyel, és megnyitott weboldal nem tud rácsatlakozni.
