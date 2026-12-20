# MultiChat Agent — Felhasználói kézikönyv

**Verzió:** 4.6.6 · **Licenc:** MIT (nyílt forráskódú) · **Platform:** Chrome / Chromium (Manifest V3)

---




## Mila, név és csendes mód

Az asszisztens neve Mila, és így is mutatkozik be a chatben és agent módban egyaránt. Első indításkor megkérdezi, hogy szólítson — a nevet eltárolja és a megszólításban használja (kihagyható). A mode-bar melletti „Csendes” kapcsolóval az agent háttérben, lépés-log nélkül dolgozik: csak egy frissülő „Mila dolgozik csendben” sor és a végeredmény látszik (a hibák és az emberi-átadás továbbra is megjelenik). Cloudflare-kihívás érzékelésekor rövid hangjelzést kapsz. A CDP-kattintás előtt alkalmanként enyhe, emberszerű egérmozgás történik — ez csak a mozdulatlan kurzor gyanújelét tompítja, nem anti-bot megkerülő.

## Cloudflare és emberi ellenőrzés

Ha egy oldal Cloudflare-ellenőrzést kér, az agent automatikusan kezeli. A magától elmúló (Egy pillanat… / Checking your browser) típusnál vár, amíg elmúlik. Az interaktív „Nem vagyok robot” jelölőt viszont NEM próbálja megoldani: megáll, pittyen és rendszerértesítést küld, a chatben pedig megjelenik egy „Megoldottam — folytasd” gomb. Oldd meg te a lapon egy kattintással, majd bökj a gombra, és az agent folytatja. Ugyanígy kér beavatkozást bejelentkezésnél, 2FA-nál vagy fizetésnél. A feladat befejezésekor is kapsz hangjelzést és értesítést, ha közben más fülön vagy ablakban dolgozol.

## Egyszerű és Haladó nézet

A bővítmény alapból **Egyszerű nézetben** indul: a modellválasztóban csak ingyenes tierrel induló, agent-képes modellek jelennek meg — **Gemini 3.5 Flash-Lite**, **Gemini 3.1 Flash-Lite**, **Groq Qwen 3.8 27B** (vision + tool) és az **OpenRouter Free router**. A többi szolgáltató/modell nem látszik, hogy ne legyen zavaró. A model-bar jobb szélén lévő gombbal bármikor **Haladó** nézetre válthatsz, ahol minden szolgáltató és modell elérhető.

**Első indítás (onboarding):** ha még nincs API-kulcsod, egy vezetett panel segít: válassz Gemini vagy Groq szolgáltatót, nyisd meg a kulcs-oldalt a linkkel, hozz létre egy ingyenes kulcsot, illeszd be, és kész.

## Mi ez?

A MultiChat Agent egy ingyenes, nyílt forráskódú Chrome-bővítmény, amely egy **AI-asszisztenst és egy böngésző-agentet** tesz a böngésződ oldalsávjába. Két dolgot tud:

1. **Chat** — beszélgetés bármelyik nagy AI-szolgáltató modelljével, közvetlenül a böngészőben, fájlfeltöltéssel.
2. **Agent** — az AI **átveszi egy böngészőlap irányítását**: kattint, gépel, görget, navigál, képernyőképet készít, szöveget olvas, és weboldalak admin felületein dolgozik helyetted.

A lényeg, ami megkülönbözteti a fizetős alternatíváktól (Operator, Comet, Claude in Chrome — havi ~$200): itt **a saját API-kulcsodat használod**, így ingyenes vagy nagyon olcsó szolgáltatókkal is futtatható, és **az adataid nem mennek át harmadik fél szerverén** — közvetlenül a választott AI-szolgáltató API-jával kommunikálsz.

---

## Mire jó? (tipikus használati esetek)

- **Webes admin felületek automatizálása** — webshop-adminok, hirdetési és analitikai felületek kezelése természetes nyelvű utasításokkal.
- **Ismétlődő böngésző-feladatok** — űrlapkitöltés, adatkimásolás, többlépéses navigáció.
- **Oldal-összegzés és kutatás** — egy hosszú cikk vagy dokumentáció kiolvasása és összefoglalása.
- **Több AI párhuzamos használata** — ugyanaz a kérdés több modellnek, válaszok összevetése; vagy ingyenes modell a rutinmunkára, drága modell a nehéz feladatra.
- **Fejlesztői / power-user munka** — olyan felületeken is működik, ahol a sima automatizálás elhasal (cross-origin iframe, Shadow DOM, anti-bot oldalak).

