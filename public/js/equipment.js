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

function equipmentHasActiveWarranty(item) {
  if (!item.warrantyUntil) return false;
  const warrantyEnd = new Date(item.warrantyUntil);
  if (Number.isNaN(warrantyEnd.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return warrantyEnd >= today;
}

let equipmentPriorityFilter = "";
let equipmentOwnershipFilter = "";

function equipmentDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("hr-HR");
}

function equipmentDetail(label, value) {
  const text = value === null || value === undefined || value === "" ? "-" : String(value);
  return `<div class="col-md-6"><div class="equipment-detail-label text-muted small">${label}</div><div class="equipment-detail-value">${window.escapeErpHtml ? window.escapeErpHtml(text) : text}</div></div>`;
}

function openEquipmentDetails(item) {
  const content = document.querySelector("#equipment-details-content");
  const title = document.querySelector("#equipment-details-title");
  const editButton = document.querySelector("#equipment-details-edit");
  if (!content || !title) return;
  title.textContent = item.name || "Oprema";
  if (editButton) editButton.dataset.id = item._id;
  content.innerHTML =
    equipmentDetail("Naziv", item.name) +
    equipmentDetail("Posjedujem", item.owned ? "Da" : "Ne") +
    equipmentDetail("Proizvođač", item.manufacturer) +
    equipmentDetail("Model", item.model) +
    equipmentDetail("Serijski broj", item.serialNumber) +
    equipmentDetail("Prioritet", item.priority) +
    equipmentDetail("Datum kupnje", equipmentDate(item.purchaseDate)) +
    equipmentDetail("Nabavna cijena", equipmentPrice(item) === null ? "-" : equipmentMoney.format(equipmentPrice(item))) +
    equipmentDetail("Jamstvo do", equipmentDate(item.warrantyUntil)) +
    equipmentDetail("Stanje", item.condition) +
    equipmentDetail("Lokacija", item.location) +
    equipmentDetail("Napomene servisa", item.serviceNotes);
  bootstrap.Modal.getOrCreateInstance(document.querySelector("#equipment-details-modal")).show();
}

document.querySelector("#equipment-details-edit")?.addEventListener("click", () => {
  const editId = document.querySelector("#equipment-details-edit")?.dataset.id;
  if (!editId) return;
  bootstrap.Modal.getInstance(document.querySelector("#equipment-details-modal"))?.hide();
  const editButton = [...document.querySelectorAll(".edit")].find((button) => button.dataset.id === editId);
  editButton?.click();
});

initCrud({
  resource: "equipment",
  title: "Oprema",
  sortable: true,
  rowNumber: true,
  rowDetails: openEquipmentDetails,
  rowClass: (item) => equipmentHasActiveWarranty(item) ? "equipment-warranty-active" : "",
  filterItems: (items) => {
    const priority = equipmentPriorityFilter;
    const ownership = equipmentOwnershipFilter;
    return items.filter((item) => {
      if (priority && item.priority !== priority) return false;
      const isOwned = item.owned === true;
      if (ownership === "owned" && !isOwned) return false;
      if (ownership === "missing" && isOwned) return false;
      return true;
    });
  },
  fields: [
    { name: "name", label: "Naziv", required: true },
    { name: "owned", label: "Posjedujem", type: "checkbox" },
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
    { name: "purchasePrice", format: (_, item) => {
      const price = equipmentPrice(item);
      return price === null ? "Cijena nije valjana" : equipmentMoney.format(price);
    } },
    { name: "purchaseDate", format: (value) => value ? new Date(value).toLocaleDateString("hr-HR") : "-" },
  ],
  summary: {
    update: (items) => {
      const countOwned = (priority) => items.filter((item) => item.owned === true && (!priority || item.priority === priority)).length;
      const countMissing = (priority) => items.filter((item) => item.owned !== true && (!priority || item.priority === priority)).length;
      const sumOwned = (priority) => items.reduce((total, item) => {
        if (item.owned !== true || (priority && item.priority !== priority)) return total;
        const price = equipmentPrice(item);
        return price === null ? total : total + price;
      }, 0);
      const sumMissing = (priority) => items.reduce((total, item) => {
        if (item.owned === true || (priority && item.priority !== priority)) return total;
        const price = equipmentPrice(item);
        return price === null ? total : total + price;
      }, 0);
      const sumMatches = (selectedItem, priority) => items.reduce((total, item) => {
        if ((item.owned === true) !== selectedItem || (priority && item.priority !== priority)) return total;
        const price = equipmentPrice(item);
        return price === null ? total : total + price;
      }, 0);
      const totals = {
        "#selected-count": countOwned(),
        "#unselected-count": countMissing(),
        "#required-selected-count": countOwned("obavezno"),
        "#required-unselected-count": countMissing("obavezno"),
        "#optional-selected-count": countOwned("neobavezno"),
        "#optional-unselected-count": countMissing("neobavezno"),
      };
      for (const [selector, count] of Object.entries(totals)) {
        const element = document.querySelector(selector);
        if (element) element.textContent = String(count);
      }
      const moneyTotals = {
        "#selected-price-total": sumOwned(),
        "#unselected-price-total": sumMissing(),
        "#required-selected-price-total": sumOwned("obavezno"),
        "#required-unselected-price-total": sumMissing("obavezno"),
        "#optional-selected-price-total": sumOwned("neobavezno"),
        "#optional-unselected-price-total": sumMissing("neobavezno"),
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
    window.setEquipmentFilters(card.dataset.equipmentPriority || "", card.dataset.equipmentOwnership || "");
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
    window.setEquipmentFilters("", "");
  };
  grandTotal.addEventListener("click", resetFilters);
  grandTotal.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      resetFilters();
    }
  });
}

window.setEquipmentFilters = (priority, ownership) => {
  equipmentPriorityFilter = priority || "";
  equipmentOwnershipFilter = ownership || "";
  document.querySelectorAll?.(".equipment-summary-card")?.forEach((card) => {
    const matchesPriority = (card.dataset.equipmentPriority || "") === equipmentPriorityFilter;
    const matchesOwnership = (card.dataset.equipmentOwnership || "") === equipmentOwnershipFilter;
    card.classList.toggle("is-active", matchesPriority && matchesOwnership);
  });
  document.querySelector(".equipment-grand-total")?.classList.toggle(
    "is-active",
    !equipmentPriorityFilter && !equipmentOwnershipFilter,
  );
  window.reloadCrudList?.();
};
