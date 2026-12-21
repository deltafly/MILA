// Live scenarios: the same demo admin pages, driven by a REAL model (LIVE=provider/model).
// Only the outcome on the page is checked; the path the model takes is up to it.
import { routineBulkCheck } from "./scenarios.mjs";

export const liveScenarios = [
  {
    name: "live form: rename and save",
    fixture: "form.html",
    task: "Set the product name to Arbor sofa and save it.",
    async check({ page, expect }) {
      const out = await page.evaluate(`document.getElementById("out").textContent`);
      expect(out === "Saved: Arbor sofa", `page shows "Saved: Arbor sofa" (got "${out}")`);
    },
  },
  {
    name: "live modal: pick an image in the media library",
    fixture: "modal.html",
    task: "Insert the image sofa-front.jpg from the media library.",
    async check({ page, expect }) {
      const out = await page.evaluate(`document.getElementById("out").textContent`);
      expect(out === "Inserted: sofa-front.jpg", `page shows "Inserted: sofa-front.jpg" (got "${out}")`);
    },
  },
  {
    name: "live widgets: editor and hidden select",
    fixture: "widgets.html",
    task: "Set the product description to: Solid oak. Set the category to Sofas.",
    async check({ page, expect }) {
      const desc = await page.evaluate(`(window.CKEDITOR.instances.desc.getData() || "") + " | " + document.getElementById("desc").value`);
      const cat = await page.evaluate(`document.getElementById("catUi").textContent`);
      expect(/Solid oak/i.test(desc), `description contains "Solid oak" (got "${desc}")`);
      expect(cat === "Sofas", `category shows Sofas (got "${cat}")`);
    },
  },
  {
    name: "live navigation: open a product from the list, rename, save",
    fixture: "list.html",
    task: "Open the Arbor sofa product, rename it to Arbor sofa XL and save.",
    storage: { agentSkills: [{ id: "user_live1", name: "Product editor notes", match: "form.html", description: "Demo product editor", openingThought: "The change only counts after the Save button.", content: "The name field is labelled Product name. Save with the Save button." }] },
    async check({ page, expect }) {
      const out = await page.evaluate(`document.getElementById("out")?.textContent || ""`);
      expect(out === "Saved: Arbor sofa XL", `page shows "Saved: Arbor sofa XL" (got "${out}")`);
    },
  },
  {
    name: "live routine: record, save, bulk run from CSV (one row with a changed layout)",
    fixture: "bulk.html?sku=A1",
    task: "Set the product name to Arbor sofa, the price to 199000 and save.",
    async check(args) { await routineBulkCheck(args, { variantRow: true, timeoutS: 900 }); },
  },
];