---

## Melyik AI-szolgáltatókkal megy?

Nyolc szolgáltató + saját végpont. A kulcsot te add meg; több is beállítható párhuzamosan, és menet közben válthatsz köztük.

| Szolgáltató | Ingyenes szint | Chat | Agent | Kép (vision) | PDF |
|---|---|---|---|---|---|
| **Groq** | ✅ Bőkezű (Llama 3.3 70B) | ✅ | ✅ | ❌ | ❌ |
| **Google Gemini** | ✅ Ingyenes keret (15 kérés/perc) | ✅ | ✅ | ✅ | ✅ |
| **OpenRouter** | ✅ `:free` modellek | ✅ | változó | változó | változó |
| **Anthropic (Claude)** | ❌ Fizetős | ✅ | ✅ | ✅ | ✅ |
| **OpenAI** | ❌ Fizetős | ✅ | ✅ | ✅ | ❌ |
| **xAI Grok** | ❌ Fizetős | ✅ | ✅ | ✅ | ❌ |
| **DeepSeek** | ❌ Fizetős (de olcsó) | ✅ | ✅ | ❌ | ❌ |
| **Saját végpont** (LM Studio / Ollama) | ✅ Helyi = ingyen | ✅ | modellfüggő | modellfüggő | ❌ |

> **Tipp kezdéshez:** a **Gemini Flash-Lite**, a **Groq** és az **OpenRouter Free router** ingyenes tierrel indul, és támogatja az agent-módot. Ha fillérekért megbízhatóbbat szeretnél: **Claude Haiku 5.5** ($0,10/$0,50 per M token) vagy OpenRouteren a **GLM 5.3 Flash**.

---

## Telepítés

A bővítmény fejlesztői módban (unpacked) telepíthető:

1. Töltsd le / csomagold ki a projektmappát.
2. Nyisd meg a `chrome://extensions/` címet.
3. Kapcsold be a **Fejlesztői módot** (jobb felső sarok).
4. Kattints a **Kicsomagolt elem betöltése** gombra, és válaszd ki a projektmappát.
5. Kattints a bővítmény ikonjára — megnyílik az oldalsáv.
6. Kattints a ⚙ (beállítások) ikonra, és adj meg legalább egy API-kulcsot.

---

## Frissítés (FONTOS — hogyan ne veszítsd el a beállításaidat)

A bővítmény adatai (API-kulcsok, modellek, saját skillek, beszélgetések) a böngésződ helyi tárhelyén (`chrome.storage.local`) vannak. Az, hogy frissítéskor megmaradnak-e, **a frissítés módjától függ:**

- ✅ **Ajánlott út — felülírás + frissítés:** csomagold ki az új fájlokat a **meglévő mappába** (írd felül a régieket), majd a `chrome://extensions/`-en kattints a bővítmény kártyáján a **↻ (frissítés/reload) ikonra**. Ekkor a helyi tárhely **megmarad**, semmi nem vész el, nincs teendő.
- ⚠️ **Adatvesztéssel jár — eltávolítás + újratelepítés, vagy új mappából betöltés:** ekkor a tároló kiürül, az adatok elvesznek. Ilyenkor **előbb csinálj Backupot** (lásd lentebb), telepíts, majd **töltsd vissza**.

> Ha bizonytalan vagy, mindig csinálj Backupot frissítés előtt — egy kattintás, és nem érhet meglepetés.

---

## Biztonsági mentés (Backup) — beállítások + skillek

A ⚙ beállítások oldal alján van egy **💾 Biztonsági mentés** szekció. Ez a hordozható háló a frissítésekhez/újratelepítéshez:

- **Mentés fájlba** — letölt egy JSON-fájlt, amely tartalmazza az API-kulcsaidat, a modell-listáidat, a rendszerpromptot és a saját skilljeidet. (Pipa: a beszélgetéseket is mentheted.)
- **Visszatöltés fájlból** — beolvassza a mentést egy új/frissített verzióba. A beállítások visszaállnak, a saját skilljeidet **hozzáadja** (id alapján, nem törli a meglévőket).

