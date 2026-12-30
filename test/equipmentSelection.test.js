const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("equipment date formatting uses valid Number.isNaN API", () => {
  const source = fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8");
  assert.doesNotMatch(source, /isNaNaN/);
  assert.match(source, /Number\.isNaN\(date\.getTime\(\)\)/);
});

test("equipment prices and selected total follow filtering, edits and archiving", async () => {
  const listeners = {};
  const table = {
    innerHTML: "",
    addEventListener(type, handler) { listeners[`table:${type}`] = handler; },
  };
  const search = {
    value: "",
    addEventListener(type, handler) { listeners[`search:${type}`] = handler; },
  };
  const counts = {
    "#selected-count": { textContent: "" },
    "#unselected-count": { textContent: "" },
    "#required-selected-count": { textContent: "" },
    "#required-unselected-count": { textContent: "" },
    "#optional-selected-count": { textContent: "" },
    "#optional-unselected-count": { textContent: "" },
  };
  const prices = {
    "#selected-price-total": { textContent: "" },
    "#unselected-price-total": { textContent: "" },
    "#required-selected-price-total": { textContent: "" },
    "#required-unselected-price-total": { textContent: "" },
    "#optional-selected-price-total": { textContent: "" },
    "#optional-unselected-price-total": { textContent: "" },
  };
  const grandTotalCount = { textContent: "" };
  const grandTotalPrice = { textContent: "" };
  const form = { addEventListener() {} };
  const nodes = {
    "#table-body": table,
    "#crud-form": form,
    "#search": search,
    "#crud-fields": { innerHTML: "" },
    "#grand-total-count": grandTotalCount,
    "#grand-total-price": grandTotalPrice,
    ...counts,
    ...prices,
  };
  let items = [
    { _id: "a", name: "Bušilica", owned: true, priority: "obavezno", warrantyUntil: "2099-12-31", purchasePrice: { $numberDecimal: "10.25" } },
    { _id: "b", name: "Kliješta", owned: true, priority: "neobavezno", purchasePrice: { $numberDecimal: "2.50" } },
    { _id: "c", name: "Neispravno", owned: false, priority: "obavezno", purchasePrice: { $numberDecimal: "NaN" } },
    { _id: "d", name: "Besplatno", owned: true, priority: "neobavezno", purchasePrice: { $numberDecimal: "0" } },
  ];
  const storage = new Map();
  const localStorage = {
    getItem: (key) => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, value),
  };
  const context = {
    localStorage,
    document: { querySelector: (selector) => nodes[selector] || null },
    ErpApi: {
      get: async (url) => {
        const query = new URL(url, "http://localhost").searchParams.get("search");
        return { items: query ? items.filter((item) => item.name.includes(query)) : items };
      },
      patch: async (url) => { items = items.filter((item) => !url.includes(`/${item._id}/`)); },
    },
    URLSearchParams,
    Intl,
    confirm: () => true,
    currentUser: { role: "administrator" },
    addEventListener() {},
    setTimeout(callback) { callback(); return 1; },
    clearTimeout() {},
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/generic-crud.js"), "utf8"), context);
  vm.runInNewContext(fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8"), context);
  await new Promise(setImmediate);

  assert.match(table.innerHTML, /10,25/);
  assert.match(table.innerHTML, /equipment-warranty-active/);
  assert.match(table.innerHTML, /2,50/);
  assert.match(table.innerHTML, /Cijena nije valjana/);
  assert.doesNotMatch(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /<th>Posjedujem<\/th>/);
  assert.match(table.innerHTML, /<td>1<\/td>[\s\S]*<td>2<\/td>/);
  assert.doesNotMatch(fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8"), /name:\s*"rowNumber"/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Ukupno alata nedostaje/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Ukupno alata posjedujem/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Neophodnog alata nedostaje/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Neophodnog alata posjedujem/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Neobveznog alata nedostaje/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Neobveznog alata posjedujem/);
  const equipmentHtml = fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8");
  assert.ok(equipmentHtml.indexOf("Ukupno alata posjedujem") < equipmentHtml.indexOf("Neophodnog alata posjedujem"));
  assert.ok(equipmentHtml.indexOf("Neophodnog alata posjedujem") < equipmentHtml.indexOf("Neobveznog alata posjedujem"));
  assert.ok(equipmentHtml.indexOf("Neobveznog alata posjedujem") < equipmentHtml.indexOf("Ukupno alata nedostaje"));
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /role="button" tabindex="0" aria-label="Prikaži sve alate"/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Tamniji redovi označavaju alat ili opremu pod važećim jamstvom/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /equipment-details-modal/);
  assert.match(fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8"), /rowDetails:\s*openEquipmentDetails/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /id="equipment-details-edit"/);
  assert.doesNotMatch(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /id="search"[^>]*max-width:360px/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /class="d-flex gap-2 mb-3"/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /<th>Datum kupnje<\/th><th>Akcije<\/th>/);
  assert.doesNotMatch(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /<th>Prioritet<\/th>|<th>Stanje<\/th>|<th>Lokacija<\/th>|<th>Jamstvo do<\/th>/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\[data-page="equipment"\] \.crud-table th:nth-child\(7\)/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /data-equipment-priority="obavezno" data-equipment-ownership="missing"/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /data-equipment-priority="neobavezno" data-equipment-ownership="missing"/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\.equipment-summary-card\.is-active/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\.equipment-summary-owned/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\.equipment-summary-required-owned/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\.equipment-summary-optional-owned/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\.equipment-summary-missing/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\.equipment-summary-required-missing/);
  assert.match(fs.readFileSync(require.resolve("../public/css/style.css"), "utf8"), /\.equipment-summary-optional-missing/);
  const equipmentCss = fs.readFileSync(require.resolve("../public/css/style.css"), "utf8");
  assert.match(equipmentCss, /#edf7ef/);
  assert.match(equipmentCss, /#f8eded/);
  assert.match(equipmentCss, /\.equipment-summary-owned span[\s\S]*color: #475569/);
  assert.match(equipmentCss, /\[data-bs-theme="dark"\] \.equipment-summary-owned strong[\s\S]*color: #fff/);
  assert.match(fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8"), /classList\.toggle\("is-active"/);
  assert.equal(counts["#selected-count"].textContent, "3");
  assert.equal(counts["#unselected-count"].textContent, "1");
  assert.equal(counts["#required-selected-count"].textContent, "1");
  assert.equal(counts["#required-unselected-count"].textContent, "1");
  assert.equal(counts["#optional-selected-count"].textContent, "2");
  assert.equal(counts["#optional-unselected-count"].textContent, "0");
  assert.equal(grandTotalCount.textContent, "4 stavki");
  assert.match(grandTotalPrice.textContent, /12,75/);

  context.setEquipmentFilters("obavezno", "missing");
  await new Promise(setImmediate);
  assert.match(table.innerHTML, /Neispravno/);
  assert.doesNotMatch(table.innerHTML, /Bušilica/);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);
  context.setEquipmentFilters("", "");
  await new Promise(setImmediate);

  assert.equal(counts["#selected-count"].textContent, "3");
  assert.equal(counts["#unselected-count"].textContent, "1");
  assert.equal(counts["#required-selected-count"].textContent, "1");
  assert.equal(counts["#required-unselected-count"].textContent, "1");
  assert.equal(counts["#optional-selected-count"].textContent, "2");
  assert.equal(counts["#optional-unselected-count"].textContent, "0");
  assert.match(prices["#selected-price-total"].textContent, /12,75/);
  assert.match(prices["#unselected-price-total"].textContent, /0,00/);
  assert.match(prices["#required-selected-price-total"].textContent, /10,25/);
  assert.match(prices["#optional-selected-price-total"].textContent, /2,50/);
  search.value = "Bušilica";
  listeners["search:input"]();
  await new Promise(setImmediate);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);

  items[0].purchasePrice = { $numberDecimal: "20.10" };
  listeners["search:input"]();
  await new Promise(setImmediate);

  search.value = "";
  listeners["search:input"]();
  await new Promise(setImmediate);
  await listeners["table:click"]({
    target: { closest: (selector) => selector === ".archive" ? { dataset: { id: "b" } } : null },
  });
  await new Promise(setImmediate);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);
});
