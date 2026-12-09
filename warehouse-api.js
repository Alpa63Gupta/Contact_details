const units = new Set(["kg", "g", "litre", "ml", "bag", "piece", "box"]);
const categories = new Set(["finished", "raw", "disposable"]);
const categoryOf = (entry) => entry.category ?? "raw";
const stockKey = (category, materialKey) => JSON.stringify([category, materialKey]);
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const pageSize = 50;

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function balances(entries) {
  const materials = new Map();
  for (const entry of entries) {
    const category = categoryOf(entry);
    const key = stockKey(category, entry.materialKey);
    const current = materials.get(key) || { key: entry.materialKey, category, name: entry.name, unit: entry.unit, milli: 0,
      inMilli: 0, outMilli: 0 };
    if (entry.direction === "IN") current.inMilli += entry.milli;
    else current.outMilli += entry.milli;
    current.milli = current.inMilli - current.outMilli;
    materials.set(key, current);
  }
  return materials;
}

function warehouseView(entries) {
  return {
    materials: [...balances(entries).values()].map(({ milli, inMilli, outMilli, ...item }) => ({
      ...item, quantity: milli / 1000, totalIn: inMilli / 1000, totalOut: outMilli / 1000,
    }))
      .sort((left, right) => left.name.localeCompare(right.name)),
  };
}

function entryView(entry) {
  const { id, name, unit, direction, milli, remainingMilli, note, createdAt, createdBy } = entry;
  return { id, category: categoryOf(entry), name, unit, direction, quantity: milli / 1000,
    balance: remainingMilli / 1000, note, createdAt, createdBy, revision: entry.revision ?? 0 };
}

function movementInput(body) {
  const { direction, name, unit, quantity, category = "raw", note = "" } = body || {};
  const text = typeof name === "string" ? name.trim().replace(/\s+/g, " ").normalize() : "";
  const noteText = typeof note === "string" ? note.trim() : "";
  const milli = typeof quantity === "number" ? Math.round(quantity * 1000) : 0;
  if (!["IN", "OUT"].includes(direction) || !text || text.length > 120 ||
      !units.has(unit) || !categories.has(category) || !Number.isFinite(quantity) ||
      milli <= 0 || milli > 1000000000 || Math.abs(quantity * 1000 - milli) > 0.000001 ||
      typeof note !== "string" || noteText.length > 300) return null;
  return { direction, category, materialKey: text.toLowerCase(), name: text, unit, milli, note: noteText };
}

function recalculateBalances(entries, affected) {
  const running = new Map();
  // Entries are stored newest first. Replay from the oldest to update each recorded balance.
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    const key = stockKey(categoryOf(entry), entry.materialKey);
    if (!affected.has(key)) continue;
    const milli = (running.get(key) ?? 0) + (entry.direction === "IN" ? entry.milli : -entry.milli);
    if (milli < 0) return `This edit would make ${entry.name} stock negative in its movement history.`;
    if (!Number.isSafeInteger(milli)) return `${entry.name} stock is too large.`;
    entries[index] = { ...entry, remainingMilli: milli };
    running.set(key, milli);
  }
}

