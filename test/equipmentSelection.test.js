const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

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
  const priorityFilter = {
    value: "",
    addEventListener(type, handler) { listeners[`priority:${type}`] = handler; },
  };
  const ownershipFilter = {
    value: "",
    addEventListener(type, handler) { listeners[`ownership:${type}`] = handler; },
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
    "#priority-filter": priorityFilter,
    "#ownership-filter": ownershipFilter,
    "#crud-fields": { innerHTML: "" },
    "#grand-total-count": grandTotalCount,
    "#grand-total-price": grandTotalPrice,
    ...counts,
    ...prices,
  };
  let items = [
    { _id: "a", name: "Bušilica", priority: "obavezno", purchasePrice: { $numberDecimal: "10.25" } },
    { _id: "b", name: "Kliješta", priority: "neobavezno", purchasePrice: { $numberDecimal: "2.50" } },
    { _id: "c", name: "Neispravno", priority: "obavezno", purchasePrice: { $numberDecimal: "NaN" } },
    { _id: "d", name: "Besplatno", priority: "neobavezno", purchasePrice: { $numberDecimal: "0" } },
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
  assert.match(table.innerHTML, /2,50/);
  assert.match(table.innerHTML, /obavezno/);
  assert.match(table.innerHTML, /neobavezno/);
  assert.match(table.innerHTML, /data-id="c"[^>]*disabled/);
  assert.doesNotMatch(table.innerHTML, /data-id="d"[^>]*disabled/);
  assert.match(table.innerHTML, /Cijena nije valjana/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /<thead><tr><th><\/th><th>Posjedujem<\/th>/);
  assert.match(table.innerHTML, /<td>1<\/td>[\s\S]*<td>2<\/td>/);
  assert.doesNotMatch(fs.readFileSync(require.resolve("../public/js/equipment.js"), "utf8"), /name:\s*"rowNumber"/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /priority-filter/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /ownership-filter/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Ukupno alata nedostaje/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Ukupno alata posjedujem/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Potrebnog alata nedostaje/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Potrebnog alata posjedujem/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Neobveznog alata nedostaje/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /Neobveznog alata posjedujem/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /role="button" tabindex="0" aria-label="Prikaži sve alate"/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /data-equipment-priority="obavezno" data-equipment-ownership="missing"/);
  assert.match(fs.readFileSync(require.resolve("../public/pages/equipment.html"), "utf8"), /data-equipment-priority="neobavezno" data-equipment-ownership="missing"/);
  assert.equal(counts["#selected-count"].textContent, "0");
  assert.equal(counts["#unselected-count"].textContent, "4");
  assert.equal(counts["#required-selected-count"].textContent, "0");
  assert.equal(counts["#required-unselected-count"].textContent, "2");
  assert.equal(counts["#optional-selected-count"].textContent, "0");
  assert.equal(counts["#optional-unselected-count"].textContent, "2");
  assert.match(prices["#selected-price-total"].textContent, /0,00/);
  assert.match(prices["#unselected-price-total"].textContent, /12,75/);
  assert.match(prices["#required-unselected-price-total"].textContent, /10,25/);
  assert.match(prices["#optional-unselected-price-total"].textContent, /2,50/);
  assert.equal(grandTotalCount.textContent, "4 stavki");
  assert.match(grandTotalPrice.textContent, /12,75/);

  priorityFilter.value = "obavezno";
  ownershipFilter.value = "missing";
  listeners["priority:change"]();
  await new Promise(setImmediate);
  assert.match(table.innerHTML, /Neispravno/);
  assert.match(table.innerHTML, /Bušilica/);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);
  priorityFilter.value = "";
  ownershipFilter.value = "";
  listeners["ownership:change"]();
  await new Promise(setImmediate);

  const select = (id, checked) => listeners["table:change"]({
    target: { closest: () => ({ dataset: { id }, checked }) },
  });
  select("a", true);
  select("b", true);
  select("d", true);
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
  assert.deepEqual(JSON.parse(storage.get("crud-selection:equipment")), ["a", "b", "d"]);

  search.value = "Bušilica";
  listeners["search:input"]();
  await new Promise(setImmediate);
  assert.match(table.innerHTML, /data-id="a"[^>]*checked/);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);

  items[0].purchasePrice = { $numberDecimal: "20.10" };
  listeners["search:input"]();
  await new Promise(setImmediate);
  select("a", false);

  search.value = "";
  listeners["search:input"]();
  await new Promise(setImmediate);
  await listeners["table:click"]({
    target: { closest: (selector) => selector === ".archive" ? { dataset: { id: "b" } } : null },
  });
  await new Promise(setImmediate);
  assert.doesNotMatch(table.innerHTML, /Kliješta/);
});
