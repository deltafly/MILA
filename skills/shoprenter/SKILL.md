---
name: Shoprenter admin
match: myshoprenter.hu/admin|/admin/productlist|/admin/spa/#|/admin/order/#|/admin/index.php?route=catalog|/admin/index.php?route=sale|/admin/index.php?route=extension|/admin/index.php?route=module|/admin/productimport|/admin/productexport
description: Hands-on notes for the Shoprenter webshop admin (products, product editor, media manager, imports).
openingThought: Shoprenter admin mixes classic route pages, SPA pages and standalone apps; navigate by URL, set CKEditor and Chosen fields with widget_set, and never submit a list page form.
---
Only use these notes if the left menu shows Termékek / Rendelések / Marketing; otherwise this is not Shoprenter.

## Navigation (go to the URL; clicking the left menu is unreliable)
- Product list: `/admin/productlist/#/` · new product: `/admin/index.php?route=catalog/product/insert`
- Orders: `/admin/order/#/list?page=1` · customers: `?route=sale/customer` · coupons: `?route=sale/coupon`
- Categories: `?route=catalog/category` · manufacturers: `?route=catalog/manufacturer`
- Product types: `/admin/spa/#/productClassList` · attributes: `/admin/spa/#/productAttributeList` · settings: `/admin/spa/#/settings`
- Payment / shipping / modules: `?route=extension/payment`, `extension/shipping`, `extension/module`
- XLSX import: `/admin/productImport/upload` · export: `/admin/productExport/filter`
- SPA pages first show `#/home` for 1–3 s after navigating: read the page again before acting.

## Product editor
- Name, price, stock are plain inputs: price is `gross_price` (gross; net is computed), stock is `quantity_2`. Confirm name/SKU fields on the page.
- Description and short description are CKEditor 4 (`description1`, `short_description1`; the 1 is the language id) → widget_set op "ckeditor".
- Product type `product_class_id`, manufacturer `manufacturer_id`, attributes `attribute[<id>]` and the category multi-select are Chosen dropdowns → widget_set op "chosen". Choosing the product type loads the attribute fields; read the page again after it.
- Tabs are links without href (Általános, SEO, Adatok, Tulajdonságok, Linkek, Működés, Akciók…). "Egyedi tulajdonságok" appears only after the first save.
- Save with the button labelled exactly "Mentés"; success text contains "megtörtént".
- Buttons ending in "…generálása" spend paid AI credits: do not press them unless asked.

## Images
- The media manager is a modal with hundreds of files: tick the file, then press "Képek kiválasztása". If two attempts fail, stop and say so.
- For many products, an XLSX import with image URL columns is far more reliable than the media manager.

## Danger
- List pages are forms with `selected[]` checkboxes whose action is a delete route; one submit deletes a whole page (up to 500 rows). Never submit a list form; work in the single-item editor.
- XLSX import mode "Csak a fájlban lévő adatok megtartása" deletes every product missing from the file. Never choose it unless the user asked for exactly that.
- Redirects (301) have no trash: a deleted redirect is gone.
- Variant option order follows the attribute value id; changing sort order does nothing.
