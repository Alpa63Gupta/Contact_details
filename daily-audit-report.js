const { filterProfitLossDay, toPaise } = require("./profit-loss");

const methods = new Set(["cash", "upi", "card", "credit"]);
const emptySales = () => ({ bills: 0, cash: 0, upi: 0, card: 0, credit: 0, other: 0, subtotal: 0, discount: 0, tax: 0, net: 0 });
const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;

function filterDay(date, rows) {
  return filterProfitLossDay(date, (Array.isArray(rows) ? rows : []).map((row) => {
    // Older ledger entries store the chosen date and time without a time zone.
    const local = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?$/.test(row.createdAt);
    return local ? { ...row, createdAt: `${row.createdAt}+05:30` } : row;
  })).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

function paymentsFor(order, total) {
  const payment = { cash: 0, upi: 0, card: 0, credit: 0, other: 0 };
  const method = (label) => {
    const key = String(label).trim().toLowerCase();
    return methods.has(key) ? key : "other";
  };
  if (String(order.paymentMethod).toLowerCase() === "split bill" && order.paymentBreakdown) {
    let allocated = 0;
    for (const [label, value] of Object.entries(order.paymentBreakdown)) {
      const amount = toPaise(value);
      payment[method(label)] += amount;
      allocated += amount;
    }
    payment.other += total - allocated;
  } else payment[method(order.paymentMethod)] = total;
  return payment;
}

async function buildDailyAuditReport(date, outlets, read, { orders, expenses, transfers, ledger, warehouse }) {
  const [shops, ledgerEntries, warehouseEntries] = await Promise.all([
    Promise.all(outlets.map(async (outlet) => {
      const [ordersForDay, expensesForDay, transferHistory] = await Promise.all([
        read(orders, outlet.id), read(expenses, outlet.id), read(transfers, outlet.id),
      ]).then((lists) => lists.map((rows) => filterDay(date, rows)));
      if (outlet.archivedAt && !ordersForDay.length && !expensesForDay.length && !transferHistory.length) return null;
      const name = outlet.name || outlet.id;
      const sales = emptySales();
      const itemTotals = new Map();
      for (const order of ordersForDay) {
        const total = toPaise(order.total);
        const discount = toPaise(order.discount);
        const payment = paymentsFor(order, total);
        sales.bills += 1;
        sales.subtotal += order.subtotal == null ? total + discount : toPaise(order.subtotal);
        sales.discount += discount;
        sales.tax += toPaise(order.tax ?? (number(order.cgst) + number(order.sgst)));
        sales.net += total;
        for (const [key, amount] of Object.entries(payment)) sales[key] += amount;
        for (const item of (order.items || [])) {
          const key = JSON.stringify([item.id || item.name, item.unit]);
          const current = itemTotals.get(key) || { outlet: name, name: item.name, unit: item.unit, quantity: 0, value: 0 };
          current.quantity += number(item.quantity);
          current.value += toPaise(item.amount ?? number(item.price) * number(item.quantity));
          itemTotals.set(key, current);
        }
      }
      return {
        name, sales,
        items: [...itemTotals.values()].sort((a, b) => String(a.name).localeCompare(String(b.name))),
        expenses: expensesForDay.map(({ createdAt, title, notes, createdBy, paymentMode, amount }) => (
          { outlet: name, createdAt, title, notes, by: createdBy, paymentMode, amount: toPaise(amount) }
        )),
        transfers: transferHistory.map(({ createdAt, productName, transferType, quantity, unit, status,
          requestedBy, acceptedBy, destinationOutletName }) => (
          { outlet: name, createdAt, productName, transferType, quantity, unit, status, requestedBy, acceptedBy, destinationOutletName }
        )),
      };
    })),
    read(ledger).then((rows) => filterDay(date, rows)),
    read(warehouse).then((rows) => filterDay(date, rows)),
  ]);
  const active = shops.filter(Boolean);
  const total = emptySales();
  for (const shop of active) {
    for (const key of Object.keys(total)) total[key] += shop.sales[key];
  }
  const expenseRows = active.flatMap((shop) => shop.expenses);
  return {
    date, shops: active.map(({ name, sales }) => ({ name, sales })), total,
    totalExpense: expenseRows.reduce((sum, row) => sum + row.amount, 0),
    expenses: expenseRows,
    ledger: ledgerEntries.map(({ createdAt, partyType, partyName, entryType, notes, amount, createdBy }) => (
      { createdAt, partyType, partyName, entryType, notes, amount: toPaise(amount), by: createdBy }
    )),
    warehouse: warehouseEntries.map(({ createdAt, name, category, direction, milli, remainingMilli, unit, note, createdBy }) => (
      { createdAt, name, category: category ?? "raw", direction, quantity: milli / 1000, balance: remainingMilli / 1000, unit, note, by: createdBy }
    )),
    items: active.flatMap((shop) => shop.items),
    transfers: active.flatMap((shop) => shop.transfers),
  };
}

module.exports = { buildDailyAuditReport };
