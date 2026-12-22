// ============================================================
// MultiChat Agent - Content Script
// Befecskendezve fut a céllapon. Felelős:
// - kattintható/írható elemek indexelése
// - kattintás, írás, scroll, szöveg-kiolvasás
// ============================================================

(function () {
  if (window.__multichatContentScriptLoaded) return;
  window.__multichatContentScriptLoaded = true;

  // Frame info
  const IS_TOP_FRAME = window.top === window.self;
  const FRAME_URL = location.href;

  // Globális regisztrált elem-térkép: index -> elem
  let _elementMap = new Map();
  let _highlightContainer = null;

  // ----- Üzenetkezelő -----
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    handle(msg).then(sendResponse).catch((err) => {
      sendResponse({ ok: false, error: err.message || String(err) });
    });
    return true;
  });

  async function handle(msg) {
    switch (msg.type) {
      case "PING":
        return { ok: true, pong: true, isTopFrame: IS_TOP_FRAME, url: FRAME_URL };

      case "GET_PAGE_STATE":
        return { ok: true, state: getPageState(msg.options || {}), frame: { isTop: IS_TOP_FRAME, url: FRAME_URL } };

      case "PAGE_SUMMARY":
        return { ok: true, summary: pageSummary() };

      case "CLICK":
        return { ok: true, ...(await doClick(msg.index)) };

      case "TYPE":
        return { ok: true, ...doType(msg.index, msg.text, msg.clear) };

      case "SCROLL":
        return { ok: true, ...doScroll(msg.direction, msg.amount, msg.index) };

      case "READ_TEXT": {
        const rt = readPageText(msg.maxChars || 8000, !!msg.fromEnd);
        return { ok: true, ...rt, frame: { isTop: IS_TOP_FRAME, url: FRAME_URL } };
      }

      case "READ_STRUCTURED":
        return { ok: true, ...readStructured(msg.maxRows || 200) };

      case "HIGHLIGHT_OFF":
        clearHighlights();
        return { ok: true };

      case "GET_ELEMENT_URL":
        return { ok: true, ...getElementUrl(msg.index) };

      case "MARK_UPLOAD_TARGET":
        return { ok: true, ...markUploadTarget(msg.index) };

      case "UNMARK_UPLOAD_TARGET":
        document.querySelectorAll('[data-mca-upload="1"]').forEach((e) => e.removeAttribute("data-mca-upload"));
        return { ok: true };

      case "UPLOAD_INJECT_BYTES":
        // Munkamappából érkező fájl bájtjait (base64) beállítja a cél fájl-inputra DataTransfer-rel
        // (nem kell OS-dialógus, sem valódi lemez-path). Általános — bármely sima input[type=file]-ra.
        return { ok: true, ...injectFileBytes(msg.index, msg.base64, msg.filename, msg.mime) };

      case "WAIT_SETTLE": {
        const r = await waitForSettle(msg.quietMs || 450, msg.maxMs || 4000, {
          rootSelector: msg.rootSelector || null,
          requireChange: !!msg.requireChange,
          minChanges: msg.minChanges || 0,
          minMs: msg.minMs || 0,
          detectBusy: !!msg.detectBusy,
        });
        return { ok: true, ...r };
      }

      case "LOCATOR_CLICK": {
        const el = resolveLocator(msg.locator);
        if (!el) return { ok: true, found: false };
        return { ok: true, found: true, ...(await doClickEl(el)) };
      }

      case "LOCATOR_READ": {
        // Ellenőrzéshez: a rutin-lépés elemének jelenlegi értéke (mentés utáni visszaolvasás).
        const el = resolveLocator(msg.locator);
        if (!el) return { ok: true, found: false };
        let value = "";
        if (el instanceof HTMLSelectElement) value = Array.from(el.selectedOptions).map((o) => o.text.trim()).join(", ");
        else if ("value" in el && typeof el.value === "string") value = el.value;
        else value = el.innerText || el.textContent || "";
        return { ok: true, found: true, value: String(value).slice(0, 2000) };
      }

      case "LOCATOR_TYPE": {
        const el = resolveLocator(msg.locator);
        if (!el) return { ok: true, found: false };
        return { ok: true, found: true, ...doTypeEl(el, msg.text || "", msg.clear !== false) };
      }

      default:
        return { ok: false, error: "Unknown content message: " + msg.type };
    }
  }

  // A számozott elem (vagy benne lévő link/kép) abszolút URL-je — letöltéshez
  function getElementUrl(index) {
    const el = _elementMap.get(index);
    if (!el) return { error: `No element #${index}. Refresh the state (get_page_state).` };
    const cand =
      el.href ||
      el.src ||
      (el.querySelector && (el.querySelector("a[href]")?.href || el.querySelector("img[src]")?.src)) ||
      el.getAttribute?.("data-src") ||
      "";
    if (!cand) return { error: `Element #${index} has no downloadable URL (no href/src).` };
    return { url: cand };
  }

  // Munkamappa-fájl injektálása a cél fájl-inputra (base64 → File → DataTransfer).
  // Általános út: nem kell CDP/valódi path. Sima input[type=file]-ra megy (label/gomb mögöttire is).
  // Drag-drop zóna / iframe egyelőre NEM (azt a Shoprenter-specifikus kör hozza).
  function injectFileBytes(index, base64, filename, mime) {
    const el = _elementMap.get(index);
    if (!el) return { error: `No element #${index}. Refresh the state (get_page_state).` };
    const input = findFileInput(el);
    if (!input) return { error: `No file input found for element #${index} (it may be a drag-and-drop zone or inside an iframe, which is not supported yet).` };
    try {
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], filename, { type: mime || "application/octet-stream" });
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return { injected: filename };
    } catch (e) {
      return { error: "File injection failed: " + e.message };
    }
  }

  // Megjelöli a feltöltendő fájl-inputot (a rejtett inputot is megtalálja),
  // hogy a háttér CDP-vel beállíthassa rá a fájlt.
  function markUploadTarget(index) {
    const el = _elementMap.get(index);
    if (!el) return { error: `No element #${index}. Refresh the state (get_page_state).` };
    document.querySelectorAll('[data-mca-upload="1"]').forEach((e) => e.removeAttribute("data-mca-upload"));
    const input = findFileInput(el);
    if (!input) {
      return { error: `No file input (input[type=file]) found for element #${index}. Point at another element, or it may be inside an iframe.` };
    }
    input.setAttribute("data-mca-upload", "1");
    return { markedFileInput: true };
  }

  function findFileInput(el) {
    if (el.tagName === "INPUT" && el.type === "file") return el;
    if (el.querySelector) {
      const f = el.querySelector('input[type="file"]');
      if (f) return f;
    }
    if (el.tagName === "LABEL" && el.htmlFor) {
      const t = document.getElementById(el.htmlFor);
      if (t && t.tagName === "INPUT" && t.type === "file") return t;
    }
    const form = el.closest && el.closest("form");
    if (form) {
      const f = form.querySelector('input[type="file"]');
      if (f) return f;
    }
    const all = Array.from(document.querySelectorAll('input[type="file"]'));
    if (all.length === 1) return all[0]; // egyértelmű eset
    return null;
  }

  // ============================================================
  // PAGE STATE – kattintható/írható elemek indexelve
  // ============================================================
  const INTERACTIVE_SELECTORS = [
    "a[href]", "button", "input:not([type=hidden])", "textarea", "select",
    "[role=button]", "[role=link]", "[role=textbox]", "[role=combobox]", "[role=checkbox]",
    "[role=radio]", "[role=menuitem]", "[role=tab]", "[onclick]",
    "[tabindex]:not([tabindex='-1'])", "[contenteditable]:not([contenteditable=false])",
  ];

  // Az elem hozzáférhető neve: amit egy ember feliratként látna mellette.
  function accessibleName(el) {
    const aria = el.getAttribute("aria-label");
    if (aria && aria.trim()) return aria.trim();
    const lb = el.getAttribute("aria-labelledby");
    if (lb) {
      const t = lb.split(/\s+/).map((id) => document.getElementById(id)?.innerText || "").join(" ").trim();
      if (t) return t;
    }
    const tag = el.tagName;
    if ((tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") && el.labels && el.labels.length) {
      const t = Array.from(el.labels).map((l) => (l.innerText || "").trim()).join(" ").trim();
      if (t) return t;
    }
    if (tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
      const t = (el.innerText || el.textContent || "").trim();
      if (t) return t;
    }
    return el.getAttribute("placeholder") || el.title || el.getAttribute("alt") || "";
  }

  function getPageState({ highlight = true, includeOffscreen = false, maxElements = 150, startIndex = 0 }) {
    _elementMap = new Map();
    try { _textLines = textLinesSnapshot(); } catch (e) {}
    clearHighlights();

    const selectors = INTERACTIVE_SELECTORS;
    let all = Array.from(document.querySelectorAll(selectors.join(",")));
    // MODÁL-FÓKUSZ: ha nyitott modál/dialógus van, az ő elemei kerülnek ELŐRE (a modálok jellemzően a
    // <body> végén vannak → a 150-es keretből kiszorultak), a háttérben TAKART elemek pedig kimaradnak
    // (úgysem kattinthatók). Ez a komplex admin-modálokon (média-kezelő, fancybox) a flailing fő oka volt.
    const modal = findTopModal();
    if (modal) all = orderForModal(all, modal, includeOffscreen);
    const elements = [];
    const seen = new Set(); // a már felvett elemek (a 2. pass duplikátum-szűréséhez)
    let idx = startIndex;

    for (const el of all) {
      if (!isInteractable(el, includeOffscreen)) {
        // KIVÉTEL: a fájl-feltöltő inputot a modern oldalak ELREJTIK (egy szép gomb mögé) —
        // de a feltöltéshez (upload_file) pont ez kell, láthatóság nélkül is működik rajta.
        if (!(el.tagName === "INPUT" && (el.type || "").toLowerCase() === "file")) continue;
      }
      const info = describeElement(el, idx);
      if (!info) continue;
      _elementMap.set(idx, el);
      seen.add(el);
      elements.push(info);
      idx++;
      if ((idx - startIndex) >= maxElements) break;
    }

    // 2. PASS — „kattintható, de jelöletlen" elemek (pl. SPA-FÜLEK: href nélküli <a>, tab/nav-class,
    // cursor:pointer div/span). Ezek nem matchelnek a standard selectorokra, de a felhasználónak
    // KELLENEK (Shoprenter termék-fülek: Adatok / További képek / stb.). Korlátozott jelölt-halmaz
    // + cursor:pointer + rövid szöveg → fülek/nav-elemek, kevés zaj.
    if ((idx - startIndex) < maxElements) {
      let cand = Array.from(document.querySelectorAll('a, li, [role=tab], [class*="tab" i], [class*="nav" i], [class*="menu" i], [class*="btn" i]'));
      if (modal) cand = orderForModal(cand, modal, includeOffscreen);
      for (const el of cand) {
        if ((idx - startIndex) >= maxElements) break;
        if (seen.has(el)) continue;
        if (!isInteractable(el, includeOffscreen)) continue;
        const txt = (el.innerText || el.textContent || "").trim();
        if (!txt || txt.length > 80) continue; // csak rövid-szövegű (fül/gomb), ne konténer
        let cur = "";
        try { cur = window.getComputedStyle(el).cursor; } catch (e) {}
        const looksTab = /tab|nav|menu/i.test(el.className || "") || el.getAttribute("role") === "tab";
        if (cur !== "pointer" && !looksTab) continue; // kattintható jel kell
        const info = describeElement(el, idx);
        if (!info) continue;
        _elementMap.set(idx, el);
        seen.add(el);
        elements.push(info);
        idx++;
      }
    }

    if (highlight) drawHighlights(elements);

    // A LÁTHATÓ RÉSZEN KÍVÜLI elemek száma: a lista szándékosan csak a viewportot sorolja fel, de ha
    // erről nem szólunk, a modell egy kis ablakban (vagy egy hosszú lap tetején) üresnek hiszi a lapot.
    // `cut`: a látható, de a maxElements határ miatt kimaradt elemek száma (eddig ez jelzés nélkül maradt).
    let offAbove = 0, offBelow = 0, cut = 0;
    const full = (idx - startIndex) >= maxElements;
    if (!includeOffscreen) {
      const vh = window.innerHeight;
      let checked = 0;
      for (const el of all) {
        if (++checked > 3000) break; // nagyon nagy lapon ne lassítson
        if (seen.has(el)) continue;
        if (!isInteractable(el, true)) continue;
        const r = el.getBoundingClientRect();
        if (r.bottom < 0) offAbove++;
        else if (r.top > vh) offBelow++;
        else if (full && isInteractable(el, false)) cut++;
      }
    }

    return {
      url: location.href,
      title: document.title,
      scroll: {
        x: window.scrollX,
        y: window.scrollY,
        pageHeight: document.documentElement.scrollHeight,
        viewportHeight: window.innerHeight,
      },
      elements,
      sig: interactiveSig(),
      ...((offAbove || offBelow) ? { offscreen: { above: offAbove, below: offBelow } } : {}),
      ...(cut ? { truncated: cut } : {}),
      ...(modal ? { modal: describeModal(modal) } : {}),
      ...((() => { const w = findHiddenWidgets(); return w.length ? { widgets: w } : {}; })()),
    };
  }

  // REJTETT WIDGETEK: a szövegszerkesztők (CKEditor/TinyMCE) és a kibővített legördülők (Chosen,
  // Select2) az eredeti <textarea>/<select> mezőt elrejtik, így az nem kerül az elemlistába, a
  // látható „álelem” pedig gépelésre/kattintásra gyakran nem reagál. Ezeket kész widget_set-célponttal
  // soroljuk fel, hogy a modell egy lépésben beállíthassa őket (próbálgatás helyett).
  function findHiddenWidgets() {
    const out = [];
    const sel = (el) => el.id ? "#" + CSS.escape(el.id) : (el.name ? `${el.tagName.toLowerCase()}[name="${el.name}"]` : "");
    const hidden = (el) => { const cs = getComputedStyle(el); return cs.display === "none" || cs.visibility === "hidden" || el.offsetWidth === 0; };
    const labelOf = (el) => {
      const l = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest("label");
      return ((l && l.innerText) || el.getAttribute("aria-label") || el.name || el.id || "").trim().replace(/\s+/g, " ").slice(0, 60);
    };
    try {
      for (const ta of document.querySelectorAll("textarea")) {
        if (out.length >= 12) break;
        if (!hidden(ta) || !sel(ta)) continue;
        const next = ta.nextElementSibling;
        const tiny = next && /tox|mce/.test(next.className || "");
        out.push({ kind: "rich-text", label: labelOf(ta), op: tiny ? "tinymce" : "ckeditor", target: ta.id || ta.name });
      }
      for (const pm of document.querySelectorAll(".ProseMirror[contenteditable='true']")) {
        if (out.length >= 12) break;
        const wrap = pm.closest("[id]");
        out.push({ kind: "rich-text", label: labelOf(pm) || "rich text", op: "prosemirror", target: wrap && wrap !== pm ? "#" + CSS.escape(wrap.id) : "" });
      }
      for (const s of document.querySelectorAll("select")) {
        if (out.length >= 12) break;
        if (!hidden(s) || !sel(s)) continue;
        const next = s.nextElementSibling;
        const op = next && /chosen-container/.test(next.className || "") ? "chosen" : (next && /select2/.test(next.className || "") ? "select2" : "select");
        const options = Array.from(s.options).map((o) => o.text.trim()).filter(Boolean).slice(0, 20);
        out.push({ kind: "dropdown", label: labelOf(s), op, target: sel(s), options });
      }
    } catch (e) {}
    return out;
  }

  // A látható interaktív elemek lenyomata (tag + felirat, érték NÉLKÜL — a gépelés nem számít
  // oldalváltozásnak). A get_page_state és a PAGE_SUMMARY ugyanígy számolja; ha a kettő egyezik,
  // a modell kezében lévő indexek még érvényesek. NEM nyúl az _elementMap-hez.
  function interactiveSig() {
    let all = Array.from(document.querySelectorAll(INTERACTIVE_SELECTORS.join(",")));
    const modal = findTopModal();
    if (modal) all = orderForModal(all, modal, false);
    let h = 0, n = 0;
    for (const el of all) {
      if (!isInteractable(el, false)) continue;
      const k = el.tagName + ":" + accessibleName(el).slice(0, 40);
      for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0;
      if (++n >= 150) break;
    }
    return n + ":" + (h >>> 0).toString(36) + (modal ? ":m" : "");
  }

  // Rövid, az akció után gyűjtött összefoglaló: URL, cím, modál, látható hiba/siker-üzenetek, lenyomat.
  // ÚJ SZÖVEGSOROK: a sikerüzenetek gyakran sima bekezdésben jelennek meg (nem role=alert), ezért az
  // akció utáni összefoglaló azokat a látható szövegsorokat is jelzi, amelyek az előző pillanatkép
  // (get_page_state vagy előző összefoglaló) óta jelentek meg. Beviteli mezők értéke nem számít.
  let _textLines = null;
  function textLinesSnapshot() {
    const t = (document.body && document.body.innerText) || "";
    return new Set(t.split("\n").map((x) => x.trim().replace(/\s+/g, " ")).filter((x) => x && x.length <= 300).slice(0, 4000));
  }
  function newTextLines() {
    const now = textLinesSnapshot(), prev = _textLines;
    _textLines = now;
    if (!prev) return [];
    const out = [];
    for (const l of now) { if (!prev.has(l)) { out.push(l.slice(0, 160)); if (out.length >= 3) break; } }
    return out;
  }

  function pageSummary() {
    const modal = findTopModal();
    const newText = newTextLines();
    const alerts = [];
    try {
      const nodes = document.querySelectorAll('[role=alert],[role=status],.alert,.toast,.notification,.notice,.error,.invalid-feedback,.help-block.error,.message-error,.message-success');
      for (const n of nodes) {
        if (alerts.length >= 3) break;
        const r = n.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const t = (n.innerText || "").trim().replace(/\s+/g, " ").slice(0, 160);
        if (t && !alerts.includes(t)) alerts.push(t);
      }
    } catch (e) {}
    return {
      url: location.href, title: document.title, sig: interactiveSig(),
      ...(modal ? { modal: describeModal(modal) } : {}),
      ...(alerts.length ? { alerts } : {}),
      ...(newText.length ? { new_text: newText } : {}),
    };
  }

  // A legfelső NYITOTT modál/dialógus (vagy null). Előbb a szemantikus/ismert jelölők, aztán egy óvatos
  // általános minta: fix pozíciós, magas z-indexű, a viewport ≥25%-át fedő, látható réteg.
  function findTopModal() {
    const known = [
      "dialog[open]", "[aria-modal=true]", "[role=dialog]", "[role=alertdialog]",
      ".modal.show", ".modal.in", ".fancybox-wrap", ".fancybox-container", ".fancybox__container",
      ".ui-dialog", ".swal2-popup", ".mfp-wrap", ".featherlight", ".MuiDialog-root", ".ReactModal__Content",
    ];
    const vis = (el) => {
      const st = window.getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") return false;
      const r = el.getBoundingClientRect();
      return r.width > 40 && r.height > 40 && r.bottom > 0 && r.top < window.innerHeight;
    };
    const zOf = (el) => {
      let z = 0;
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const v = parseInt(window.getComputedStyle(n).zIndex, 10);
        if (Number.isFinite(v)) z = Math.max(z, v);
      }
      return z;
    };
    let cands = [];
    try { cands = Array.from(document.querySelectorAll(known.join(","))).filter(vis); } catch (e) {}
    if (!cands.length) {
      const vw = window.innerWidth, vh = window.innerHeight;
      for (const el of document.body ? document.body.querySelectorAll("div, section, aside") : []) {
        const st = window.getComputedStyle(el);
        if (st.position !== "fixed") continue;
        const z = parseInt(st.zIndex, 10);
        if (!(z >= 100)) continue;
        const r = el.getBoundingClientRect();
        if (r.width * r.height < 0.25 * vw * vh) continue;
        if (!vis(el)) continue;
        // legyen benne valami kezelhető (ne egy üres dekor-réteg legyen)
        if (!el.querySelector("button, a[href], input, select, textarea, iframe, [role=button]")) continue;
        cands.push(el);
      }
    }
    if (!cands.length) return null;
    // Egymásba ágyazott jelöltekből a legbelsőt tartjuk meg? Nem: a KÜLSŐ konténer kell (benne a gombok);
    // ezért a más jelöltet tartalmazó belsőket elhagyjuk, és a legmagasabb z-indexűt / DOM-ban utolsót választjuk.
    cands = cands.filter((c) => !cands.some((o) => o !== c && o.contains(c)));
    cands.sort((a, b) => (zOf(a) - zOf(b)) || (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return cands[cands.length - 1];
  }

  // Modál esetén: a modálon belüli elemek elöl; a háttérből csak azok maradnak, amiket NEM takar a modál
  // (középpont-hit-test). A viewporton kívüli háttérelemet (nincs mit hit-testelni) kihagyjuk.
  function orderForModal(list, modal, includeOffscreen) {
    const inside = [], outside = [];
    for (const el of list) {
      if (modal.contains(el)) { inside.push(el); continue; }
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue;
      let hit = null;
      try { hit = document.elementFromPoint(x, y); } catch (e) {}
      if (hit && (hit === el || el.contains(hit) || hit.contains(el))) outside.push(el);
    }
    return inside.concat(outside);
  }

  function describeModal(modal) {
    const head = modal.querySelector("h1, h2, h3, h4, .modal-title, .ui-dialog-title, [class*=title i]");
    const label = modal.getAttribute("aria-label") || (head && (head.innerText || "").trim()) || modal.getAttribute("title") || "";
    return {
      open: true,
      label: label.replace(/\s+/g, " ").slice(0, 80),
      has_iframe: !!modal.querySelector("iframe"),
      note: "A modal/dialog is open: its elements come first and the covered background is left out. Finish or close the modal before touching the background." +
        (modal.querySelector("iframe") ? " The modal content is in an iframe (that frame's elements are in the list too)." : ""),
    };
  }

  function isInteractable(el, includeOffscreen) {
    if (!el || !(el instanceof Element)) return false;
    if (el.disabled) return false;
    if (el.getAttribute("aria-hidden") === "true") return false;

    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    if (style.pointerEvents === "none") return false;

    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;

    if (!includeOffscreen) {
      const vh = window.innerHeight;
      const vw = window.innerWidth;
      // Akkor releváns, ha legalább részben látható a viewportban
      if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) return false;
    }
    return true;
  }

  function describeElement(el, index) {
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute("role") || "";
    const type = el.getAttribute("type") || "";
    const ariaLabel = el.getAttribute("aria-label") || "";
    const placeholder = el.getAttribute("placeholder") || "";
    const name = el.getAttribute("name") || "";
    const value = el.value || "";
    const href = el.getAttribute("href") || "";

    const isToggle = tag === "input" && /^(checkbox|radio)$/i.test(type);
    let text = accessibleName(el).replace(/\s+/g, " ").slice(0, 200);
    if (!text && !isToggle && tag !== "select") text = value || "";
    if (!text) text = ariaLabel || placeholder || el.title || "";

    let kind = "clickable";
    if (tag === "input") {
      const t = (type || "text").toLowerCase();
      if (["text", "search", "email", "url", "tel", "password", "number"].includes(t)) kind = "input";
      else if (t === "checkbox") kind = "checkbox";
      else if (t === "radio") kind = "radio";
      else if (t === "submit" || t === "button") kind = "button";
      else if (t === "file") {
        // A fájl-feltöltő gyakran rejtett — jelöljük, hogy a modell tudja: erre upload_file megy.
        kind = isVisibleEl(el) ? "file-input" : "file-input(hidden)";
        if (!text) text = "file upload (use upload_file)";
      }
      else kind = `input:${t}`;
    } else if (tag === "textarea") kind = "textarea";
    else if (tag === "select") kind = "select";
    else if (tag === "a") kind = "link";
    else if (tag === "button" || role === "button") kind = "button";
    else if (el.getAttribute("contenteditable") && el.getAttribute("contenteditable") !== "false") kind = "editable";

    const rect = el.getBoundingClientRect();
    return {
      i: index,
      tag,
      kind,
      text: text.slice(0, 120),
      placeholder: placeholder.slice(0, 60) || undefined,
      value: !isToggle && typeof value === "string" && value ? value.slice(0, 80) : undefined,
      checked: isToggle ? !!el.checked : undefined,
      selected: tag === "select" && el.selectedIndex >= 0 ? (el.options[el.selectedIndex]?.text || "").trim().slice(0, 80) : undefined,
      href: href ? new URL(href, location.href).href.slice(0, 200) : undefined,
      name: name || undefined,
      role: role || undefined,
      box: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) },
      locator: buildLocator(el), // rutin-felvételhez; a sidepanel kiveszi a modell elől
    };
  }

  // ============================================================
  // HIGHLIGHTS – vizuális overlay az indexekkel
  // ============================================================
  function drawHighlights(elements) {
    clearHighlights();
    _highlightContainer = document.createElement("div");
    _highlightContainer.id = "__multichat_highlights__";
    Object.assign(_highlightContainer.style, {
      position: "fixed",
      inset: "0",
      pointerEvents: "none",
      zIndex: "2147483646",
    });

    const colors = ["#d97757", "#5b8def", "#7bb86f", "#c882d1", "#e0a458", "#5fb3a0"];

    for (const info of elements) {
      const b = info.box;
      if (b.w < 2 || b.h < 2) continue;
      const color = colors[info.i % colors.length];

      const box = document.createElement("div");
      Object.assign(box.style, {
        position: "absolute",
        left: b.x + "px",
        top: b.y + "px",
        width: b.w + "px",
        height: b.h + "px",
        border: `2px solid ${color}`,
        borderRadius: "2px",
        boxSizing: "border-box",
        pointerEvents: "none",
      });
      _highlightContainer.appendChild(box);

      const label = document.createElement("div");
      label.textContent = info.i;
      Object.assign(label.style, {
        position: "absolute",
        left: Math.max(0, b.x) + "px",
        top: Math.max(0, b.y - 18) + "px",
        background: color,
        color: "#fff",
        fontSize: "11px",
        fontFamily: "monospace",
        fontWeight: "700",
        padding: "1px 5px",
        borderRadius: "3px",
        lineHeight: "14px",
        pointerEvents: "none",
        zIndex: "2147483647",
      });
      _highlightContainer.appendChild(label);
    }

    document.documentElement.appendChild(_highlightContainer);
  }

  function clearHighlights() {
    if (_highlightContainer && _highlightContainer.parentNode) {
      _highlightContainer.parentNode.removeChild(_highlightContainer);
    }
    _highlightContainer = null;
  }

  // ============================================================
  // ACTIONS
  // ============================================================
  function doClick(index) {
    const el = _elementMap.get(index);
    if (!el) return Promise.resolve({ error: `No element #${index}. Refresh the state (get_page_state).` });
    return doClickEl(el, index);
  }

  // Rövid leírás egy elemről a hibaüzenetekhez (mi takar?).
  function briefEl(el) {
    if (!el || !el.tagName) return "ismeretlen elem";
    const id = el.id ? "#" + el.id : "";
    const cls = el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    const txt = ((el.innerText || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40));
    return `<${el.tagName.toLowerCase()}${id}${cls}>` + (txt ? ` „${txt}"` : "");
  }

  // ACTIONABILITY (Playwright-minta): kattintás előtt ellenőrizzük, hogy az elem
  // (a) engedélyezett, (b) STABIL (nem mozog — animáció/betöltődő lista ne vigye el a kattintást),
  // (c) TÉNYLEG kattintható (a középpontján hit-test: nem takarja-e overlay/banner/modal).
  // Takarásnál NEM kattintunk vakon, hanem megmondjuk, MI takar — a modell így a megoldást kapja
  // (pl. "zárd be a cookie-bannert"), nem egy néma, hatástalan kattintást.
  async function checkActionable(el) {
    if (el.disabled || el.getAttribute("aria-disabled") === "true") {
      return { error: "DISABLED: the element is disabled and cannot be clicked now. Something may need to be filled in first, or wait." };
    }
    // Stabilitás: két mérés ~100ms-enként; ha mozog, várunk amíg megáll (max ~1.2s).
    let prev = el.getBoundingClientRect();
    const t0 = Date.now();
    while (Date.now() - t0 < 1200) {
      await new Promise((r) => setTimeout(r, 100));
      const cur = el.getBoundingClientRect();
      if (Math.abs(cur.left - prev.left) <= 1 && Math.abs(cur.top - prev.top) <= 1) { prev = cur; break; }
      prev = cur;
    }
    if (!prev.width && !prev.height) return { error: "NO_SIZE: the element has no visible size. Refresh the state (get_page_state)." };
    // Hit-test: mit találna el egy valódi kattintás a középponton?
    const x = prev.left + prev.width / 2;
    const y = prev.top + prev.height / 2;
    let hit = null;
    try { hit = document.elementFromPoint(x, y); } catch (e) {}
    if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
      // label↔control páros átengedve (gyakori, legitim átfedés)
      const lbl = (hit.tagName === "LABEL" && hit.control === el) || (el.tagName === "LABEL" && el.control === hit);
      if (!lbl) {
        return { error: `COVERED: the click would hit ${briefEl(hit)} instead. ` +
          `Deal with that first (close the banner/popup), scroll, or use deep_click on the coordinates.`,
          covered_by: briefEl(hit) };
      }
    }
    return null; // minden rendben
  }

  // Kattintás közvetlenül egy elemen (index-független — a rutin-visszajátszás is ezt hívja).
  async function doClickEl(el, index) {
    try {
      el.scrollIntoView({ behavior: "instant", block: "center", inline: "center" });
    } catch (e) {}
    const notOk = await checkActionable(el);
    if (notOk) return notOk;
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window };
    el.dispatchEvent(new MouseEvent("mouseover", opts));
    el.dispatchEvent(new MouseEvent("mousemove", opts));
    el.dispatchEvent(new MouseEvent("mousedown", opts));
    el.dispatchEvent(new MouseEvent("mouseup", opts));
    el.dispatchEvent(new MouseEvent("click", opts));
    if (el.focus) try { el.focus(); } catch (e) {}
    return { clicked: index != null ? index : true, tag: el.tagName.toLowerCase() };
  }

  function doType(index, text, clear = true) {
    const el = _elementMap.get(index);
    if (!el) return { error: `No element #${index}. Refresh the state (get_page_state).` };
    return doTypeEl(el, text, clear, index);
  }

  function doTypeEl(el, text, clear = true, index) {
    try { el.scrollIntoView({ block: "center" }); } catch (e) {}
    try { el.focus(); } catch (e) {}
    const tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea") {
      const proto = tag === "input" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      if (clear) setter.call(el, "");
      else setter.call(el, el.value || "");
      setter.call(el, (clear ? "" : el.value) + text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (el.isContentEditable) {
      // ProseMirror/React contenteditable (pl. claude.ai): a textContent beállítása NEM
      // regisztrálódik a szerkesztő modelljében → execCommand insertText a megbízható út.
      el.focus();
      try {
        if (clear) {
          const sel = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(el);
          sel.removeAllRanges(); sel.addRange(range);
          document.execCommand("delete");
        }
        const ok = document.execCommand("insertText", false, text);
        if (!ok) { el.textContent = (clear ? "" : (el.textContent || "")) + text; }
      } catch (e) {
        el.textContent = (clear ? "" : (el.textContent || "")) + text;
      }
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
    } else {
      return { error: "The element is not typeable (not an input/textarea/contenteditable)." };
    }
    return { typed: index != null ? index : true, text };
  }

  // GÖRGETÉS. Sok admin felületen nem maga a lap gördül, hanem egy belső doboz (overflow: auto).
  // Sorrend: (1) ha a hívó elemet adott, annak a gördíthető dobozai, belülről kifelé; (2) nyitott
  // modálnál a modál dobozai; (3) különben a lap, és ha az nem (vagy alig) mozdul, a legnagyobb
  // látható doboz és a vele egymásba ágyazottak. Más panelre (pl. oldalsó menü) magától nem ugrik át.
  // A válasz megmondja, elmozdult-e valami: enélkül a modell a lista végén körbe-körbe görgetne.
  const SCROLL_MIN = 40; // ennél kisebb elmozdulás (pár pixeles túllógás) nem számít görgetésnek
  function scrollableBox(el, vertical) {
    if (el === document.body || el === document.documentElement || el.tagName === "TEXTAREA") return false;
    if (vertical ? el.scrollHeight <= el.clientHeight + 4 : el.scrollWidth <= el.clientWidth + 4) return false;
    const st = window.getComputedStyle(el);
    return st.visibility !== "hidden" && /^(auto|scroll|overlay)$/.test(vertical ? st.overflowY : st.overflowX);
  }
  function visibleArea(el) {
    const r = el.getBoundingClientRect();
    const w = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    return w >= 80 && h >= 60 ? w * h : 0;
  }
  function boxesIn(root, vertical) {
    return [root, ...root.querySelectorAll("*")]
      .filter((el) => scrollableBox(el, vertical))
      .map((el) => ({ el, area: visibleArea(el) }))
      .filter((x) => x.area > 0)
      .sort((a, b) => b.area - a.area)
      .map((x) => x.el);
  }
  function scrollTargets(vertical, index) {
    const page = document.scrollingElement || document.documentElement;
    if (index != null) {
      const from = _elementMap.get(index);
      if (!from || !from.isConnected) return null;
      const chain = [];
      for (let n = from; n; n = n.parentElement) if (scrollableBox(n, vertical)) chain.push(n);
      return chain.length ? chain : [page]; // a panel végén ne a mögötte lévő lap mozduljon
    }
    const modal = findTopModal();
    if (modal) {
      const own = boxesIn(modal, vertical);
      for (let n = modal.parentElement; n; n = n.parentElement) if (scrollableBox(n, vertical)) own.push(n);
      return own.length ? own : [page]; // a takart háttér ne gördüljön a modál helyett
    }
    const boxes = document.body ? boxesIn(document.body, vertical) : [];
    const main = boxes[0];
    return [page, ...boxes.filter((b) => b === main || b.contains(main) || main.contains(b))];
  }
  function boxLabel(el) {
    const name = el.getAttribute("aria-label") || el.id || (typeof el.className === "string" ? el.className.trim().split(/\s+/)[0] : "");
    return (el.tagName.toLowerCase() + (name ? ` "${name}"` : "")).slice(0, 60);
  }

  function doScroll(direction = "down", amount = "page", index = null) {
    const vertical = direction !== "left" && direction !== "right";
    const targets = scrollTargets(vertical, index);
    if (!targets) return { error: `No element #${index}. Refresh the state (get_page_state).` };
    const page = document.scrollingElement || document.documentElement;
    const pos = (el) => (vertical ? el.scrollTop : el.scrollLeft);
    const size = (el) => (vertical ? el.clientHeight : el.clientWidth);
    const max = (el) => (vertical ? el.scrollHeight : el.scrollWidth) - size(el);

    let hit = null, delta = 0;
    for (const el of targets) {
      const before = pos(el);
      let to;
      if (direction === "top") to = 0;
      else if (direction === "bottom") to = max(el);
      else {
        const page85 = Math.round((el === page ? (vertical ? window.innerHeight : window.innerWidth) : size(el)) * 0.85);
        const step = amount === "half" ? Math.round(page85 / 2) : (typeof amount === "number" ? amount : page85);
        to = before + (direction === "up" || direction === "left" ? -step : step);
      }
      el.scrollTo({ [vertical ? "top" : "left"]: to, behavior: "instant" });
      const d = Math.round(pos(el) - before);
      if (Math.abs(d) > Math.abs(delta)) { hit = el; delta = d; }
      if (Math.abs(d) >= SCROLL_MIN) break;
    }

    const out = { moved: !!hit, direction, position: { x: Math.round(window.scrollX), y: Math.round(window.scrollY) } };
    if (!hit) {
      out.note = `Nothing moved: already at the end in this direction${index == null ? ". If another panel should scroll, pass the index of an element inside it" : ""}.`;
      return out;
    }
    out.scrolled = vertical ? { dx: 0, dy: delta } : { dx: delta, dy: 0 };
    if (hit !== page) out.container = { box: boxLabel(hit), position: Math.round(pos(hit)), max: Math.round(max(hit)) };
    return out;
  }

  function readPageText(maxChars = 8000, fromEnd = false) {
    // egyszerű olvasható szöveg – body innerText.
    // fromEnd: a szöveg VÉGÉT adja (chat-oldalon ott a legfrissebb válasz!).
    // truncated/totalChars: a hívó (modell) TUDJA, hogy vágott szöveget lát — e nélkül
    // a vágási határon félbevágott mondatot a modell "félbeszakadt AI-válasznak" hiszi (hurok!).
    const t0 = (document.body && document.body.innerText) || "";
    const t = t0.replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
    const truncated = t.length > maxChars;
    const text = truncated ? (fromEnd ? t.slice(-maxChars) : t.slice(0, maxChars)) : t;
    return { text, truncated, totalChars: t.length, fromEnd: !!fromEnd };
  }

  // Strukturált kiolvasás: az oldal HTML-tábláit sorok tömbjeként adja vissza
  // (adatkinyeréshez/exporthoz). Robusztus rész — a <table> megbízható jel.
  function readStructured(maxRows) {
    const tables = [];
    document.querySelectorAll("table").forEach((t) => {
      const rows = [];
      t.querySelectorAll("tr").forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll("th,td")).map((c) => (c.innerText || c.textContent || "").trim().replace(/\s+/g, " "));
        if (cells.length) rows.push(cells);
      });
      if (rows.length) tables.push(rows.slice(0, maxRows));
    });
    return { tables, count: tables.length };
  }

  // ============================================================
  // AUTO-WAIT – DOM-csendesedés figyelő
  // Feloldódik, ha quietMs ideig NINCS DOM-mutáció, vagy legkésőbb maxMs után.
  // Így a kattintás/írás/navigáció után a SPA-tartalom betöltésére MAGÁTÓL várunk,
  // az AI-nak nem kell külön wait()-et kérnie → a legdrágább (polling) minta token nélkül.
  // Visszaad: { reason: 'idle_after_change' | 'idle_no_change' | 'timeout', ms, sawChange }
  //   - a stuck-detektor a reason-ből tudja: jött-e új tartalom (haladás) vagy timeout (nincs).
  // opts.rootSelector: a figyelt konténer (pl. 'main,[role=main]') → háttér-pollerek (analytics)
  //   nem resetelik az idle-t. opts.requireChange: csak akkor old fel idle-ként, ha VOLT változás
  //   (wait-for-reply profil: a streamelő válasz megérkezésére + leülésére vár).
  // FONTOS: attributes:false — különben villogó kurzor/spinner/animáció sosem hagyja leülni a DOM-ot.
  function waitForSettle(quietMs, maxMs, opts = {}) {
    return new Promise((resolve) => {
      let done = false;
      let quietTimer = null;
      let sawChange = false;
      let changeCount = 0;            // mutáció-kötegek száma (saját üzenet ≈ kevés; streamelő válasz ≈ sok)
      const started = Date.now();
      const reqChange = !!opts.requireChange;
      const minChanges = opts.minChanges || 0;   // ennyi mutáció-köteg KELL, mielőtt idle-ként feloldunk
      const minMs = opts.minMs || 0;             // ennyi ideig semmiképp nem old fel idle-ként
      const detectBusy = !!opts.detectBusy;      // amíg látszik egy Stop/Leállítás-gomb, NE oldjon fel
      let root = document.body || document.documentElement || document;
      if (opts.rootSelector) {
        try { const el = document.querySelector(opts.rootSelector); if (el) root = el; } catch (e) {}
      }
      // „Dolgozik" jel: a chat generálás közben Stop/Leállítás/Megszakítás-gombot mutat. Amíg ez
      // látszik, a válasz MÉG készül → nem oldunk fel (ez közvetlen jel, nem mutáció-becslés).
      const isBusy = () => {
        if (!detectBusy) return false;
        try {
          const nodes = root.querySelectorAll('button, [role="button"], [aria-label]');
          for (const b of nodes) {
            if (typeof isVisibleEl === "function" && !isVisibleEl(b)) continue;
            const t = ((b.getAttribute("aria-label") || "") + " " + (b.getAttribute("title") || "") + " " + (b.textContent || "")).toLowerCase();
            if (/(\bstop\b|leállít|megállít|megszakít|abort|stop generating|stop response)/.test(t)) return true;
          }
        } catch (e) {}
        return false;
      };
      const finish = (reason) => {
        if (done) return;
        done = true;
        try { obs.disconnect(); } catch (e) {}
        clearTimeout(quietTimer);
        clearTimeout(hardTimer);
        const busy = isBusy();
        const r = reason || (sawChange ? "idle_after_change" : "idle_no_change");
        resolve({ reason: r, ms: Date.now() - started, sawChange, changeCount, busy });
      };
      // requireChange (wait-for-reply): csak akkor old fel idle-ként, ha (a) volt változás, (b) elég
      // mutáció-köteg gyűlt össze (a kevés-mutációs saját-üzenet-render NE oldjon fel — Claude streamelő
      // válasza sok köteget ad), (c) eltelt a minimális idő, ÉS (d) a chat már nem „dolgozik" (nincs
      // Stop-gomb). A hardTimer mindig véd → 'timeout'.
      const arm = () => {
        clearTimeout(quietTimer);
        if (reqChange && (!sawChange || changeCount < minChanges)) return;
        if (detectBusy && isBusy()) { quietTimer = setTimeout(arm, 400); return; } // dolgozik → újra-ellenőrzés
        const remainMin = minMs - (Date.now() - started);
        const wait = remainMin > 0 ? Math.max(quietMs, remainMin) : quietMs;
        quietTimer = setTimeout(() => finish(), wait);
      };
      const hardTimer = setTimeout(() => finish("timeout"), maxMs); // kemény plafon: sosem vár örökké
      const obs = new MutationObserver(() => { changeCount++; sawChange = true; arm(); });
      try {
        // attributes:false szándékos (lásd fent); a cél-konténert figyeljük, nem a teljes body-t.
        obs.observe(root, { childList: true, subtree: true, attributes: false, characterData: true });
      } catch (e) { finish("timeout"); return; }
      arm(); // ha nincs változás-követelmény és nincs mutáció, quietMs múlva feloldódik
    });
  }

  // ============================================================
  // LOCATOR — stabil elem-ujjlenyomat a rutin-visszajátszáshoz
  // Felvételkor több jelet rögzítünk; visszajátszáskor prioritásos + pontozott
  // feloldással újra megkeressük az elemet (index helyett).
  // ============================================================
  function cssEsc(s) {
    try { return CSS.escape(String(s)); } catch (e) { return String(s).replace(/[^a-zA-Z0-9_-]/g, "\\$&"); }
  }
  function normTxt(s) { return (s || "").toString().trim().replace(/\s+/g, " ").toLowerCase(); }
  function accName(el) {
    return normTxt((el.getAttribute && el.getAttribute("aria-label")) || "")
        || normTxt(el.innerText || el.textContent || "")
        || normTxt((el.getAttribute && el.getAttribute("placeholder")) || "");
  }
  function isVisibleEl(el) {
    if (!(el instanceof Element)) return false;
    const s = window.getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") return false;
    const r = el.getBoundingClientRect();
    return r.width >= 2 && r.height >= 2;
  }
  function cssPath(el) {
    if (!(el instanceof Element)) return "";
    const parts = [];
    let node = el, depth = 0;
    while (node && node.nodeType === 1 && depth < 5) {
      let part = node.tagName.toLowerCase();
      if (node.id) { parts.unshift(part + "#" + cssEsc(node.id)); break; }
      const p = node.parentElement;
      if (p) {
        const sib = Array.from(p.children).filter((c) => c.tagName === node.tagName);
        if (sib.length > 1) part += `:nth-of-type(${sib.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      node = p; depth++;
    }
    return parts.join(" > ");
  }
  function buildLocator(el) {
    const a = (n) => (el.getAttribute && el.getAttribute(n)) || "";
    const text = (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 120);
    return {
      id: el.id || "",
      name: a("name"),
      dataTestId: a("data-testid") || a("data-test") || a("data-qa") || "",
      role: a("role"),
      ariaLabel: a("aria-label"),
      placeholder: a("placeholder"),
      type: a("type"),
      href: a("href") ? a("href").split("?")[0] : "",
      tag: el.tagName ? el.tagName.toLowerCase() : "",
      text,
      css: cssPath(el),
    };
  }
  function scoreEl(el, loc) {
    let sc = 0;
    const g = (n) => (el.getAttribute && el.getAttribute(n)) || "";
    if (loc.id && el.id === loc.id) sc += 6;
    const test = g("data-testid") || g("data-test") || g("data-qa");
    if (loc.dataTestId && test === loc.dataTestId) sc += 6;
    if (loc.name && g("name") === loc.name) sc += 4;
    if (loc.tag && el.tagName.toLowerCase() === loc.tag) sc += 1;
    if (loc.role && g("role") === loc.role) sc += 1;
    if (loc.type && g("type") === loc.type) sc += 1;
    const an = accName(el);
    if (loc.text && an && an === normTxt(loc.text)) sc += 4;
    else if (loc.text && an && an.includes(normTxt(loc.text)) && normTxt(loc.text).length > 1) sc += 2;
    if (loc.ariaLabel && normTxt(g("aria-label")) === normTxt(loc.ariaLabel)) sc += 3;
    if (loc.placeholder && normTxt(g("placeholder")) === normTxt(loc.placeholder)) sc += 3;
    if (loc.href && g("href").split("?")[0] === loc.href) sc += 2;
    return sc;
  }
  function resolveLocator(loc) {
    if (!loc) return null;
    // 1) erős, egyedi szelektorok — ha pontosan 1 látható találat, kész
    const strong = [];
    if (loc.id) strong.push("#" + cssEsc(loc.id));
    if (loc.dataTestId) strong.push(`[data-testid="${cssEsc(loc.dataTestId)}"]`, `[data-test="${cssEsc(loc.dataTestId)}"]`, `[data-qa="${cssEsc(loc.dataTestId)}"]`);
    if (loc.name) strong.push((loc.tag ? loc.tag : "") + `[name="${cssEsc(loc.name)}"]`);
    for (const sel of strong) {
      try { const els = Array.from(document.querySelectorAll(sel)).filter(isVisibleEl); if (els.length === 1) return els[0]; } catch (e) {}
    }
    // 2) css-path — ha egyedi
    if (loc.css) { try { const els = Array.from(document.querySelectorAll(loc.css)).filter(isVisibleEl); if (els.length === 1) return els[0]; } catch (e) {} }
    // 3) pontozás a tág interaktív halmazon (csak erős, egyértelmű találatot fogadunk el)
    let pool = [];
    try {
      pool = Array.from(document.querySelectorAll(
        'a[href],button,input:not([type=hidden]),textarea,select,[role],[onclick],[tabindex]:not([tabindex="-1"]),[contenteditable]:not([contenteditable=false])'
      )).filter(isVisibleEl);
    } catch (e) {}
    let best = null, bestScore = -1, tie = false;
    for (const el of pool) {
      const s = scoreEl(el, loc);
      if (s > bestScore) { bestScore = s; best = el; tie = false; }
      else if (s === bestScore) tie = true;
    }
    if (best && bestScore >= 8) return best;          // nagyon erős → akkor is, ha lenne holtverseny
    if (best && bestScore >= 6 && !tie) return best;  // erős és egyértelmű
    return null;                                       // bizonytalan → a hívó AI-fallbackre vált
  }
})();
