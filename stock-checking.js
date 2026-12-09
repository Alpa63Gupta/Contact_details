const STORAGE_KEYS = {
  products: "sweet-shop-pos:products",
};
const isWarehouse = window.location.pathname.toLowerCase() === "/warehouse-stock-checking.html";
const warehouseCategories = { finished: "Finished Items", raw: "Raw Materials", disposable: "Disposables" };
const maxRate = 1000000;
const ratesKey = "sweet-shop-pos:warehouse-count-rates";

const elements = {
  area: document.querySelector("#stockCheckingArea"),
  back: document.querySelector("#stockCheckingBack"),
  status: document.querySelector("#stockCheckingStatus"),
  outlet: document.querySelector("#stockCheckingOutlet"),
  start: document.querySelector("#startStockChecking"),
  clear: document.querySelector("#clearStockCounts"),
  makePdf: document.querySelector("#makeStockCheckingPdf"),
  downloadList: document.querySelector("#downloadStockAvailableList"),
  print: document.querySelector("#printStockChecking"),
  summary: document.querySelector("#stockCheckingSummary"),
  total: document.querySelector("#stockCheckingTotal"),
  items: document.querySelector("#stockCheckingItems"),
  variance: document.querySelector("#stockCheckingVariance"),
};

const state = {
  products: [],
  materials: [],
  outlets: [],
  activeOutletId: isWarehouse ? null : window.PosDb.getActiveOutletId(),
  counts: new Map(),
  rates: new Map(),
  makingPdf: false,
  stockRows: new Map(),
  tableSignature: "",
};

initialize();

async function initialize() {
  if (isWarehouse) {
    elements.area.textContent = "Warehouse";
    elements.back.href = "warehouse.html";
    elements.back.textContent = "Back to Warehouse";
    elements.clear.textContent = "Clear Physical Counts";
  } else {
    elements.back.addEventListener("click", (event) => {
      if (window.history.length <= 1) return;
      event.preventDefault();
      window.history.back();
    });
  }
  elements.start.addEventListener("click", () => {
    const inputs = [...elements.items.querySelectorAll(".stock-count-input:not(.stock-rate-input)")];
    const input = inputs.find((input) => input.value === "") || inputs[0];
    if (input) input.focus();
  });
  elements.clear.addEventListener("click", () => {
    if (!window.confirm(`Remove all physical counts for ${isWarehouse ? "the warehouse" : "this outlet"}? Software stock will not change.`)) return;
    state.counts.clear();
    saveDraft(countsKey(), state.counts);
    for (const row of state.stockRows.values()) row.querySelector(".stock-count-input").value = "";
    renderStockComparison();
  });
  elements.downloadList.addEventListener("click", downloadStockAvailableList);
  elements.makePdf.addEventListener("click", downloadStockCheckingPdf);
  elements.print.addEventListener("click", () => window.print());
  elements.items.addEventListener("input", updateInput);
  elements.status.textContent = "Loading stock...";
  try {
    await hydrateState();
    elements.status.textContent = "";
  } catch (error) {
    elements.status.textContent = error.message || "Could not load stock.";
    return;
  }
  state.counts = loadDraft(countsKey());
  if (isWarehouse) state.rates = loadDraft(ratesKey, maxRate);
  render();
  startLiveSync();
}

