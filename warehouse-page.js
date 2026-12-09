const endpoint = "/api/warehouse/materials";
const $ = (id) => document.querySelector(`#warehouse${id}`);
const qty = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const timestamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
});
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const lowStockLimit = 5;
const categoryLabels = new Map([...$("Category").options].map(({ value, label }) => [value, label]));
let materials = [], saving = false, pending;
let editing, editSaving = false;
let historyFilters = {}, stockView = {}, visibleStockItems = [];
const history = { target: "Entries", pages: "HistoryPages" };
const movements = { target: "ItemEntries", pages: "ItemPages" };
const movementDialog = $("MovementDialog");
const movementStatus = $("MovementStatus");
const movementButtons = [...movementDialog.querySelectorAll("button")];

$("EntryForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (saving || movementDialog.open) return;
  $("MovementSummary").textContent = `${$("Material").value.trim()} - ${qty.format($("Quantity").valueAsNumber)} ${$("Unit").value}`;
  movementStatus.textContent = "";
  movementStatus.classList.remove("text-danger");
  movementDialog.showModal();
});
for (const button of movementButtons) {
  if (button.dataset.direction) button.addEventListener("click", () => saveEntry(button));
  else button.addEventListener("click", () => movementDialog.close());
}
movementDialog.addEventListener("cancel", (event) => {
  if (saving) event.preventDefault();
});
$("EditForm").addEventListener("submit", saveEdit);
$("EditCancel").addEventListener("click", () => $("EditDialog").close());
$("EditDialog").addEventListener("cancel", (event) => {
  if (editSaving) event.preventDefault();
});
for (const field of ["Category", "Unit"]) {
  for (const option of $(field).options) $("Edit" + field).add(option.cloneNode(true));
}
$("EditCategory").addEventListener("change", () => {
  updateEditNames();
  matchEditUnit();
});
$("EditMaterial").addEventListener("input", matchEditUnit);
$("EditForm").addEventListener("input", () => { $("EditError").textContent = ""; });
$("OpenStock").addEventListener("click", () => openStock({ mode: "folders" }));
$("OpenLow").addEventListener("click", () => openStock({ mode: "low" }));
$("StockBack").addEventListener("click", () => {
  showStock(stockView.mode === "item" ? stockView.parent : { mode: "folders" });
});
$("StockDialog").addEventListener("close", () => movements.controller?.abort());
$("Balances").addEventListener("click", (event) => {
  const folder = event.target.closest("[data-warehouse-category]");
  const row = event.target.closest("[data-warehouse-item]");
  if (folder) showStock({ mode: "category", category: folder.dataset.warehouseCategory });
  else if (row) {
    const { key, category } = visibleStockItems[Number(row.dataset.warehouseItem)];
    showStock({ mode: "item", key, category, parent: stockView });
  }
});
for (const [value, label] of categoryLabels) $("HistoryCategory").add(new Option(label, value));
$("HistoryFilters").addEventListener("submit", (event) => {
  event.preventDefault();
  applyHistoryFilters();
});
$("HistoryToday").addEventListener("click", () => {
  $("HistoryFrom").value = $("HistoryTo").value = dayFormat.format(new Date());
  applyHistoryFilters();
});
$("HistoryClear").addEventListener("click", () => {
  $("HistoryFilters").reset();
  applyHistoryFilters();
});
$("Material").addEventListener("input", updateMaterial);
$("Category").addEventListener("change", () => {
  $("Material").value = $("Quantity").value = $("Note").value = "";
  $("Unit").value = $("Category").value === "disposable" ? "piece" : "kg";
  updateMaterialOptions();
});
$("Logout").addEventListener("click", async () => {
  if (saving) return;
  try {
    await window.PosDb.logout();
    window.location.replace("index.html");
  } catch (error) {
    setStatus("Could not log out.", true);
  }
});
load();

