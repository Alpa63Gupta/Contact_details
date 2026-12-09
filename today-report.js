const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const status = $("todayReportStatus");
const pageHost = $("todayReportPages");
const downloadButton = $("downloadTodayReportPdf");
const printButton = $("printTodayReport");
const zone = "Asia/Kolkata";
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const quantity = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 });
const time = new Intl.DateTimeFormat("en-IN", { timeZone: zone, hour12: false, hour: "2-digit", minute: "2-digit" });
const dateText = new Intl.DateTimeFormat("en-IN", { timeZone: zone, year: "numeric", month: "short", day: "2-digit" });
const categoryLabels = { raw: "Raw Materials", finished: "Finished Items", disposable: "Disposables" };
let pdf;
let reportDate;

downloadButton.addEventListener("click", downloadPdf);
printButton.addEventListener("click", () => window.print());
$("backToOwner").addEventListener("click", (event) => {
  if (document.referrer !== new URL("/", location.href).href || history.length < 2) return;
  event.preventDefault();
  history.back();
});
initialize();

async function initialize() {
  try {
    const date = params.get("date");
    const response = await fetch(date ? `/api/owner/daily-audit-report?date=${encodeURIComponent(date)}` : "/api/owner/daily-audit-report",
      { cache: "no-store" });
    const report = await response.json();
    if (!response.ok) throw new Error(report.error || "Could not load report.");
    reportDate = report.date;
    const displayDate = dateText.format(new Date(`${reportDate}T00:00:00+05:30`));
    $("todayReportDate").textContent = `${displayDate} | All shops and warehouse | A4 portrait`;
    status.textContent = "Preparing A4 pages...";
    await document.fonts.ready;
    const generated = await window.buildA4TableReport({
      title: "Daily Business Report", subtitle: `Owner report | ${report.shops.length} shops + warehouse`,
      date: displayDate, dateCaption: "India Standard Time",
      stats: [["TOTAL NET SALES", money(report.total.net)], ["BILLS", report.total.bills],
        ["TOTAL DISCOUNT", money(report.total.discount)], ["SHOP EXPENSES", money(report.totalExpense)]],
      sections: reportSections(report), footer: "*Other includes unallocated or other payment methods.",
    });
    const { images } = generated;
    pdf = generated.pdf;
    const preview = document.createDocumentFragment();
    const loaded = images.map((data, index) => {
      const img = document.createElement("img");
      img.className = "audit-page";
      img.alt = `Daily business report, page ${index + 1} of ${images.length}`;
      const url = URL.createObjectURL(new Blob([data], { type: "image/jpeg" }));
      img.src = url;
      preview.append(img);
      return img.decode().finally(() => URL.revokeObjectURL(url));
    });
    pageHost.append(preview);
    await Promise.all(loaded);
    printButton.disabled = false;
    downloadButton.disabled = false;
    status.textContent = "";
    if (params.get("pdf") === "1") downloadPdf();
  } catch (error) {
    status.textContent = error.message || "Could not prepare the report.";
    status.classList.add("text-danger");
  }
}

function downloadPdf() {
  if (!pdf) return;
  const url = URL.createObjectURL(pdf);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Ramesh-Sweets-Daily-Audit-${reportDate}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function money(paise) { return currency.format((paise || 0) / 100); }
function textOrDash(value) { return String(value ?? "").trim() || "-"; }
function who(value) { return value || "Not recorded"; }
function qty(value, unit) { return `${quantity.format(value)} ${unit || ""}`.trim(); }
function stamp(row) { return time.format(new Date(row.createdAt)); }
function withNote(main, note) { return note ? `${textOrDash(main)} | ${note}` : textOrDash(main); }

function reportSections(report) {
  const salesRow = (name, sales) => [name, sales.bills, money(sales.cash), money(sales.upi), money(sales.card),
    money(sales.credit), money(sales.other), money(sales.discount), money(sales.net)];
  return [
    {
      title: "Shop-wise Sales", note: "Payment breakdown | Net after discount, GST included",
      columns: [["Outlet", 116], ["Bills", 36, true], ["Cash", 68, true], ["UPI", 74, true], ["Card", 68, true],
        ["Credit", 66, true], ["Other*", 69, true], ["Discount", 78, true], ["Net Sale", 87, true]],
      rows: report.shops.map(({ name, sales }) => salesRow(name, sales)),
      total: salesRow("All shops", report.total),
    },
    {
      title: "Shop Expenses", note: `${report.expenses.length} entries | ${money(report.totalExpense)}`,
      columns: [["Time", 42], ["Outlet", 100], ["Expense / Notes", 253], ["Mode", 80], ["Added By", 101], ["Amount", 86, true]],
      rows: report.expenses.map((row) => [stamp(row), row.outlet, withNote(row.title, row.notes),
        textOrDash(row.paymentMode), who(row.by), money(row.amount)]),
      total: ["", "", "Total expenses", "", "", money(report.totalExpense)],
    },
    {
      title: "Ledger Entries", note: "Company-wide",
      columns: [["Time", 42], ["Account", 68], ["Name", 114], ["Entry / Notes", 259], ["Added By", 97], ["Amount", 82, true]],
      rows: report.ledger.map((row) => [stamp(row), row.partyType, row.partyName, withNote(row.entryType, row.notes), who(row.by), money(row.amount)]),
    },
    {
      title: "Warehouse Stock Entries", note: "Company-wide | IN / OUT",
      columns: [["Time", 42], ["Item / Notes", 212], ["Category", 92], ["Move", 40], ["Qty", 88, true], ["Balance", 91, true], ["Added By", 97]],
      rows: report.warehouse.map((row) => [stamp(row), withNote(row.name, row.note), categoryLabels[row.category] || row.category, row.direction,
        qty(row.quantity, row.unit), qty(row.balance, row.unit), who(row.by)]),
    },
    {
      title: "Item Quantities Sold", note: "By outlet | Item value before bill discount",
      columns: [["Outlet", 133], ["Item", 285], ["Quantity Sold", 114, true], ["Item Value", 130, true]],
      rows: report.items.map((row) => [row.outlet, row.name, qty(row.quantity, row.unit), money(row.value)]),
    },
    {
      title: "Shop Stock Transfers", note: "Requests logged on selected date",
      columns: [["Time", 42], ["Outlet", 97], ["Item / Destination", 154], ["Move", 41], ["Qty", 74, true],
        ["Status", 71], ["Requested By", 91], ["Accepted By", 92]],
      rows: report.transfers.map((row) => [stamp(row), row.outlet, withNote(row.productName, row.destinationOutletName),
        String(row.transferType || "-").toUpperCase(), qty(row.quantity, row.unit), textOrDash(row.status), who(row.requestedBy), textOrDash(row.acceptedBy)]),
    },
  ];
}