async function hydrateState() {
  if (isWarehouse) {
    const response = await fetch("/api/warehouse/materials", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load Warehouse stock. Check your Warehouse login and reload.");
    const { materials } = await response.json();
    state.materials = materials;
    return;
  }
  state.outlets = await window.PosDb.getOutlets();
  if (!state.outlets.some((outlet) => outlet.id === state.activeOutletId)) {
    state.activeOutletId = window.PosDb.setActiveOutletId("main");
  }
  const stored = await window.PosDb.loadMany({
    [STORAGE_KEYS.products]: [],
  }, state.activeOutletId);
  state.products = stored[STORAGE_KEYS.products] || [];
}

function startLiveSync() {
  if (isWarehouse) {
    let refreshing = false;
    const refresh = async () => {
      if (document.hidden || refreshing) return;
      refreshing = true;
      try {
        await hydrateState();
        elements.status.textContent = "";
        render();
      } catch {
        elements.status.textContent = "Could not refresh Warehouse stock. Showing last loaded balances.";
      } finally {
        refreshing = false;
      }
    };
    window.addEventListener("focus", refresh);
    window.setInterval(refresh, 5000);
    return;
  }
  window.PosDb.watch([STORAGE_KEYS.products], (values) => {
    state.products = values[STORAGE_KEYS.products] || [];
    render();
  }, 5000, () => state.activeOutletId);
}

function render() {
  const stockItems = getStockItems();
  const summary = getStockSummary(stockItems);
  const activeOutlet = state.outlets.find((outlet) => outlet.id === state.activeOutletId);

  elements.outlet.textContent = isWarehouse ? "" : activeOutlet ? `Outlet: ${activeOutlet.name}` : "Selected outlet";
  elements.summary.innerHTML = renderStockStats(summary);

  elements.total.innerHTML = `
    <article class="order-card stock-total-card">
      <div class="order-row">
        <strong>${escapeHtml(isWarehouse ? "Warehouse" : activeOutlet?.name || "Selected Outlet")}</strong>
        <strong>${summary[0][1]}</strong>
      </div>
      <div class="order-row muted">
        <span>${isWarehouse ? "Values include only items with a rate." : "Total available stock amount"}</span>
        <span>${isWarehouse ? "Rate x available stock" : "Price x available stock"}</span>
      </div>
    </article>
  `;

  renderStockTable(stockItems);
  renderStockComparison(stockItems);
}

function renderStockTable(stockItems) {
  const sorted = [...stockItems].sort((left, right) => left.name.localeCompare(right.name));
  const signature = JSON.stringify(sorted.map(({ id, name, category, unit }) => [id, name, category, unit]));
  if (signature === state.tableSignature) return;
  state.tableSignature = signature;

  elements.items.innerHTML = sorted.length ? `
    <table class="report-table stock-count-table">
      <thead><tr>
        <th scope="col">Item</th>
        <th scope="col" class="stock-print-optional">Category</th>
        <th scope="col">Software Stock</th>
        <th scope="col">Physical Stock</th>
        <th scope="col">Qty Difference</th>
        <th scope="col">Rate</th>
        <th scope="col" class="stock-print-optional">Stock Value</th>
        <th scope="col">Value Difference</th>
      </tr></thead>
      <tbody>
        ${sorted.map((item) => `
          <tr data-product-id="${escapeHtml(item.id)}">
            <th scope="row">${escapeHtml(item.name)}</th>
            <td class="stock-print-optional">${escapeHtml(item.category || "-")}</td>
            <td data-system-stock></td>
            <td>
              <input class="stock-count-input" type="number" min="0" step="${isWarehouse ? "0.001" : "0.01"}" inputmode="decimal"
                aria-label="Physical stock for ${escapeHtml(item.name)}"
                value="${state.counts.get(item.id) ?? ""}" />
              <span class="stock-count-print" data-physical-stock></span>
            </td>
            <td data-quantity-diff></td>
            <td>${isWarehouse ? `<input class="stock-count-input stock-rate-input" type="number" min="0" max="${maxRate}" step="0.01"
              inputmode="decimal" aria-label="Rate for ${escapeHtml(item.name)} per ${escapeHtml(item.unit)}"
              value="${state.rates.get(item.id) ?? ""}" /><span class="stock-count-print" data-stock-rate></span>` :
              '<span data-stock-rate></span>'}</td>
            <td class="stock-print-optional" data-stock-value></td>
            <td data-value-diff></td>
          </tr>`).join("")}
      </tbody>
    </table>` : `<div class="empty-state">No stock items found for ${isWarehouse ? "the warehouse" : "this outlet"}.</div>`;
  state.stockRows = new Map([...elements.items.querySelectorAll("[data-product-id]")]
    .map((row) => [row.dataset.productId, row]));
}

function getStockSummary(items) {
  const rated = items.filter((item) => item.price !== null);
  return [
    [isWarehouse ? "Rated Stock Value" : "Total Stock Amount",
      isWarehouse && !rated.length ? "-" : formatCurrency(rated.reduce((sum, item) => sum + item.stockAmount, 0))],
    ["Total Items", String(items.length)],
    isWarehouse ? ["Items With Rate", `${rated.length} / ${items.length}`] :
      ["Total Stock Units", formatNumber(items.reduce((sum, item) => sum + item.stock, 0))],
    ["Low Stock Items", String(items.filter((item) => item.stock <= Number(item.minStock ?? 5)).length)],
  ];
}

function renderStockStats(stats) {
  return stats.map(([label, value]) => `<article class="stat-card"><span>${label}</span><strong>${value}</strong></article>`).join("");
}

function compareStock(stockItems) {
  let counted = 0;
  let valued = 0;
  let shortage = 0;
  let excess = 0;
  const rows = stockItems.map((item) => {
    const physical = state.counts.get(item.id);
    const checked = physical !== undefined;
    const quantity = checked ? Number((physical - item.stock).toFixed(isWarehouse ? 3 : 2)) : 0;
    const amount = checked && item.price !== null ? Math.round(Number((quantity * item.price).toFixed(2)) * 100) : null;
    if (checked) counted += 1;
    if (amount !== null) {
      valued += 1;
      if (amount < 0) shortage -= amount;
      if (amount > 0) excess += amount;
    }

    const qtyText = (value) => `${formatNumber(value)} ${item.unit || ""}`.trim();
    return {
      item, quantity,
      system: qtyText(item.stock),
      physical: checked ? qtyText(physical) : null,
      quantityDiff: checked ? `${quantity > 0 ? "+" : ""}${qtyText(quantity)}` : "-",
      rate: item.price === null ? "-" : formatCurrency(item.price),
      stockValue: item.stockAmount === null ? "-" : formatCurrency(item.stockAmount),
      valueDiff: amount === null ? "-" : formatDifference(amount),
    };
  });
  const stats = [
    ["Items Counted", `${counted} / ${stockItems.length}`],
    ["Shortage Value", isWarehouse && !valued ? "-" : formatCurrency(shortage / 100)],
    ["Excess Value", isWarehouse && !valued ? "-" : formatCurrency(excess / 100)],
    ["Net Value Difference", isWarehouse && !valued ? "-" : formatDifference(excess - shortage)],
  ];
  return { rows, stats };
}

function renderStockComparison(stockItems = getStockItems(), updatedId = null) {
  const { rows, stats } = compareStock(stockItems);
  for (const { item, quantity, system, physical, quantityDiff, rate, stockValue, valueDiff } of rows) {
    if (updatedId !== null && item.id !== updatedId) continue;
    const row = state.stockRows.get(item.id);
    row.querySelector("[data-system-stock]").textContent = system;
    row.querySelector("[data-physical-stock]").textContent = physical ?? "-";
    row.querySelector("[data-stock-rate]").textContent = rate;
    row.querySelector("[data-stock-value]").textContent = stockValue;
    const quantityCell = row.querySelector("[data-quantity-diff]");
    const valueCell = row.querySelector("[data-value-diff]");
    quantityCell.textContent = quantityDiff;
    valueCell.textContent = valueDiff;
    quantityCell.className = valueCell.className = quantity < 0 ? "text-danger" : quantity > 0 ? "text-success" : "";
  }

  elements.variance.innerHTML = renderStockStats(stats);
  elements.start.disabled = elements.downloadList.disabled = elements.print.disabled = !stockItems.length;
  elements.makePdf.disabled = state.makingPdf || !stockItems.length;
  elements.clear.disabled = !state.counts.size &&
    !elements.items.querySelector(".stock-count-input:not(.stock-rate-input):invalid");
}

function formatDifference(paise) {
  return `${paise > 0 ? "+" : ""}${formatCurrency(paise / 100)}`;
}

function updateInput(event) {
  const input = event.target.closest(".stock-count-input");
  if (!input) return;
  const { productId } = input.closest("tr").dataset;
  const isRate = input.matches(".stock-rate-input");
  const values = isRate ? state.rates : state.counts;
  if (input.validity.valid && Number.isFinite(input.valueAsNumber)) {
    values.set(productId, input.valueAsNumber);
  } else {
    values.delete(productId);
  }
  saveDraft(isRate ? ratesKey : countsKey(), values);
  if (isRate) render();
  else renderStockComparison(getStockItems(), productId);
}

function countsKey() {
  return isWarehouse ? "sweet-shop-pos:warehouse-physical-counts" : `sweet-shop-pos:physical-counts:${state.activeOutletId}`;
}

function loadDraft(key, max = Infinity) {
  try {
    const entries = JSON.parse(sessionStorage.getItem(key) || "[]");
    return new Map(entries.filter(([, value]) => Number.isFinite(value) && value >= 0 && value <= max));
  } catch (error) {
    console.warn("Could not load stock checking draft", error);
    return new Map();
  }
}

function saveDraft(key, values) {
  try {
    if (values.size) sessionStorage.setItem(key, JSON.stringify([...values]));
    else sessionStorage.removeItem(key);
  } catch (error) {
    console.warn("Could not save stock checking draft", error);
  }
}

function getStockItems() {
  if (isWarehouse) return state.materials.map(({ key, category, unit, name, quantity }) => {
    const id = JSON.stringify([category, key, unit]);
    const price = state.rates.get(id) ?? null;
    return { id, name, category: warehouseCategories[category], unit, stock: quantity, price,
      stockAmount: price === null ? null : Number((quantity * price).toFixed(2)) };
  });
  return state.products.map((product) => {
    const stock = Number(product.stock || 0);
    const price = Number(product.price || 0);
    return {
      ...product,
      id: String(product.id),
      stock,
      price,
      stockAmount: Number((stock * price).toFixed(2)),
    };
  });
}

function downloadStockAvailableList() {
  const activeOutlet = state.outlets.find((outlet) => outlet.id === state.activeOutletId);
  const label = isWarehouse ? "Warehouse" : activeOutlet?.name || "Selected Outlet";
  const rows = getStockItems()
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((item) => [
      safeCsvLabel(item.name),
      safeCsvLabel(item.category || ""),
      `${formatNumber(item.stock)} ${item.unit || ""}`.trim(),
      item.price?.toFixed(2) ?? "",
      item.stockAmount?.toFixed(2) ?? "",
    ]);
  const csv = [
    [isWarehouse ? "Location" : "Outlet", safeCsvLabel(label)],
    ["Generated At", new Date().toLocaleString("en-IN")],
    [],
    ["Item Name", "Category", "Quantity Available", "Rate", "Amount"],
    ...rows,
  ]
    .map((row) => row.map(formatCsvCell).join(","))
    .join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const outletName = isWarehouse ? "Warehouse" : activeOutlet?.name || "stock";
  downloadStockFile(blob, `stock-available-list-${slugify(outletName)}-${getCurrentDateValue()}.csv`);
}

async function downloadStockCheckingPdf() {
  const outlet = isWarehouse ? "Warehouse" : state.outlets.find(({ id }) => id === state.activeOutletId)?.name || "Selected Outlet";
  const items = getStockItems().sort((left, right) => left.name.localeCompare(right.name));
  const { rows, stats } = compareStock(items);
  state.makingPdf = elements.makePdf.disabled = true;
  elements.makePdf.textContent = "Making PDF...";
  try {
    const pdf = await buildStockCheckingPdf({
      outlet,
      generatedAt: new Date().toLocaleString("en-IN"),
      stats: [...getStockSummary(items), ...stats],
      rows,
    });
    downloadStockFile(pdf, `stock-checking-${slugify(outlet)}-${getCurrentDateValue()}.pdf`);
  } catch (error) {
    console.error("Stock PDF generation failed", error);
    window.alert("Could not make the stock checking PDF.");
  } finally {
    elements.makePdf.textContent = "Make PDF";
    state.makingPdf = false;
    elements.makePdf.disabled = !getStockItems().length;
  }
}

function downloadStockFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatCsvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function safeCsvLabel(value) { return /^\s*[=+@-]/.test(value) ? `'${value}` : value; }

function slugify(value) {
  return String(value || "stock")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "stock";
}

function getCurrentDateValue() {
  return new Date().toISOString().slice(0, 10);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: isWarehouse ? 3 : 2 });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
