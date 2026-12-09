const { getProfitLossDate, isProfitLossDate, filterProfitLossDay } = require("./profit-loss");
const { quantity, isQuantity, normalizeInventory, batchesAtStock, restoreBatches,
  setStock, editedBill } = require("./inventory-ops");

const ordersKey = "sweet-shop-pos:orders";

module.exports = function registerStockWorkspace(app, tools) {
  const { pool, requireAuth, requireOwner, serializeLocalCatalogWrite, getActiveOutlets,
    getStateValue, getOutletStateKey: scoped, normalizeOutletId, readInventoryLocked, saveInventoryValues,
    PRODUCTS_KEY, INVENTORY_KEY, BOX_PACKINGS_KEY, TRANSFER_HISTORY_KEY } = tools;
  const key = (base, id) => scoped(base, id);
  const read = (base, id) => getStateValue(key(base, id));
  const elevated = (request) => ["Admin", "Owner"].includes(request.sessionUser.role);
  const bad = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

  function handle(work) {
    return async (request, response, next) => {
      try {
        response.setHeader("Cache-Control", "no-store");
        response.json(await work(request));
      } catch (error) {
        if (error.status) response.status(error.status).json({ error: error.message });
        else next(error);
      }
    };
  }

  function write(work) {
    return serializeLocalCatalogWrite(handle(async (request) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const load = (base, id, fallback = []) => readInventoryLocked(client, key(base, id), fallback);
        const commit = (entries) => saveInventoryValues(client, entries.map(([base, id, value]) => [key(base, id), value]));
        const data = await work(request, load, commit);
        await client.query("COMMIT");
        return data;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }));
  }

  async function findOutlet(id) {
    const outlet = (await getActiveOutlets()).find((entry) => entry.id === id);
    if (!outlet) bad("This outlet is no longer active.", 404);
    return outlet;
  }

  function legacyMovements(orders, packs, transfers) {
    return [
      ...orders.flatMap((order) => (order.stockDeductions || (order.items || []).map((item) =>
        ({ productId: item.id, name: item.name, unit: item.unit, amount: Number(item.quantity) }))
      ).map((item) => ({ ...item, amount: -item.amount, action: "Sale", reference: order.invoiceId,
        date: order.createdAt, createdBy: order.createdBy }))),
      ...packs.flatMap((pack) => [
        { productId: pack.box.productId, name: pack.box.name, unit: "box", amount: pack.box.count, action: "Boxes packed", date: pack.createdAt },
        ...pack.trays.flatMap((tray) => [
          { ...tray, amount: -tray.used, action: "Box packing", date: pack.createdAt },
          ...(tray.waste ? [{ ...tray, amount: -tray.waste, action: "Wastage", date: pack.createdAt }] : []),
        ]),
      ]),
      ...transfers.filter((entry) => entry.status === "Accepted").map((entry) => ({
        productId: entry.productId, name: entry.productName, unit: entry.unit,
        amount: entry.transferType === "out" ? -entry.quantity : entry.quantity,
        action: entry.transferType === "out" ? "Stock out" : "Stock in", date: entry.acceptedAt || entry.createdAt,
        createdBy: entry.acceptedBy,
      })),
    ];
  }

  app.get("/api/stock-workspace", requireAuth, handle(async (request) => {
    const id = normalizeOutletId(request.query.outletId);
    const outlet = await findOutlet(id);
    const today = getProfitLossDate();
    const date = request.query.date || today;
    if (!isProfitLossDate(date) || date > today) bad("Choose today or a past date.");
    if (request.query.view === "closing") bad("This feature is no longer available.", 410);
    if (request.query.view !== "history") bad("Choose Item Stock History.");
    if (!elevated(request)) bad("Admin or Owner access required.", 403);
    const productList = (await read(PRODUCTS_KEY, id)) || [];
    const products = productList.map(({ id, name, unit, stock }) => ({ id, name, unit, stock }));
    const inventory = normalizeInventory(await read(INVENTORY_KEY, id));
    const [orders, packs, transfers] = await Promise.all([
      read(ordersKey, id), read(BOX_PACKINGS_KEY, id), read(TRANSFER_HISTORY_KEY, id),
    ]);
    const rows = [...inventory.movements, ...legacyMovements(orders || [], packs || [], transfers || [])]
      .filter((row) => row.amount && typeof row.date === "string" && Number.isFinite(Date.parse(row.date)) &&
        (!request.query.item || row.productId === request.query.item));
    const items = new Map(products.map((item) => [item.id, item.name]));
    for (const row of rows) if (row.productId && !items.has(row.productId)) items.set(row.productId, row.name);
    const movements = (request.query.date ? filterProfitLossDay(date, rows.map((row) => ({ ...row, createdAt: row.date }))) : rows)
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 150);
    return { outlet: outlet.name, today, date, products, items: [...items], movements };
  }));

  app.all("/api/owner/bills/:invoiceId", requireOwner, write(async (request, load, commit) => {
    if (!["PATCH", "DELETE"].includes(request.method)) bad("Use Edit Bill or Delete Bill.", 405);
    const outletId = normalizeOutletId(request.body?.outletId);
    await findOutlet(outletId);
    const products = await load(PRODUCTS_KEY, outletId);
    const orders = await load(ordersKey, outletId);
    const order = orders.find((entry) => entry.invoiceId === request.params.invoiceId);
    if (!order) bad("This bill is no longer available.", 404);
    if (request.body.updatedAt !== (order.updatedAt || null)) bad("This bill changed. Reopen it before making changes.", 409);
    if (request.method === "PATCH") {
      let replacement;
      try { replacement = editedBill(order, request.body.values || {}); }
      catch (error) { bad(error.message); }
      replacement.updatedAt = new Date().toISOString();
      const next = orders.map((entry) => entry.invoiceId === order.invoiceId ? replacement : entry);
      await commit([[ordersKey, outletId, next]]);
      return { orders: next, products };
    }
    const deductions = order.stockDeductions || (order.items || []).map((item) => ({ productId: item.id, amount: quantity(item.quantity) }));
    let nextProducts = products;
    for (const { productId, amount } of deductions) {
      const item = nextProducts.find((entry) => entry.id === productId);
      if (!item || !isQuantity(amount) || !Number.isFinite(Number(item.stock))) {
        bad("Cannot restore stock for a missing or invalid bill item. Check the catalog first.", 409);
      }
      nextProducts = setStock(nextProducts, productId, amount);
    }
    const inventory = normalizeInventory(await load(INVENTORY_KEY, outletId, {}));
    inventory.batches = restoreBatches(batchesAtStock(inventory.batches, products), order.batchAllocations || []);
    const next = orders.filter((entry) => entry.invoiceId !== order.invoiceId);
    await commit([[PRODUCTS_KEY, outletId, nextProducts], [ordersKey, outletId, next], [INVENTORY_KEY, outletId, inventory]]);
    return { orders: next, products: nextProducts };
  }));
};
