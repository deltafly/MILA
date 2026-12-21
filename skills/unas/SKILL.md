---
name: UNAS admin
match: unas.hu|/admin_config_|/admin_product|/admin_order|/admin_export|/admin_import
description: Hands-on notes for the UNAS webshop admin (menus, design elements, informative texts, product database import).
openingThought: UNAS admin pages are admin_*.php forms; if the Save button does nothing, submit the form, and never follow logout or delete links.
---
Only use these notes if the page looks like the UNAS admin (top menus such as Termékek, Marketing, Beállítások).

## Navigation
- Termékek menu: Termékek kezelése, Kategóriák kezelése, Termék adatbázis (import/export), Termék képek, Listás módosítás, Csoportos módosítás, Raktárkezelés.
- Homepage banners and sliders: Kinézet, Arculat › Módosítható elemek (`admin_config_design_element.php`). Fields: `img_link`, `active` (0/1), `img_default`; UNAS makes the other image sizes.
- Some settings are reachable only from inside another page. Example: a payment method's informative text is under Fizetési módok › the method › Módosít › "Tájékoztató szövegek" (top right, opens a new window).

## Editing and saving
- Rich text (informative texts) is TinyMCE → widget_set op "tinymce".
- If clicking "Ment" does not submit, the form can be submitted by name (for example `form_mod_item`). Success shows `finish=ok` in the URL.
- Sessions expire mid-task; if the login page appears, stop and ask the user to log in.

## Import (Termékek › Termék adatbázis › import)
- Choose "Semmit se töröljön!" for updates. A sheet with `Cikkszám` and the changed columns (e.g. `Státusz`) is enough.
- Press "Adatbázis import folytatása" until step 4, which previews modified / new / error counts. Report the counts before the final step.
- Never choose "Csak a termékeket törölje!" (deletes all products) or "Fordított Import" (deletes the listed products) unless the user asked for exactly that.

## Danger
- Never open `admin_logout.php` or links that delete; walking the menu links can log the user out.
- The file manager refuses uploads when the shop storage is full ("A tárhely megtelt!"): report it instead of retrying.
