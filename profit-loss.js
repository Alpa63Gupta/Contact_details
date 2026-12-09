const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

function getProfitLossDate(now = new Date()) {
  const parts = Object.fromEntries(dateFormat.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function isProfitLossDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function toPaise(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

function filterProfitLossDay(date, records) {
  const from = Date.parse(`${date}T00:00:00+05:30`);
  const until = from + 86400000;
  return records.filter(({ createdAt }) => {
    const time = Date.parse(createdAt);
    return time >= from && time < until;
  });
}

function summarizeProfitLossSales(orders) {
  let billed = 0;
  let discounts = 0;
  let gst = 0;
  for (const order of orders) {
    billed += toPaise(order.total);
    discounts += toPaise(order.discount);
    gst += toPaise(order.tax ?? (Number(order.cgst || 0) + Number(order.sgst || 0)));
  }
  return { billCount: orders.length, billed, discounts, gst, netSales: billed - gst };
}

function summarizeLedgerCosts(date, ledger, attendance) {
  // Ledger timestamps preserve the date selected by the person entering the record.
  const onDate = (entry) => String(entry.createdAt || "").slice(0, 10) === date;
  const vendorEntries = ledger.filter((entry) =>
    onDate(entry) && entry.partyType === "Vendor" && entry.entryType === "Credit"
  ).map((entry) => ({
    vendor: entry.partyName || "Vendor",
    notes: entry.notes || "",
    amount: toPaise(entry.amount),
  }));
  const attendanceEntries = attendance.filter(onDate).map((entry) => ({
    employee: entry.employeeName || "Employee",
    status: entry.status || "",
    amount: toPaise(entry.salaryAmount),
  }));
  return {
    vendorPurchases: vendorEntries.reduce((sum, entry) => sum + entry.amount, 0),
    attendanceLabour: attendanceEntries.reduce((sum, entry) => sum + entry.amount, 0),
    vendorEntries, attendanceEntries,
  };
}

function getDatedItemCosts(date, settings) {
  const costs = new Map();
  for (const cost of settings.costs || []) {
    if (cost.date <= date && (!costs.has(cost.itemKey) || costs.get(cost.itemKey).date <= cost.date)) {
      costs.set(cost.itemKey, cost);
    }
  }
  return costs;
}

function getProfitLossItemKey(item) {
  return JSON.stringify([String(item.id ?? item.name), String(item.unit || "").trim().toLowerCase()]);
}

function listCatalogItemCosts(date, products, settings) {
  const costs = getDatedItemCosts(date, settings);
  return products.map((product) => {
    const itemKey = getProfitLossItemKey(product);
    return {
      itemKey, name: product.name || "Unnamed Item", unit: String(product.unit || "").trim(),
      unitCost: costs.get(itemKey)?.costPaise ?? null,
    };
  }).sort((left, right) => left.name.localeCompare(right.name, "en-IN"));
}

function valueProfitLossStock(date, products, settings) {
  const costs = getDatedItemCosts(date, settings);
  const items = products.filter((product) => Number(product.stock) > 0).map((product) => {
    const itemKey = getProfitLossItemKey(product);
    const unitCost = costs.get(itemKey)?.costPaise ?? null;
    return {
      itemKey, name: product.name || "Unnamed Item", unit: String(product.unit || "").trim(),
      stock: Number(product.stock), unitCost,
    };
  });
  const missingItems = items.filter((item) => item.unitCost === null);
  return {
    items, missingItems,
    amount: missingItems.length ? null : items.reduce((sum, item) => sum + Math.round(item.stock * item.unitCost), 0),
  };
}

function buildProfitLoss(date, orders, expenses, settings) {
  const costs = getDatedItemCosts(date, settings);

  const dayOrders = filterProfitLossDay(date, orders);
  const sales = summarizeProfitLossSales(dayOrders);
  const items = new Map();
  for (const order of dayOrders) {
    for (const item of order.items || []) {
      const quantity = Number(item.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      const unit = String(item.unit || "").trim();
      const itemKey = getProfitLossItemKey(item);
      if (!items.has(itemKey)) {
        items.set(itemKey, { itemKey, name: item.name || "Unnamed Item", unit, quantity: 0 });
      }
      items.get(itemKey).quantity += quantity;
    }
  }

  let knownCost = 0;
  let missingCosts = 0;
  const soldItems = [...items.values()].sort((left, right) => left.name.localeCompare(right.name)).map((item) => {
    const unitCost = costs.get(item.itemKey)?.costPaise ?? null;
    if (unitCost === null) {
      missingCosts += 1;
      return { ...item, unitCost, totalCost: null };
    }
    const totalCost = Math.round(item.quantity * unitCost);
    knownCost += totalCost;
    return { ...item, unitCost, totalCost };
  });

  const inventoryIds = new Set(settings.inventoryExpenses || []);
  let operatingExpenses = 0;
  let inventoryPurchases = 0;
  const dayExpenses = filterProfitLossDay(date, expenses).map((expense) => {
    const amount = toPaise(expense.amount);
    const inventory = inventoryIds.has(expense.id);
    if (inventory) inventoryPurchases += amount;
    else operatingExpenses += amount;
    return { id: expense.id, title: expense.title, notes: expense.notes, amount, inventory };
  });

  const grossProfit = missingCosts ? null : sales.netSales - knownCost;
  return {
    date, ...sales, knownCost, missingCosts,
    operatingExpenses, inventoryPurchases, grossProfit,
    netProfit: grossProfit === null ? null : grossProfit - operatingExpenses,
    soldItems, expenses: dayExpenses,
  };
}

module.exports = {
  buildProfitLoss, filterProfitLossDay, getProfitLossDate, isProfitLossDate, summarizeLedgerCosts, summarizeProfitLossSales,
  toPaise, valueProfitLossStock, listCatalogItemCosts, getProfitLossItemKey,
};
