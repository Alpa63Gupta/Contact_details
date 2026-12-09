(function () {
  const costFields = ["purchases", "factoryCosts", "operatingExpenses"];
  const fields = ["openingStock", ...costFields, "closingStock"];
  const maxAmount = 10000000000000;

  function isAmount(value) {
    return Number.isSafeInteger(value) && value >= 0 && value <= maxAmount;
  }

  function getAutomaticCosts(sources, excludedExpenseKeys) {
    const excluded = new Set(excludedExpenseKeys);
    return {
      purchases: sources.vendorPurchases,
      labour: sources.attendanceLabour,
      inventoryPurchases: sources.expenses.reduce((sum, expense) =>
        sum + (expense.inventory && !excluded.has(expense.key) ? expense.amount : 0), 0),
      operatingExpenses: sources.expenses.reduce((sum, expense) =>
        sum + (expense.inventory || excluded.has(expense.key) ? 0 : expense.amount), 0),
    };
  }

  function calculate(values, netSales, automatic = null, method = "stock") {
    const effective = { ...values };
    if (automatic) {
      effective.purchases = (values.purchases ?? 0) + automatic.purchases;
      effective.operatingExpenses = (values.operatingExpenses ?? 0) + automatic.operatingExpenses;
    }
    if (method === "recorded") {
      for (const field of costFields) effective[field] ??= 0;
      const complete = costFields.every((field) => isAmount(effective[field]));
      const recordedCosts = complete ? effective.purchases + effective.factoryCosts + effective.operatingExpenses +
        (automatic?.labour ?? 0) + (automatic?.inventoryPurchases ?? 0) : null;
      const valid = isAmount(recordedCosts);
      return { complete, valid, recordedCosts, recordedResult: valid ? netSales - recordedCosts : null,
        stockCost: null, netProfit: null };
    }
    if (method === "selling") {
      const opening = values.openingStock;
      const closing = values.closingStock;
      const purchases = (effective.purchases ?? 0) + (automatic?.inventoryPurchases ?? 0);
      const operating = (effective.operatingExpenses ?? 0) + (values.factoryCosts ?? 0) + (automatic?.labour ?? 0);
      const complete = [opening, closing, purchases, effective.operatingExpenses ?? 0, values.factoryCosts ?? 0,
        automatic?.labour ?? 0].every(isAmount);
      const stockCost = [opening, closing, purchases].every(isAmount) ? opening + purchases - closing : null;
      const grossProfit = stockCost === null ? null : netSales - stockCost;
      return { complete, valid: complete, purchases, operating, stockCost, grossProfit,
        netProfit: complete ? grossProfit - operating : null };
    }
    const complete = fields.every((field) => isAmount(effective[field]));
    const { openingStock, purchases, factoryCosts, closingStock, operatingExpenses } = effective;
    const stockFilled = [openingStock, purchases, factoryCosts, closingStock].every(isAmount);
    const stockCost = stockFilled
      ? openingStock + purchases + factoryCosts + (automatic?.labour ?? 0) - closingStock : null;
    const valid = complete && stockCost >= 0;
    return { complete, valid, stockCost, netProfit: valid ? netSales - stockCost - operatingExpenses : null };
  }

  function calculateOutletResults(outlets, expenses, excludedExpenseKeys, recordedCosts) {
    if (!Number.isSafeInteger(recordedCosts)) return null;
    const directCosts = new Map(outlets.map(({ id }) => [id, 0]));
    const excluded = new Set(excludedExpenseKeys);
    for (const { outletId, key, amount } of expenses) {
      if (directCosts.has(outletId) && !excluded.has(key)) {
        directCosts.set(outletId, directCosts.get(outletId) + amount);
      }
    }
    const sharedCosts = recordedCosts - [...directCosts.values()].reduce((sum, amount) => sum + amount, 0);
    if (!Number.isSafeInteger(sharedCosts)) return null;
    const shares = outlets.map(({ netSales }, index) => ({
      index, weight: BigInt(Math.max(0, netSales)), amount: 0, remainder: 0n,
    }));
    const totalWeight = shares.reduce((sum, share) => sum + share.weight, 0n);
    if (totalWeight > 0n) {
      const magnitude = Math.abs(sharedCosts);
      let remaining = magnitude;
      for (const share of shares) {
        const weightedCost = BigInt(magnitude) * share.weight;
        share.amount = Number(weightedCost / totalWeight);
        share.remainder = weightedCost % totalWeight;
        remaining -= share.amount;
      }
      // Assign leftover paise to the largest fractional shares.
      const ranked = [...shares].sort((left, right) => left.remainder === right.remainder
        ? left.index - right.index : left.remainder > right.remainder ? -1 : 1);
      for (let index = 0; index < remaining; index++) ranked[index].amount++;
      if (sharedCosts < 0) for (const share of shares) if (share.amount) share.amount *= -1;
    }
    return {
      rows: outlets.map((outlet, index) => {
        const direct = directCosts.get(outlet.id);
        const shared = shares[index].amount;
        return { ...outlet, directCosts: direct, sharedCosts: shared, result: outlet.netSales - direct - shared };
      }),
      unallocated: totalWeight === 0n ? sharedCosts : 0,
    };
  }

  const api = { fields, costFields, maxAmount, isAmount, getAutomaticCosts, calculate, calculateOutletResults };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.CombinedProfitLoss = api;
})();