module.exports = function registerWarehouse(app, tools) {
  const { pool, requireWarehouse, serializeLocalCatalogWrite, getStateValue, readInventoryLocked, saveInventoryValues, key } = tools;

  app.get("/api/warehouse/materials", requireWarehouse, async (_request, response, next) => {
    try {
      response.setHeader("Cache-Control", "no-store");
      response.json(warehouseView((await getStateValue(key)) || []));
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/warehouse/entries", requireWarehouse, async (request, response, next) => {
    const { from, to, category, item, page = "1" } = request.query;
    if ((from !== undefined && !isDate(from)) || (to !== undefined && !isDate(to)) ||
        (from && to && from > to) || (category !== undefined && !categories.has(category)) ||
        (item !== undefined && (!category || typeof item !== "string" || !item || item.length > 240)) ||
        typeof page !== "string" || !/^\d+$/.test(page) || !Number.isSafeInteger(Number(page)) || Number(page) < 1) {
      return response.status(400).json({ error: "Check the warehouse filters." });
    }
    try {
      const entries = ((await getStateValue(key)) || []).filter((entry) => {
        if ((category && categoryOf(entry) !== category) || (item && entry.materialKey !== item)) return false;
        if (!from && !to) return true;
        const day = dayFormat.format(new Date(entry.createdAt));
        return (!from || day >= from) && (!to || day <= to);
      });
      const pages = Math.max(1, Math.ceil(entries.length / pageSize));
      const current = Math.min(Number(page), pages);
      const start = (current - 1) * pageSize;
      response.setHeader("Cache-Control", "no-store");
      return response.json({ entries: entries.slice(start, start + pageSize).map(entryView), page: current, pages });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/warehouse/materials", requireWarehouse, serializeLocalCatalogWrite(async (request, response, next) => {
    const { id } = request.body || {};
    const movement = movementInput(request.body);
    if (typeof id !== "string" || !/^[0-9a-f]{32}$/.test(id) || !movement) {
      return response.status(400).json({ error: "Check the category, item, unit, and quantity. Use up to 3 decimal places." });
    }
    const { category, materialKey, direction, unit, milli, name, note } = movement;
    const client = await pool.connect().catch(next);
    if (!client) return;
    try {
      await client.query("BEGIN");
      const entries = await readInventoryLocked(client, key, []);
      const existing = entries.find((entry) => entry.id === id);
      if (existing) {
        await client.query("ROLLBACK");
        if (categoryOf(existing) !== category || existing.materialKey !== materialKey || existing.direction !== direction ||
            existing.unit !== unit || existing.milli !== milli || existing.note !== note) {
          return response.status(409).json({ error: "This entry ID was already saved with different details." });
        }
        return response.json(warehouseView(entries));
      }

      const current = balances(entries).get(stockKey(category, materialKey));
      if (current && current.unit !== unit) {
        await client.query("ROLLBACK");
        return response.status(409).json({ error: `Use ${current.unit} for ${current.name}.` });
      }
      const remainingMilli = (current?.milli ?? 0) + (direction === "IN" ? milli : -milli);
      if (remainingMilli < 0 || !Number.isSafeInteger(remainingMilli)) {
        await client.query("ROLLBACK");
        return response.status(409).json({ error: `Only ${(current?.milli ?? 0) / 1000} ${unit} available for ${current?.name || name}.` });
      }
      const updated = [{
        ...movement, id, name: current?.name || name, remainingMilli,
        createdAt: new Date().toISOString(), createdBy: request.sessionUser.display_name || request.sessionUser.username,
        createdByUsername: request.sessionUser.username,
      }, ...entries];
      await saveInventoryValues(client, [[key, updated]]);
      await client.query("COMMIT");
      return response.status(201).json(warehouseView(updated));
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  }, () => key));

  app.patch("/api/warehouse/entries/:id", requireWarehouse, serializeLocalCatalogWrite(async (request, response, next) => {
    const movement = movementInput(request.body);
    const { revision } = request.body || {};
    if (!movement || !Number.isSafeInteger(revision) || revision < 0) {
      return response.status(400).json({ error: "Check the category, item, unit, and quantity. Use up to 3 decimal places." });
    }

    const client = await pool.connect().catch(next);
    if (!client) return;
    try {
      await client.query("BEGIN");
      const entries = await readInventoryLocked(client, key, []);
      const index = entries.findIndex((entry) => entry.id === request.params.id);
      const current = entries[index];
      const toKey = stockKey(movement.category, movement.materialKey);
      const matching = entries.find((entry, position) =>
        position !== index && stockKey(categoryOf(entry), entry.materialKey) === toKey);
      let conflict;
      if (!current) {
        await client.query("ROLLBACK");
        return response.status(404).json({ error: "Warehouse entry not found." });
      }
      if ((current.revision ?? 0) !== revision) conflict = "This entry was already edited. Refresh the page before trying again.";
      else if (matching && matching.unit !== movement.unit) conflict = `Use ${matching.unit} for ${matching.name}.`;
      else {
        const updated = entries.slice();
        updated[index] = { ...current, ...movement, name: matching?.name ?? movement.name, revision: revision + 1,
          editedAt: new Date().toISOString(), editedBy: request.sessionUser.display_name || request.sessionUser.username,
          editedByUsername: request.sessionUser.username };
        conflict = recalculateBalances(updated, new Set([stockKey(categoryOf(current), current.materialKey), toKey]));
        if (!conflict) {
          await saveInventoryValues(client, [[key, updated]]);
          await client.query("COMMIT");
          return response.json(warehouseView(updated));
        }
      }
      await client.query("ROLLBACK");
      return response.status(409).json({ error: conflict });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  }, () => key));
};
