# Changelog

## 4.34.0 — Görgetés belső dobozokban, jelzett lista-vágás, élő híd-állapot
- **Görgetés ott is, ahol nem maga a lap gördül.** Sok admin felületen a táblázat saját dobozban gördül; a `scroll` eddig csak a lapot mozdította, így a lista vége nem volt elérhető. Most a lap után a legnagyobb látható doboz gördül, nyitott modálnál a modál tartalma, az új `index` paraméterrel pedig bármelyik panel (iframe-ben is), amelyik az adott elemet tartalmazza.
- **A görgetés megmondja, történt-e valami:** `moved`, a gördített doboz helyzete és vége (`container`), a lista végén pedig egy megjegyzés, hogy arra már nincs tovább. Így a modell nem görget körbe-körbe.
- **Jelzett vágás.** Ha 150-nél több elem látható egyszerre, a lapállapot `truncated: {omitted, hint}` mezője megmondja, hány maradt ki. Eddig ez jelzés nélkül történt.
- **Élő híd-állapot** a Beállítások → Agent fülön: csatlakozva, zárva az oldalsáv, nem fut a companion, nincs rácsatlakozva, vagy hiányzik a párosító titok.
- Companion 0.3.1: a `scroll` új `index` paramétere MCP-n is.
- Tesztek: új „panel scroll” forgatókönyv (`panel.html`), a híd állapotsora az MCP-forgatókönyvben; `SHARD=1/2` a párhuzamos futtatáshoz.

## 4.33.0 — A lapállapot jelzi a látható részen kívüli elemeket
- **Görgetési jelzés a lapállapotban.** A `get_page_state` szándékosan csak a látható rész elemeit sorolja fel. Eddig viszont nem szólt arról, ha a lap többi részén van még kattintható elem, így kis ablakban vagy egy hosszú lap tetején a modell (és MCP-n a Claude Code) üresnek hihette a lapot. Most az állapotban `offscreen: {above, below, hint}` mutatja, hány elem van a látható rész fölött és alatt, és hogy görgetni kell. Agentnél, MCP-n és a tömörített állapotban is.
- Tesztek: új „offscreen” forgatókönyv (`tall.html`): a hajtás alatti link nincs a listában, a jelzés `below >= 1`, legörgetés után a link megjelenik, és a jelzés eltűnik.

## 4.32.0 — A 4.31-ben nyitva maradt három biztonsági pont
- **Írás-kapu Enterre, beküldésre és koordinátás kattintásra.** A `press_key` Enter, a `type` beküldéssel és a `deep_click` eddig megkerülte a jóváhagyást. Most a Mila megnézi, mit indítana el a lépés (a fókuszban lévő mező űrlapjának beküldő gombja, űrlap nélküli szerkesztőnél a közeli „Küldés” gomb, illetve a pont alatti elem), és ha az törlés, fizetés, rendelés, átutalás vagy e-mail-küldés, előbb rákérdez. Az AI-chatoldalak „Send message” gombja nem kérdez minden alkalommal.
- **Mentés visszatöltése.** Ha a fájl biztonsági beállítást változtatna (saját végpont és fejlécei, kiegészítő rendszerprompt, oldalszabály, írás-kapu, MCP-szerverek és -híd, API-kulcsok) vagy skilleket hozna, a Mila előbb listázza, és csak jóváhagyás után ír; Mégse esetén semmi nem változik.
- **Szövegszerkesztőbe írt HTML** (CKEditor, TinyMCE, TipTap; agentnél, MCP-n és rutin-visszajátszásnál is): csak tartalom-formázás marad (bekezdés, címsor, lista, táblázat, link, https kép); szkript, eseménykezelő, iframe, űrlap, stílus és `javascript:`/`data:` link kimarad, így egy oldalba rejtett utasítás nem ültethet tárolt XSS-t a webshopba.
- Tesztek: a „security guards” forgatókönyv mindhármat ellenőrzi.

## 4.31.0 — Biztonsági javítások, hibajelentés, állapot-ellenőrzés, több lap MCP-n
**Biztonság** (független kódátvizsgálat alapján; tesztek: „security guards” és a bővített MCP-forgatókönyv):
- **MCP-párosítás:** a companion (0.3) és a Mila HMAC-kel igazolja egymást egy helyi titokkal (`node server.js --print-token`). Eddig bármely telepített bővítmény vagy helyi program feliratkozhatott a hívásokra, hamis eredményt küldhetett (sorszámozott hívás-azonosítók), és a 8766-os portot elfoglaló program vezérelhette a böngészőt. Most a hívás-azonosító véletlen, a `/health` is szűrt.
- **Prompt-injekció:** a rendszerprompt kimondja, hogy az oldal, az eszközeredmény és a skill tartalma adat, nem utasítás. Másik webhelyre vivő, sok adatot hordozó címhez (`navigate`) és a munkamappából való feltöltéshez jóváhagyás kell. Az írás-kapu az átutalás/küldés szavakat is figyeli.
- **Markdown:** a válasz HTML-je tisztítva (nincs iframe, űrlap, `javascript:` link; távoli kép helyett link, mert a kép címe adatot vihetne ki). Szigorú CSP a bővítmény oldalaira.
- **Domainszabály** a hosztnévre illeszt (eddig a „bank.hu” átengedte a `https://evil.io/?bank.hu` címet). A skillek a címre illeszkednek, a lekérdezésre csak `?`, `#` vagy `=` mintával.
- **Tanult jegyzetek:** URL és az agentnek szóló utasítás nem lehet jegyzet; új skillnél a jegyzet nem lesz „mindig tartsd szem előtt” sor. MCP-ről érkező jegyzet és törlés/küldés jellegű rutin csak a felhasználó jóváhagyásával.
- **Ütemezett AI-javítás** csak szűk eszközkészlettel fut (nincs navigálás, feltöltés, letöltés, deep_*, run_js), a rutin saját lapján.
- A háttér csak a bővítmény saját oldalaitól fogad parancsot; MCP-szerver nem írhatja felül a beépített eszközöket; skill-azonosító escape a beállításokban.

**Új:**
- **🐞 Hibajelentés** egy kattintással (minden futás után és a Használat és napló fülön): verzió, állapot-ellenőrzés, beállítások kulcsok nélkül, utolsó futások, rutin-előzmények, felület-hibák; kulcsok, tokenek, e-mail-címek, telefonszámok és képek kitakarva.
- **🩺 Minden rendben?** (Szolgáltatók fül): kulcsok ingyenes listázó hívással, kiválasztott modell, frissítés, MCP-companion és párosítás, skill-mappa, ütemezések, tárhely, havi keret, javítási tippel.
- **Több lap MCP-n:** `list_tabs`, `switch_tab`, `open_tab`; a kiválasztott céllap marad, ha a felhasználó máshová kattint.

## 4.30.0 — Ellenőrzött mentés, feladat-sablonok, MCP Claude Code-hoz
- **🟢 Ellenőrzött mentés a rutinoknál.** Az utolsó mentés-kattintás előtt pillanatkép a lap szövegéről; a végén új siker- vagy hibaüzenet keresése és a beírt mezők visszaolvasása, modellhívás nélkül. Az oldal hibaüzenete (pl. „kötelező”) elakadásnak számít. A tömeges riport „N ellenőrizve” számot mutat, az eredmény-CSV-ben új `mila_check` oszlop van; kézi, ütemezett és MCP-futásnál az üzenet és az előzmények is jelzik.
- **🟢 Feladat-sablonok** (📋, a ✨ prompt-könyvtár helyén): oldalhoz illő kész feladatok Shoprenterhez, UNAS-hoz, WooCommerce-hez és MCOS-hoz (ár, készlet, leírás, rendelés-export), a saját promptok és általános feladatok; `{{változó}}` bekérése űrlapon, a feladat Agent módban az inputba kerül, a felhasználó indítja (`templates.json`).
- **🟢 MCP-companion 0.2 Claude Code-hoz** (forrás a repóban: `companion/`): új eszközök `fill_form`, `widget_set`, `get_site_notes`, `save_site_note`, `list_routines`, `run_routine`; a kliens kérte protokollverzió; használati utasítás az initialize-ban. Automatikus csatlakozás és port a Beállításokban.
- **🔒 Biztonsági javítás a helyi hídon:** eddig bármelyik megnyitott weboldal rácsatlakozhatott a 127.0.0.1-es hídra (CORS `*`), elvehette a tool-hívásokat és hamis eredményt küldhetett. Most a weboldal-kérések (`Origin` vagy `Sec-Fetch-Site` alapján) 403-at kapnak; teszt ellenőrzi egy valódi weboldalból is.
- **Felület keskeny oldalsávban:** a rutinlistában a hosszú név nem vágódik 5 betűre (két sorban fér ki), az ütemezés jelölőnégyzetei a szövegük mellett vannak, a modellválasztó nem lóg ki.
- **Tesztfuttató:** ha a böngésző menet közben összeomlott, a futtató eddig csendben, 0-s kóddal lépett ki (a CI-ben hamis zöld); most 3-as kóddal leáll és kiírja az okát. Ez magyarázza a 4.29-es „üres” tesztkört is.
- Tesztek: MCP-forgatókönyv (companion indítása, initialize/tools/list, oldalállapot, rutinlista, rutin futtatása ellenőrzéssel, skill-jegyzet írása és olvasása, weboldal elutasítása), elutasított mentés a tömeges tesztben, sablon-kitöltés.

## 4.29.0 — Olcsó-először, webshop-skillek, rutin-előzmények
- **🟢 Olcsó-először minden szolgáltatónál.** A futás a szolgáltató legolcsóbb, ismert árú modelljével indul, ha az legalább 3× olcsóbb a kiválasztottnál (és lát képet, ha a kiválasztott is). Elakadásnál, rate-limitnél vagy 14 modellhívás után a kiválasztott modell veszi át. Ismeretlen árú modellt nem választ. A token-mérleg mutatja a váltást. Eddig ez csak OpenRouteren, kézi beállítással ment. Kikapcsolható (Beállítások → Agent).
- **🟢 Beépített webshop-skillek:** Shoprenter, UNAS, WordPress/WooCommerce, MCOS, a `skills/<név>/SKILL.md` fájlokban, gyakorlati tapasztalatból (navigációs címek, CKEditor/Chosen/TipTap mezők, mentés és sikerüzenet, adatvesztő csapdák). Csak olvashatók, kikapcsolhatók (Beállítások → Skillek). A skill Match mezője `|`-lel több URL-részletet is elfogad.
- **🟢 Rutin-előzmények.** Minden kézi, tömeges, ütemezett és próbafutás egy sort kap (utolsó 300): eredmény, elakadás helye, idő, AI-hívások és becsült költség. 📜 Előzmények nézet rutinonkénti összesítéssel, CSV-export, és ⚠️ jelzés a listában és az értesítésben, ha egy rutin kétszer vagy többször egymás után elakadt. Az AI-javítás költsége mostantól a havi használatba is beszámít.
- **`widget_set` → `prosemirror`:** TipTap/ProseMirror szövegszerkesztő (pl. MCOS) beállítása HTML-lel; az oldalállapot jelzi az ilyen mezőket.
- Tesztek: két új forgatókönyv (olcsó-először váltással és a beépített skillek betöltése; rate-limit utáni túl nagy kérés → takarékos mód), az ütemezett forgatókönyv az előzményeket is ellenőrzi. Egységes LF sorvég a tárolóban (`.gitattributes`). 8 egymás utáni teljes körből 7 hibátlan, a 8. kimenet nélkül szakadt meg; újrafuttatva hibátlan.

## 4.28.0 — Tanuló skillek, ütemezett rutinok
- **🟢 Tanuló skillek.** Nehéz futás után (legalább 5 modellhívás vagy elakadás) egy rövid, eszköz nélküli modellhívás a futás naplójából tartós UI-jegyzetet javasol az oldalról (hol a vezérlő, melyik `widget_set` működött, mi jelzi a mentést). Soronként kivehető; jóváhagyás után az oldal skilljébe kerül egy `## Learned notes` szakaszba (skill-mappánál a `SKILL.md`-be), ha nincs skill, létrehoz egyet a host nevével. E-mail, kulcs-szerű karaktersor, hosszú szám kiszűrve; ismétlődés nincs; legfeljebb 30 jegyzet. A hívás költsége a havi használatba számít. Kikapcsolható (Beállítások → Agent). Élesen (Groq) kipróbálva: a widget-feladat után a két hasznos jegyzet a pontos `widget_set` op/target volt.
- **🟢 Ütemezett rutinok, valódi futással.** Eddig a ⏰ csak emlékeztetett. Most napok + időpont, és „Futtatás magától” vagy „Csak emlékeztető”. A háttér-worker egyszeri alarmot tesz a következő időpontra; futáskor egy háttérlapon megnyílik a futtató, az külön lapon visszajátssza a rutint a változók mentett alapértékével, rögzíti az eredményt, és értesít (elakadásnál a lap nyitva marad). AI-javítás és a törlés/küldés jellegű lépések csak az űrlapon engedélyezve. Kimaradt időpont (zárt Chrome) indításkor egyszer pótolva, 12 órán belül. „▶ Próbafutás most” az ütemezés módosítása nélkül. A régi napi/heti emlékeztetők emlékeztetőként maradnak.
- **Javítás:** ha rate-limit miatti modellváltás után a kérés túl nagy volt az új modellnek (pl. Groq 8000 TPM), a futás nyers 413-as hibával leállt; most takarékos módra vált és folytatja. Élesen előjött, élesen ellenőrizve.
- Tesztek: két új mock-forgatókönyv (tanuló skill: jegyzet-hívás eszköz nélkül, e-mail-sor kiszűrve, `SKILL.md` a host nevű mappában, nincs duplikáció; ütemezés: alarm a következő időpontra, próbafutás háttérlapon modellhívás nélkül, az alapérték mentődik, a futtató lap bezárul).