function setStatus(message, error = false) {
  $("Status").textContent = message;
  $("Status").classList.toggle("text-danger", error);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function materialKey(value) { return value.trim().replace(/\s+/g, " ").normalize().toLowerCase(); }
function measure(value, unit) { return `${qty.format(value)} ${escapeHtml(unit)}`; }
function table(headers, rows, empty) {
  if (!rows.length) return `<div class="empty-state">${empty}</div>`;
  return `<table class="report-table"><thead><tr>${headers.map((label) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

async function request(body, path = endpoint, signal, method = "POST") {
  const response = await fetch(path, body ? {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : { cache: "no-store", signal });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load Warehouse stock.");
  return result;
}

async function load() {
  setStatus("Loading stock...");
  try {
    render(await request());
    $("EntryForm").hidden = false;
    $("HistoryFilters").hidden = false;
    $("OpenStock").disabled = $("OpenLow").disabled = false;
    setStatus("");
  } catch (error) {
    setStatus(error.message, true);
  }
}

function updateMaterial() {
  const requested = materialKey($("Material").value);
  const material = materials.find(({ key, category }) => category === $("Category").value && key === requested);
  if (material) $("Unit").value = material.unit;
  $("Unit").disabled = Boolean(material);
  $("Available").textContent = material ? `Available: ${qty.format(material.quantity)} ${material.unit}` : "";
}

function updateMaterialOptions() {
  $("MaterialNames").innerHTML = materials.filter((item) => item.category === $("Category").value)
    .map((item) => `<option value="${escapeHtml(item.name)}"></option>`).join("");
  updateMaterial();
}

function render({ materials: updated }, keepPage = false) {
  materials = updated;
  updateMaterialOptions();
  loadEntries(history, historyFilters, keepPage ? history.page : 1);
  if ($("StockDialog").open) showStock(stockView, false);
}

function applyHistoryFilters() {
  const from = $("HistoryFrom").value;
  const to = $("HistoryTo").value;
  if (from && to && from > to) {
    $("HistoryTo").setCustomValidity("To date must be on or after the From date.");
    $("HistoryTo").reportValidity();
    $("HistoryTo").setCustomValidity("");
    return;
  }
  const category = $("HistoryCategory").value;
  historyFilters = Object.fromEntries(Object.entries({ from, to, category }).filter(([, value]) => value));
  loadEntries(history, historyFilters);
}

function openStock(view) {
  $("StockStatus").textContent = "";
  showStock(view, false);
  $("StockDialog").showModal();
}

function showStock(view, focus = true) {
  stockView = view;
  movements.controller?.abort();
  $("StockBack").hidden = view.mode === "folders" || view.mode === "low";
  $("ItemHistory").hidden = view.mode !== "item";

  if (view.mode === "folders") {
    $("BalanceTitle").textContent = "Available Stock";
    $("Balances").innerHTML = `<div class="warehouse-folders">${[...categoryLabels].map(([key, label]) => {
      const count = materials.filter((item) => item.category === key).length;
      return `<button type="button" class="ghost-button warehouse-stock-link" data-warehouse-category="${key}">
        <svg aria-hidden="true"><use href="ledger-icons.svg#folder"></use></svg>
        <span><strong>${escapeHtml(label)}</strong><small>${count} ${count === 1 ? "item" : "items"}</small></span>
      </button>`;
    }).join("")}</div>`;
  } else if (view.mode === "item") {
    const item = materials.find(({ key, category }) => key === view.key && category === view.category);
    if (!item) return showStock(view.parent, focus);
    $("BalanceTitle").textContent = item.name;
    const details = [
      ["Category", escapeHtml(categoryLabels.get(item.category))],
      ["Available", measure(item.quantity, item.unit)],
      ["Total IN", measure(item.totalIn, item.unit)],
      ["Total OUT", measure(item.totalOut, item.unit)],
    ];
    $("Balances").innerHTML = `<dl class="warehouse-stock-summary">${details.map(([label, value]) =>
      `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
    loadEntries(movements, { category: item.category, item: item.key }, focus ? 1 : movements.page);
  } else {
    const low = view.mode === "low";
    $("BalanceTitle").textContent = low ? "Low Stock" : categoryLabels.get(view.category);
    visibleStockItems = materials.filter((item) => low ? item.quantity <= lowStockLimit : item.category === view.category);
    const rows = visibleStockItems.map((item, index) => {
      const name = `<button type="button" class="ghost-button warehouse-item-link" data-warehouse-item="${index}">${escapeHtml(item.name)}</button>`;
      const balance = `<strong class="${low ? "text-danger" : ""}">${measure(item.quantity, item.unit)}</strong>`;
      return low ? [name, escapeHtml(categoryLabels.get(item.category)), balance] : [name, balance];
    });
    $("Balances").innerHTML = `${low ? `<p class="muted">Available quantity: ${lowStockLimit} units or fewer, including out of stock.</p>` : ""}
      <div class="report-table-wrap">${table(low ? ["Item", "Category", "Available"] : ["Item", "Available"], rows,
      low ? "No low-stock items." : "No stock recorded in this category.")}</div>`;
  }
  if (focus) $("BalanceTitle").focus();
}

async function loadEntries(view, filters, page = 1) {
  view.controller?.abort();
  const controller = new AbortController();
  view.controller = controller;
  const results = $(view.target);
  const pages = $(view.pages);
  results.setAttribute("aria-busy", "true");
  results.textContent = "Loading entries...";
  pages.hidden = true;
  try {
    const query = new URLSearchParams({ ...filters, page });
    const data = await request(null, `/api/warehouse/entries?${query}`, controller.signal);
    if (controller.signal.aborted) return;
    view.page = data.page;
    renderEntries(view, data.entries);
    pages.replaceChildren();
    if (data.pages > 1) {
      const pageButton = (label, target, disabled) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "ghost-button";
        button.textContent = label;
        button.disabled = disabled;
        button.addEventListener("click", () => loadEntries(view, filters, target));
        return button;
      };
      pages.append(pageButton("Previous", data.page - 1, data.page <= 1),
        `Page ${data.page} of ${data.pages}`, pageButton("Next", data.page + 1, data.page >= data.pages));
      pages.hidden = false;
    }
  } catch (error) {
    if (!controller.signal.aborted) results.textContent = error.message;
  } finally {
    if (view.controller === controller) results.removeAttribute("aria-busy");
  }
}

function renderEntries(view, entries) {
  const isItem = view === movements;
  const headers = ["Movement", "Quantity", "Balance"];
  if (!isItem) headers.push("Category");
  headers.push("Date", "Added By", "Note");
  if (!isItem) headers.unshift("Item");
  headers.unshift("Action");
  const container = $(view.target);
  container.innerHTML = table(headers, entries.map((entry, index) => [
      `<button type="button" class="ghost-button" data-warehouse-edit="${index}" aria-label="Edit ${escapeHtml(entry.name)} entry">Edit</button>`,
      ...(isItem ? [] : [escapeHtml(entry.name)]),
      `<strong class="${entry.direction === "IN" ? "text-success" : "text-danger"}">${escapeHtml(entry.direction)}</strong>`,
      measure(entry.quantity, entry.unit), measure(entry.balance, entry.unit),
      ...(isItem ? [] : [escapeHtml(categoryLabels.get(entry.category))]),
      timestamp.format(new Date(entry.createdAt)), escapeHtml(entry.createdBy || "-"), escapeHtml(entry.note || "-")]),
    "No matching stock entries.");
  for (const button of container.querySelectorAll("[data-warehouse-edit]")) {
    button.addEventListener("click", () => openEdit(entries[Number(button.dataset.warehouseEdit)]));
  }
}

function updateEditNames() {
  $("EditNames").replaceChildren(...materials.filter((item) => item.category === $("EditCategory").value)
    .map((item) => new Option(item.name, item.name)));
}

function matchEditUnit() {
  const name = materialKey($("EditMaterial").value);
  const item = materials.find(({ key, category }) => key === name && category === $("EditCategory").value);
  if (item) $("EditUnit").value = item.unit;
}

function openEdit(entry) {
  if (saving || editSaving) return;
  editing = entry;
  $("EditError").textContent = "";
  $("EditDate").textContent = timestamp.format(new Date(entry.createdAt));
  $("EditCategory").value = entry.category;
  $("EditMaterial").value = entry.name;
  $("EditUnit").value = entry.unit;
  $("EditQuantity").value = entry.quantity;
  $("EditNote").value = entry.note ?? "";
  $("EditForm").elements.editDirection.value = entry.direction;
  updateEditNames();
  $("EditDialog").showModal();
  $("EditQuantity").focus();
}

async function saveEdit(event) {
  event.preventDefault();
  if (saving || editSaving || !editing) return;
  const form = event.currentTarget;
  const payload = {
    category: $("EditCategory").value, name: $("EditMaterial").value, unit: $("EditUnit").value,
    direction: form.elements.editDirection.value, quantity: $("EditQuantity").valueAsNumber,
    note: $("EditNote").value, revision: editing.revision,
  };
  editSaving = form.inert = true;
  $("EditError").textContent = "";
  $("EditSave").textContent = "Saving...";
  try {
    const updated = await request(payload, `/api/warehouse/entries/${encodeURIComponent(editing.id)}`, undefined, "PATCH");
    form.inert = false;
    $("EditDialog").close();
    render(updated, true);
    if ($("StockDialog").open) {
      $("StockStatus").textContent = "Entry updated.";
      $("BalanceTitle").focus();
    } else {
      setStatus("Entry updated.");
      $("HistoryTitle").focus();
    }
  } catch (error) {
    $("EditError").textContent = error.message;
  } finally {
    editSaving = form.inert = false;
    $("EditSave").textContent = "Save Changes";
  }
}

async function saveEntry(button) {
  if (saving || !movementDialog.open) return;
  const payload = {
    category: $("Category").value, name: $("Material").value, unit: $("Unit").value, direction: button.dataset.direction,
    quantity: $("Quantity").valueAsNumber, note: $("Note").value,
  };
  const signature = JSON.stringify(payload);
  if (pending?.signature !== signature) {
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    pending = { signature, id };
  }
  saving = true;
  for (const control of movementButtons) control.disabled = true;
  movementStatus.classList.remove("text-danger");
  movementStatus.textContent = "Saving...";
  try {
    render(await request({ ...payload, id: pending.id }));
    pending = null;
    $("Quantity").value = $("Note").value = "";
    movementDialog.close();
    setStatus(`Stock ${payload.direction} saved.`);
  } catch (error) {
    movementStatus.classList.add("text-danger");
    movementStatus.textContent = error.message;
  } finally {
    saving = false;
    for (const control of movementButtons) control.disabled = false;
    if (movementDialog.open) button.focus();
  }
}
