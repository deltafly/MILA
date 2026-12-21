// ============================================================
// MultiChat Agent - i18n bootstrap
// Kitölti a data-i18n* attribútumokat a _locales/<lang>/messages.json
// alapján. A Chrome a böngésző nyelve szerint választ (default_locale: en).
// JS-ből: t("kulcs") segédfüggvény.
// ============================================================

function t(key, subs) {
  try {
    const m = chrome.i18n.getMessage(key, subs);
    return m || key;
  } catch (e) {
    return key;
  }
}

function applyI18n(root) {
  const scope = root || document;

  // Szöveges tartalom: <el data-i18n="kulcs">
  scope.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const msg = t(key);
    if (msg && msg !== key) el.textContent = msg;
  });

  // Placeholder: <input data-i18n-ph="kulcs">
  scope.querySelectorAll("[data-i18n-ph]").forEach((el) => {
    const key = el.getAttribute("data-i18n-ph");
    const msg = t(key);
    if (msg && msg !== key) el.setAttribute("placeholder", msg);
  });

  // HTML-tartalom: <el data-i18n-html="kulcs"> — CSAK a csomagban szállított, saját szövegekhez
  // (linkek, <code>, <strong> a súgószövegekben). Felhasználói/távoli adat SOHA nem kerülhet ide.
  scope.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.getAttribute("data-i18n-html");
    const msg = t(key);
    if (msg && msg !== key) el.innerHTML = msg;
  });

  // Title + aria-label: <button data-i18n-title="kulcs">
  scope.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    const msg = t(key);
    if (msg && msg !== key) {
      el.setAttribute("title", msg);
      el.setAttribute("aria-label", msg);
    }
  });

  // Csak aria-label (pl. legördülők): <select data-i18n-aria="kulcs">
  scope.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const msg = t(el.getAttribute("data-i18n-aria"));
    if (msg && msg !== el.getAttribute("data-i18n-aria")) el.setAttribute("aria-label", msg);
  });

  // <html lang> beállítása az aktuális UI-nyelvre
  try {
    const ui = chrome.i18n.getMessage("uiLang") || chrome.i18n.getUILanguage();
    if (ui) document.documentElement.setAttribute("lang", ui.split(/[-_]/)[0]);
  } catch (e) {}
}

document.addEventListener("DOMContentLoaded", () => applyI18n(document));