## 4.27.0 — Áttekinthető beállítások
A beállítások oldal eddig 13 kártya egymás alatt, egyetlen hosszú lista volt, a Mentés gomb a legalján.
- **Öt fül:** 🔑 Szolgáltatók és kulcsok · 🤖 Agent · 🧠 Skillek · 📊 Használat és napló · 💾 Mentés és adatok. A cím megjegyzi a fület (`#agent`, `#skills` …), a fülek nyilakkal is válthatók.
- **Mindig látható Mentés-sáv:** jelzi, ha van mentetlen változás, a Ctrl+S is ment, és bezáráskor a böngésző rákérdez, ha valami nincs mentve. Amíg nincs változás, a gomb inaktív.
- **Kevesebb zaj:** a ritkán kellő részek (saját végpont, modellisták, motor/optimalizálás) lenyithatók, a fejlécük rövid állapotot mutat (pl. „beépített listák”, „alapbeállítás”). Az „ingyenes” hosszú figyelmeztetése egy „Mit jelent az ingyenes?” lenyitóba került.
- **Kulcsok két oszlopban**, mellettük „✓ beállítva” jelzés. Az Anthropic-kulcs címkéje már nem állítja, hogy az agenthez kötelező (bármelyik szolgáltatóval működik).
- Az **Agent** fül elején egy helyen van a kiegészítő rendszerprompt, a max lépésszám és a havi keret (eddig három különböző kártyán).
- Javítva: a jelölőnégyzetek felirata új sorba csúszott; a „Beszerzés:” és az ajánlott-modell sor a kulcsok alatt szétesett; a szám- és legördülő mezők stílus nélküliek voltak; látható fókuszkeret billentyűzetes használathoz.

## 4.26.0 — Olcsóbb agent, skillek fájlként
Éles mérés (Groq, ingyenes keret), ugyanaz a feladat (terméknév + ár + mentés): a 4.25-ben 5-6 modellhívás és kb. 21 ezer input token, most 3 hívás és 7,4 ezer token (−65%). Mind az öt éles forgatókönyv zöld.
- **🟢 `fill_form`: egy hívás egy űrlap.** Több mező kitöltése és a Mentés egyetlen eszközhívásban. Eddig minden mező külön modellhívás volt, és minden hívás újraküldte a teljes kontextust. A rutinfelvétel a `fill_form`-ot mezőnkénti lépésekre bontja, így a rutinok és a CSV-futtatás ugyanúgy működnek.
- **🟢 Kisebb fix rész hívásonként (−27%).** A rendszerprompt nem sorolja fel újra az eszközöket (a leírásuk úgyis a tool-sémában megy), a leghosszabb leírások rövidebbek, a fájl- és adateszközök (`read_structured`, `save_data`, `download`, `upload_file`, `list_folder`) csak fájlos feladatnál mennek, vagy ha a modell a `more_tools`-szal kéri őket. 14,7 ezer helyett 10,8 ezer karakter hívásonként.
- **🟢 Prompt cache Claude-nál.** Felső szintű `cache_control` (a beszélgetés automatikusan cache-elődik) és töréspont a rendszerprompton (az eszközök és a prompt akkor is cache-ből jönnek, ha a régi elemlisták nyírása átírja az előzményt). A cache-olvasás az alapár tizede; a költségbecslés ezt számolja. A token-mérleg minden szolgáltatónál kiírja, mennyi jött cache-ből (a Groq is cache-el).
- **🟢 Rejtett widgetek az oldalállapotban.** A CKEditor/TinyMCE szövegszerkesztők és a rejtett/Chosen/Select2 legördülők eredeti mezője nem látszik az elemlistában, ezért a modell eddig vakon próbálkozott (az éles teszten egy futás 0 elemet látott, várakozni kezdett, és leállt). Most a `get_page_state` `widgets` mezőben felsorolja őket a felirattal, az opciókkal és kész `widget_set`-célponttal.
- **🟢 Skillek fájlként, skill-mappában.** Beállítások → Skillek → 📁 Skill-mappa: skillenként egy almappa `SKILL.md`-vel (frontmatter + Markdown). A mappa az igazság: túléli a Mila újratelepítését, szinkronizálható (OneDrive, Google Drive) vagy gitben tartható, és a szövegszerkesztőben végzett módosítást a következő agent-futás már használja. Csatlakoztatáskor a meglévő skillek kiíródnak; a törlés csak a `SKILL.md`-t viszi (a saját fájlokat a mappában nem). Ha a Chrome újraindítás után engedélyt kér, a Mila addig az utolsó másolattal dolgozik, és a közben végzett szerkesztés vagy törlés a következő szinkronnál kerül a mappába.
- A Groq néha feldolgozhatatlan kimenetet ad (400 `output_parse_failed`); ezt a Mila most újrapróbálja, mint a `tool_use_failed`-et. Az élesben elbukott AI-javítás oka ez volt.
- Angol felületen magyarul maradt leállási üzenetek (beragadás, túl drága futás, degenerált válasz, kimerült kvóta) lefordítva; a `STALE_INDICES` jelzés a modellnek angolul megy.
- A beállítások oldal másodlagos gombjai (Új skill, Import, Export, Frissítés…) eddig stílus nélküli fehér gombok voltak a sötét oldalon; most illeszkednek.
- Tesztek: új mock-forgatókönyv a skill-mappára (a böngésző saját fájlrendszere áll be valódi mappának: régi skill kiírása, csak fájlként létező skill eljut a modellhez, szerkesztés, törlés) és a `fill_form`-ra; a widget-forgatókönyv a `widgets` jelzésből veszi a célpontokat.

## 4.25.0 — Tömeges rutin CSV-ből, éles rutin-teszt, felületi javítások
- **🟢 Tömeges futtatás CSV-ből.** A rutin előnézetében a „📄 Tömegesen CSV-ből” gomb a táblázat minden sorára lefuttatja a rutint, modellhívás nélkül. Az Excelből mentett `;`-s és a `,`-s CSV is jó, idézőjeles mezővel együtt. A Mila javasolja, melyik oszlop melyik mezőbe kerüljön, ez átállítható, vagy adható fix érték minden sorra. Egy `url` oszlop esetén minden sor a saját oldalán indul. Van „Csak az első sor (próba)” gomb, leállítás futás közben, a végén összesítő és letölthető eredmény-CSV soronkénti `mila_status` és `mila_error` oszloppal. Elakadt lépésnél csak akkor hív AI-t, ha ez be van kapcsolva; az AI által talált új elem a következő sorokra azonnal él, a rutinba mentés a végén jóváhagyással történik. Visszafordíthatatlan lépéshez (pl. törlés) egyszer, előre kell engedélyt adni.
- **🟢 Éles rutin-teszt (Groq, ingyenes keret).** Az agent felveszi a futást, rutinként mentjük, majd CSV-ből három terméken fut, ebből egy oldal megváltozott elrendezésű. Mindhárom sor sikerült. A teszt két hibát hozott elő:
  - Az AI-javítás nem váltott modellt rate-limitnél, és a kiválasztott (épp limitált) modellel próbálkozott tovább. Most a fő agenthez hasonlóan szabad modellre vált, és csak ha nincs ilyen, akkor vár; túl nagy kérésnél takarékos módra vált.
  - A Groq „try again in 7m12.5s” várakozási idejét a Mila nem értette (12 mp-et várt). Most percet, másodpercet és ezredmásodpercet is olvas.
- **🟢 A rutin a saját kezdőoldalán indul.** Ha az első lépés nem oldalmegnyitás, és a lap máshol áll, a Mila előbb megnyitja a felvétel kezdő URL-jét.
- **🟢 Változók alapértéke.** A felvételkor beírt érték lesz a változó alapértéke; az előnézet a mező nevét mutatja `«v1»` helyett.
- A rutin-űrlapok (mentés, paraméterek, előnézet, tömeges futtatás) eddig stílus nélkül, középre zártan és dőlten jelentek meg; most rendes űrlapok. Az előnézetben dupla volt a számozás.
- Kontraszt: a kitöltött narancs gombokon a fehér felirat 3,1:1 volt; sötétebb árnyalattal 4,95:1. A törlés gomb és a beállítások lábléce is javítva.
- Angol felületen magyarul maradt oldalsáv-feliratok: Rutinok, Promptok, Bezár, Keresés, Export mind, Aktuális mentése, munkamappa, lapszöveg, MCP-híd, a legördülők és az üzenetmező akadálymentes neve.
- Rendszerüzenetekben a nevek és célok duplán escape-elve jelentek meg (`&quot;`).
- Tesztek: új mock-forgatókönyv (felvétel, mentés, CSV-futtatás modellhívás nélkül, idézőjeles mező) és élő forgatókönyv megváltozott elrendezésű sorral.

