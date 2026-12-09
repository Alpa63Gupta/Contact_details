const { toPaise } = require("./profit-loss");

const quantity = (value) => Math.round(Number(value) * 100) / 100;
const isQuantity = (value) => typeof value === "number" && value >= 0 && value <= 1000000 && quantity(value) === value;
const methods = ["Cash", "Card", "UPI", "Credit"];

function normalizeInventory(value) {
  return { batches: value?.batches || [], movements: value?.movements || [] };
}

function batchesAtStock(batches, products) {
  const stock = new Map(products.map((item) => [item.id, Number(item.stock) || 0]));
  return [...batches].sort((a, b) => a.useByDate.localeCompare(b.useByDate)).flatMap((batch) => {
    const available = Math.min(Math.max(0, stock.get(batch.productId) || 0), batch.quantity);
    stock.set(batch.productId, quantity((stock.get(batch.productId) || 0) - available));
    return available > 0 ? [{ ...batch, quantity: available }] : [];
  });
}

function reduceBatches(batches, products, deductions) {
  const remaining = batchesAtStock(batches, products);
  const allocations = [];
  for (const { productId, amount } of deductions) {
    const matching = remaining.filter((batch) => batch.productId === productId);
    let needed = amount;
    for (const batch of matching) {
      if (!needed) break;
      const used = quantity(Math.min(needed, batch.quantity));
      if (!used) continue;
      allocations.push({ ...batch, quantity: used });
      batch.quantity = quantity(batch.quantity - used);
      needed = quantity(needed - used);
    }
  }
  return { batches: remaining.filter((batch) => batch.quantity > 0), allocations };
}

function restoreBatches(current, allocations) {
  const restored = new Map(current.map((batch) => [batch.id, { ...batch }]));
  for (const batch of allocations) {
    const saved = restored.get(batch.id);
    if (saved) saved.quantity = quantity(saved.quantity + batch.quantity);
    else restored.set(batch.id, { ...batch });
  }
  return [...restored.values()];
}

function setStock(products, productId, difference) {
  return products.map((item) => item.id === productId
    ? { ...item, stock: quantity(Number(item.stock) + difference) } : item);
}

function allocatePaise(total, weights) {
  const sum = weights.reduce((acc, part) => acc + part, 0);
  if (!sum) return weights.map(() => 0);
  const rows = weights.map((weight, index) => {
    const raw = BigInt(total) * BigInt(weight);
    return { index, amount: Number(raw / BigInt(sum)), remainder: raw % BigInt(sum) };
  });
  let missing = total - rows.reduce((acc, row) => acc + row.amount, 0);
  for (const row of [...rows].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1)) {
    if (!missing--) break;
    row.amount++;
  }
  return rows.map((row) => row.amount);
}

function editedBill(order, values) {
  const { customerName, paymentMethod, discount, taxRate } = values;
  if (typeof customerName !== "string" || customerName.length > 300 ||
      ![...methods, "Split Bill"].includes(paymentMethod) ||
      !isQuantity(discount) || typeof taxRate !== "number" || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
    throw new Error("Check the bill amounts and payment mode.");
  }
  const subtotal = Number(order.subtotal);
  if (!Number.isFinite(subtotal) || subtotal < 0) throw new Error("The original bill subtotal is invalid.");
  const taxable = quantity(Math.max(0, subtotal - discount));
  const included = order.gstIncluded === true;
  const rate = included ? 5 : taxRate;
  const half = quantity(included ? (taxable / 1.05) * .025 : taxable * rate / 200);
  const tax = included ? quantity(half * 2) : quantity(taxable * rate / 100);
  const total = included ? taxable : quantity(taxable + tax);
  let paymentBreakdown = null;
  if (paymentMethod === "Split Bill") {
    const weights = methods.map((method) => Math.max(0, toPaise(order.paymentBreakdown?.[method])));
    if (order.paymentMethod !== "Split Bill" || (!weights.some(Boolean) && total > 0)) {
      throw new Error("Choose a single payment mode. Only an existing split bill can keep split payment.");
    }
    const amounts = allocatePaise(toPaise(total), weights);
    paymentBreakdown = Object.fromEntries(methods.map((method, index) => [method, amounts[index] / 100]));
  }
  return { ...order, customerName: customerName.trim(), paymentMethod, paymentBreakdown, discount, taxRate: rate,
    cgst: included ? half : quantity(tax / 2), sgst: included ? half : quantity(tax - quantity(tax / 2)), tax, total };
}

module.exports = { quantity, isQuantity, normalizeInventory, batchesAtStock, reduceBatches, restoreBatches, setStock, editedBill };
