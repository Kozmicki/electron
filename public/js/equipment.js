const equipmentMoney = new Intl.NumberFormat("hr-HR", {
  style: "currency",
  currency: "EUR",
});

function equipmentPrice(item) {
  const raw = item.purchasePrice?.$numberDecimal ?? item.purchasePrice;
  if (raw === null || raw === undefined || raw === "") return null;
  const price = Number(raw);
  return Number.isFinite(price) ? price : null;
}

initCrud({
  resource: "equipment",
  title: "Oprema",
  sortable: true,
  rowNumber: true,
  filterElements: ["#priority-filter", "#ownership-filter"],
  filterItems: (items, { selected }) => {
    const priority = document.querySelector("#priority-filter")?.value || "";
    const ownership = document.querySelector("#ownership-filter")?.value || "";
    return items.filter((item) => {
      if (priority && item.priority !== priority) return false;
      const isOwned = selected.has(String(item._id));
      if (ownership === "owned" && !isOwned) return false;
      if (ownership === "missing" && isOwned) return false;
      return true;
    });
  },
  fields: [
    { name: "name", label: "Naziv", required: true },
    { name: "manufacturer", label: "Proizvođač" },
    { name: "model", label: "Model" },
    { name: "serialNumber", label: "Serijski broj" },
    { name: "priority", label: "Prioritet", required: true, type: "select", options: ["obavezno", "neobavezno"] },
    { name: "purchaseDate", label: "Datum kupnje", type: "date" },
    { name: "purchasePrice", label: "Nabavna cijena", type: "number", step: "0.01" },
    { name: "warrantyUntil", label: "Jamstvo do", type: "date" },
    { name: "condition", label: "Stanje", type: "select", options: ["novo", "ispravno", "za servis", "izvan uporabe"] },
    { name: "location", label: "Lokacija" },
    { name: "serviceNotes", label: "Napomene servisa", type: "textarea", full: true },
  ],
  columns: [
    { name: "name" },
    { name: "manufacturer" },
    { name: "model" },
    { name: "serialNumber" },
    { name: "priority" },
    { name: "purchasePrice", format: (_, item) => {
      const price = equipmentPrice(item);
      return price === null ? "Cijena nije valjana" : equipmentMoney.format(price);
    } },
    { name: "condition" },
    { name: "location" },
  ],
  selection: {
    value: equipmentPrice,
    checkLabel: "Posjedujem",
    formatTotal: (total) => equipmentMoney.format(total),
    updateSummary: ({ selected, items }) => {
      const matches = (item, selectedItem, priority) => (
        selected.has(String(item._id)) === selectedItem
        && (!priority || item.priority === priority)
      );
      const countSelected = (priority) => items.filter((item) => {
        const selectedItem = selected.has(String(item._id));
        return selectedItem && (!priority || item.priority === priority);
      }).length;
      const countUnselected = (priority) => items.filter((item) => {
        const unselectedItem = !selected.has(String(item._id));
        return unselectedItem && (!priority || item.priority === priority);
      }).length;
      const sumMatches = (selectedItem, priority) => items.reduce((total, item) => {
        if (!matches(item, selectedItem, priority)) return total;
        const price = equipmentPrice(item);
        return price === null ? total : total + price;
      }, 0);
      const totals = {
        "#selected-count": countSelected(),
        "#unselected-count": countUnselected(),
        "#required-selected-count": countSelected("obavezno"),
        "#required-unselected-count": countUnselected("obavezno"),
        "#optional-selected-count": countSelected("neobavezno"),
        "#optional-unselected-count": countUnselected("neobavezno"),
      };
      for (const [selector, count] of Object.entries(totals)) {
        const element = document.querySelector(selector);
        if (element) element.textContent = String(count);
      }
      const moneyTotals = {
        "#selected-price-total": sumMatches(true),
        "#unselected-price-total": sumMatches(false),
        "#required-selected-price-total": sumMatches(true, "obavezno"),
        "#required-unselected-price-total": sumMatches(false, "obavezno"),
        "#optional-selected-price-total": sumMatches(true, "neobavezno"),
        "#optional-unselected-price-total": sumMatches(false, "neobavezno"),
      };
      for (const [selector, total] of Object.entries(moneyTotals)) {
        const element = document.querySelector(selector);
        if (element) element.textContent = equipmentMoney.format(total);
      }
      const grandTotalCount = document.querySelector("#grand-total-count");
      const grandTotalPrice = document.querySelector("#grand-total-price");
      if (grandTotalCount) grandTotalCount.textContent = `${items.length} stavki`;
      if (grandTotalPrice) {
        const grandPrice = items.reduce((total, item) => {
          const price = equipmentPrice(item);
          return price === null ? total : total + price;
        }, 0);
        grandTotalPrice.textContent = equipmentMoney.format(grandPrice);
      }
    },
  },
});

document.querySelectorAll?.("[data-equipment-priority]").forEach((card) => {
  const applyFilter = () => {
    const priorityFilter = document.querySelector("#priority-filter");
    const ownershipFilter = document.querySelector("#ownership-filter");
    if (!priorityFilter || !ownershipFilter) return;
    priorityFilter.value = card.dataset.equipmentPriority || "";
    ownershipFilter.value = card.dataset.equipmentOwnership || "";
    ownershipFilter.dispatchEvent(new Event("change", { bubbles: true }));
  };
  card.addEventListener("click", applyFilter);
  card.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      applyFilter();
    }
  });
});

const grandTotal = document.querySelector(".equipment-grand-total");
if (grandTotal) {
  const resetFilters = () => {
    const priorityFilter = document.querySelector("#priority-filter");
    const ownershipFilter = document.querySelector("#ownership-filter");
    if (!priorityFilter || !ownershipFilter) return;
    priorityFilter.value = "";
    ownershipFilter.value = "";
    ownershipFilter.dispatchEvent(new Event("change", { bubbles: true }));
  };
  grandTotal.addEventListener("click", resetFilters);
  grandTotal.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      resetFilters();
    }
  });
}
