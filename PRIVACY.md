# Mila — Privacy Policy / Adatvédelmi nyilatkozat

_Last updated: 2026-12-21 · v4.20.0_

## English

**Mila does not collect, transmit, or sell any personal data.** There is no analytics, no telemetry, and no Mila-operated backend server.

- **API keys & settings** are stored only on your device (`chrome.storage.local`). They are sent only to the model providers **you** configure, using **your** keys.
- **Page content** from the active tab is processed only to carry out a task **you** start, and is sent only to the model provider you selected. If you use a **local model** (LM Studio/Ollama) or your subscription via the local MCP companion, page data does not leave your machine beyond that local endpoint.
- **Saved routines, chats and logs** are stored locally on your device. Exported routines are scrubbed of API keys and personal field values.
- **No remote code** in the Chrome Web Store version: everything that runs ships in the package. To set stubborn page widgets (rich-text editors, dropdowns), Mila calls packaged functions with plain data (which field, which value), never code. The **developer build** on GitHub also has a `run_js` tool that runs JavaScript written by your chosen AI model on the page you are working on, only during a task you start. The optional MCP companion is a separate program you install locally.
- **Permissions** (including `debugger` for cross-origin power tools) are used solely to perform user-directed actions on the active tab, never to collect data.
- **Health check and bug report** run only when you click them. The health check calls each configured provider's model-list endpoint with your key (no generation, no cost) and GitHub's public releases API (no data sent) to see if an update exists. The bug report is a file saved to your Downloads folder; Mila never sends it anywhere.

You are in control: irreversible actions ask for confirmation, and login/2FA/captcha/payment are always handed back to you.

Questions: **Molnár Barna** — https://www.linkedin.com/in/barna-moln%C3%A1r-01b7b41b0/

## Magyar

**A Mila semmilyen személyes adatot nem gyűjt, nem továbbít és nem ad el.** Nincs analytics, nincs telemetria, nincs Mila-üzemeltetésű szerver.

- **API-kulcsok és beállítások** kizárólag a te eszközödön (`chrome.storage.local`); csak az általad konfigurált modell-providerekhez kerülnek, a te kulcsoddal.
- **A lap tartalma** csak az általad indított feladat végrehajtásához kerül feldolgozásra, és csak az általad választott providerhez. Helyi modell vagy a lokális MCP-companion használatakor az adat nem hagyja el a géped (a lokális endpointon túl).
- **Mentett rutinok, chatek, logok** lokálisan tárolódnak. Az exportált rutinokból a kulcsok és a személyes mezőértékek ki vannak véve.
- **Nincs távoli kód** a Chrome Web Store-verzióban: minden, ami fut, a csomagban van. A makacs lap-widgetek (rich-text szerkesztő, legördülő) beállításához a Mila csomagolt függvényeket hív sima adatokkal (melyik mező, milyen érték), kódot soha. A GitHubon elérhető **fejlesztői build** ezen felül tartalmaz egy `run_js` eszközt, amely az általad választott AI-modell által írt JavaScriptet futtatja azon a lapon, amelyen dolgozol, kizárólag az általad indított feladat közben. Az opcionális MCP-companion külön, általad telepített lokális program.
- **A jogosultságok** (a `debugger`-t is beleértve a cross-origin power-eszközökhöz) kizárólag a felhasználó által indított, az aktív lapon végzett műveletekhez kellenek, sosem adatgyűjtéshez.
- **Az állapot-ellenőrzés és a hibajelentés** csak kattintásra fut. Az ellenőrzés a beállított szolgáltatók modellista-végpontját hívja a kulcsoddal (nem generál, nem kerül pénzbe), és a GitHub nyilvános kiadás-API-ját (adatot nem küld), hogy van-e frissítés. A hibajelentés egy fájl a Letöltések mappában; a Mila sehová nem küldi el.

Te irányítasz: a visszafordíthatatlan műveletek jóváhagyást kérnek, a login/2FA/captcha/fizetés mindig hozzád kerül vissza.
