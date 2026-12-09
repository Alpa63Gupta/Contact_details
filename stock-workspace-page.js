const outletId = window.PosDb.getActiveOutletId();
const endpoint = "/api/stock-workspace";
const $ = (id) => document.querySelector(`#workspace${id}`);
const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const timestamp = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
$("HistoryFilters").addEventListener("submit", (event) => { event.preventDefault(); load(); });
$("HistoryFilters").addEventListener("reset", (event) => {
  event.preventDefault();
  $("HistoryItem").value = $("HistoryDate").value = "";
  load();
});
load();

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function status(message, error = false) {
  $("Status").textContent = message;
  $("Status").classList.toggle("text-danger", error);
}

function qty(value, unit) { return value == null ? "-" : `${number.format(value)} ${escapeHtml(unit)}`; }
function options(rows, placeholder) {
  return `<option value="">${placeholder}</option>` + rows.map(([value, label]) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join("");
}
function table(headers, rows, empty) {
  if (!rows.length) return `<p class="empty-state">${empty}</p>`;
  return `<table class="report-table"><thead><tr>${headers.map((label) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

async function request(url) {
  const response = await fetch(url, { cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load this workspace.");
  return result;
}

async function load() {
  const query = new URLSearchParams({ outletId, view: "history" });
  if ($("HistoryDate").value) query.set("date", $("HistoryDate").value);
  if ($("HistoryItem").value) query.set("item", $("HistoryItem").value);
  status("Loading...");
  try {
    const data = await request(`${endpoint}?${query}`);
    $("Outlet").textContent = data.outlet;
    $("History").hidden = false;
    renderHistory(data);
    status("");
  } catch (error) {
    status(error.message, true);
  }
}

function renderHistory(data) {
  const selected = $("HistoryItem").value;
  $("HistoryDate").max = data.today;
  $("HistoryItem").innerHTML = options(data.items, "All items");
  $("HistoryItem").value = selected;
  $("HistoryList").innerHTML = table(["Date", "Item", "Movement", "Quantity", "Reference", "By"], data.movements.map((row) => [
    timestamp.format(new Date(row.date)), escapeHtml(row.name), escapeHtml(row.action),
    `<strong class="${row.amount > 0 ? "text-success" : "text-danger"}">${row.amount > 0 ? "+" : ""}${qty(row.amount, row.unit)}</strong>`,
    escapeHtml(row.reference || "-"),
    escapeHtml(row.createdBy || "Not recorded"),
  ]), "No stock movements match this filter.");
}

