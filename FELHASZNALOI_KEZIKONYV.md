# Mila: felhasználói kézikönyv

**Licenc:** MIT (nyílt forráskódú) · **Böngésző:** Chrome és más Chromium-alapú böngészők (Edge, Brave) · English version: [USER_GUIDE.md](USER_GUIDE.md)

## 1. Mi ez?

A Mila egy Chrome-bővítmény, amely az oldalsávba tesz egy AI-asszisztenst. Két módja van:

- **Chat:** beszélgetés a kiválasztott modellel, képpel, PDF-fel, szövegfájllal.
- **Agent:** a Mila átveszi egy böngészőlap kezelését. Kattint, gépel, görget, navigál, olvas, fájlt tölt le és fel, és így elvégzi a feladatot egy webes admin felületen (webshop, hirdetéskezelő, CRM).

A saját API-kulcsodat használod. A kérések a böngésződből közvetlenül a választott szolgáltatóhoz mennek, nincs köztes szerver. Ingyenes keretű szolgáltatóval (Gemini, Groq, OpenRouter ingyenes modellek) pénz nélkül is használható.

## 2. Telepítés

1. Töltsd le a legfrissebb kiadást a [Releases](https://github.com/deltafly/MILA/releases) oldalról (`mila-dev-….zip`), és csomagold ki egy állandó mappába.
2. Nyisd meg a `chrome://extensions/` oldalt, és kapcsold be jobb fent a **Fejlesztői módot**.
3. Kattints a **Kicsomagolt elem betöltése** gombra, és válaszd ki a kicsomagolt mappát.
4. Kattints a Mila ikonjára: megnyílik az oldalsáv.

A kiadásban két csomag van. A `mila-dev` a teljes verzió. A `mila-store` a Chrome Web Store-ba szánt változat: abból hiányzik a `run_js` eszköz (lásd 5. fejezet), minden más azonos.

### Frissítés úgy, hogy semmi ne vesszen el

A beállításaid (kulcsok, skillek, rutinok, beszélgetések) a böngésző helyi tárhelyén vannak, és megmaradnak, ha:

1. az új fájlokat **ugyanabba a mappába** csomagolod ki, felülírva a régieket,
2. majd a `chrome://extensions/` oldalon a Mila kártyáján a **↻** ikonra kattintasz.

Ha eltávolítod a bővítményt, vagy másik mappából töltöd be, a tárhely kiürül. Ilyenkor előbb készíts mentést (9. fejezet), és telepítés után töltsd vissza.

## 3. Első indítás

Ha még nincs kulcsod, egy vezetett panel segít: válassz Gemini vagy Groq szolgáltatót, a linken hozz létre egy ingyenes kulcsot, és illeszd be. A Mila első indításkor megkérdezi, hogyan szólítson (kihagyható).

A felület **Egyszerű nézetben** indul. Itt csak ingyenes kerettel induló, agentként jól használható modellek látszanak: Gemini 3.5 Flash-Lite, Gemini 3.1 Flash-Lite, Groq Qwen 3.8 27B és az OpenRouter Free router. A modellsáv jobb szélén lévő gombbal **Haladó nézetre** válthatsz, ott minden szolgáltató és modell elérhető.

### Szolgáltatók

| Szolgáltató | Ingyenes keret | Kulcs formája |
|---|---|---|
| Google Gemini | van | `AIza…` |
| Groq | van | `gsk_…` |
| OpenRouter | a `:free` modellekhez van | `sk-or-…` |
| Anthropic (Claude) | nincs | `sk-ant-…` |
| OpenAI | nincs | `sk-…` |
| xAI Grok | nincs | `xai-…` |
| DeepSeek | nincs (olcsó) | `sk-…` |
| Saját végpont (LM Studio, Ollama vagy más OpenAI-kompatibilis szerver) | helyi futtatásnál ingyenes | opcionális |

Azt, hogy egy modell lát-e képet, a Mila modellenként tudja. Az OpenRouter modellekhez naponta letölti az élő katalógust, így az új modellek is jó jelölést kapnak. A PDF-et natívan az Anthropic és a Gemini olvassa.

Kezdéshez a Gemini Flash-Lite vagy a Groq ajánlott. Ha egy feladat ingyenes modellel nem megy, fillérekért megbízhatóbb a Claude Haiku 5.5, vagy OpenRouteren egy olcsó, eszközhívásra képes modell.

## 4. Chat

**📋 Feladat-sablonok** (felső sáv): az aktuális oldalhoz illő kész feladatok (pl. „Shoprenter: ár átírása”), a mentett promptjaid és a bármely oldalon használható feladatok. A `{{név}}` formájú részeket egy kis űrlap kéri be, utána a feladat Agent módban az inputba kerül; a Küldéssel indítod. A **➕ Aktuális mentése** az inputot saját promptként menti, ebben is lehet `{{név}}`.

1. Fent válaszd ki a szolgáltatót és a modellt.
2. Csatolhatsz fájlt a 📎 gombbal, behúzással vagy vágólapról (kép, PDF, TXT, MD, CSV, JSON).
3. A 📄 gomb az aktuális lap szövegét adja a beszélgetéshez.
4. Írd be az üzenetet, és nyomj Entert.

A beszélgetések automatikusan mentődnek (alapból a legutóbbi 20, a ≡ gomb alatt). Új beszélgetést a ＋ gombbal kezdhetsz, a ⤓ gombbal Markdown-fájlba exportálhatod az aktuálisat. A ✨ prompt-könyvtárba elmentheted a gyakran használt utasításaidat.

## 5. Agent

1. Nyisd meg azt a lapot, amin a Mila dolgozzon.
2. Az oldalsávban kapcsolj **Agent** módra. Fent megjelenik a cél-lap címe: ezt a lapot fogja kezelni.
3. Írd le a feladatot konkrétan, például: *„A Kanapé Arbor termék SEO-leírását írd át erre: …, és mentsd el.”*
4. A Mila lépésenként dolgozik, és minden lépést látsz. A **Stop** gombbal bármikor leállíthatod.

Indítás után a Mila a saját lapján marad. Közben nyugodtan dolgozhatsz más fülön vagy ablakban, nem követ téged.

### Hogyan látja a lapot?

A Mila egy számozott listát kap a lap kattintható és írható elemeiről, a nevükkel és az állapotukkal együtt (például be van-e pipálva egy jelölőnégyzet), szükség esetén képernyőképpel. Ha egy felugró ablak (modál) van nyitva, annak az elemei kerülnek a lista elejére, mert a háttér addig úgysem kezelhető.

Minden kattintás, gépelés és navigáció után rövid visszajelzést is kap: változott-e a cím, nyílt-e felugró ablak, jelent-e meg hiba- vagy sikerüzenet, és megváltozott-e a lap. Így nem kell minden lépés után újra végignéznie az egész oldalt.

### Eszközök

| Eszköz | Mire jó |
|---|---|
| `get_page_state` | A lap elemlistája és szükség esetén képernyőkép |
| `click`, `type`, `scroll` | Kattintás, gépelés, görgetés egy számozott elemen |
| `fill_form` | Több mező kitöltése egy lépésben, utána igény szerint a Mentés gomb: mezőnkénti modellhívás helyett egy |
| `widget_set` | Makacs mezők beállítása a lap saját motorján keresztül: szövegszerkesztők (CKEditor 4/5, TinyMCE), kibővített legördülők (Chosen, Select2), rejtett vagy React-vezérelt mezők, jelölőnégyzetek. Az oldalállapot felsorolja az ilyen rejtett szerkesztőket és legördülőket (az opcióikkal), így a Mila egy lépésben beállíthatja őket |
| `navigate`, `go_back` | Új cím megnyitása, vissza |
| `read_text` | A lap teljes szövege (összefoglaláshoz, adatkinyeréshez) |
| `read_structured` | A lap táblázatai sorokként (adatkinyeréshez, exporthoz) |
| `download` | Fájl letöltése a Letöltések mappába |
| `upload_file` | Az általad csatolt fájl feltöltése egy weboldali fájlmezőbe |
| `save_data` | Kinyert adat mentése CSV- vagy JSON-fájlba (Excelben is jól nyílik) |
| `list_folder` | A kijelölt munkamappa tartalma |
| `deep_click`, `deep_type`, `press_key` | Natív egér- és billentyűesemények nehéz oldalakhoz (más domainről beágyazott keret, Shadow DOM) |
| `wait` | Várakozás betöltésre |
| `request_human` | Átadás neked (bejelentkezés, ellenőrzés, döntés) |

A fájl- és adateszközöket (`read_structured`, `save_data`, `download`, `upload_file`, `list_folder`) a Mila csak akkor küldi el a modellnek, ha a feladat fájlról, exportról vagy táblázatról szól, vagy ha a modell a `more_tools` eszközzel kéri őket. Minden modellhívás az összes eszköz leírását viszi, így a ritkán kellők elhagyása minden hívást olcsóbbá tesz.
| `done` | A feladat lezárása összefoglalóval |
| `run_js` | Saját JavaScript futtatása a lapon. **Csak a `mila-dev` csomagban**; a Web Store szabályai tiltják a modell által írt kód futtatását |

### Ha neked kell közbelépned

A Mila nem old meg captchát, nem jelentkezik be helyetted, és nem fizet. Ilyenkor megáll, hangjelzést és értesítést küld, és a chatben megjelenik egy **Megoldottam, folytasd ▶** gomb. Intézd el a lépést a lapon, kattints a gombra, és a Mila onnan folytatja.

A magától elmúló Cloudflare-ellenőrzést („Egy pillanat…”) kivárja. Az interaktív „Nem vagyok robot” jelölőt rád hagyja.

### Védőkorlátok

- **Visszafordíthatatlan lépés:** ha a Mila törlés, küldés vagy fizetés jellegű gombra kattintana, előbb rákérdez. A figyelt szavak listáját a Beállításokban szerkesztheted.
- **Oldalszabály:** megadhatod, mely oldalakon dolgozhat az agent (engedélyező vagy tiltó lista).
- **Elakadás:** ha a Mila ugyanazt ismétli eredmény nélkül, vagy egy oldalon sokat kattintgat haladás nélkül (12 kattintásnál figyelmeztet, 30-nál leáll), irányt vált vagy kontrolláltan megáll. Egy futás legfeljebb 80 lépésig tart (állítható).
- **Havi keret:** a Beállításokban megadhatsz egy becsült havi forintkeretet. Ha eléri, a Mila nem indít új futást. Alapból nincs keret.

### Terv mód és csendes mód

- **🗺 Terv:** a Mila előbb 3-6 lépéses tervet ír, és csak a jóváhagyásod után kezd dolgozni.
- **🔇 Csendes:** a lépések helyett csak egy állapotsor és a végeredmény látszik. A hibák és az átadások ilyenkor is megjelennek.

### A sárga sáv

Futás közben a Chrome sárga sávot mutat: *„Mila started debugging this browser”*. Ez azért van, mert a Mila a Chrome fejlesztői protokollján keresztül a háttérben lévő lapról is tud képet készíteni és natív eseményeket küldeni. A Chrome nem engedi elrejteni. A futás végén (hiba vagy leállítás után is) eltűnik.

### Fájlok

- **Letöltés:** kérd meg a Milát, például *„töltsd le a termékképet”*. A fájl a Letöltések mappába kerül.
- **Feltöltés:** csatold a fájlt a 📎 gombbal, majd kérd: *„töltsd fel a csatolt képet a termékhez”*. A Mila a fájlválasztó ablak megnyitása nélkül teszi a mezőbe. Csak az általad csatolt fájlt tudja feltölteni.
- **Munkamappa:** a 📁 gombbal kijelölhetsz egy mappát. A Mila látja a benne lévő fájlokat, onnan is tud feltölteni, és a `save_data`-val mentett fájlokat oda is elmenti.

Ha a feltöltőmező egy más domainről beágyazott keretben van, a feltöltés nem működik; ilyenkor a Mila egyértelmű hibát ad.

## 6. Rutinok: egyszer megmutatod, utána magától megy

Egy sikeres agent-futás után megjelenik a **💾 Mentés rutinként** gomb. A mentett rutin a felvett lépéseket játssza vissza **modellhívás nélkül**, így gyors és ingyenes.

- **Változók:** a beírt szövegekből változó lesz. Futtatáskor a Mila megkérdezi az értékeket, és ha kéred, megjegyzi őket legközelebbre.
- **Önjavítás:** ha az oldal megváltozott, és egy lépés eleme már nem található, a Mila arra az egy lépésre bekapcsolja az AI-t. A futás végén felajánlja, hogy a javított lépést elmenti a rutinba.
- **Kezdőoldal:** ha a rutin nem oldalmegnyitással kezdődik, és épp másik oldalon állsz, a Mila előbb megnyitja azt az oldalt, ahol felvetted.
- **Tömeges futtatás CSV-ből:** a rutin előnézetében a **📄 Tömegesen CSV-ből** gomb a táblázat minden sorára lefuttatja a rutint (például 200 termék árára). A táblázatot Excelből CSV-ként mentsd; az első sor a fejléc, a `;` és a `,` elválasztó is jó. A Mila javasolja, melyik oszlop melyik mezőbe kerüljön; ezt átállíthatod, vagy megadhatsz egy minden sorra érvényes fix értéket. Ha van `url` oszlop, minden sor a saját oldalán indul (például a termék szerkesztő linkjén). Az összes sor előtt érdemes a **Csak az első sor (próba)** gombbal kipróbálni. A sorok modell nélkül futnak; csak egy elakadt lépésnél hív AI-t, és csak ha ezt bekapcsolva hagyod. A végén összesítőt kapsz, és letöltheted a táblázatot soronként `mila_status` és `mila_error` oszloppal. A „lefutott” azt jelenti, hogy minden lépés végrehajtódott; néhány eredményt érdemes az oldalon is megnézni.
- **Könyvtár:** a 🔁 gomb alatt futtathatod, törölheted, importálhatod és exportálhatod a rutinokat.
- **Ütemezés:** a könyvtárban a ⏰ gomb nyitja az ütemezés űrlapját. Kiválasztod a napokat és az időpontot, és azt, hogy **Futtatás magától** vagy **Csak emlékeztető**.
  - Az ütemezett futás egy háttérlapon megnyitja a kezdőoldalt, a változók mentett alapértékével visszajátssza a lépéseket, és a végén értesítést küld. Ha egy lépés elakad, a lap nyitva marad, hogy megnézhesd; sikernél bezárul.
  - Modellt csak akkor hív, ha bepipálod az **AI-javítás, ha egy lépés elakad** kapcsolót. A törlés/küldés jellegű lépéseket kihagyja, hacsak az űrlapon nem engedélyezed őket.
  - A **▶ Próbafutás most** ugyanígy azonnal lefuttatja, az ütemezés módosítása nélkül.
  - Csak akkor fut, ha a Chrome nyitva van. Ha az időpontban zárva volt, a következő indításkor egyszer pótolja (12 órán belül). A könyvtár mutatja az ütemezést és az utolsó eredményt.
- **Ellenőrzött mentés:** az utolsó mentés-kattintás előtt a Mila pillanatképet vesz a lap szövegéről, a futás végén új siker- vagy hibaüzenetet keres, és visszaolvassa a beírt mezőket. Ha az oldal hibát jelez (pl. „az ár kötelező”), a futás elakadtnak számít; különben az üzenet jelzi, hogy a mentés **ellenőrizve** van-e. Tömeges futásnál a riport és az eredmény-CSV (`mila_check` oszlop) mutatja, mely sorok ellenőrzöttek.
- **Előzmények:** a könyvtárban a **📜 Előzmények** gomb listázza a kézi, tömeges, ütemezett és próbafutásokat (az utolsó 300-at): mikor futott, végigment-e, hol akadt el, hány AI-hívás kellett és nagyjából mennyibe került, rutinonként összesítve is. A **⬇ CSV** letölti. Ha egy rutin legalább kétszer egymás után elakadt, a listában és az értesítésben ⚠️ jelzi: az oldal valószínűleg megváltozott, érdemes újra felvenni.

## 7. Skillek: tudás egy-egy oldalhoz

A skill egy Markdown-jegyzet az agentnek egy adott oldalhoz: hol vannak a gombok, mi a munkafolyamat, mire kell figyelni. Ez a legnagyobb minőségjavulás egy olyan admin felületen, amit rendszeresen használsz.

Létrehozás: **⚙ Beállítások → Skillek → + Új skill**.

| Mező | Jelentés |
|---|---|
| Név | A skill neve |
| Match | URL-részlet, amire illeszkedik (például `myshoprenter.hu`). A `*` minden oldalra illeszkedik |
| Leírás | Rövid leírás |
| Nyitó gondolat | Egy-két mondat, amit a Mila a munka elején olvas el, és végig szem előtt tart (kötelező) |
| Tartalom | A részletes jegyzet Markdownban |

A skill az induló lapra illeszkedve töltődik be, és akkor is, ha a Mila futás közben egy olyan oldalra navigál, amire egy skill illeszkedik.

### Példa

**Név:** Shoprenter admin · **Match:** `myshoprenter.hu`

**Nyitó gondolat:** A változás csak a jobb felső „Mentés” gomb után él. Minden fülváltás után nézd meg újra a lapot.

**Tartalom:**

```markdown
## Termék szerkesztése
1. Termékek → kattints a termék nevére.
2. Fülek: Alapadatok, Részletes, SEO, Variációk.
3. A leírás CKEditor: widget_set-tel töltsd ki.
4. Mentés: jobb felső "Mentés" gomb.

## Képkezelő
- Felugró ablakban nyílik; a kép kiválasztása után a "Beszúrás" gomb zárja be.
```

Írd bele a saját boltod pontos feliratait és a gyakori munkafolyamataidat. Ha a Mila valahol téved, a futásnaplóból (8. fejezet) látod, hol, és abból pontosíthatod a skillt.

### Beépített webshop-skillek

A Mila négy skillt hoz magával webshop-adminokhoz: **Shoprenter**, **UNAS**, **WordPress / WooCommerce** és **MCOS** (dajkashop). Ezek valódi munkából születtek, nem a súgóoldalakból: melyik cím melyik képernyőt nyitja, melyik mező CKEditor, Chosen vagy TipTap, hogy hívják a Mentés gombot és mi jelzi a sikeres mentést, és azok a csapdák, amelyek korábban adatot vittek el (például a Shoprenter listaoldali űrlapja, ami egy egész oldalnyi sort töröl, vagy az importmódok, amelyek minden, a fájlban nem szereplő terméket törölnek).

- Csak olvashatók, és frissítéskor cserélődnek. A saját jegyzeteid a saját skilljeidbe kerülnek (a tanuló skillek is oda írnak), így a tiédből semmi nem íródik felül.
- A Shoprenter és az MCOS a legrészletesebb. Az UNAS a menüket, bannereket, szövegeket és az importot fedi, a termékszerkesztőt nem; a WooCommerce főleg általános wp-admin tudás. A többit a tanuló skillek pótolják munka közben.
- Kikapcsolás: **⚙ Beállítások → 🧠 Skillek → Beépített webshop-skillek**.
- A Match mezőben több részletet is megadhatsz `|`-lel elválasztva; bármelyik egyezése elég.

### Tanuló skillek

Egy nehéz futás után (legalább öt modellhívás, vagy elakadás) a Mila egy extra, rövid modellhívással jegyzetet javasol az oldalról: hol van egy vezérlő, melyik mező szövegszerkesztő vagy kibővített legördülő és melyik `widget_set` működött, mi jelzi a sikeres mentést. Soronként jelölőnégyzettel kapod meg; a **Mentés a skillbe** a bepipáltakat az oldal skilljébe írja a `## Learned notes` szakaszba (skill-mappa esetén a `SKILL.md`-be). Ha az oldalhoz még nincs skill, létrehoz egyet, a Match az oldal címe lesz.

- A kattintásod nélkül semmi nem mentődik, és az e-mail-címet, kulcs-szerű karaktersort vagy hosszú számot tartalmazó sorok kimaradnak.
- Ugyanaz a jegyzet kétszer nem kerül be; a szakasz az utolsó 30 jegyzetet tartja meg.
- Kikapcsolás: **⚙ Beállítások → 🤖 Agent → Tanuló skillek**.

### Skill-mappa: skillek fájlként

A **⚙ Beállítások → Skillek → 📁 Skill-mappa kiválasztása…** gombbal kijelölhetsz egy mappát a gépeden. Onnantól minden skill egy almappa, benne egy `SKILL.md` fájllal:

```
skilljeim/
  shoprenter-admin/SKILL.md
  wordpress/SKILL.md
```

- A mappa túléli a Mila újratelepítését és a böngésző törlését, és tarthatod szinkronizált mappában (OneDrive, Google Drive) vagy gitben is.
- A `SKILL.md`-t bármilyen szövegszerkesztővel szerkesztheted. A Mila minden agent-futás elején beolvassa a mappát, így a módosítás a következő feladatnál már él.
- Csatlakoztatáskor a Milában már meglévő skillek kiíródnak a mappába. Ha a Milában törölsz egy skillt, a `SKILL.md`-je is törlődik (a mappában lévő saját fájljaidhoz nem nyúl).
- A Chrome újraindítása után újra engedélyt kérhet: kattints a Beállításokban a **🔓 Újracsatlakozás** gombra. Addig a Mila az utolsó másolattal dolgozik.

A `SKILL.md` formátuma ugyanaz, mint a lenti `.md` exporté, így egy skillt a mappája átmásolásával is megoszthatsz.

### Megosztás

A skillek `.md` fájlként exportálhatók és importálhatók (egyenként vagy egy csomagban). A fájl elején frontmatter van (`name`, `match`, `description`, `openingThought`), utána a tartalom. Egy fájlban több skill is lehet, a `<!-- ===SKILL=== -->` sor választja el őket. Importáláskor a meglévő skilljeid megmaradnak.

## 8. Beállítások

A ⚙ gomb nyitja. Az oldal öt fülre oszlik (a cím megjegyzi a fület, pl. `options.html#skills`):

| Fül | Mi van rajta |
|---|---|
| **🔑 Szolgáltatók és kulcsok** | Legfelül a **🩺 Minden rendben?** ellenőrzés: ingyenes modellista-hívással nézi a kulcsokat, a kiválasztott modellt, az MCP-companiont, a skill-mappát, az ütemezett rutinokat és a tárhelyet, és megmondja, mit kell javítani. Alatta: API-kulcsok szolgáltatónként (a ✓ mutatja, melyik van beállítva), az ingyenes kerettel induló szolgáltatók, és két lenyitható rész: saját, OpenAI-kompatibilis végpont és a modellisták (a **Lekérdez** gomb lekéri az elérhető modelleket, és kiszűri az agentként nem használhatókat) |
| **🤖 Agent** | Kiegészítő rendszerprompt, max lépés futásonként, havi keret; az agent oldalszabálya és a visszafordíthatatlan lépések szólistája; MCP-szerverek (kísérleti, lásd 10. fejezet); lenyitható: motor / optimalizálás (token-takarékossági kapcsolók és egy opcionális OpenRouter-útvonal) |
| **🧠 Skillek** | Skillek és a skill-mappa (7. fejezet) |
| **📊 Használat és napló** | Havi használat, átlagos token futásonként, futásnapló (JSON-export hibakereséshez) és **🐞 Hibajelentés** |
| **💾 Mentés és adatok** | Mentés fájlba és visszatöltés, az összes beszélgetés törlése |

Az alsó sáv az első két fület menti: jelzi, ha valami nincs mentve, és a **Ctrl+S** is ment. Ha mentetlen változással zárnád be az oldalt, a böngésző előbb rákérdez. A skillek, a napló és a mentés a saját gombjaikkal mentenek.

## 9. Biztonsági mentés

**⚙ Beállítások → 💾 Mentés és adatok:**

- **Mentés fájlba:** JSON-fájl a kulcsokkal, modellistákkal, rendszerprompttal és a saját skilljeiddel; ha bepipálod, a beszélgetésekkel is.
- **Visszatöltés fájlból:** visszaállítja a beállításokat, a skilleket pedig hozzáadja a meglévőkhöz.

Ha a fájl biztonsági beállítást változtatna (saját végpont, kiegészítő rendszerprompt, oldalszabály, írás-kapu, MCP, API-kulcsok), vagy skilleket hozna, a Mila előbb listázza a változásokat, és csak jóváhagyás után tölti vissza.

A mentésfájl **titkosítás nélkül tartalmazza az API-kulcsaidat**. Ne tedd megosztott helyre, és ne küldd el e-mailben.

A rutinokat a 🔁 könyvtárban külön exportálhatod.

A **🐞 Hibajelentés** (az oldalsávban minden agent-futás után, és a Használat és napló fülön) egy JSON-fájlt ment a Letöltésekbe: verzió, állapot-ellenőrzés, beállítások kulcsok nélkül, az utolsó három futás, a rutin-előzmények, a rutinok és skillek listája, és a felület hibaüzenetei. Kitakarja a kulcsokat, tokeneket, e-mail-címeket, telefonszámokat, és kihagyja a képernyőképeket. A feladat szövege és az oldalakról olvasott részletek benne lehetnek, ezért küldés előtt nézz bele.

## 10. Claude vagy más MCP-kliens vezérelheti a Milát

Az MCP-companion (a repóban `companion/`, a kiadások mellett `mila-mcp-companion.zip`) egy kis helyi szerver. Az MCP-kliensed indítja; te az oldalsávban bekapcsolod a 🔌 hidat (vagy bepipálod: **Beállítások → 🤖 Agent → Automatikus csatlakozás, amíg az oldalsáv nyitva van**). A kártya tetején az állapotsor mutatja, csatlakozva van-e éppen a Claude, és ha nincs, mi hiányzik. A híd csak nyitott oldalsávval működik. Ezután a kliens a Mila eszközeivel dolgozik a böngésződben.

- **Claude Code:** `claude mcp add mila -- node C:\MILA\companion\server.js`. **Claude Desktop:** a szerver a konfigurációba, utána újraindítás.
- **Párosítás (egyszer):** futtasd a `node C:\MILA\companion\server.js --print-token` parancsot, és a kiírt titkot másold be: **Beállítások → 🤖 Agent → Párosító titok**. A companion csak az ezt ismerő Milát fogadja, a Mila pedig csak a valódi companiont, így se egy másik bővítmény, se egy ugyanazon a porton figyelő program nem tud közéjük állni.
- **Lapok:** az eszközök az aktív lapon dolgoznak, hacsak a Claude nem választott lapot a `switch_tab` vagy `open_tab` eszközzel (`list_tabs` listázza őket); az a lap marad a cél akkor is, ha közben máshová kattintasz.
- **Jóváhagyás:** a `save_site_note` és a törlés/küldés jellegű lépéseket tartalmazó `run_routine` előbb rákérdez az oldalsávban.
- Az oldaleszközök (`get_page_state`, `fill_form`, `widget_set`…) mellett a kliens a Mila mentett tudását is megkapja: a `get_site_notes` az aktuális oldal skilljeit adja, a `save_site_note` jegyzetet ír a skilledbe, a `list_routines` és a `run_routine` a mentett rutinjaidat modell nélkül futtatja, mentés-ellenőrzéssel. A `save_routine` rutinként menti a munkamenetet.
- Weboldal nem tud a helyi hídra csatlakozni. Részletek: `companion/README.md`.

## 11. Tippek

- **Adj skillt** a rendszeresen használt admin felületeidhez.
- **Légy konkrét.** „Emeld a kampány napi keretét 10%-kal” jobb, mint „optimalizáld a fiókot”.
- **Ami ismétlődik, legyen rutin.** Egyszer végigviszed agenttel, utána modell nélkül fut.
- **Ingyenes modellel próbáld ki, erősebbel futtasd élesben,** ha a feladat bonyolult.
- **Figyeld a lépéseket.** Ha rossz irányba indul, állítsd le, és pontosíts.

## 12. Korlátok

- Az agent megbízhatósága modellfüggő. A kisebb ingyenes modellek néha hibás eszközhívást adnak.
- Képet és PDF-et csak az ezt támogató modellek olvasnak.
- A sárga hibakereső-sávot a Chrome nem engedi elrejteni.
- Fejlesztői módban telepített bővítményre a Chrome időnként figyelmeztet. Ez normális.
- Firefoxban nem működik: az oldalsáv és a hibakereső API Chromium-specifikus.

## 13. Gyakori kérdések

**Kell fizetnem?** A Mila ingyenes. Csak a szolgáltatónak fizetsz, ha fizetős kulcsot használsz; Gemini és Groq ingyenes kerettel is működik.

**Hová kerül az API-kulcsom?** A böngésződ helyi tárhelyére, és csak a választott szolgáltatóhoz megy. A kód nyílt, ellenőrizhető. Részletek: [PRIVACY.md](PRIVACY.md).

**Elvesznek a beállításaim frissítéskor?** Nem, ha a régi mappát írod felül és a ↻ ikonnal frissítesz (2. fejezet).

**Dolgozhatok közben más fülön?** Igen. A Mila a saját lapján marad.

**Miért kérdez rá egy gombra?** Mert visszafordíthatatlannak tűnt (törlés, küldés, fizetés). Ha engeded, megnyomja; ha nem, más utat keres vagy rád hagyja.

---

*Mila · MIT licenc · Készítette: Molnár Barna*