## 4.24.0 — Éles teszt Groq ingyenes kerettel: négy hiba javítva, takarékos mód
Az első éles próbán (Groq, Qwen 3.8 27B, ingyenes keret) a négy demó admin feladatból egy sikerült. A javítások után mind a négy sikerül, kevesebb lépésből.
- **🟢 Az átmeneti percenkénti keret nem „túl nagy kérés”.** A Groq „Limit 8000, Used 5200, Requested 4000” hibáját a Mila végleges hibának vette, és leállt. Most csak akkor „túl nagy”, ha egyetlen kérés meghaladja a keretet; különben kivárja, vagy másik modellre vált.
- **🟢 Modellváltás képlátóról szöveges modellre.** Rate-limit miatt a Qwenről a `gpt-oss-120b`-re váltva az előzményben maradt képernyőkép miatt a Groq elutasította a kérést. Képet nem látó modellnek most a képek helyén rövid jelzés megy.
- **🟢 Takarékos mód.** Ha egy kérés így is túl nagy (például egy 150 elemes oldal képpel), a Mila egyszer újrapróbálja kép nélkül és az első 40 elemmel, és a futás végéig így marad. A modell tudja, hogy takarékos módban van, és nem kattinthat olyan elemre, amit nem kapott meg (az első próbán vakon a #41-re kattintott).
- **🟢 Megjelent szöveg az `after`-ben.** A sikerüzenet sokszor sima bekezdés, nem `role=alert`, ezért a modell nem vette észre, hogy kész, és tovább ellenőrzött. Az akció utáni visszajelzés most a frissen megjelent szövegsorokat is tartalmazza (`new_text`), a prompt pedig azt, hogy ilyenkor zárja le a feladatot. A felugró ablakos feladat 17 helyett 6, az űrlapos 5 helyett 3 lépés.
- A Groq már nem kínálja a `llama-3.3-70b-versatile` modellt; kikerült a listából.
- Angol felületen magyarul maradt szövegek: az agent-napló (cím, elemek, kattintás, beírás, várakozás), a rate-limit és modellváltás üzenetei, a token-mérleg, a hibák, az agent-mód üdvözlése. A modellnek szóló maradék magyar szöveg (képernyőkép-jelzések, eszközhívás-formátum, hibaüzenetek) angolra.
- Tesztek: új mock-forgatókönyv a takarékos módra (413-as hiba, újrapróbálás kép nélkül, nem látott index elutasítása, `new_text`), és élő mód (`LIVE=szolgáltató/modell`, `tests/e2e/live-scenarios.mjs`), ami valódi modellel csak az oldal végállapotát ellenőrzi.

## 4.23.0 — Új kézikönyv, Pro-maradványok ki, opcionális havi keret
- **🟢 Új kézikönyv, a használat sorrendjében** (magyar és angol): mi ez, telepítés és frissítés, első indítás, chat, agent (hogyan látja a lapot, eszközök, átadás, védőkorlátok, terv és csendes mód, fájlok), rutinok, skillek, beállítások, mentés, MCP-companion, tippek, korlátok, GYIK. A régi „MultiChat Agent 4.6.6” kézikönyv tévesen 3 mentett beszélgetést, 50 lépéses alapkorlátot és már nem létező beépített skillt írt.
- **🟢 README:** `widget_set` az eszköztáblában, a `run_js` csak fejlesztői buildként, az `after`-visszajelzés és a modál-sorrend a megbízhatósági részben, tesztek és felépítés frissítve. A rutin ütemezése emlékeztető, nem automatikus futás; ezt a README és az áruházi leírás is helyesen írja.
- **🟢 Pro- és szponzor-maradványok törölve.** Az `isPro()` mindig igazat adott, a mögötte lévő „Pro funkció” üzenetek, a szponzor-sáv és a háttérfutás-figyelmeztetés halott kód volt.
- **🟢 A havi keret opcionális, és minden szolgáltatóra vonatkozik.** Eddig egy megszűnt „managed” OpenRouter-csomag 1500 Ft-os kerete volt, csak OpenRouteren. Most alapból nincs keret; ha a Beállításokban megadsz egyet, minden becsülhető költségű futásra él. A régi, automatikusan mentett 1500 Ft nem kapcsol be keretet.
- **🟢 A felület nyelvét a betöltött nyelvi fájl dönti el.** Linuxon a Chrome magyar szövegeket mutatott, miközben a `getUILanguage()` angolt adott, így a modell angolul válaszolt volna magyar felületen.
- A modellnek szóló maradék magyar szövegek angolra: terv mód, folytatás, rutin-önjavítás, MCP-híd eredményei. Az MCP-híd felhasználói üzenetei kétnyelvűek.
- CI: a Chromium `--no-sandbox` kapcsolóval indul a Linux-futtatón, és a teszt a működő oldalsáv alapján azonosítja a bővítményt.

## 4.22.0 — Az agent egységes szabálykészlete + automata tesztek
- **🟢 Egy rendszerprompt, ellentmondások nélkül.** Eddig a modell három forrásból kapott szabályt (a rendszerprompt, a mindig betöltött „megbízhatósági” skill és a saját skillek), és ezek ütötték egymást: egyszer nézz rá vs. minden kattintás után kérj állapotot, ne kérdezz vissza vs. 3-4 lépés után kérdezz, captcha `request_human` vs. `done()`, sütisávnál állj meg. A beépített skill beolvadt a promptba, az ütközések kikerültek.
- **🟢 A modell felé minden angol, egy forrásból.** Eddig a magyar és az angol prompt két kézi másolat volt, az eszközleírások, hibák és figyelmeztetések pedig magyarul mentek angol felületen is. Most a prompt, az eszközök, a content-script hibái és a figyelmeztetések angolok; a felhasználónak szóló válasz (`done`, `request_human`) a felület nyelvén jön.
- **🟢 Az eszközlista a valódi eszközökből generálódik.** A régi promptból hiányzott a `widget_set`, a `download`, a `list_folder` és az `upload_file`.
- **🟢 Visszajelzés minden akció után (`after`).** Kattintás, gépelés, `widget_set`, navigáció után a modell megkapja: URL, cím, változott-e a lap (a látható interaktív elemek lenyomata alapján, a beírt érték nem számít), nyílt-e modál, jött-e hiba- vagy sikerüzenet. Ha nem változott, nem kell új `get_page_state`: kevesebb modellhívás.
- **🟢 Skillek oldalváltáskor.** Eddig csak az induló URL skilljei töltődtek be. Most ha a futás közben az agent egy másik oldalra ér, az ott illeszkedő skill az `after.site_skills` mezőben megérkezik.
- **🟢 Értelmes elemnevek.** A checkbox / rádió / mező a felirata (label, aria-labelledby) alapján kap nevet; eddig a checkbox szövege „on” volt. A checkbox `checked`, a legördülő `selected` állapota is látszik; az elemfajták angolok (button, input, select…).
- **🟢 Automata tesztek + CI.** `tests/e2e/`: a valódi bővítmény fej nélküli Chromiumban, egy helyi ál-modell szkriptelt eszközhívásaival, demó admin oldalakon (űrlap, modál 200 háttérgombbal, CKEditor + legördülő, oldalváltás skillel). Ellenőrzi az oldal végállapotát és azt is, mit kap a modell. GitHub Actions minden pushnál: szintaxis, mindkét build, a tesztek a fejlesztői és az áruházi buildre, magyar felülettel is. Futtatás helyben: `node tests/e2e/run.mjs`.
- A build kihagyja a `package.json`-t a csomagból.

## 4.21.0 — Beállítások oldal angolul is
- **🟢 Az options oldal teljesen kétnyelvű:** eddig angol böngészőben is magyarul jelent meg a domain-szabály, a Használat, a Motor, az MCP, az ingyenes providerek blokkja, a kulcsok alatti tippek, az egyéni endpoint súgója és a JS-ből írt összes állapotüzenet (modell-lekérés, skill import/export, mentés/visszatöltés, futási log). 80 új kulcs került az en/hu messages.json-ba. A súgószövegekben lévő linkek és kódrészletek a csomagban szállított `data-i18n-html` kulcsokon át jönnek.
- **🔴 Skill-szerkesztő mindig látszott:** az options.css-ből hiányzott a `.hidden` szabály, ezért az „Új skill” űrlap és a Törlés gomb betöltéskor is kint volt.
- Javítva egy elrontott placeholder a skill-tartalom mezőn, és az oldal címe „MultiChat Agent” helyett „Mila”.

## 4.20.0 — widget_set + Chrome Web Store-build
- **🟢 `widget_set` eszköz (csomagolt widget-műveletek):** a makacs admin-widgetek beállítása a lap saját API-jával, tetszőleges kód nélkül. Műveletek: `ckeditor` (4 és 5), `tinymce`, `select` / `chosen` / `select2` (opció értéke VAGY látható szövege, többes választás is), `input` (rejtett, számított és React-vezérelt mező natív setterrel + input/change), `checkbox`, `read` (ellenőrzés). Minden frame-ben keres. Rossz opciónál felsorolja az elérhetőket. A rutinok rögzítik és `{{var}}`-ral visszajátsszák. Valódi könyvtárakon tesztelve (CKEditor 4.22 és 5, TinyMCE 6, Chosen 1.8, Select2 4.1): minden eset átment, a change esemény egyszer fut le.
- **🟢 Két build (`tools/build.py`):** a `mila-store` zipből a `@dev-only` blokkok (a szabad `run_js`) kikerülnek, mert az MV3-szabály tiltja a modell által írt kód futtatását. A build leáll, ha `eval` / `new Function` / `RUN_JS` marad a saját kódban, és szintaxist ellenőriz. A `mila-dev` zip (és a repó) változatlanul tartalmazza a `run_js`-t, a promptban végső eszközként. Áruházi buildben az ismeretlen rutinlépés jelzést ad, nem csendben ugorja át.
- **🟢 Áruházi beküldési csomag (`store/`):** EN/HU leírás, jogosultság-indoklások, single purpose, adatkezelési válaszok, bírálói teszt-instrukció, promó-csempe (440×280) és valódi UI-képernyőképek (1280×800, EN/HU).
- **🟢 PRIVACY.md pontosítva:** a „nincs távoli kód” csak az áruházi buildre igaz; a fejlesztői build `run_js`-e nyíltan le van írva.
- **🟢 i18n:** az angol UI-ban magyarul maradt a Terv / Csendes kapcsoló tooltipje, a „Hiányzik az API kulcs” és az Egyszerű nézet modellcímkéi. Ezek most lefordítva.
- **🔴 Debugger-leválasztás hibánál is:** eddig csak sikeres futás végén vált le, egy hibás vagy megszakított futás után kint maradt a sárga debugger-sáv.

## 4.19.0 — Megbízhatóság: modál-fókusz + kattintás-sorozat detektor (a Shoprenter-flail gyökéroka)
- **🔴 Modál-fókusz (`content.js`, `findTopModal`):** a `get_page_state` DOM-sorrendben max. 150 elemet gyűjt, a modálok pedig jellemzően a `<body>` végére kerülnek. Elemgazdag admin oldalon a modál gombjai (pl. „Képek kiválasztása”) így kiszorultak a listából, a háttérben letakart, kattinthatatlan elemek viszont benne maradtak. Ha most nyitott modál van (szemantikus jelölők: `dialog[open]`, `aria-modal`, `role=dialog`, Bootstrap/fancybox/jQuery UI/SweetAlert/MUI…, vagy óvatos általános minta: fix pozíció, z-index ≥ 100, a viewport ≥ 25%-át fedi), akkor az Ő elemei állnak elöl, a háttérből csak a ténylegesen nem takart elemek maradnak (középpont-hit-test), és az állapotban `modal: {label, has_iframe, note}` jelzi a helyzetet. Az iframe-ben nyílt modál is átjön. Böngészőben tesztelve: 200 háttérgomb + fancybox-modál esetén mind az 5 modál-elem bent van, a letakart háttér kiesett. Ragadós fejléc, cookie-sáv és nem-blokkoló dialógus nem ad fals modált.
- **🔴 Kattintás-sorozat detektor (`clickStreak`):** a régi detektor csak az AZONOS akció ismétlését fogta. A Shoprenter média-kezelőn 80 körig kattintgatott KÜLÖNBÖZŐ fájlokra, ami „haladásnak” tűnt. Most az egy URL-en, érdemi lépés (gépelés / navigáció / feltöltés / `run_js`) nélküli kattintások számítanak. 12-nél stratégiaváltó nudge jön (modál lezáró gombja, `run_js`, `request_human`, `done`), és ha van route, ilyenkor vált a fallback modellre. 30-nál kontrollált leállás következik, a per-futás vészféknél jóval olcsóbban. Állítható: `settings.opt.clickStreakNudge` / `clickStreakStop`.
- **🟢 System prompt (HU+EN):** új MODÁL-szabály: nyitott modálnál a cél többnyire a modál lezáró gombja, ne a háttér.

## 4.18.0 — Modellfrissítés 2026-12 + élő OpenRouter-katalógus + Claude 5-kompatibilitás
- **🔴 Halott modellek cserélve.** Az OpenRouter-alapértelmezések közül 5 már nem létezett (`claude-3.5-sonnet`, `gemini-2.5-flash`, `llama-3.3-70b:free`, `deepseek-chat:free`, `hermes-4-70b`). A Groq Llama 4 Scout megszűnt, pedig az Egyszerű nézet egyik modellje volt. A `gemini-2.5-flash` deprecated, a `gemini-3-pro-preview` és a `gemini-3.1-flash-lite-preview` leállt, a `grok-2`/`grok-beta` eltűnt. Az új kezdőlisták a hivatalos provider-oldalakból és az OpenRouter élő katalógusából jönnek: Claude Haiku/Sonnet/Opus 5.5 + Fable 5.2; GPT-5.6 Luna / 5.4 mini-nano / 5.5; Gemini 3.5 Flash-Lite / 3.6 / 3.8 Flash; Groq Qwen 3.8 27B + gpt-oss; Grok 4.3 / 4.7; DeepSeek `deepseek-flash` / `deepseek-v4-pro`; OpenRouteren GLM 5.3 Flash, DeepSeek V4.1 Flash, `openrouter/free` és ingyenes vision-modellek.
- **🟢 Egyszerű nézet:** Gemini 3.5 Flash-Lite, Gemini 3.1 Flash-Lite, Groq Qwen 3.8 27B (vision+tool) és az OpenRouter Free router. Az onboardingban az OpenRouter is választható.
- **🟢 Élő OpenRouter-katalógus (`loadOpenRouterCatalog`):** a nyilvános `/api/v1/models`-ből naponta frissül, a storage-ban cache-elve, kulcs nélkül. Ebből jön a 👁/📝 vision-jelölés és a kredit-fék pontos ára, így a beégetett listák nem avulnak el. A `glm-5.3-flash` például lát, pedig nincs `v` a nevében, és ezt a névminta eltévesztette volna. Az ár sorrendje: a user saját felülírása, utána a katalógus, végül a beépített tábla.
- **🟢 Vision-névminták frissítve** a közvetlen providerekre: a qwen3.5+/3.8, a deepseek-flash, a gemma-4, a kimi és a muse-spark lát, a gpt-oss text-only.
- **🟢 Claude 5-család kompatibilitás (Anthropic adapter):** az 5-ös Claude-ok mindig gondolkodnak, és a thinking-blokkjaik a beszélgetés-előzményhez kötöttek. A Mila takarékosságból utólag nyírja a régi screenshotokat és elemlistákat, ami ezt a kötést megsértené (400-as hiba). Erre `thinking.block_binding.prefix_mismatch_behavior: "drop_block"` megy: az API eldobja a sérült régi gondolkodást, a futás folytatódik. Opus/Sonnet 5.5-nél és a Fable-nél szerveroldali `fallbacks: "default"` lép be elutasítás esetén. Ha egy fiók a béta-mezőket nem fogadja el, a kérés egyszer nélkülük megy újra. A `max_tokens` 4096-ról 16000-re nő, mert a gondolkodás is ebből fogy. `stop_reason: "refusal"` esetén a futás tiszta üzenettel áll le, nudge-hurok helyett.

## 4.17.0 — GLM 5.2 + olcsó GLM vision (OpenRouter)
- **🟢 Két új OpenRouter-default:** `z-ai/glm-5.2` (erős, olcsó reasoning-agy, 1M kontextus, tool-calling, text-only → DOM-first) és `z-ai/glm-4.6v` (a legolcsóbb GLM vision: kép+szöveg+videó + tool-calling → browser-agentnek ideális, mert LÁT is). Mindkettő a lista elejére került.
- **🟢 Vision-detektálás GLM-re:** a `modelSupportsVision` mostantól felismeri a `v`-utótagos GLM-variánsokat (`glm-4.5v`/`glm-4.6v`/`glm-5v…`) → kapnak screenshotot (👁), a sima `glm-5.2` text-onlyként (📝) DOM-first marad. Enélkül a `glm-4.6v` látása kárba veszett volna.
- **🟢 Kredit-fék árazás** kiegészítve a valós OpenRouter GLM-árakkal (glm-4.6v $0,30/$0,90; glm-4.5v $0,60/$1,80; glm-5.2 $0,94/$3,00 per M token) → a becsült Ft-keret pontos.
- **🟢 Route-hintek** (olcsó alap → GUI-nehéz fallback) a GLM-párosra: primary `z-ai/glm-5.2` (text/DOM) → fallback `z-ai/glm-4.6v` (vision).
- **🟢 Anti-flailing promptfegyelem** (a MarketingOS GLM-agentic-harnessből átemelve): „vizsgálj egyszer, aztán lépj — egy megerősítés elég; ne ismételd vakon, ne kattingass végig sok hasonló elemet; válts módot vagy tükrözz egy már működő vezérlőt; ha a lépés helyes, BÍZZ benne és zárd le done()-nal". HU+EN system promptban. A GLM-nél a beragadás bizonyítottan FELTÉTEL-hiba (closure/önbizalom), nem képességhiba → ez a promptsor a legolcsóbb emelő.

## 4.16.1 — Free-modell figyelmeztetés + teljes képesség-leírás
- **🟢 Az options „Free models" kártya átírva** „Ingyenes tierrel induló providerek"-re + sárga figyelmeztető-blokk: az „ingyenes" NEM garantált és nem detektálható a kulcsból (pl. Google AI Studio: billing bekapcsolása után megszűnik az ingyenes tier). A garantáltan ingyenes+privát út: helyi modell (LM Studio/Ollama) a custom endpointon.

## 4.16.0 — MCP-companion: előfizetéses modellek vezérlik Milát (az „A" út)
- **🟢 `companion/server.js` (zéró-dep Node):** MCP-szerver stdio-n (newline JSON-RPC 2.0) + lokális SSE-híd (127.0.0.1:8766). A Claude Desktop (vagy bármely MCP-kliens) a SAJÁT flat előfizetésével vezérli Milát — token-költség nélkül. 18 tool tükrözi az agent-eszköztárt + **`save_routine`** (a végén a munkamenet rutinként mentődik → ~0-token replay).
- **🟢 `mcp-bridge.js` (extension):** EventSource-szal csatlakozik a companionhoz, a hívásokat a MEGLÉVŐ `executeAgentTool`-on futtatja, a lépéseket `recordStepForRoutine`-nal rögzíti. 🔌 gomb a topbarban. Nincs hosztolt infra, nincs URL, nincs native-messaging.

## 4.15.0 — Kétnyelvű system prompt (EN/HU)
- **🟢 Az agent system prompt** mostantól a böngésző UI-nyelve szerint angol vagy magyar (`isHuUI()`). A globális, ingyenes terjedéshez. A magyar vertikál-skillek tartalma magyar marad.

## 4.14.0 — Rendes OpenAI-kompatibilis custom adapter
- **🟢 A `custom` provider első osztályú „bármilyen OpenAI-kompatibilis endpoint"-tá vált:** egyéni fejlécek (JSON, pl. `{"x-api-key":"..."}`) a gateway-/proxy-auth-hoz, URL-normalizálás (`.../v1` és teljes `.../v1/chat/completions` is jó), rugalmas auth — egységesen az agent-, streaming- és modell-listázó úton.

## 4.13.0 — Egyetlen tier: minden felszabadítva
- **🟢 Megszűnt a Free/Pro szétválasztás** — minden funkció (rutinkönyvtár, háttérfutás, saját skillek) elérhető. A szponzor-sáv eltávolítva. Mila ingyenes; a cél a terjedés.

## 4.12.0 — `run_js`: a lap saját API-jának hívása (a komplex admin-widgetek megoldása)
Barni visszafejtette a Shoprenter termék-flow-t: a 80-iterációs flailing oka, hogy a szerkesztő tele van JS-WIDGETEKKEL, amiket KATTINTÁSSAL nem lehet beállítani (CKEditor, Chosen-legördülők, fancybox média-kezelő). A megbízható+olcsó út: a lap saját JS-API-ját hívni.
- **🟢 `run_js` (background MAIN-world + agent tool + rutin-action):** JS futtatása a lap SAJÁT környezetében (`chrome.scripting.executeScript({world:"MAIN"})`) — ott él a `CKEDITOR`, jQuery `$`, Chosen stb., amikhez a content-script izolált világából nem férnénk. Minden frame-ben próbálja. Agent tool (a modell makacs widgetnél ezt hívja — system-prompt szabály is), rutin-action (`{action:"run_js", code}`, `{{var}}` helyettesítéssel) → determinisztikus, fillérekből. Ez ÁLTALÁNOS primitív (Chosen/CKEditor/Select2/rejtett mezők), nem Shoprenter-egyszeri.
- *Stratégia:* ez teszi a gnarly write-taskokat (a B2B-vertikál lényege) megbízhatóvá — a kattintós agent strukturálisan nem viszi a JS-widgeteket, a run_js igen. A Shoprenter termék-rutin ebből áll össze: ~10 run_js + pár click.

## 4.11.8 — Per-futás vészfék: egy elakadt futás ne égethessen el 300 Ft-ot
Shoprenter kép-feltöltés teszt: az agent a média-kezelőn 80 iterációig FLAILELT (sosem fejezte be a pipa+„Képek kiválasztása" lépést), és a futás **~300 Ft** + 4,87M input token volt — SIKERTELENÜL. A beragadás-detektor nem fogta (különböző fájlokra kattintott → „haladásnak" tűnt); a havi credit-fék (1500 Ft) túl durva egyetlen futáshoz.
- **🔴 Per-futás vészfék (`sidepanel.js`, OPT: `runCapTokens` 2,5M / `runCapFt` 150):** ha egy futás input-tokenje vagy (managed) becsült Ft-ja átlépi a per-futás keretet befejezés nélkül → kontrollált leállás tiszta üzenettel („szokatlanul sokat fogyasztott, valószínűleg elakadt egy bonyolult felületen"). Token-alapú = BYOK-ra is véd. Bukás max ~150 Ft, nem 300+.
- *Megjegyzés:* ez SAFETY NET, nem gyógyír. A valódi okok (flailing-detektálás komplex modálon + a Shoprenter média-kezelő több-lépéses kép-csatolás) a futás-log alapján javítandók — skill (folyamat) vagy kód (iframe/widget-detektálás).

## 4.11.7 — SPA-fülek / jelöletlen kattintható elemek felismerése (Shoprenter termék-fülek)
A Shoprenter termék-szerkesztő FÜLEIT (Általános / Adatok / További képek / Matricák / stb.) a detektor nem indexelte → a teljes termékhez (kép-fül, adat-fül) nem lehetett navigálni. Ok: a fülek `<a>` href nélkül / `cursor:pointer`-es elemek, amiket addEventListener-rel kötnek — a standard `a[href]`/role-selectorok nem fogják.
- **🟢 2. detektor-pass (`content.js`):** a standard selectorok után egy korlátozott jelölt-halmaz (`a, li, [role=tab], [class*=tab/nav/menu/btn]`) elemeit is felveszi, ha láthatóak + rövid szövegűek (≤80 kar = fül/gomb, nem konténer) + `cursor:pointer` VAGY tab/nav-class/role. Így a href nélküli SPA-fülek és a cursor:pointer-es kattintható divek is indexelődnek. Duplikátum-szűrés (`seen` Set), maxElements-korlát alatt fut (kevés zaj, nincs teljesítmény-gond).

## 4.11.6 — Egyedi modell-ID beírható a legördülőből (a beégetett listák elavulnak)
A modell-legördülő csak a beégetett DEFAULT_MODELS-t mutatta (OpenRouter: jórészt free/régi; DeepSeek: csak chat/reasoner — nincs v4) → nem lehetett `deepseek/deepseek-v4-flash`-t választani.
- **🟢 „➕ Egyedi modell…" opció (`sidepanel.js`):** a legördülő végén; kiválasztva bekér egy modell-ID-t (pl. `deepseek/deepseek-v4-flash`), elmenti providerenként (`settings.models[provider]`), és kiválasztja. Jövőálló — a beégetett lista elavul, a szabad beírás nem.
- **🟢 MERGE (nem csere):** a `populateModels` mostantól a beépített listát ÉS a felhasználó egyedi modelljeit UNIÓként mutatja (eddig a custom lecserélte a defaultot). A `__custom__` placeholder sosem mentődik lastUsed-ként.
- *Megjegyzés:* a `route` primary/fallback mezők (Beállítások → Motor/optimalizálás) MÁR szabad-szöveges modell-ID-t fogadnak — oda írd a `deepseek/deepseek-v4-flash` → `deepseek/deepseek-v4-pro` párt.

## 4.11.5 — „Túl nagy kérés" (413/TPM) megkülönböztetése a rate-limittől
Groq free Scout TPM-limit (30.000 token/perc) → egy 31k-s kérés `413 rate_limit_exceeded`-et adott. A fő hizlaló: a betöltött Shoprenter-skill 313-cikkes indexe (~13-15k token/hívás).
- **🔴 413/méret ≠ rate-limit (`sidepanel.js`):** a recovery-loop a „rate_limit" szöveg miatt rotált/várt volna — de azt a TÚL NAGY kérést sem rotáció, sem várás nem oldja meg (a kérést KISEBBÉ kell tenni). Mostantól a 413 / „too large" / „reduce your message" / „tokens per minute … Requested N" hibát KÜLÖN kezeli: nem pörög hiába, hanem tiszta, cselekvésre terelő üzenetet ad (csökkentsd a skillt / válts nagyobb keretre).
- **🟢 Karcsú Shoprenter-skill (külön fájl: `C:\leltár\shoprenter-mila-lean.md`):** csak az útvonaltérkép (~1,4k token), a 313-cikkes index kihagyva (helyette: „keress a support.shoprenter.hu-n, ha cikk kell"). A 31k kérés ~18k-ra esik → befér a free TPM-be. *A teljes 56KB-os KB marad a desztilláló-kovácsműhelynek, nem runtime-skillnek.*

## 4.11.4 — Modell-rotáció rate-limitnél: a free kvóták összeadódnak (Barni ötlete)
A Gemini free 429 kulcsa: a limit `PerProjectPerModel` = MODELLENKÉNT külön 5/perc bucket. Barni: „ha lejár a rate, ne válthatna modellt automatikusan, amíg az egyik fut, a másik tölt?"
- **🟢 `rotateModels` (`sidepanel.js`, OPT-flag, alapból BE):** 429-nél ELŐSZÖR egy szabad modellre vált (azonos provider, azonnali, várás nélkül) — `🔄 Rate-limit → váltok szabad modellre: X`. Per-session cooldown-térkép (`_modelCooldownUntil`) követi, melyik modell rate-limit alatt; vision-képes modellt preferál (a screenshot-lépésekhez). Így a Gemini `2.5-flash + 2.5-flash-lite + 3-flash-preview` ≈ **3× a free áteresztőképesség.**
- **🟠 Egységes recovery a 4.11.3 türelmes-móddal:** rotáció (azonnali) → és CSAK ha MINDEN modell cooling, akkor a türelmes várás a legkorábban felszabadulóig (max 8 kör). Megszakítható, látható státusz. A managed route-fallback megtartja az elsőbbségét.
- *Korlát:* a per-PERC falat sokszorozza, a NAPI kvótát nem — ha minden modell napi kerete elfogyott, tiszta hibaüzenet (válts providerre/fizetős kulcsra).

## 4.11.3 — Türelmes rate-limit mód: a free-tier per-perc kvótához igazítja a tempót (Barni ötlete)
A Shoprenter-sandbox teszt a free Gemini 5-kérés/PERC kvótájába futott (`429 RESOURCE_EXHAUSTED`). A régi backoff (3×~10s) kevesebb volt, mint a 60s-os ablak → feladta. Barni: „nem igazíthatjuk a végrehajtást a kvótához? 1 perc múlva folytatná."
- **🟢 `patientRateLimit` (`sidepanel.js`, OPT-flag, alapból BE):** 429-nél az agent NEM ad fel — a `withTimeout`-on KÍVÜL (az alvás nem számít a 90s-be) eszkalálódó várással (12→30→48→65s, max 6 kör, a Retry-After-t tisztelve) kivárja a per-perc ablak ürülését, és újrapróbálja UGYANAZT a lépést. Közben látható „⏳ Rate-limit — várakozás Ns…" státusz; Stop/új-futás azonnal kilépteti (`sleepAbortable`). A ROUTE-fallback megtartja az elsőbbséget (ha van olcsó→fallback route, az gyorsabb, mint várni).
- *Korlát (őszintén):* ez a per-PERC falat kerüli meg, a NAPI kvótát NEM. Ha a napi keret fogyott el, 6 kör után tiszta üzenettel áll le („válts Groq Scout-ra / fizetős kulcsra"). Free-tier agent = pár feladat/nap, lassan — de MŰKÖDIK (a free a funnel/akvizíciós réteg).

## 4.11.2 — A „💾 Mentés rutinként" gomb Free-ben is LÁTSZIK (🔒 Pro upsell)
Barni saját bőrén tapasztalta: Free-ben a rutin-mentés gomb NÉMÁN hiányzott — a user nem tudhatta, hogy a funkció létezik. Klasszikus konverziós minta a javítás:
- **🟢 `offerSaveRoutine` (`routines.js`):** a gomb mostantól minden futás végén megjelenik, ha van felvett lépés. Pro-ban a mentés-űrlapot nyitja; Free-ben „— 🔒 Pro" jelöléssel látszik, és kattintásra megmondja, hol kapcsolható be (Beállítások → legfelső kártya → Pro). A licenc-réteg (LemonSqueezy) bevezetésekor ugyanez a gomb lesz a vásárlás-upsell felület.

## 4.11.1 — Elemlista-nyírás: ~40-60% input-token-megtakarítás hosszú futáson
A GymBeam checkout-teszt (2026-06-11, 35 hívás, 987k input ≈ 75-95 Ft FIZETŐS Gemini-kulcson) megmutatta a fő kontextus-hizlalót: a ~14 régi get_page_state ELEMLISTA (2-4k token/db) örökre a történetben maradt, pedig navigáció után holt súly (az indexeik úgyis érvénytelenek — a STALE_INDICES védi).
- **🟢 `pruneOldStateLists` (`sidepanel.js`, flag: `opt.pruneOldStates`, alapból BE):** minden modellhívás előtt a régi get_page_state elemlistákat rövid stubra cseréli (url+cím megmarad a narratív folytonossághoz); csak a LEGUTÓBBI marad teljes. Ugyanaz a biztonságos minta, mint a kép-nyírás: a tool_use/tool_result párokat nem bontja (nincs API-400), idempotens. Adapter-független (Anthropic tool_result / OpenAI role:tool / Gemini functionResponse).
- *Várt hatás:* a GymBeam-osztályú futás ~987k → ~400-500k input (75-95 Ft → ~35-45 Ft), nulla képesség-vesztéssel.
- *Megjegyzés:* a BYOK-kulcson NINCS credit-fék (csak a managed/OpenRouter úton) — drága futásokhoz ajánlott teszt-modell: Groq Llama 4 Scout (ingyenes, vision+tool) vagy Gemini Flash-Lite.

## 4.11.0 — Actionability-ellenőrzés kattintás előtt (Playwright-import #1)
A Playwright/Puppeteer-funkciók kurátált beépítésének első köre. A néma kattintás-bukások (a sok-lépéses feladatok egyik fő gyilkosa) kiszűrése: eddig a click „Kattintva ✓"-t jelentett akkor is, ha az elem mozgott, takarva volt vagy disabled — és semmi nem történt.
- **🟢 `checkActionable` (`content.js`, Playwright-minta):** kattintás előtt (1) **disabled-check** (aria-disabled is); (2) **stabilitás** — az elem pozíciója két mérés közt nem mozdul (~100ms; ha mozog, várunk amíg megáll, max 1.2s) → animáció/betöltődő lista nem viszi el a kattintást; (3) **hit-test a középponton** (`elementFromPoint`) — ha NEM az elemet (vagy szülő/gyerek/label-párját) találná a valódi kattintás, az elem TAKARVA van → NEM kattintunk vakon, hanem megmondjuk, MI takar (`covered_by`: tag+id+class+szöveg) és mit tegyen a modell (zárja be a bannert / görgessen / deep_click). A rutin-replay (LOCATOR_CLICK) is ezen az úton megy.
- **🔴 A vak CDP-fallback kizárása actionability-hibánál (`sidepanel.js`):** a click hibájánál eddig CDP-koordináta-fallback futott ugyanarra a középpontra — takarásnál ez pont a TAKARÓ elemre (pl. cookie-banner) kattintott volna. Az actionability-hibák (TAKARVA/disabled/nincs mérete) mostantól egyenesen a modellhez jutnak; a deep_click marad explicit menekülőút.

## 4.10.3 — A rejtett fájl-input láthatóvá tétele (a munkamappa-teszt alapján)
Munkamappa-teszt eredménye (2026-06-10): A rész (list_folder + request_human-os engedély-flow) ✅, C rész (save_data → folder_saved:true) ✅, B rész (feltöltés) ❌ — DE diagnosztikusan: a tmpfiles.org-on 6, a filebin.net-en 7 elem látszott, és a fájl-feltöltő mező EGYIKEN SEM volt a listában → a modell meg sem próbálta az upload_file-t.
- **🔴 Ok:** a modern feltöltők a `input[type=file]`-t ELREJTIK (display:none/opacity:0) egy szép gomb mögé — az `isInteractable` láthatósági szűrője pedig kidobta őket → a feltöltő-mező láthatatlan volt a modellnek.
- **🔴 Fix (`content.js`):** a `input[type=file]` KIVÉTEL a láthatósági szűrő alól (a feltöltés láthatóság nélkül is működik rajta), és beszédes kindot kap: `fájl-feltöltő` / `fájl-feltöltő(rejtett)` + default szöveg („fájl feltöltése ide (upload_file)"). A `upload_file` tool-leírás frissítve: a rejtett fájl-inputra is mutathat.

## 4.10.2 — wait(90) vs 60s tool-timeout ütközés (a 2026-06-10-i orchestrator-futás alapján)
A 4-modelles orchestrator-futás (Claude→ChatGPT→Gemini→Perplexity) a legteljesebb eddig: teljes elemzés-relay 3 platformon, a wait-diagnosztika ÉLESBEN igazolta a wait-for-reply-t (`idle_after_change (46.8s, 1332 változás)` Claude-nál), tail-olvasás működött, a blokkolt Perplexity-t becsületesen jelentette a done()-ban. Egy új bug jött elő:
- **🔴 `wait(seconds:90)` → „wait időtúllépés (60000 ms)":** a wait belső felső korlátja 90s-ig mehet, de a külső tool-timeout (TOOL_TIMEOUT_MS=60s) hamarabb lelőtte → a 60s-nál hosszabb wait fizikailag lehetetlen volt, hibát dobott. **Fix:** a wait tool a SAJÁT maxMs-éhez igazított timeoutot kap (+5s puffer); minden más tool marad 60s-on.

## 4.10.1 — A Gemini-beakadás gyökere: read_text az ELEJÉT olvasta + a wait-diagnosztika boríték-bugja
A 2026-06-10-i log (hajóépítés-brainstorm Geminin): Mila hatszor egymás után PONTOSAN ugyanazt a 8190 karaktert olvasta, a vágási határon félbevágott mondatot („Ez nemcsak a fejleszté…") „félbeszakadt Gemini-válasznak" hitte, és újra meg újra „folytasd a mondatot"-ot küldött → hurok.
- **🔴 `read_text`: tail-olvasás + truncation-jelzés.** A `readPageText` a lap szövegének az ELEJÉT vágta (`slice(0, maxChars)`) — hosszú chat-oldalon a friss válasz a lap VÉGÉN van, így a modell SOSEM látta. Ráadásul semmi nem jelezte, hogy a szöveg le van vágva. Most: új `tail:true` paraméter (a szöveg VÉGE — chat-válaszokhoz), és levágásnál `truncated/total_chars/read_part` + erős `_note` („a félbevágott mondat NEM félbeszakadt válasz — hívd tail:true-val"). + tool-leírás és system-prompt chat-szabály frissítve (friss választ tail:true-val olvass).
- **🔴 Wait-diagnosztika boríték-bug („?s"):** az `autoSettle` a `r.reason`-t olvasta, de a background `{ok, result}` borítékba csomagol — a settle-mezők a `r.result`-on vannak → a reason/changeCount/busy NÉMÁN elveszett („Várakozás: ?s"), és az emiatt inert maradt a busy-/timeout-streak logika is. Javítva: `r.result.*`-ból olvas. *(A korábbi „régi content.js a füleken" diagnózisom téves volt — ez a saját boríték-hibám volt.)*

## 4.10.0 — Munkamappa: fájl-forrás/nyelő (a termékkép-feltöltés alapja) — „legegyszerűbb" kör
Barni iránya: a per-fájl-csatolgatás helyett egy KIJELÖLT MAPPA, amibe Mila le- és feltölthet (képek/CSV/PDF/stb). Ez a webshop-wedge (termékfeltöltés = kép kell) alapköve. Ez a kör az ÁLTALÁNOS, legegyszerűbb megoldás; a Shoprenter-specifikus drag-drop/iframe-injektálás a következő kör.
- **🟢 Munkamappa (File System Access API, `sidepanel.js`):** új 📁 gomb az oldalsávban — a user EGYSZER kijelöl egy mappát (user-gesture), a handle az IndexedDB-be perzisztálódik. Helperek: `pickWorkFolder` / `getWorkFolder` (perm-ellenőrzés) / `listWorkFolder` / `readWorkFileBase64` / `writeWorkFile`. Nincs OS-dialógus, nincs Letöltések-másolat-hack.
- **🟢 `list_folder` tool:** az agent kilistázza a munkamappa fájljait (mit tud feltölteni).
- **🟢 `upload_file` kiterjesztve:** új `folder_file` paraméter → a fájlt a munkamappából olvassa (base64), és a content-script DataTransfer-rel injektálja a cél `input[type=file]`-ra (`UPLOAD_INJECT_BYTES` a `content.js`-ben). Általános út: bármely sima fájl-inputra megy (label/gomb mögöttire is). A régi 📎-csatolt-fájl CDP-út megmarad fallbacknek.
- **Korlát (szándékos, erre jön a Shoprenter-kör):** a DataTransfer-injektálás **sima `input[type=file]`-ra** megy — drag-drop zóna / iframe-es feltöltő MÉG NEM (a content-script ezt expliciten jelzi). Több kép = több `upload_file` hívás.
- *Megjegyzés:* ez a mappa-mechanizmus a korábbi „letöltött fájlt nem tudja visszaolvasni" gapet (MNB xls→csv) is megnyitja — a `writeWorkFile`/`readWorkFileBase64` készen áll rá (a download→mappa kötés a következő kis lépés).

## 4.9.20 — Crash-fix: „Cannot read properties of null (reading 'signal')" (concurrency)
Az eMAG+relay full-teszt majdnem végigment (eMAG-keresés ✅, Claude ✅ 4827, Gemini ✅ 8134), majd a ChatGPT záró 60mp-es wait-jénél elszállt: `Cannot read properties of null (reading 'signal')`.
- **🔴 Ok (concurrency):** az agent-loop közvetlenül a GLOBÁLIS `abortController.signal`-t olvasta. Egy hosszú wait alatt ha új futás indul (vagy a user új üzenetet küld), annak `finally`-je lenullázza a MEGOSZTOTT `abortController`-t → a még futó loop a következő `.signal`-nál null-ra fut → crash.
- **🔴 Fix (`sidepanel.js` runAgent):** a futás az induláskor elkapja a SAJÁT controllerét (`myAbort`), és végig azt használja (plan- és modellhívás signal-ja, loop-teteji ellenőrzés). Egy `isAborted()` helper akkor is tisztán kilépteti a futást (AbortError), ha a globális `abortController` már NEM ez (lecserélték/leállították) → nincs többé null-crash, az új futás tisztán leváltja a régit.
- *Megjegyzés:* a relay funkcionálisan MŰKÖDÖTT (a 4827→8134 szám-lánc helyesen átvitt) — a crash csak a záró lépést ölte meg.

## 4.9.19 — A degenerált „kép-echó" végződés javítása (konyveknoknek.hu akció-teszt alapján)
Éles webshop-teszt (konyveknoknek.hu, akció-mód, nem relay) elakadt és a `"Screenshot az előző...Here is the original image:"` szöveggel zárult — a modell tool-hívás helyett VISSZAECHÓZTA a befűzött screenshotot (Gemini-kvirk), és a loop ezt elfogadta „végeredménynek" → egy fél-bukás sikeres garbage-answerként zárult.
- **🔴 Degenerált válasz felismerése (`sidepanel.js`):** a no-toolCalls ág mostantól megkülönbözteti a (a) DEGENERÁLT (üres / „Here is the original image" / screenshot-echó) választ a (b) valódi szöveges választól. A degeneráltat SOHA nem fogadja el végeredménynek; nagyobb nudge-kerettel (3) visszatereli cselekvésre, és ha kifut, **érthető „nem sikerült befejezni" hibát** ad a garbage helyett.
- **🟠 Nudge-keret nullázódik tool-hívásnál:** eddig a `noToolNudges` az EGÉSZ futásra 1 volt, és korán elfogyott → a futás végi degenerált választ azonnal elfogadta. Most minden tool-hívás (haladás) nullázza → a nudge a degenerált-streakre vonatkozik, nem a teljes futásra.
- *Megjegyzés:* a gyökérok valószínűleg vision-kontextus-torlódás (sok screenshot navigáció-nehéz feladatnál) → ez a DOM-first vision-router külön köre. Ez a fix a TÜNETET kezeli (ne garbage-záruljon, terelje vissza).

## 4.9.18 — „A chat mutatja, hogy dolgozik" — Stop-gomb érzékelés + screenshot-fallback (Barni ötlete)
A mutáció-számlálás közvetett; a chat generálás közben KÖZVETLEN jelet ad: egy Stop/Leállítás-gombot. Ezt használjuk most.
- **🔴 „Dolgozik" (busy) érzékelés (`content.js`):** a `waitForSettle` a wait-for-reply profilban figyeli, látszik-e egy látható Stop/Leállítás/Megszakítás/abort-gomb (aria-label/title/szöveg). **Amíg igen, a wait NEM old fel** (400ms-enként újra-ellenőrzi) → tényleg megvárja a teljes választ, nem ül le a saját üzenetbuborékra vagy egy stream-szünetre. A `maxMs` továbbra is véd.
- **🟢 Screenshot-fallback (Barni ötlete):** ha a wait `busy`-val tér vissza (vagy timeoutol, miközben dolgozik), a result `_note`-ja utasítja a modellt: hívj `get_page_state`-et `with_screenshot:true`-val (a chat vizuálisan mutatja a generálást), és ha tényleg dolgozik, várj újra. + system-prompt szabály a lassú válaszról. Egy hosszú válasz több wait-kört igényelhet — ez NEM beragadás.
- **🟠 A busy-timeout nem büntet (`sidepanel.js`):** a wait-timeout-streak csak akkor nő, ha timeout ÉS nem-busy (a lap halott). Ha aktívan generál, a válasz csak lassú → nem számít beragadásnak. A log a `⏳MÉG DOLGOZIK` jelzést is mutatja.

## 4.9.17 — Wait-for-reply korai-feloldás javítása + diagnosztika (az első éles relay-teszt alapján)
Az első 4 körös relay-teszt (2026-06-08, gemini-2.5-flash) felszínen sikerült (4 kör, done(), nincs beragadás — a küldés + loop MŰKÖDIK), DE két baj a wait körül:
- **🔴 Korai feloldás:** a `wait` 1.6–4.5mp alatt visszatért — Claude nem válaszol ennyi alatt. Ok: a `requireChange:true` az ELSŐ változásra + csendre oldott fel, és az első változás a beküldés után a SAJÁT üzenetbuborék renderelése, nem Claude válasza. **Javítás:** a `waitForSettle` mostantól számolja a mutáció-kötegeket (`changeCount`), és a wait-for-reply profil `minChanges:5` + `minMs:2500` + `quietMs:1500` — a kevés-mutációs saját-üzenet-render NEM old fel (a streamelő válasz sok köteget ad), és van egy minimális várakozás. Így a wait tényleg Claude válaszára vár, nem a sajátunkra.
- **🟠 Diagnosztika („undefineds"):** a wait-összegző a régi `result.waited`-et olvasta, az új ág `waited_ms`-t ad → „Várakozás: undefineds". **Javítva:** a log mostantól a valódi jelet mutatja: `Várakozás: idle_after_change (3.2s, 14 változás)` / `timeout`. A `changeCount` a logban segít a `minChanges` küszöb hangolásában.

## 4.9.16 — Wait-for-reply + haladás-alapú beragadás-detektor (a relay/várakozás megbízhatóvá tétele)
A 2026-06-08-i agent-loop spec auditja: a 7 pontból 4 (folytatás-kontextus, modell-timeout, ne-kérdezz-vissza, type+submit) már KÉSZ volt a 4.9.11–4.9.15 sorban. A maradék 3 valódi rés javítva — pont a flagship use-case-t (claude↔gpt oda-vissza beszélgetés) teszi megbízhatóvá:
- **🔴 `wait` tool: fix sleep → wait-for-reply (`content.js` + `sidepanel.js`).** Eddig a `wait` fix, max 10mp sleep volt → egy streamelő AI-válasz leülését nem várta meg. Most a `waitForSettle` MutationObserverre épül, és visszaad `{reason, ms}`-t. A `wait` a **wait-for-reply** profilt hívja (a `seconds` immár FELSŐ korlát, alapból 60mp, max 90mp; `requireChange:true` → csak ha tényleg jött új tartalom). Determinisztikusan blokkol, amíg a válasz megérkezik és leül — nem éget modell-köröket pollozással.
- **🟠 `waitForSettle` keményítés (`content.js`).** (1) cél-konténer (`main,[role=main]`) figyelése a teljes body helyett → háttér-pollerek (analytics) nem resetelik az idle-t; (2) **`attributes:false`** → villogó kurzor/spinner/animáció nem akadályozza a leülést (eddig örök timeout lehetett); (3) visszaadott `reason` (`idle_after_change`/`idle_no_change`/`timeout`) → a stuck-detektor tudja, jött-e válasz.
- **🟠 Beragadás-detektor → HALADÁS-alapú (`sidepanel.js`).** (1) **Tartalom-hash** (`observationHash`: get_page_state elemszövegek + read_text): ha az olvasott tartalom változott (pl. megjött egy chat-válasz), az HALADÁS → nem „beragadtam". Lenient jel: csak nullázásra használjuk, sosem agresszívebbé téve a detektort → zajos hash sem ad téves leállást. (2) **Wait-timeout-streak**: 3 egymás utáni eredménytelen (timeout) wait = a lap nem válaszol → kontrollált leállás értelmes üzenettel.
- **🟢 Leselejtezett Groq-modellek kivéve (`sidepanel.js`):** `mixtral-8x7b-32768` (400 „decommissioned") + `llama-3.1-70b-versatile` (Groq nyugdíjazta a 3.3 javára).
- **🟢 `wait` tool-leírás + chat-szabály a system promptban (a 2026-06-08-i log alapján):** a régi leírás „Max 10 mp" fix sleepként mutatta → a modell `seconds:5`-tel hívta és feladta. Az új leírás: a wait a válasz leülésére vár (a `seconds` felső korlát, alap 60mp), elküldés után EGYSZER hívd, csak utána olvass. + system-prompt szabály: chat-mezőnél MINDIG `submit:true` (a log szerint a modell néha submit nélkül gépelt → sosem küldött), és ne pollozz a válaszra — a wait megvárja.

## 4.9.15 — Contenteditable gépelés + trusted Enter-küldés (a „megírja, de nem küldi" bug)
Barni éles diagnózisa: a baj nem a loopban, hanem az AKCIÓBAN volt. A claude.ai chat-mezője ProseMirror/React **contenteditable** — a sima `textContent` + szintetikus Enter nem regisztrálódik a szerkesztő modelljében, ezért az agent „megírta, de nem küldte", majd hiába olvasott újra → leállt.
- **🔴 Contenteditable gépelés (`content.js`):** `el.isContentEditable` ágon mostantól `document.execCommand("insertText")` (clear-nél `delete` a kijelölésre) + valódi `InputEvent` → a ProseMirror-féle mezők ténylegesen regisztrálják a szöveget. Fallback marad a `textContent`, ha az execCommand nem megy.
- **🔴 Trusted Enter-küldés (`sidepanel.js`):** `type(submit:true)`-nál ELSŐ a **CDP Enter** (a mező közepére CDP-kattintás a fókuszért → `CDP_PRESS_KEY` Enter) — ezt a React/ProseMirror elfogadja, a szintetikust nem. A szintetikus `KeyboardEvent` + `form.requestSubmit()` már csak FALLBACK az egyszerű űrlapokhoz.
- **🟠 CDP Enter/Tab `text` mező (`background.js`):** a `dispatchKeyEvent` keyDown mostantól `text:"\r"` (Enter) / `text:"\t"` (Tab) — Puppeteer-minta, így a `beforeinput`/`keypress` is elsül, univerzálisan robusztusabb submit a különböző szerkesztőkön. (A `text` csak a keyDown-ra kerül, a keyUp-ra nem.)

## 4.9.14 — Max agent lépés felemelve + állítható
- **Max agent lépés: 50 → 80 default, és állítható** (Beállítások → Motor/optimalizálás → „Max agent lépés / futás"). A Gemini/Flash 1M+ kontextusa + a screenshot-nyírás miatt egy lépés csak ~7–16k token → bőven elbír többet (akár 128+). A beragadás-detektor + nudge + credit-fék véd a túlpörgéstől. (`settings.maxAgentIterations`.)

## 4.9.13 — Kód-audit: elakadás/hang-pontok javítása (teszt előtt)
- **🔴 Folytatás üzenet-pár hiba:** `done`-nál a loop a tool-result push ELŐTT lépett ki → az apiMessages csonka `tool_use` párral végződött; a „🔄 Folytatás" ezt vitte tovább → provider 400 (tool_use pár nélkül + két user egymás után). **Javítva:** a folytatás mostantól ÖSSZEFOGLALÓ-alapú (eredeti cél + előző eredmény), nem a nyers történet → robusztus, kevesebb token.
- **🟠 `mcpRpc` timeout (15 mp):** halott/lassú MCP-szerver nem ragasztja be a futást a tool-betöltésnél.
- **🟠 Rutin AI-fallback modellhívás timeout (90 mp):** a rutin-visszajátszás fallback lépése nem fagyhat be.

## 4.9.12 — Agent-loop javítások (modell-független elakadások)
Barni éles diagnózisa alapján (Gemini 2.5/3.5 Flash is elakadt egyszerű feladaton, token rendben → a loop hibája):
1. **Folytatás megőrzi az eredeti feladatot:** a „🔄 Folytatás" mostantól a teljes előző történetet viszi TOVÁBB + minden folytatás-körbe visszainjektálja az EREDETI feladat-célt (eddig csak a „folytasd" ment → a modell visszakérdezett).
2. **A beragadás-detektor nem öli meg az OLVASÓ feladatot:** a „csak nézelődés" leállás már UGYANAZON URL-hez kötött (stale, haladás nélkül), nem a puszta olvasás-számhoz → több oldal olvasása/feltérképezése nem vált ki téves leállást. Az „ugyanaz az AKCIÓ 4×" detektor marad.
3. **Timeout a modellhíváson (90 mp):** eddig csak a toolokon volt timeout; a beragadt modellhívás örök spinnert okozott. Most a modell- és terv-hívás is `withTimeout`-ban → elakadásnál hibát dob, nem fagy.
4. **„NE kérdezz vissza, hajtsd végre":** kemény system-prompt szabály + a loop a tool-hívás nélküli (visszakérdező) választ NEM fogadja el azonnal végeredménynek, hanem EGYSZER visszanudge-olja („hajtsd végre vagy zárd done()-nal"), és csak másodszorra fogadja el.

## 4.9.11 — A PARKOLT CHAT-BUG javítása (SSE)
- **Chat „nem reagál, hibát sem küld" javítva (gyanús ok):** a SSE-olvasó (1) csak `\n\n`-re vágott → `\r\n\r\n`-t küldő szervernél sosem talált eseményt; (2) a stream VÉGÉN a maradék (záró `\n\n` nélküli, gyakran az EGYETLEN rövid válasz) eseményt nem dolgozta fel → „200 OK, de üres válasz". Most: **CRLF→LF normalizálás + záró flush.** Ez minden streamelő providert érint (Gemini/OpenAI/Anthropic).
- **Üres válasz jelzése:** ha a modell üres szöveget ad, a chat már nem marad némán üres, hanem jelez (és a konzol/Network-höz irányít).

## 4.9.10 — Onboarding-flow: a kulcs nem „tűnik el"
- A kulcs MENTŐDÖTT eddig is (csak a UI azonnal a név-kérőre ugrott, ami úgy tűnt, mintha nem). Most: a „✓ Kulcs mentve" 1,2 mp-ig látszik, és csak utána lép a következő lépésre — nincs „eltűnt, mintha nem mentett volna" élmény.

## 4.9.9 — Onboarding-kulcsmentés keményítés
- **Onboarding API-kulcs mentés:** visszaolvasással ellenőrzött mentés + explicit „✓ Kulcs mentve" / hibajelzés. Ha a kulcs egy másik fülön (Beállítások) mentődik, az oldalsáv nem ragad be az onboardingon (storage.onChanged → frissít).

## 4.9.8 — Javítás: Gemini 400 (array items)
- **Gemini agent-hiba javítva:** a `save_data` tool sémájában a `rows`/`headers` (array) nem adott meg `items`-t → a Gemini 400-at adott (`INVALID_ARGUMENT ... missing field`). Most: `rows.items={object}`, `headers.items={string}`. Plusz általános védő a Gemini-séma-tisztítóban (`stripUnsupportedSchema`): minden `items` nélküli array-hez biztonságos default `items` kerül (kiveszi a jövőbeli/MCP-tool sémák ugyanezen hibáját is). *(Élesben fogott hiba — a tesztelés működik. 🎯)*

## 4.9.7 — V5-előkészítés mérföldkő (TESZT-IGÉNYES kör — lásd a tesztelési tervet)
> Ez a kör futtatás-igényes részeket hoz (libek, hálózat). Node-szintaxis mindenhol zöld, de a tényleges működés **böngészőben tesztelendő** — külön tesztelési terv készült (`mila-teszt-terv-4_9_7.md`).

### 4.9.4 — Univerzális dokumentum-feldolgozás (PDF/DOCX/XLSX → szöveg, kliensoldali)
- A csatolt **PDF/DOCX/XLSX** mostantól **kliensoldali szövegkinyeréssel** megy a modellnek → **minden modell** olvassa (nem csak a natív PDF-es Anthropic/Gemini). PDF: `pdf.js` (worker, `isEvalSupported:false`); DOCX/XLSX: `fflate` unzip + XML. PDF-nél, ha nincs szövegréteg (szkennelt), natív base64-re esik vissza. (Libek a `lib/`-ben.)
### 4.9.6 — Onboarding-tipp
- Első indításkor egy rövid, egyszeri tipp a fő funkciókról (chipek, 🔁 rutinok, ✨ promptok, 📄 lap, 🗺 terv).
### 4.9.7 — MCP-kliens (kísérleti, a V5 híd)
- **MCP szerverek** (Beállítások → „MCP szerverek"): lokális HTTP/JSON-RPC MCP szerverek eszközei a beépítettek MELLÉ kerülnek az agenthez (initialize → tools/list → tools/call). Flag-gatelve (csak ha konfigurálsz szervert). Ez a `bm-mcp-buildkit` / Marketing-OS bekötésének alapja.
### Halasztva
- **4.9.5 streaming agent módban:** szándékosan kihagyva ebből a körből — ez a legnagyobb kockázat / legkisebb haszon vakon (3-provideres SSE tool-call-összerakás, csak UX-nyereség). Teszttel együtt érdemes, vagy elhagyható.

## 4.9.3
### Új – Prompt-könyvtár + write-gate egyéni minták (teszt nélkül megbízható tételek)
- **Prompt-könyvtár (✨):** a fejlécben egy panel a mentett promptokkal — egy kattintással az inputba illeszti; „➕ Aktuális mentése" a beírt szövegből. (Onboarding/kényelem.)
- **Write-gate egyéni minták:** a Beállításokban megadhatsz extra szavakat (vesszővel), amelyekre a kattintás-jóváhagyás (write-gate) szintén kérni fog — pl. „archiválás, visszavonás, lezárás".
> **Megjegyzés a roadmaphoz:** a tervezett 4.9.3 (PDF→szöveg, pdf.js) és 4.9.4 (DOCX/XLSX, fflate), valamint a 4.9.5 (streaming) **futtatás-igényesek** (MV3 worker/CSP, ill. SSE tool-call összerakás) — ezeket a tesztelhető körre halasztjuk, helyettük a node-dal megbízható tételek jöttek előre.

## 4.9.2
### Új – Beállítások-UI a motor/optimalizálás flageknek
- A korábban csak konzolból állítható `settings.opt` mostantól a **Beállítások → „Motor / optimalizálás (haladó)"** kártyán állítható: DOM-first, auto-wait, screenshot-nyírás, felbontás-cap, assumeVision; **managed OpenRouter-route** (be/ki + primary/fallback modell-ID); **havi managed keret (Ft)**. A változás **élőben hat** (a sidepanel újra-alkalmazza az opt-ot mentéskor) — nem kell konzol. (Bevétel-előkészítés: a managed motor/route konzol nélkül használható.)

## 4.9.1
### Javítás – Stabilizálás (a 4.9.0 nagy drop után, bug-vadászat teszt helyett)
- **Plan-mode / tool nélküli hívás:** az OpenAI-kompatibilis adapter csak akkor küld `tool_choice`/`parallel_tool_calls`-t, ha **van tool** — a terv-előnézet (tool nélküli hívás) így nem ad 400-at Qwen/Hermes/OpenRouter alatt.
- **Multi-turn szerep-alternálás:** a futás záró assistant-üzenete bekerül a kontextusba → a „🔄 Folytatás" nem hoz létre két egymást követő user-üzenetet (Anthropic/Gemini hibát elkerülve).
- **OPT-alkalmazás kiszervezve** (`applyOptFromSettings`) → init + beállítás-változáskor egységesen, élőben hat.

## 4.9.0
### Új – 7 funkció (onboarding, governance, bizalom, kényelem)
- **Gyors-parancs sablonok:** az input fölött mód-függő chipek (chat/agent) — pl. „Lap összefoglaló", „Tábla → CSV", „Fordítás" — előtöltik az inputot. (Onboarding: a „nem tudom mit írjak" gond ellen.)
- **Agent domain-szabály (🛡️):** beállítható allow/deny lista — az agent csak engedélyezett oldalakon cselekszik (futás indításkor + navigációnál ellenőriz). Beállítások → „Agent domain-szabály".
- **Használati dashboard (📊):** a Beállításokban a havi managed keret + a futások token-átlaga (lokális adatból).
- **Rutin- és chat-kereső:** kereső a rutinkönyvtárban és az előzményekben; a mentett beszélgetések limitje 3 → `maxSavedChats` (alap 20).
- **Terv-előnézet (🗺 Terv kapcsoló):** bekapcsolva az agent ELŐBB felvázolja a lépéseket, te jóváhagyod, csak utána cselekszik. (Bizalom/biztonság, parity a nagyokkal.)
- **Agent „folytatás" (🔄):** egy futás után a kontextus megtartásával folytatható/finomítható a feladat (ugyanazon a lapon/providerrel), nem nulláról.
- **Rutin-ütemezés (⏰ emlékeztető-lite):** rutinonként napi/heti **emlékeztető** (`chrome.alarms` + értesítés) → 1-katt indítás. *MV3-korlát: ez emlékeztető, nem teljesen autonóm headless futás (az a v5/MCP).* Új jog: `alarms`.

## 4.8.0
### Új – Nagy-asszisztens parity (olcsó, nagy hatású)
- **Aktuális lap → chat kontextus (📄):** a composerben egy gombbal az aktív lap szövege (minden frame-ből, max 12k karakter) csatolható a chathez — „olvasd a lapot" élmény, bármely modellel (szövegként megy, vision nem kell).
- **Beszélgetés-export (⤓):** a fejlécben egy gombbal az aktuális beszélgetés letölthető **markdownban**.
- **Válasz „másol" (⧉) + „felolvas" (🔊) gomb** minden asszisztens-üzeneten (chat és agent végeredmény is). A felolvasás a böngésző TTS-ét használja, magyar/angol nyelven (a UI nyelve szerint).

> Eltéve későbbre (amikor jön az ideje, jelzem): univerzális dokumentum-feldolgozás (PDF/DOCX/XLSX → szöveg, client-side, hogy minden modell olvassa); **kép/videó-generálás MCP-n át a Marketing OS-ből** (nem saját lib); web-search tool; streaming agent módban; hangbevitel (STT); prompt-könyvtár.

## 4.7.7
### Új – Futás-riport, költségbecslés futás előtt, rutin-előnézet
- **Futás-riport export (📄):** a futás után egy gombbal letölthető egy ember által olvasható **markdown riport** (feladat, modell, lépések, végeredmény, token). Audit trail — B2B-bizalom.
- **Költségbecslés futás ELŐTT (ℹ️):** a korábbi futások token-átlagából + az aktuális modell árából megbecsüli, mibe fog kerülni a feladat (a kattintás előtt). Az előzményt a `recentRunTokens` tartja (utolsó 10).
- **Rutin-előnézet (dry-run, 👁):** egy rutint a listából indítva ELŐBB a lépések emberi listája jelenik meg („Megnyitja… / Rákattint… / Beír…"), és onnan a „▶ Futtatás". Bizalom — pláne importált rutinnál; ⚠️ jelzi, ha egy korábbi futáskor egy lépés elavult.

## 4.7.6
### Új – Adat-kinyerés → CSV/JSON export (új agent-képesség)
Eddig az agent tudott olvasni, de a kinyert adatból nem tudott FÁJLT adni. Mostantól igen — pont a B2B e-comm vertikál (ár-/termék-export, riport) és az „adatkiolvasás strukturált felületből" megbízható négyszög.
- **`read_structured` tool:** az oldal HTML-tábláit adja vissza strukturáltan (sorok tömbje), minden frame-ből. Ha nincs tábla, a modell a `read_text` / `get_page_state` elemeiből állítja össze a sorokat.
- **`save_data` tool:** a kinyert adatot **CSV vagy JSON** fájlba menti a Letöltések mappába. A `rows` lehet objektum-tömb (kulcs=oszlop) vagy tömb-tömb; opcionális `headers`, `filename`. CSV-nél **BOM** → magyar Excel jól nyitja az ékezeteket.
- Tipikus folyamat: `read_structured` (vagy `read_text`) → a modell összeállítja a sorokat → `save_data` → kész CSV a Letöltésekben. *(Read/output tool — nem rögzül rutinba; az ilyen kinyerés modell-függő, ezért AI-futás.)*

## 4.7.5
### Új – Háttérfutás Pro-gating + Free szponzor-sáv
- **Háttérfutás = Pro:** a háttér-screenshot (CDP `Page.captureScreenshot`, ami a háttérben lévő lapról is lát) mostantól Pro-funkció. Free-ben a sima `captureVisibleTab` megy (csak a látható lapról) → Free-ben a cél-lapot előtérben kell tartani. Egyszeri figyelmeztetés jelzi a Free usernek. *(A DOM-first miatt a Free agent text-only/DOM-alapon háttérben is dolgozik, csak képet nem lát onnan.)*
- **Free szponzor-sáv:** az oldalsáv alján egy **nyílt, „Szponzorált"-ként megjelölt** sáv (Free), a Pro elrejti. Tartalom: `settings.sponsor` ({text,url,label}); ha nincs beállítva, csak egy „a Pro elrejti + kinyitja a Pro-funkciókat" üzenet. **NEM bújtatott affiliate, NEM a kezelt oldalba injektálva** (CWS-safe + bizalom-barát).

## 4.7.4
### Új – Rutin export / import (megoszthatóság, a marketplace magja)
- A rutinkönyvtárban **per-rutin „📤 Export .json"**, panel-szinten **„📤 Export mind"** és **„📥 Import"**. A rutinok `.mila-routine.json` / pack formátumban menthetők és más gépre/usernek áttölthetők.
- **Biztonságos megosztás:** az exportált rutin NEM tartalmaz API-kulcsot vagy PII-t — a `type`-mezők változók, a tényleges adat a profilban / futáskori bekérésben él, ami a fájlba NEM kerül. Importnál friss id + nullázott statisztika (nem ír felül meglévőt).
- Pro-funkció (mint a rutinkönyvtár).

## 4.7.3
### Új – AI-kompatibilitás-keményítés (több modell, megbízhatóbban)
Cél: minél több AI-vel működjön az agent (Hermes, OpenAI-standard, Gemini, Anthropic, Qwen, DeepSeek, Groq).
- **Per-modell vision-flag:** a rendszer felismeri, melyik modell vision-képes, és **text-only modellnek (Hermes, DeepSeek, Groq text-Llama, qwen non-VL) SOHA nem küld screenshotot** — eddig ez hibát/token-pazarlást okozott. Így a text-only, de erős tool-use modellek (pl. **Hermes 4**) azonnal agent-képesek a DOM-first úton. Kapcsoló: `settings.opt.assumeVision` (true = régi viselkedés, mindenkinek kép).
- **Tool-call parse-robusztusság:** az OpenAI-kompatibilis ág a content-be írt tool-callt több dialektusban is felismeri: Llama `<function=…>`, **Hermes/Qwen `<tool_call>{…}</tool_call>`**, valamint fenced/nyers `{name, arguments}` JSON. Kevesebb „nem hívott toolt" hiba a vegyes modelleknél.
- **Agent-ready presetek + jelölés:** az OpenRouter alaplista bővült (Hermes 4 70B, Qwen3-VL, Gemini 2.5 Flash, Claude 3.5, GPT-4o, + ingyenes opciók). A modellválasztóban **👁 = vision / 📝 = text-only (DOM-first)** jelölés segít a választásban.

## 4.7.2
### Új – Rutin: tárolt profilok + postcondition (Fázis 2 vége)
- **Tárolt profil (újrahasznosítható változók, Chrome-autofill módra):** a rutin paraméter-bekérőjében a mezők a korábban megadott értékkel **előtöltődnek** (lokális profilból), és egy „Megjegyzés legközelebbre (profil)" jelölővel a beírt értékek elmentődnek. Így a név/e-mail/cím-szerű adatokat elég egyszer megadni, a következő futáskor már ott vannak. A profil lokális (`chrome.storage.local`), PII-ként kezelendő.
- **Postcondition (várt oldalváltás):** felvételkor megjelöljük a **navigációt kiváltó** click/type lépéseket (`expectNav`). Visszajátszáskor, ha egy ilyen lépés után az URL NEM változott, a locator valószínűleg rossz elemet talált → a rendszer **AI-fallbackkel újra megcsinálja** a lépést (a csendes hibák elkapása). False-positive-kerülő: csak a felvételkor bizonyítottan navigáló lépésekre fut.

## 4.7.1
### Új – Rutin: lépésenkénti AI-fallback + jóváhagyásos önjavítás (Fázis 2 része)
- **Lépésenkénti AI-fallback:** ha visszajátszáskor egy locator nem oldható fel, a futás már NEM áll meg — egy **korlátos (max 5 kör) AI-mini-agent** megcsinálja CSAK azt az egy lépést (a meglévő `executeAgentTool`-lal, a fő providerrel/modellel), majd a visszajátszás folytatódik. Így egy elavult lépés nem buktatja el az egész rutint.
- **Önjavítás (jóváhagyással):** amikor az AI megoldott egy lépést, elkapjuk az új, működő **locatort**. A futás végén egy kérdés: *„N lépés locatora elavult — frissítsem a rutint?"* — jóváhagyásra a rutin frissül (legközelebb AI nélkül megy). Elutasításnál „⚠️ újrafelvétel ajánlott" marad.
- A write-gate az AI-fallback alatt is él (irreverzibilis lépésnél jóváhagyás). A futás végén a highlight-overlay törlődik.
- *Hátra (Fázis 2 többi): tárolt profilok (újrahasznosítható változók), postcondition-ellenőrzés.*

## 4.7.0
### Új – Rutinkönyvtár (MVP-gerinc, Fázis 1) — felvétel → mentés → visszajátszás
A termék magja: egy feladatot egyszer AI-aggyal felveszünk, elmentjük, majd **kód-szinten visszajátsszuk** (AI nélkül, ≈ingyen), amíg az oldal nem változik. Pro-funkció.
- **Felvétel az AI-futásból:** minden állapotváltó lépéshez (navigate/click/type/scroll/press_key/go_back) **stabil locatort** rögzítünk (id / name / data-testid / role+név / aria / placeholder / szöveg / css-path), nem a törékeny indexet. A locator a modellnek NEM megy el (token-semleges).
- **Mentés rutinként:** a futás után „💾 Mentés rutinként" — név + a `type`-mezők automatikusan **futáskor bekérhető változók** lesznek.
- **Rutinkönyvtár (🔁 a fejlécben):** mentett rutinok listája, futtatás / törlés. Pro mögött (Free-nek upsell).
- **Visszajátszás:** a locatort a `content.js` prioritásos + pontozott feloldással újra megkeresi (erős, egyértelmű találat kell), majd a meglévő click/type infra hajtja végre — **auto-wait**-tel és **write-gate**-tel (irreverzibilis lépésnél jóváhagyás). Több-frame: top frame, majd az összes frame.
- **Hibakezelés (Fázis 1):** ha egy locator nem talál egyértelmű elemet, a futás **kontrolláltan megáll** (megjelöli a rutint „⚠️ újrafelvétel ajánlott"-ként), és jelzi, hogy fejezd be Agent módban vagy vedd fel újra. *(A lépésenkénti AI-auto-heal + jóváhagyásos önjavítás a Fázis 2.)*
- Új fájl: `routines.js`. Tárolás: `chrome.storage.local` (`routines`). Terv: `mila-rutinkonyvtar-terv.md`.

## 4.6.8
### Új – Branding (Mila), Free/Pro funkció-gating, write-gate
- **Átnevezés Mila-ra (0. fázis higiénia):** a bővítmény neve, az ikon-tooltip és a beállítások címe mostantól **Mila** (HU+EN locale), az options lábléc is. *(Az ikonok cseréje — fehér francia bulldog — még hátra, képi asset kell hozzá.)*
- **Free / Pro tier (funkció-gating alap):** új `settings.tier` (`free` | `pro`), kézi kapcsoló a Beállítások tetején (élesben szerveres licenc-validálás lesz). **Free:** teljes értékű agent BYOK-kal (saját kulcs) + local modell, a beépített megbízhatósági skill. **Pro:** a saját (felhasználói) skillek aktívak az agent kontextusában. *(A háttérfutás és a rutinkönyvtár gatingje a következő körök.)* A free-t NEM nyomorítja: az agent ugyanúgy működik.
- **Write-gate (biztonság):** lehetséges visszafordíthatatlan kattintásnál (törlés / fizetés / megrendelés / leiratkozás — szűk minta-lista) a futás megáll és **emberi jóváhagyást** kér („Jóváhagyom ▶ / Mégse"). Elutasításnál az agent nem ismétli, más utat keres. Flag: `settings.opt.writeGate.enabled`. A jóváhagyás nem fut a 60s tool-timeoutba.
- **Options-mentés javítás:** a Beállítások mentése mostantól MERGE-el (nem törli a `userName` / `uiMode` / `silentMode` / `opt` mezőket, mint korábban).

## 4.6.7
### Új – Token-takarékos agent (Tier 1, biztonságos) + valós token-mérés
Cél: a managed motoron (olcsó vision-modellek OpenRouteren át) a COGS/marzs védelme, az elem-index-pontosság és az üzenet-párok megsértése NÉLKÜL. Minden kar flag mögött (`settings.opt`), bármelyik külön kikapcsolható.
- **DOM-first kép-kapuzás:** a `get_page_state` alapból KÉP NÉLKÜL ad állapotot (a számozott elemlista a kattintáshoz/íráshoz elég). Kép csak akkor megy, ha (a) a modell `with_screenshot:true`-val kéri (vizuális igény), (b) a rendszer kényszeríti — **futás eleje vagy navigáció után**, (c) üres az elemlista, vagy (d) Cloudflare-kihívás van. Így az agent nem „vakul meg", de nem küld képet minden körben. (A tool leírása + a system prompt ehhez igazítva.)
- **Kép-nyírás a kontextusban:** minden modell-hívás előtt a régi get_page_state screenshotokat helyben rövid szövegre cseréljük — **csak a legutóbbi kép marad**. Az üzenet-párok (tool_use↔tool_result / functionCall↔functionResponse) és a szöveges elemlista érintetlenek → nincs API-400, nincs index-vesztés. Mindhárom adapterre (Anthropic / OpenAI-kompatibilis / Gemini).
- **Felbontás-cap + JPEG:** az elküldött screenshot a viewportból számolt scale-lel max 768px hosszú élre csökken, JPEG q70 — capture-időben (CDP `clip.scale`), utólagos feldolgozás nélkül. Kevesebb image-token és byte.
- **Valós token-mérés:** futásonként a tényleges input/output token a válaszok `usage` mezőjéből (nem becslés); a futás végén egy „📊 Token-mérleg" sor mutatja a hívásszámot és az átlag inputot. Így a megtakarítás szám, nem ígéret.
- **Auto-wait (beépített várakozás):** a `click` / `type(submit)` / `navigate` / `go_back` / `deep_click` / `press_key(Enter,Tab)` után az agent MAGÁTÓL megvárja az oldal megnyugvását — előbb a teljes betöltést (WAIT_FOR_LOAD), majd a **DOM-csendesedést** (MutationObserver a content scriptben: `settleQuietMs` mozdulatlanság, `settleMaxMs` kemény plafonnal). Így az AI-nak nem kell külön `wait()`-et kérnie a dinamikus/SPA-tartalomra → eltűnik a legdrágább (polling) minta a sok-lépéses session-ökből. A `wait` tool és a system prompt ehhez igazítva (csak külső, hosszú folyamatra kérjen várakozást). Flag: `settings.opt.autoWait` (kikapcsolva a régi fix késleltetés marad).
- **429-backoff (rate-limit router) minden adapteren:** a modell-hívás 429 (rate-limit) / 503 / 500 esetén exponenciális backoff-fal újrapróbál (a `Retry-After` fejlécet figyelve), max 3 próba. Anthropic + Gemini a közös `fetchRetry` helperrel, az OpenAI-kompatibilis ág (Qwen/OpenRouter/Groq/…) a meglévő retry-loopjába integrálva (a `tool_use_failed` kezelés megmarad). A free tier percenkénti limitje így nem buktatja el a futást.
- **Managed modell-route (OpenRouter):** olcsó alap modell → **GUI-nehéz fallback** automatikus váltással. Két kiváltó: (a) rate-limit/torlódás a backoff után → egyszer átvált a fallbackre és azonnal újrapróbál; (b) beragadás (nincs haladás) → egyszer erősebb modellre vált. Alapból KI; `settings.opt.route = { enabled:true, primary:"…", fallback:"…", fallbackOnRateLimit, fallbackOnStuck }` a SAJÁT, ellenőrzött OpenRouter model-ID-kkel. *(Az EU-routing szabály érzékeny adatra külön kör — még NINCS benne.)*
- **Kliensoldali credit-fék (marzs-védelem a szerveres backend előtt):** managed (OpenRouter) futásnál a valós token-mérésből becsült Ft-költség egy **havi keretbe** gyűlik (`chrome.storage.local`, hónapfordulón nullázódik). A keret elérésekor: indításnál blokkol (BYOK-ra irányít), futás közben kontrolláltan leáll; `warnAtPct`-nál figyelmeztet. A futás végén „💳 Havi managed keret" sor mutatja az állást. Konfig: `settings.opt.creditFek` (`capFt` alap 1500, `usdHuf`, model-árak — a sajátoddal felülírandó). Csak managed-re vonatkozik; BYOK-nál nem számol. *(Soft, kliensoldali — a kemény, megkerülhetetlen fék a szerveres licenc-validálás lesz.)*

### Megjegyzés a Free / üzleti modellhez (kódot még nem érint)
- A Free ág marad, de NEM megnyomorítva: BYOK + local (saját kulcs / LM Studio / Ollama), 0 token-COGS. Monetizáció: **nyílt, megjelölt** szponzoráció Mila saját oldalsávján — NEM bújtatott affiliate (CWS-delistelési + bizalom-kockázat). A 900 Ft tier mögé: háttérfutás + skillek + rutinkönyvtár.

## 4.6.6
### Új – Mila persona, csendes mód, finomítások
- **Mila név + felhasználónév:** az asszisztens mostantól „Mila” néven mutatkozik be (chatben és agentként is). Első indításkor (vagy ha még nincs név) megkérdezi: „Hogy szólítsalak?” — a választ eltárolja (settings.userName), és a nevedet használja a megszólításban. Kihagyható.
- **Csendes mód kapcsoló:** a mode-bar mellett egy „🔇 Csendes” kapcsoló. Bekapcsolva az agent nem pakolja tele a chatet a lépésekkel — csak egy frissülő „Mila dolgozik csendben…” sor látszik, a végén a végeredmény (a háttér-log és a hibák/handoff továbbra is láthatók). A választás megjegyződik. *(Az „első futás látható, megszokott rutin csendben” automatikus változat a későbbi mentett rutin könyvtárra épül.)*
- **Cloudflare-pittyen:** amint az agent kihívást érzékel (automatikus VAGY interaktív), rövid pittyenés jelez — nem csak a kézi átadásnál.
- **Némi emberszerű egérmozgás:** a CDP-kattintás (deep_click) előtt az esetek kb. felében pár köztes pont mentén, kis véletlen szórással „odaér” a kurzor. Csak a „mozdulatlan kurzor” gyanújelet tompítja; NEM captcha/anti-bot megkerülő, és nem lassítja érezhetően.

## 4.6.5
### Új – Cloudflare / emberi ellenőrzés kezelése + értesítések
- **Cloudflare-felismerés:** a get_page_state mostantól jelzi, ha az oldalon Cloudflare-kihívás van. Kétféle: automatikus („Egy pillanat… / Checking your browser") — ilyenkor az agent NEM kattint, hanem vár és újraellenőriz, amíg elmúlik; interaktív („Nem vagyok robot" / Turnstile) — ezt az agent NEM próbálja megoldani.
- **request_human eszköz (ember-átadás):** interaktív ellenőrzésnél, bejelentkezésnél, 2FA-nál vagy fizetés-megerősítésnél az agent megáll, és átadja a vezérlést a felhasználónak. A chatben megjelenik egy „Megoldottam — folytasd ▶" gomb; amíg rá nem böksz, a futás vár (időkorlát nélkül). Utána az agent friss állapotot kér és folytatja.
- **Figyelmeztető hang + rendszerértesítés:** amikor az agent beavatkozást kér (handoff), pittyen és rendszerértesítést dob. A feladat befejezésekor is jelez, ha közben más fülön/ablakban dolgozol (nem aktív az ablak) — ahogy a desktop appok szoktak. (Új jogosultság: notifications.)

## 4.6.4
### Új – Egyszerű / Haladó nézet + onboarding
- **Egyszerű nézet (alapértelmezett):** a modellválasztó egyetlen, letisztult listára szűkül, és CSAK három ingyenes, agent-képes (vision+tool) modellt mutat: **Gemini 2.5 Flash**, **Gemini 3.5 Flash**, **Groq Llama 4 Scout**. A többi szolgáltató és modell nem is látszik. A model-bar jobb szélén egy gombbal lehet **Haladó** nézetre váltani (ott minden szolgáltató és modell elérhető, mint eddig). A választás megjegyződik (`settings.uiMode`).
- **Onboarding (első indítás):** ha egyszerű nézetben még egyik ingyenes szolgáltatóhoz sincs API-kulcs, egy 3 lépéses vezetett panel fogad: válassz Gemini vagy Groq, nyisd meg a kulcs-oldalt (közvetlen link), illeszd be a kulcsot, és kész — egyből az adott ingyenes modellre állunk. Innen is át lehet váltani haladó nézetre.

## 4.6.3
### Javítás
- **A sima Chat mód mostantól működik.** Eddig a chat az üres "assistant" helykitöltő üzenetet is elküldte a modellnek, amitől pl. a Gemini 400-as hibát adott ("üres parts") — ezért nem jött válasz. Most a kérésbe csak a valós üzenetek mennek. (A Gemininél a defenzív szűrés is bekerült: üres parts-ú üzenet nem megy ki.)

### Változás
- **Beszélgetés-mentés: maximum 3 megtartott chat.** A korábbi 100 helyett a rendszer a 3 legutóbb használt beszélgetést tartja meg (a régebbiek automatikusan kiesnek). Az aktuális beszélgetés mindig megmarad. Új beszélgetés a ＋ gombbal indítható, a History (≡) gombnál a 3 mentett érhető el.

## 4.6.2
### Javítás
- **Beragadás-detektor finomítva:** a `wait`, `read_text` és `get_page_state` (megfigyelő eszközök) többé NEM számítanak bele az ismétlés-/nézelődés-figyelőbe. Így egy jogos, hosszú "várj, amíg a másik fél generál" ciklus (sok egymást követő `wait`, akár azonos másodperccel) nem vált ki téves leállást. A kemény leállás csak valódi állapotváltó akció ismétlésénél (pl. ugyanarra a gombra 5×), vagy tényleges nézelődés-spinnél (csak get_page_state több körön át) fut le.

## 4.6.1
### Új – Modell-lekérdezés szűrő
- A "Lekérdez" (modellek lekérése) mostantól kiszűri az agentként nem használható modelleket: kép-generálás (`*-image`), TTS/audio (`*-tts`, audio, realtime), videó (veo/sora), embedding, moderáció, valamint a generateContent-en nem hívható agent-only modellek (deep-research, antigravity) és a külön protokollt igénylő computer-use. A duplikátumokat is eltávolítja. Így nem lehet véletlenül olyan modellt választani az agenthez, ami 404-et vagy rossz modalitást adna. A státusz jelzi, hány modellt szűrt ki.

## 4.6.0
### Új – Fájl le- és feltöltés
- **download eszköz:** fájl letöltése a Letöltések mappába — közvetlen URL-lel, vagy egy számozott elem (link/kép) indexével. A böngésző saját, biztonságos letöltőjét használja.
- **upload_file eszköz:** a FELHASZNÁLÓ által az oldalsávba csatolt fájl feltöltése egy weboldali fájl-mezőbe, az OS fájlválasztó dialógus megnyitása NÉLKÜL (CDP DOM.setFileInputFiles). A megjelölés a rejtett fájl-inputot is megtalálja (label/gomb mögött).
- **Biztonsági modell:** az agent KIZÁRÓLAG a felhasználó által kézzel csatolt fájlt tudja feltölteni — tetszőleges lemez-fájlhoz nem fér hozzá. A feltöltéshez a csatolt fájl ideiglenes másolata a Letöltések mappába kerül (mert a natív feltöltés valódi elérési utat igényel).
- Új jogosultság: `downloads`.

### Korlát (béta)
- A feltöltés a fő dokumentum fájl-mezőit támogatja. Ha a mező cross-origin/iframe-ben van, egyelőre nem megy — erről egyértelmű hibaüzenet szól.
- A feltöltés időzítés-érzékeny (letöltés befejezése, mező-megtalálás), ezért élesben, a saját webshopodon tesztelendő.

## 4.5.0
### Új – Beragadás-védelem (motor-szint)
- **Stale-index őr:** navigáció (navigate / go_back / kattintás kiváltotta oldalváltás) után az agent NEM hajt végre kattintást/beírást a régi, elavult elem-indexekre — előbb kötelezően friss get_page_state kell. (Ez volt a „a régi oldal adataiban keres" hiba.) URL-alapú érzékelés is figyeli, ha közben megváltozott a lap.
- **Automatikus natív fallback:** ha a sima `click` vagy `type` elhasal (overlay, custom widget), az agent magától natív CDP-kattintással/beírással újrapróbálja az elem koordinátáján — így nem akad meg egy gombnyomáson.
- **Ismétlés- és „csak nézelődés"-felismerés:** ha ugyanazt a műveletet ismétli eredmény nélkül, vagy több körön át csak nézi az oldalt, előbb figyelmeztetést kap (válts stratégiát), majd a futás kontrolláltan leáll — nem pörög végig az 50 iteráción.
- **Eszköz-időtúllépés (60 mp):** ha egy lépés beragad (nem válaszoló lap), nem fagy be a teljes futás.

### Új – Skill .md import / export (megosztható packok)
- **Export .md** skillenként, és **Összes exportálása (.md)** egy packbe (a saját skillek).
- **Import .md:** egy vagy több .md fájl behúzása; a frontmatteres formátumot (name / match / description / openingThought + markdown törzs) olvassa, és beolvasztja a saját skillek közé (duplikátum-védelemmel). Egy fájl több skillt is tartalmazhat (a `<!-- ===SKILL=== -->` elválasztóval).

## 4.4.1
### Változás
- **A Shoprenter és UNAS beépített PÉLDA-skillek is eltávolítva.** Mostantól az EGYETLEN beépített skill a univerzális „Megbízhatósági alapelvek". A beépített skill-lista így teljesen őszinte: csak az van benne, ami 100%-ban megbízható (tiszta utasítás, nem függ oldal-DOM-tól).
- A Shoprenter/UNAS minta a **kézikönyvbe** került át „így néz ki egy jó skill" példaként — a minta nem veszett el, csak nem terheli a kódot fél-kész skillként.
- Az options skill-intro szövege (HU + EN) frissítve: már nem említ beépített példa-skilleket.
- A kézikönyv mostantól a csomag része (HU + EN).

## 4.4.0
### Új – Háttérben futó agent (párhuzamos munka)
- **A futó agent immár a saját, rögzített lapján dolgozik, és NEM követi a felhasználót.** Indítás után a cél-tab a futás végéig rögzítve van; közben nyugodtan átválthatsz másik fülre/ablakra és dolgozhatsz tovább.
- **Háttér-screenshot CDP-vel (`Page.captureScreenshot`).** A korábbi `captureVisibleTab` csak a látható lapról tudott képet készíteni, ezért az agent lapját előtérben kellett tartani. Az új megoldás a renderelőből dolgozik, így a háttérben lévő lapról is készül kép. (Fallback: a régi módszer, ha a CDP nem elérhető.)
- A futás közben az aktív-tab figyelő (`updateAgentTargetInfo`) nem írja felül a rögzített cél-tabot; a futás végén automatikusan visszaáll.

### Megjegyzés
- Mivel a háttér-screenshot a Chrome DevTools Protocolt használja, a **sárga „this browser is being debugged" sáv a teljes agent-futás alatt látható** az agent lapján (eddig csak a deep_* eszközöknél jelent meg). Ez a háttérben futás ára, és a futás végén eltűnik.

## 4.3.0
### Új
- **Biztonsági mentés (Backup) az options oldalon.** A beállítások (API-kulcsok, modellek, rendszerprompt) és a saját skillek egy JSON fájlba menthetők, és frissítés/újratelepítés után visszatölthetők. A skill-visszatöltés beolvaszt (id alapján), nem töröl. A beszélgetések opcionálisan vihetők. (Figyelem: a fájl olvasható formában tartalmazza az API-kulcsokat.)
- **Nyitó gondolat minden skillben.** Új, kötelező `openingThought` mező — ezt olvassa elöl az agent, mielőtt cselekszik. A system promptban kiemelt blokkként jelenik meg.
- **Univerzális skill-match (`*`).** Egy skill minden oldalra illeszthető. Erre épül az új beépített "Megbízhatósági alapelvek" skill.
- **Beépített "Megbízhatósági alapelvek" skill (flagship, 100% megbízható, mert tiszta utasítás):** kikényszeríti, hogy az agent navigáció után új get_page_state-ből dolgozzon (ne elavult adatból), és ne ragadjon be egy váratlan gombnyomás miatt.
- Diszkrét névjegy (Molnár Barna + LinkedIn) az options oldal láblécében.

### Változás
- A beépített **GTM / GA4 / Google Ads** skillek eltávolítva (fél-kész skillek többet ártottak). Helyettük a felhasználó saját, teljes skillt rögzíthet, ami a Backuppal túléli a frissítést.
- A **Shoprenter** és **UNAS** skillek immár egyértelműen "PÉLDA – nem teljes" jelöléssel, mintaként.

> 🇬🇧 English entries below each version, 🇭🇺 magyar a verziók alatt.

## v4.2.0 — Internationalization (i18n)

### Added
- **Full EN/HU localization** via Chrome's native i18n (`_locales/en`, `_locales/hu`, `chrome.i18n`).
  - UI language follows the browser language automatically (`default_locale: en`).
  - All side-panel and options-page strings, status/step messages, confirms and alerts are localized.
- `i18n.js` bootstrap fills `data-i18n` / `data-i18n-ph` / `data-i18n-title` attributes on load.
- `manifest.json`: `author`, `homepage_url`, and `__MSG_*__` name/description.

### 🇭🇺 Magyar
- **Teljes EN/HU lokalizáció** a Chrome natív i18n rendszerével. A UI nyelve a böngésző nyelvét követi.
- Minden oldalsáv- és beállítás-szöveg, státusz/lépés-üzenet, megerősítés és figyelmeztetés fordítva.
- A skillek belső tartalma és az agent system promptja szándékosan változatlan (működést érintene).

## v4.1.0 — Power user mode

### Added
- **Chrome DevTools Protocol (CDP) fallback tools** for cross-origin iframes, Shadow DOM, anti-bot pages:
  - `deep_click(x, y)` — native mouse event by viewport coordinate
  - `deep_type(text)` — native keyboard input into focused element
  - `press_key(key)` — Enter, Tab, Escape, Backspace, arrow keys
- Automatic debugger detach when agent finishes (yellow bar disappears)
- Agent iteration limit bumped: 25 → 50
- Anthropic moved to first position in provider dropdown (default for Claude Max users)

### Changed
- System prompt now explains when to use CDP tools vs content script tools
- Background service worker handles CDP attach/detach lifecycle automatically

### Notes
- When CDP tools fire, Chrome shows a yellow "this browser is being debugged" bar at the top.
  This is a Chrome security feature — cannot be hidden. It disappears after agent run completes.

## v4.0.0 — Skills, logs, iframes, free providers

### Added
- Same-origin iframe support via content script `allFrames: true` injection
- Structured agent run logging with JSON export
- Skill system: markdown knowledge packs auto-loaded by URL match
  - Built-in skills: GTM, GA4, Google Ads, Shoprenter, UNAS
- Free providers (Groq, Gemini, OpenRouter) promoted to top of dropdown
- MIT license, README in EN + HU for GitHub release

## v3.0.1 — Bug fixes
- Side panel listens to `chrome.storage.onChanged` (settings update without reload)
- `getActiveTab()` skips extension's own tabs (no more clicking on Settings page)
- Tab change auto-updates agent target info

## v3.0.0 — Multi-provider agent
- Native tool use adapters for 3 formats:
  - Anthropic (`tool_use` blocks)
  - OpenAI-compat (OpenAI, Groq, xAI, DeepSeek, OpenRouter, custom)
  - Gemini (`functionCall` parts)
- All 8 providers now support agent mode

## v2.0.0 — Agent mode + chat
- Side panel with chat + agent toggle
- Anthropic-only agent loop with screenshot + DOM annotation
- File upload (images, PDF, text)

## v1.0.0 — Multi-provider chat
- Initial release: streaming chat across 6 providers
