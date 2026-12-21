---
name: WordPress / WooCommerce admin
match: /wp-admin/
description: Notes for wp-admin, including WooCommerce products and orders.
openingThought: In wp-admin, go to the screen by URL, save with Update/Publish, and expect logouts and 2FA prompts that need the user.
---
## Navigation
- Products: `/wp-admin/edit.php?post_type=product` · new: `/wp-admin/post-new.php?post_type=product` · edit: `/wp-admin/post.php?post=<id>&action=edit`
- Orders: `/wp-admin/admin.php?page=wc-orders` (older shops: `edit.php?post_type=shop_order`)
- Product categories: `/wp-admin/edit-tags.php?taxonomy=product_cat&post_type=product`
- Plugins: `/wp-admin/plugins.php` · upload: `/wp-admin/plugin-install.php?tab=upload`

## Product editor
- Prices and stock are in the "Product data" box: General tab (regular / sale price), Inventory tab (SKU, stock).
- The description is TinyMCE (`content`) in the classic editor → widget_set op "tinymce"; the short description is `excerpt`.
- Category is a checkbox list; tags and some plugin fields are Select2 → widget_set op "select2".
- Save with "Update" (existing) or "Publish" (new). The page reloads and shows a notice at the top.

## Things that bit before
- After a plugin upload, the "replace current with uploaded" button may ignore a normal click; scroll it into view and click it again.
- React-based plugin forms (e.g. redirect editors): click the field, select all, type, then press the plugin's own save button.
- The session logs out often and admin accounts may have 2FA: hand off to the user instead of guessing.
- On cheap hosting, opening many admin pages at once returns 503: work one page at a time.
- After deleting a plugin, check the plugin list again; the files may still be there.
