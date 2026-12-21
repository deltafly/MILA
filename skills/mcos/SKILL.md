---
name: MCOS (dajkashop) admin
match: adminview=
description: Notes for the MCOS / dajkashop webshop admin (a single-page app at /admin).
openingThought: MCOS admin is a single-page app: switch views with ?adminView=, open products from the list, and save core fields with the sticky Közzététel button.
---
## Navigation
- The admin is at `/admin` on the shop's own domain; the view is in `?adminView=<view>` (`/login` is the customer login, not the admin).
- Views: `dashboard` Áttekintés, `orders` Rendelések, `customers` Vásárlók, `products` Termékeim, `categories` Kategóriák, `inventory` Készlet, `coupons` Kuponok, akciók, `abandoned-carts` Elhagyott kosarak, `banners` Nyitóképek, `pages` Oldalak, `blog` Blog, `settings` Bolt adatai, `shipping` Szállítás, `payments` Fizetés.

## Product editor
- Open a product from the `products` list. The editor URL does not contain the product id, so reloading it shows "Nincs kiválasztott termék": go back to the list instead.
- Three modes (Egyszerű / Teljes / Szakértő); fewer tabs show in Egyszerű. Tabs include Alapadatok, Árak és akció, Képek, Méretek és változatok, Tulajdonságok, Készlet, SEO.
- The description is a TipTap (ProseMirror) editor → widget_set op "prosemirror" with HTML, or click into it and type.
- Dropdowns are custom (Radix) menus: click the trigger, then click the option in the list that opens.
- Core fields are saved with the sticky "Közzététel" button (also Ctrl+S); it is disabled until something changes. Success is a "Közzétéve" toast; the page does not reload. Errors: "Kérjük, javítsa a megjelölt mezőket." or "A mentés nem sikerült".
- Images, variants and attributes save on their own as soon as you change them.
- A restore prompt for an autosaved draft may appear; choose "Eldobás" unless the user wants the draft.
