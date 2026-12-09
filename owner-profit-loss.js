const endpoint = "/api/owner/sweet-costs";
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const maxCost = 100000000;
const elements = Object.fromEntries(
  ["Form", "Outlet", "Search", "Save", "Status", "List", "Calculator", "CalculatorForm", "CalculatorClose",
    "CalculatorItem", "BatchAmount", "BatchYield", "BatchYieldLabel", "BatchResultLabel", "BatchResult", "Apply"]
    .map((id) => [id.toLowerCase(), document.querySelector(`#sweetCost${id}`)])
);
const state = { report: null, inputs: new Map(), rows: [], loading: false, saving: false, dirty: false, calculatorInput: null };
document.documentElement.dataset.theme = window.localStorage.getItem("sweet-shop-pos:theme") || "light";

elements.outlet.addEventListener("change", () => {
  if (state.dirty && !window.confirm("Discard unsaved sweet costs?")) {
    elements.outlet.value = state.report.outletId;
    return;
  }
  loadCosts(elements.outlet.value);
});
elements.search.addEventListener("input", filterRows);
elements.list.addEventListener("input", updateDirty);
elements.list.addEventListener("click", (event) => {
  const button = event.target.closest("[data-batch-for]");
  if (button) openCalculator(button.dataset.batchFor);
});
elements.form.addEventListener("submit", saveCosts);
elements.calculatorform.addEventListener("input", renderBatchResult);
elements.calculatorform.addEventListener("submit", (event) => {
  event.preventDefault();
  const cost = getBatchCost();
  if (cost === null || !state.calculatorInput) return;
  state.calculatorInput.value = cost.toFixed(2);
  elements.calculator.close();
  updateDirty();
});
elements.calculatorclose.addEventListener("click", () => elements.calculator.close());
window.addEventListener("beforeunload", (event) => {
  if (state.dirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});

loadCosts(new URLSearchParams(window.location.search).get("outlet") || window.PosDb.getActiveOutletId());

function setStatus(message, error = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("text-danger", error);
}

function updateControls() {
  const busy = state.loading || state.saving;
  elements.outlet.disabled = busy || !state.report;
  elements.save.disabled = busy || !state.dirty;
  elements.list.inert = busy;
}

async function requestCosts(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "Could not load sweet costs.");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function loadCosts(outletId, notice = "") {
  state.loading = true;
  updateControls();
  setStatus("Loading sweets...");
  const readOutlet = (id) => requestCosts(`${endpoint}?${new URLSearchParams({ outletId: id })}`);
  try {
    let report;
    try {
      report = await readOutlet(outletId);
    } catch (error) {
      if (error.status !== 404 || outletId === "main") throw error;
      report = await readOutlet("main");
    }
    state.report = report;
    state.dirty = false;
    renderCosts();
    setStatus(notice);
  } catch (error) {
    if (state.report) elements.outlet.value = state.report.outletId;
    setStatus(error.message, true);
  } finally {
    state.loading = false;
    updateControls();
  }
}

function renderCosts() {
  const { items, outlets, outletId } = state.report;
  elements.outlet.innerHTML = outlets.map(({ id, name }) =>
    `<option value="${escapeHtml(id)}">${escapeHtml(name || id)}</option>`
  ).join("");
  elements.outlet.value = outletId;
  elements.list.innerHTML = items.length ? `<table class="report-table sweet-cost-table">
    <thead><tr><th scope="col">Sweet</th><th scope="col">Unit</th><th scope="col">Cost (INR / unit)</th><th scope="col">Batch</th></tr></thead>
    <tbody>${items.map((item) => `<tr data-cost-row>
      <th scope="row">${escapeHtml(item.name)}</th><td>${escapeHtml(item.unit || "unit")}</td>
      <td><input type="number" class="pnl-unit-cost" min="0" max="${maxCost}" step="0.01" inputmode="decimal"
        placeholder="Not set" aria-label="Cost per ${escapeHtml(item.unit || "unit")} for ${escapeHtml(item.name)}"
        data-item-cost="${escapeHtml(item.itemKey)}" value="${item.unitCost === null ? "" : (item.unitCost / 100).toFixed(2)}" /></td>
      <td><button class="ghost-button" type="button" data-batch-for="${escapeHtml(item.itemKey)}"
        aria-label="Calculate batch cost for ${escapeHtml(item.name)}">Calculate</button></td>
    </tr>`).join("")}</tbody>
  </table><p class="empty-state" id="sweetCostNoMatches" hidden>No sweets found.</p>` : '<p class="empty-state">No items in this outlet.</p>';
  state.inputs = new Map([...elements.list.querySelectorAll("[data-item-cost]")].map((input) => [input.dataset.itemCost, input]));
  state.rows = [...elements.list.querySelectorAll("[data-cost-row]")];
  filterRows();
}

function filterRows() {
  if (!state.report?.items.length) return;
  const query = elements.search.value.trim().toLowerCase();
  let match = false;
  state.rows.forEach((row, index) => {
    row.hidden = !state.report.items[index].name.toLowerCase().includes(query);
    if (!row.hidden) match = true;
  });
  elements.list.querySelector("#sweetCostNoMatches").hidden = match;
}

function readCost(input) {
  if (!input.validity.valid) return NaN;
  return input.value === "" ? null : Math.round(input.valueAsNumber * 100);
}

function updateDirty() {
  state.dirty = state.report.items.some((item) => readCost(state.inputs.get(item.itemKey)) !== item.unitCost);
  setStatus("");
  updateControls();
}

function getBatchCost() {
  if (!elements.batchamount.validity.valid || !elements.batchyield.validity.valid) return null;
  const cost = Math.round(elements.batchamount.valueAsNumber * 100 / elements.batchyield.valueAsNumber) / 100;
  return Number.isFinite(cost) && cost <= maxCost ? cost : null;
}

function renderBatchResult() {
  const cost = getBatchCost();
  elements.batchresult.value = cost === null ? "" : currency.format(cost);
  elements.apply.disabled = cost === null;
}

function openCalculator(itemKey) {
  const item = state.report.items.find((entry) => entry.itemKey === itemKey);
  if (!item || state.loading || state.saving) return;
  state.calculatorInput = state.inputs.get(itemKey);
  const unit = item.unit || "unit";
  elements.calculatoritem.textContent = item.name;
  elements.batchyieldlabel.textContent = `Finished quantity (${unit})`;
  elements.batchresultlabel.textContent = `Cost per ${unit}`;
  elements.calculatorform.reset();
  renderBatchResult();
  elements.calculator.showModal();
}

async function saveCosts(event) {
  event.preventDefault();
  if (!state.dirty || state.loading || state.saving) return;
  const { date, outletId, items } = state.report;
  const costs = [];
  for (const item of items) {
    const input = state.inputs.get(item.itemKey);
    const costPaise = readCost(input);
    if (Number.isNaN(costPaise)) {
      elements.search.value = "";
      filterRows();
      input.reportValidity();
      return;
    }
    if (costPaise !== item.unitCost) costs.push({ itemKey: item.itemKey, costPaise });
  }
  state.saving = true;
  updateControls();
  try {
    await requestCosts(endpoint, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, outletId, costs }),
    });
    state.dirty = false;
    await loadCosts(outletId, "Costs saved.");
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    state.saving = false;
    updateControls();
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