> ⚠️ **Adatvédelem:** a mentésfájl **olvasható (nem titkosított) formában tartalmazza az API-kulcsaidat.** Kezeld bizalmasan — ne töltsd fel megosztott helyre, ne küldd el e-mailben.

---

## Beállítás (API-kulcsok)

A ⚙ ikon az options oldalra visz. Itt szolgáltatónként megadhatod a kulcsot (jelszó-mezőként tárolva, a böngésződ helyi tárhelyén — nem megy sehová):

- Anthropic: `sk-ant-...`
- OpenAI: `sk-...`
- Google Gemini: `AIza...`
- Groq: `gsk_...`
- xAI: `xai-...`
- DeepSeek: `sk-...`
- OpenRouter: `sk-or-...`
- Saját végpont: opcionális kulcs + a saját URL

Szolgáltatónként megadhatod, mely modelleket szeretnéd a legördülőben látni (a **Lekérdez** gomb le is kérdezi az elérhető modelleket az API-tól; a 4.6.1-től automatikusan kiszűri az agentként nem használható modelleket — kép-generálás, TTS/audio, embedding, computer-use, deep-research, antigravity — és a duplikátumokat). Az agent-iterációk maximális száma is állítható (alapértelmezés: 50).

---

## Chat mód — használat

1. Fent válaszd ki a szolgáltatót és a modellt.
2. (Opcionális) csatolj fájlt a 📎 ikonnal vagy húzd be (drag & drop), illetve illessz be képet a vágólapról.
   - Támogatott: kép (vision), PDF (Anthropic/Gemini natív), TXT/MD/CSV/JSON.
3. Írd be az üzenetet → Enter.
4. A válasz streamel, Markdown-formázással jelenik meg.

A beszélgetések automatikusan mentődnek; a rendszer a **3 legutóbbi** beszélgetést tartja meg (History/≡ gomb). Új beszélgetést a ＋ gombbal indíthatsz — ilyenkor a legrégebbi mentett kieshet.

---

## Agent mód — használat

1. Nyisd meg azt a lapot, amin az agent dolgozzon (pl. egy admin felület).
2. Kattints a bővítmény ikonjára → oldalsáv → 🤖 **Agent** kapcsoló.
3. Fent megjelenik a cél-lap címe egy zöld ponttal (ez jelzi, melyik lapot vezérli).
4. Írd be a feladatot, pl.: *"Töltsd ki a terméknél a SEO-mezőt, és mentsd el."*
5. Az agent lépésről lépésre dolgozik — minden lépést látsz (gondolkodás → eszközhasználat → eredmény).

### Párhuzamos munka — a háttérben futó agent (új a 4.4.0-ban)

Indítás után az agent a **saját, rögzített lapján** dolgozik, és **nem követ téged**, ha másik fülre/ablakra váltasz. Tehát amíg dolgozik, nyugodtan használhatod a böngészőt más feladatokra — az agent a háttérben is folytatja a saját lapján.

> **A sárga sáv:** mivel az agent a háttérben lévő lapról is tud képernyőképet készíteni (a Chrome DevTools Protocollal), a Chrome egy sárga sávot mutat az agent lapján: *"this browser is being debugged"*. A 4.4.0-tól ez **a teljes agent-futás alatt látszik** (eddig csak a power-eszközöknél). Ez a Chrome biztonsági jelzése, **nem rejthető el**, és a futás végén automatikusan eltűnik. Ez normális, nem hiba — ez a háttérben futás ára.

### Mit "lát" és mit tud csinálni az agent?

Az agent egy **számozott elemtérképet** kap a lapról (a kattintható/írható elemek meg vannak számozva), plusz egy képernyőképet. Ezek az eszközei:

| Eszköz | Mit csinál |
|---|---|
| `get_page_state` | Lap állapota: URL, cím, scroll, számozott elemlista + screenshot. Minden döntés előtt ezzel kezd. |
| `click` | Kattintás egy számozott elemre (same-origin iframe-ben is). |
| `type` | Szövegbeírás egy mezőbe. |
| `scroll` | Görgetés. |
| `navigate` / `go_back` | Új URL megnyitása / vissza. |
| `read_text` | A lap teljes szöveges tartalmának kiolvasása (összegzéshez). |
| `download` | Fájl letöltése a Letöltések mappába (URL-lel vagy egy elem indexével — pl. termékkép, export CSV). |
| `upload_file` | A felhasználó által az oldalsávba csatolt fájl feltöltése egy weboldali fájl-mezőbe (OS-dialógus nélkül). Csak csatolt fájl tölthető fel. |
| `wait` | Várakozás (pl. betöltésre). |
| `done` | A feladat lezárása összefoglalóval. |

### Power-user eszközök (CDP)

Nehéz oldalakhoz — **cross-origin iframe, Shadow DOM, anti-bot felületek** — három extra eszköz, amely a Chrome DevTools Protocollon keresztül natív egér- és billentyű-eseményeket küld:

- `deep_click(x, y)` — natív kattintás képpont-koordinátán
- `deep_type(text)` — natív szövegbeírás a fókuszált elembe
- `press_key(key)` — Enter, Tab, Escape, nyilak stb.

Az agent magától ezeket csak akkor használja, ha a sima `click`/`type` elhasalt, vagy ha az elem cross-origin iframe-ben van.

---

## Fájl le- és feltöltés (4.6.0)

**Letöltés.** Megkérheted az agentet, hogy töltsön le egy fájlt (pl. *„töltsd le ezt a termékképet"* vagy *„mentsd le az export CSV-t"*). A fájl a böngésző saját letöltőjével a **Letöltések** mappába kerül.

**Feltöltés (pl. termékkép webshopra).** Ez működik, de van egy fontos lépés a biztonság miatt:

1. **Csatold a feltöltendő fájlt az oldalsávba** a 📎 ikonnal (vagy húzd be).
2. Kérd meg az agentet, pl.: *„töltsd fel a csatolt képet a termékhez"*.
3. Az agent megkeresi a fájl-feltöltő mezőt, és **az OS fájlválasztó ablak megnyitása nélkül** beállítja rá a csatolt fájlt, majd (ha kell) rákattint a Mentés/Feltöltés gombra.

> **Biztonság:** az agent **kizárólag az általad kézzel csatolt fájlt** tudja feltölteni — tetszőleges lemezen lévő fájlhoz nem fér hozzá. A feltöltéshez a csatolt fájl egy ideiglenes másolata a Letöltések mappába kerül (a natív feltöltés valódi elérési utat igényel).

> **Korlát (béta):** a feltöltés a fő oldal fájl-mezőit támogatja; ha a mező egy cross-origin iframe-ben van, egyelőre nem megy (erről egyértelmű hibát ad). A feltöltés időzítés-érzékeny, ezért érdemes a saját webshopodon élesben tesztelni.

---

## Beragadás-védelem (4.5.0)

Az agent több beépített védelmet kapott, hogy ne ragadjon be és ne dolgozzon elavult adatból:

- **Friss állapot navigáció után.** Ha az oldal megváltozik (új URL, visszalépés, kattintás kiváltotta oldalváltás), az agent nem kattint/ír a régi, elavult elem-indexekre — előbb kötelezően új `get_page_state`-et készít. (Ez orvosolja azt, amikor korábban „a régi oldal adataiban keresett".)
- **Automatikus natív fallback.** Ha egy sima kattintás vagy beírás elhasal (pl. egyedi widget, overlay), az agent magától natív (CDP) kattintással/beírással újrapróbálja az elem koordinátáján — így nem akad meg egyetlen gombnyomáson.
- **Ismétlés- és „csak nézelődés"-figyelő.** Ha az agent ugyanazt ismételné eredmény nélkül, vagy több körön át csak nézi az oldalt, előbb stratégiaváltásra kap utasítást, majd a futás kontrolláltan leáll — nem pörög végig feleslegesen az iterációkon.
- **Eszköz-időtúllépés.** Ha egy lépés beragad (nem válaszoló lap), az adott lépés időtúllépéssel elhasal, és nem fagy be az egész futás.

---

## Skillek (site-specifikus tudáscsomagok)

A skill egy markdown-tudáscsomag, amely egy adott weboldalhoz (vagy minden oldalhoz) ad extra utasítást az agentnek. Amikor olyan oldalon vagy, amire egy skill illeszkedik (URL-egyezés alapján), az agent automatikusan betölti a hozzá tartozó tudást.

### Egy skill részei

| Mező | Mit jelent |
|---|---|
| **name** | A skill neve. |
| **match** | Az URL-részlet, amire illeszkedik (pl. `myshoprenter.hu`). A `*` = **minden oldalra** illeszkedik (univerzális skill). |
| **description** | Rövid leírás. |
| **openingThought** (nyitó gondolat) | **Kötelező.** Ezt olvassa **elöl** az agent, mielőtt cselekszik — ez primálja a gondolkodását az adott oldalon. A system promptban kiemelt blokként jelenik meg. |
| **content** | A részletes markdown-tudás (hol vannak a gombok, mi a munkafolyamat). |

### Beépített skill (4.4.x)

- **Megbízhatósági alapelvek (univerzális, `match: *`)** — minden oldalon aktív. Tiszta viselkedési keret, ami a leggyakoribb hibákat előzi meg: navigáció után új `get_page_state`-ből dolgozik (nem elavult adatból), és nem ragad be egy váratlan gombnyomás miatt.

> Ez az **egyetlen** beépített skill. A korábbi GTM / GA4 / Google Ads / Shoprenter / UNAS beépített skillek eltávolításra kerültek: a fél-kész skillek többet ártottak, mint használtak, és „100%" helyett bizonytalanságot vittek a felületbe. Helyettük a saját, teljes skilljeidet rögzítsd — ezek a Backuppal túlélik a frissítést.

### Példa: így néz ki egy jó skill (minta a sajátodhoz)

Az alábbi egy *minta* (szándékosan nem teljes) — arra, hogyan épül fel egy skill. Másold a Skillek → **+ Új skill** szerkesztőbe, told fel a saját felületed részleteivel, és mentsd:

**Név:** `Shoprenter Admin`
**Match:** `myshoprenter.hu`
**Nyitó gondolat (kötelező):**
> Ez egy Shoprenter admin felület. A mentés szinte mindig a jobb felső „Mentés" gomb, és a változás csak utána él. Tájékozódj `get_page_state`-tel, a bal menüből indulj, és minden fül-/oldalváltás után frissítsd az állapotot.

**Tartalom (markdown):**
```
# Shoprenter Admin

## Tájékozódás
- Bal oldali menü: Termékek, Kategóriák, Megrendelések, Beállítások.
- Jobb felső fogaskerék: Modulok / Beállítások.

## Termék szerkesztése
1. Termékek → kattints a termékre.
2. Fent fülek: Alapadatok, Részletes, SEO, Variációk.
3. Mentés: jobb felső "Mentés" gomb. A változás csak Mentés után él.

## Amit a saját skilledben pontosíts
- A pontos menüfeliratok és sorrend a te boltodban.
- A gyakori munkafolyamataid lépésről lépésre (akció, SEO-mező kitöltése).
- Hol vannak a gombok pontosan (felirat szerint), hogy az agent ne találgasson.
```

> Ugyanígy építhetsz UNAS, WordPress, Google Ads stb. skillt is. A kulcs: **konkrét feliratok és lépéssor**, plusz egy jó nyitó gondolat. A run-log exportból (lentebb) látod, hol tévedett az agent — abból finomítsd.

### Saját skill rögzítése

A ⚙ beállítások → Skillek résznél a **+ Új skill** gombbal hozhatsz létre sajátot. Adj nevet, match-et, **nyitó gondolatot** (kötelező) és tartalmat. A saját skilljeid a böngésződ helyi tárhelyén maradnak, és a **Backuppal** átvihetők egy frissített verzióba.

> **Ez teszi az agentet okossá egy konkrét felületen.** Ha leírod neki, hol vannak a gombok és mi a munkafolyamat, sokkal megbízhatóbban dolgozik. A run-log exportból (lásd lentebb) látod, hol tévedett — abból finomíthatod a skillt.

---

### Skillek megosztása — .md import / export (4.5.0)

A skillek hordozható `.md` fájlként ki- és behozhatók — így megoszthatók (vagy akár packként árulhatók):

- **Export .md** (skillenként) — egy adott skillt ment le `.md` fájlként.
- **Összes exportálása (.md)** — a saját skilljeidet egyetlen packbe csomagolja.
- **Import .md** — egy vagy több `.md` fájlt behúzol; a bővítmény a frontmatteres formátumot olvassa (`name / match / description / openingThought` + markdown törzs), és beolvasztja a saját skilljeid közé (a meglévőket nem törli). Egy fájl több skillt is tartalmazhat (a `<!-- ===SKILL=== -->` sor választja el őket).

A `.md` formátum pont az, amit fentebb a „Példa: így néz ki egy jó skill" résznél látsz — vagyis amit ott összeállítasz, az exportálható és megosztható.

---

## Naplózás (agent run log)

Minden agent-futás minden lépése naplózódik (gondolkodás, eszközhasználat, eredmény, hiba), és **JSON-ként exportálható** (⚙ beállítások → Agent run log). Ez hasznos:

- hibakereséshez (hol akadt el az agent),
- a munkafolyamat dokumentálásához,
- skill-finomításhoz (látod, hol tévedt, és pontosíthatod a skillt).

---

## Tippek a megbízható működéshez

- **Adj az agentnek skillt a gyakran használt admin felületeidhez** — ez a legnagyobb minőség-ugrás.
- **Bontsd a feladatot konkrétra.** "Emeld meg a kampány budgetjét 10%-kal" jobb, mint "optimalizáld a fiókot".
- **Nézd a lépéseket.** Az agent minden lépését látod; ha rossz irányba indul, állítsd le (Stop) és pontosíts.
- **Ingyenes modellel teszteld, fizetőssel élesíts.** Gemini Flash 2.5 / Groq-on kipróbálhatod a flow-t ingyen, és ha bonyolult, válts erősebb modellre.
- **Csinálj Backupot frissítés előtt** — főleg, ha "eltávolítás + újratelepítés" úton frissítesz.

---

## Korlátok, amiket érdemes tudni

- **A vision/PDF nem minden szolgáltatónál van** (lásd a táblázatot) — ha képet vagy PDF-et elemeznél, Gemini vagy Anthropic kell.
- **A sárga debug-sáv** a 4.4.0-tól a teljes agent-futás alatt látszik (a háttérben futás miatt), és nem tüntethető el (Chrome biztonsági funkció).
- **Az agent megbízhatósága modellfüggő.** Az erősebb, tool-use-ra kiérlelt modellek (Claude, GPT-4o, Gemini 2.5+) stabilabbak; a kisebb ingyenes modellek néha hibás eszközhívást adnak.
- **A Backup manuális.** Egy fejlesztői módú bővítmény nem tudja automatikusan átvinni az adatait egy új telepítésbe — ezért van az export/import.
- **Telepítés fejlesztői módban** — a Chrome néha figyelmeztet a fejlesztői módú bővítményekre; ez normális.

---

## Gyakori kérdések

**Kell fizetnem érte?** A bővítmény ingyenes (MIT licenc). Csak az AI-szolgáltató használatáért fizethetsz, ha fizetős kulcsot adsz meg — de Gemini/Groq ingyenes kerettel is működik.

**Elvesznek a beállításaim frissítéskor?** Nem, ha a régi mappát felülírod és a ↻ ikonnal frissítesz. Ha eltávolítod és újratelepíted, igen — ezért csinálj előtte **Backupot**, és utána töltsd vissza.

**Tudok közben más fülön dolgozni?** Igen (4.4.0-tól). Az agent a saját, rögzített lapján dolgozik a háttérben, nem követ téged, ha másik fülre/ablakra váltasz.

**Biztonságos megadni az API-kulcsom?** A kulcs a böngésződ helyi tárhelyén marad, és csak a választott szolgáltató felé megy. Nyílt forráskódú, így a kód ellenőrizhető. (A Backup-fájl viszont olvasható formában tartalmazza — azt kezeld bizalmasan.)

**Más böngészőben működik?** Chromium-alapú böngészőkben (Chrome, Edge, Brave). Firefoxban nem, mert a Manifest V3 + sidePanel + debugger API Chromium-specifikus.

---

*MultiChat Agent v4.6.6 · Nyílt forráskódú (MIT) · Készítette: Molnár Barna · Saját kulcs, saját modell, saját adat.*
