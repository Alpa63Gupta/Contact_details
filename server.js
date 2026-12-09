require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { isDeepStrictEqual, promisify } = require("util");
const { execFile } = require("child_process");
const bcrypt = require("bcryptjs");
const {
  buildProfitLoss, filterProfitLossDay, getProfitLossDate, isProfitLossDate, summarizeLedgerCosts, summarizeProfitLossSales, toPaise,
  valueProfitLossStock, listCatalogItemCosts, getProfitLossItemKey,
} = require("./profit-loss");
const combinedProfitLoss = require("./combined-profit-loss");
const inventoryOps = require("./inventory-ops");
const registerStockWorkspace = require("./stock-workspace-api");
const registerWarehouse = require("./warehouse-api");
const { buildDailyAuditReport } = require("./daily-audit-report");
const USE_LOCAL_DB = String(process.env.LOCAL_DB || "").toLowerCase() === "true";
const { Pool } = USE_LOCAL_DB ? require("./local-db") : require("pg");

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || "";
const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/sweet_shop_pos";
const SESSION_SECRET = process.env.SESSION_SECRET || "change-this-session-secret";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const CASHIER_PASSWORD = process.env.CASHIER_PASSWORD || "cashier123";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "800688";
const RESET_DEFAULT_USERS = String(process.env.RESET_DEFAULT_USERS || "").toLowerCase() === "true";
const PG_BIN_DIR = process.env.PG_BIN_DIR || (
  process.platform === "win32"
    ? "C:\\Program Files\\PostgreSQL\\16\\bin"
    : "/usr/bin"
);
const AUTO_DAILY_BACKUP_TIME = process.env.AUTO_DAILY_BACKUP_TIME || "23:00";
const COOKIE_SECURE = String(process.env.COOKIE_SECURE || "").toLowerCase() === "true";
const TRUST_PROXY = String(process.env.TRUST_PROXY || "").toLowerCase() === "true";
const SESSION_COOKIE = "pos_session";
const BACKUP_DIR = path.join(__dirname, "backups");
const pool = new Pool({
  connectionString: DATABASE_URL,
});

const app = express();
if (TRUST_PROXY) {
  app.set("trust proxy", 1);
}
app.use((_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "SAMEORIGIN");
  response.setHeader("Referrer-Policy", "same-origin");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.use(express.json({ limit: "20mb" }));
app.get("/admin-menu.html", attachSession, requireOwner, (_request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.sendFile(path.join(__dirname, "admin-menu.html"));
});
app.get("/box-packing.html", (_request, response) => response.redirect("/"));
app.get(["/warehouse.html", "/warehouse-stock-checking.html"], attachSession, (request, response) => {
  if (request.sessionUser?.role !== "Warehouse") return response.redirect("/");
  response.setHeader("Cache-Control", "no-store");
  const file = request.path.toLowerCase().startsWith("/warehouse-stock-checking") ? "stock-checking.html" : "warehouse.html";
  response.sendFile(path.join(__dirname, file));
});
app.get("/stock-workspace.html", (request, response, next) => {
  if (request.query.view === "closing") return response.redirect("/");
  next();
});
app.get("/owner-profit-loss.html", attachSession, requireOwner, (_request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.sendFile(path.join(__dirname, "owner-profit-loss.html"));
});
app.get("/today-report.html", attachSession, requireOwner, (_request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.sendFile(path.join(__dirname, "today-report.html"));
});
app.get("/owner-item-profit-loss.html", attachSession, requireOwner, (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  const outlet = typeof request.query.outlet === "string" ? `?outlet=${encodeURIComponent(request.query.outlet)}` : "";
  response.redirect(`/owner-profit-loss.html${outlet}`);
});
app.use((request, response, next) => {
  let pathname;
  try {
    pathname = decodeURIComponent(request.path);
  } catch {
    return response.sendStatus(400);
  }
  const segments = path.posix.normalize(pathname.replaceAll("\\", "/")).toLowerCase().split("/");
  if (segments.includes("local-data") || segments.includes("backups")) return response.sendStatus(404);
  next();
});
app.use(express.static(path.join(__dirname)));

function getCookieValue(request, name) {
  const cookieHeader = request.headers.cookie || "";
  const cookies = cookieHeader.split(";").map((part) => part.trim());
  const match = cookies.find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function setSessionCookie(response, token) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${COOKIE_SECURE ? "; Secure" : ""}`
  );
}

function clearSessionCookie(response) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${COOKIE_SECURE ? "; Secure" : ""}`
  );
}

function parseDatabaseUrl(connectionString) {
  const url = new URL(connectionString);
  return {
    host: url.hostname,
    port: url.port || "5432",
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
  };
}

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_users (
      username TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('Admin', 'Cashier', 'Owner', 'Warehouse')),
      display_name TEXT NOT NULL DEFAULT '',
      access_scope TEXT NOT NULL DEFAULT 'Cashier',
      outlet_id TEXT,
      password_hash TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_sessions (
      token TEXT PRIMARY KEY,
      username TEXT NOT NULL REFERENCES app_users(username) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('Admin', 'Cashier', 'Owner', 'Warehouse')),
      outlet_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL
    )
  `);

  await pool.query(`
    CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor_username TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query("ALTER TABLE app_users DROP CONSTRAINT IF EXISTS app_users_role_check");
  await pool.query("ALTER TABLE app_sessions DROP CONSTRAINT IF EXISTS app_sessions_role_check");
  await pool.query("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS display_name TEXT NOT NULL DEFAULT ''");
  await pool.query("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS access_scope TEXT NOT NULL DEFAULT 'Cashier'");
  await pool.query("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS outlet_id TEXT");
  await pool.query("ALTER TABLE app_sessions ADD COLUMN IF NOT EXISTS outlet_id TEXT");
  await pool.query(`
    ALTER TABLE app_users
    ADD CONSTRAINT app_users_role_check
    CHECK (role IN ('Admin', 'Cashier', 'Owner', 'Warehouse'))
  `).catch(() => {});
  await pool.query(`
    ALTER TABLE app_sessions
    ADD CONSTRAINT app_sessions_role_check
    CHECK (role IN ('Admin', 'Cashier', 'Owner', 'Warehouse'))
  `).catch(() => {});

  await seedUsers();
}

async function seedUsers() {
  await seedDefaultUser("admin", "Admin", "Admin", "Admin", ADMIN_PASSWORD);
  await seedDefaultUser("cashier", "Cashier", "Cashier", "Cashier", CASHIER_PASSWORD);
  await seedDefaultUser("owner", "Owner", "Owner", "Owner", OWNER_PASSWORD);
}

async function seedDefaultUser(username, displayName, role, accessScope, password) {
  const passwordHash = await bcrypt.hash(password, 10);
  if (RESET_DEFAULT_USERS) {
    await upsertUserWithHash(username, displayName, role, accessScope, passwordHash);
    return;
  }

  await pool.query(
    `
      INSERT INTO app_users (username, display_name, role, access_scope, password_hash, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (username)
      DO NOTHING
    `,
    [username, displayName, role, accessScope, passwordHash]
  );
}

async function upsertUser(username, displayName, role, accessScope, password, outletId) {
  const passwordHash = await bcrypt.hash(password, 10);
  await upsertUserWithHash(username, displayName, role, accessScope, passwordHash, outletId);
}

async function upsertUserWithHash(username, displayName, role, accessScope, passwordHash, outletId = null) {
  await pool.query(
    `
      INSERT INTO app_users (username, display_name, role, access_scope, password_hash, outlet_id, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (username)
      DO UPDATE SET
        display_name = EXCLUDED.display_name,
        role = EXCLUDED.role,
        access_scope = EXCLUDED.access_scope,
        outlet_id = CASE WHEN EXCLUDED.outlet_id IS NULL THEN app_users.outlet_id ELSE EXCLUDED.outlet_id END,
        password_hash = EXCLUDED.password_hash,
        updated_at = NOW()
    `,
    [username, displayName, role, accessScope, passwordHash, outletId]
  );
}

async function getStateValue(key) {
  const result = await pool.query("SELECT value FROM app_state WHERE key = $1", [key]);
  return result.rows[0]?.value;
}

async function saveStateValue(key, value, client = pool) {
  await client.query(
    `
      INSERT INTO app_state (key, value, updated_at)
      VALUES ($1, $2::jsonb, NOW())
      ON CONFLICT (key)
      DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
    `,
    [key, JSON.stringify(value)]
  );
}

async function recordAuditLog(actor, action, target, details = {}) {
  await pool.query(
    `
      INSERT INTO audit_logs (actor_username, actor_role, action, target, details)
      VALUES ($1, $2, $3, $4, $5::jsonb)
    `,
    [
      actor?.username || null,
      actor?.role || null,
      action,
      target,
      JSON.stringify(details),
    ]
  );
}

async function createSession(username, role, outletId) {
  const token = crypto.createHmac("sha256", SESSION_SECRET).update(crypto.randomUUID()).digest("hex");
  await pool.query(
    `
      INSERT INTO app_sessions (token, username, role, outlet_id, expires_at)
      VALUES ($1, $2, $3, $4, NOW() + INTERVAL '30 days')
    `,
    [token, username, role, outletId]
  );
  return token;
}

async function getSession(token) {
  if (!token) {
    return null;
  }

  const result = await pool.query(
    `
      SELECT
        sessions.token,
        sessions.username,
        sessions.role,
        sessions.outlet_id,
        users.outlet_id AS assigned_outlet_id,
        users.display_name,
        users.access_scope
      FROM app_sessions sessions
      JOIN app_users users ON users.username = sessions.username
      WHERE sessions.token = $1 AND sessions.expires_at > NOW()
    `,
    [token]
  );
  const session = result.rows[0];
  if (!session || !allowsRole(session.access_scope, session.role)) return null;
  if (session.role === "Cashier" && (!session.outlet_id ||
      session.outlet_id !== cashierOutlet(session.username, session.assigned_outlet_id) ||
      !(await getActiveOutlets()).some(({ id }) => id === session.outlet_id))) return null;
  return session;
}

function allowsRole(access, role) {
  return access === role || (access === "Both" && ["Admin", "Cashier"].includes(role));
}

function cashierOutlet(username, outletId) {
  return outletId ?? (username === "cashier" ? "main" : null);
}

function outletAllowed(user, outletId) {
  return user.role !== "Cashier" || user.outlet_id === outletId;
}

function actorFields(user) {
  return { createdBy: user.display_name || user.username, createdByUsername: user.username };
}

async function deleteSession(token) {
  if (!token) {
    return;
  }
  await pool.query("DELETE FROM app_sessions WHERE token = $1", [token]);
}

async function attachSession(request, _response, next) {
  try {
    request.sessionUser = await getSession(getCookieValue(request, SESSION_COOKIE));
    next();
  } catch (error) {
    next(error);
  }
}

function requireAuth(request, response, next) {
  if (!request.sessionUser) {
    response.status(401).json({ ok: false, error: "Authentication required." });
    return;
  }
  if (request.sessionUser.role === "Warehouse") {
    return response.status(403).json({ ok: false, error: "Warehouse accounts can only access Warehouse stock." });
  }
  next();
}

function requireWarehouse(request, response, next) {
  if (request.sessionUser?.role !== "Warehouse") {
    return response.status(403).json({ ok: false, error: "Warehouse access required." });
  }
  next();
}

function requireElevated(request, response, next) {
  if (!request.sessionUser || !["Admin", "Owner"].includes(request.sessionUser.role)) {
    response.status(403).json({ ok: false, error: "Admin or Owner access required." });
    return;
  }
  next();
}

function requireOwner(request, response, next) {
  if (!request.sessionUser || request.sessionUser.role !== "Owner") {
    response.status(403).json({ ok: false, error: "Owner access required." });
    return;
  }
  next();
}

function normalizeUsername(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `employee-${Date.now()}`;
}

function normalizeOutletId(value) {
  return (
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "main"
  );
}

function getOutletStateKey(baseKey, outletId) {
  const normalizedOutletId = normalizeOutletId(outletId);
  return normalizedOutletId === "main" ? baseKey : `${baseKey}:outlet:${normalizedOutletId}`;
}

const OUTLETS_KEY = "sweet-shop-pos:outlets";
const PRODUCTS_KEY = "sweet-shop-pos:products";
const ORDERS_KEY = "sweet-shop-pos:orders";
const EXPENSES_KEY = "sweet-shop-pos:expenses";
const LEDGER_KEYS = new Set(["sweet-shop-pos:ledger-entries", "sweet-shop-pos:employee-attendance", "sweet-shop-pos:employee-profiles"]);
const CATEGORIES_KEY = "sweet-shop-pos:categories";
const PENDING_TRANSFERS_KEY = "sweet-shop-pos:pending-transfers";
const TRANSFER_HISTORY_KEY = "sweet-shop-pos:transfer-history";
const BOX_PACKINGS_KEY = "sweet-shop-pos:box-packings";
const INVENTORY_KEY = "sweet-shop-pos:inventory";
const DISPATCHES_KEY = "sweet-shop-pos:factory-dispatches";
const CASH_CLOSINGS_KEY = "sweet-shop-pos:cash-closings";
const WAREHOUSE_KEY = "sweet-shop-pos:warehouse-materials";
const OWNER_PROFIT_LOSS_KEY = "sweet-shop-pos:owner-profit-loss";
const COMBINED_PROFIT_LOSS_KEY = "sweet-shop-pos:owner-combined-profit-loss";
const MAIN_OUTLET = { id: "main", name: "Main Outlet", createdAt: "2024-01-01T00:00:00.000Z" };
const cashierReadKeys = [PRODUCTS_KEY, ORDERS_KEY, EXPENSES_KEY, PENDING_TRANSFERS_KEY, TRANSFER_HISTORY_KEY];

function matchesOutletStateKey(key, baseKey) {
  return key === baseKey || key.startsWith(`${baseKey}:outlet:`);
}

function isCatalogKey(key) {
  return [PRODUCTS_KEY, CATEGORIES_KEY].some((baseKey) => matchesOutletStateKey(key, baseKey));
}

function isWorkspaceKey(key) {
  return [INVENTORY_KEY, DISPATCHES_KEY, CASH_CLOSINGS_KEY, WAREHOUSE_KEY].some((base) => matchesOutletStateKey(key, base));
}

function isTransferKey(key) {
  return [PENDING_TRANSFERS_KEY, TRANSFER_HISTORY_KEY].some((baseKey) => matchesOutletStateKey(key, baseKey));
}

function withMainOutlet(value) {
  const outlets = Array.isArray(value) ? value : [];
  return outlets.some((outlet) => outlet.id === "main") ? outlets : [MAIN_OUTLET, ...outlets];
}

async function getActiveOutlets() {
  return withMainOutlet(await getStateValue(OUTLETS_KEY)).filter((outlet) => !outlet.archivedAt);
}

function getNetworkUrls() {
  const interfaces = os.networkInterfaces();
  const urls = [];

  Object.values(interfaces).forEach((entries) => {
    (entries || []).forEach((entry) => {
      if (entry.family === "IPv4" && !entry.internal) {
        urls.push(`http://${entry.address}:${PORT}`);
      }
    });
  });

  return urls;
}

function parseClockTime(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value).trim());
  if (!match) {
    return { hours: 23, minutes: 0 };
  }

  const hours = Math.max(0, Math.min(23, Number(match[1])));
  const minutes = Math.max(0, Math.min(59, Number(match[2])));
  return { hours, minutes };
}

async function createBackupFile() {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  if (USE_LOCAL_DB) {
    const filePath = path.join(BACKUP_DIR, `sweet-shop-pos-local-${timestamp}.json`);
    const localDataPath = path.join(__dirname, "local-data", "pos-db.json");
    await fs.copyFile(localDataPath, filePath);
    return filePath;
  }

  const db = parseDatabaseUrl(DATABASE_URL);
  const filePath = path.join(BACKUP_DIR, `sweet-shop-pos-${timestamp}.sql`);
  const pgDumpPath = path.join(PG_BIN_DIR, process.platform === "win32" ? "pg_dump.exe" : "pg_dump");

  await execFileAsync(
    pgDumpPath,
    ["-h", db.host, "-p", db.port, "-U", db.user, "-d", db.database, "-f", filePath],
    {
      env: {
        ...process.env,
        PGPASSWORD: db.password,
      },
      windowsHide: true,
    }
  );

  return filePath;
}

function scheduleAutomaticBackups() {
  const { hours, minutes } = parseClockTime(AUTO_DAILY_BACKUP_TIME);

  const queueNextRun = () => {
    const now = new Date();
    const nextRun = new Date(now);
    nextRun.setHours(hours, minutes, 0, 0);
    if (nextRun <= now) {
      nextRun.setDate(nextRun.getDate() + 1);
    }

    const delay = nextRun.getTime() - now.getTime();
    setTimeout(async () => {
      try {
        const filePath = await createBackupFile();
        await recordAuditLog(
          { username: "system", role: "Admin" },
          "db.backup.auto",
          "database",
          { filePath: path.basename(filePath) }
        );
        console.log(`Automatic backup created: ${path.basename(filePath)}`);
      } catch (error) {
        console.error("Automatic backup failed", error);
      } finally {
        queueNextRun();
      }
    }, delay);
  };

  queueNextRun();
  console.log(`Automatic daily backup scheduled for ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`);
}

function getProductionWarnings() {
  const warnings = [];
  if (SESSION_SECRET === "change-this-session-secret") {
    warnings.push("SESSION_SECRET is still the default value.");
  }
  if (ADMIN_PASSWORD === "admin123") {
    warnings.push("ADMIN_PASSWORD is still the default value.");
  }
  if (CASHIER_PASSWORD === "cashier123") {
    warnings.push("CASHIER_PASSWORD is still the default value.");
  }
  if (OWNER_PASSWORD === "800688") {
    warnings.push("OWNER_PASSWORD is still the default value.");
  }
  if (!USE_LOCAL_DB && DATABASE_URL.includes("postgres:postgres@")) {
    warnings.push("DATABASE_URL appears to use the default postgres password.");
  }
  if (!COOKIE_SECURE && PUBLIC_BASE_URL.startsWith("https://")) {
    warnings.push("COOKIE_SECURE should be true for HTTPS.");
  }
  return warnings;
}

function logProductionWarnings() {
  const warnings = getProductionWarnings();
  if (!warnings.length) {
    return;
  }
  console.warn("Production setup warnings:");
  warnings.forEach((warning) => console.warn(`- ${warning}`));
}

async function restoreBackup(sqlText) {
  const db = parseDatabaseUrl(DATABASE_URL);
  const psqlPath = path.join(PG_BIN_DIR, process.platform === "win32" ? "psql.exe" : "psql");
  const tempFile = path.join(BACKUP_DIR, `restore-${Date.now()}.sql`);

  await fs.mkdir(BACKUP_DIR, { recursive: true });
  await fs.writeFile(tempFile, sqlText, "utf8");

  try {
    await execFileAsync(
      psqlPath,
      ["-h", db.host, "-p", db.port, "-U", db.user, "-d", db.database, "-f", tempFile],
      {
        env: {
          ...process.env,
          PGPASSWORD: db.password,
        },
        windowsHide: true,
      }
    );
  } finally {
    await fs.unlink(tempFile).catch(() => {});
  }
}

app.use(attachSession);

app.get("/api/health", async (_request, response) => {
  try {
    await pool.query("SELECT 1");
    response.json({ ok: true, networkUrls: getNetworkUrls() });
  } catch (error) {
    response.status(500).json({ ok: false, error: error.message });
  }
});

app.get("/api/auth/session", (request, response) => {
  response.json({
    ok: true,
    user: request.sessionUser
      ? {
          username: request.sessionUser.username,
          role: request.sessionUser.role,
          displayName: request.sessionUser.display_name || request.sessionUser.username,
          outletId: request.sessionUser.outlet_id ?? null,
        }
      : null,
  });
});

function normalizeLoginName(name) {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

app.post("/api/auth/login", async (request, response) => {
  const role = request.body?.role;
  const password = request.body?.password;
  const loginName = normalizeLoginName(String(request.body?.username ?? (role === "Cashier" ? "cashier" : "")));
  if (!["Admin", "Cashier", "Owner", "Warehouse"].includes(role) || typeof password !== "string") {
    response.status(400).json({ ok: false, error: "Invalid role." });
    return;
  }
  if (role === "Cashier" && !loginName) return response.status(400).json({ ok: false, error: "Enter your employee name." });

  const result =
    role === "Owner"
      ? await pool.query(
          "SELECT username, display_name, role, access_scope, password_hash FROM app_users WHERE username = 'owner'"
        )
      : await pool.query(
          `
            SELECT username, display_name, role, access_scope, password_hash, outlet_id
            FROM app_users
            WHERE role <> 'Owner' AND access_scope IN ($1, 'Both')
          `,
          [role]
        );

  const matches = [];
  for (const candidate of result.rows) {
    if (!allowsRole(candidate.access_scope, role) || (role !== "Owner" && loginName &&
        loginName !== candidate.username && loginName !== normalizeLoginName(candidate.display_name || ""))) continue;
    if (await bcrypt.compare(password, candidate.password_hash)) {
      matches.push(candidate);
    }
  }

  if (!matches.length) {
    response.status(401).json({ ok: false, error: role === "Owner" ? "Wrong password." : "Wrong employee name or password." });
    return;
  }

  const selectedOutlet = (candidate) => request.body?.outletId ?? (candidate.username === "cashier" ? "main" : null);
  const allowedMatches = role === "Cashier" ? matches.filter((candidate) =>
    cashierOutlet(candidate.username, candidate.outlet_id) === selectedOutlet(candidate)) : matches;
  if (!allowedMatches.length && matches.length > 1) {
    return response.status(403).json({ ok: false, error: "Select your assigned outlet." });
  }
  if (allowedMatches.length > 1) {
    return response.status(401).json({ ok: false, error: loginName
      ? "More than one account matches. Ask the Owner to update the credentials."
      : "Enter your employee name to identify your account." });
  }
  const user = allowedMatches[0] || matches[0];
  const outletId = role === "Cashier" ? cashierOutlet(user.username, user.outlet_id) : null;
  if (role === "Cashier") {
    const outlet = (await getActiveOutlets()).find(({ id }) => id === outletId);
    if (!outlet) return response.status(403).json({ ok: false, error: "No active outlet assigned. Ask the Owner to assign an outlet." });
    if (selectedOutlet(user) !== outletId) {
      return response.status(403).json({ ok: false, error: `This employee is assigned to ${outlet.name}. Select that outlet.` });
    }
  }
  const token = await createSession(user.username, role, outletId);
  await recordAuditLog(
    { username: user.username, role },
    "auth.login",
    "session",
    { username: user.username, requestedRole: role, accessScope: user.access_scope, outletId }
  );
  setSessionCookie(response, token);
  response.json({
    ok: true,
    user: {
      username: user.username,
      role,
      outletId,
      displayName: user.display_name || user.username,
    },
  });
});

app.post("/api/auth/logout", async (request, response) => {
  if (request.sessionUser) {
    await recordAuditLog(request.sessionUser, "auth.logout", "session", {});
  }
  await deleteSession(getCookieValue(request, SESSION_COOKIE));
  clearSessionCookie(response);
  response.json({ ok: true });
});

app.get("/api/server-info", requireElevated, (_request, response) => {
  response.json({
    ok: true,
    localUrl: PUBLIC_BASE_URL || `http://localhost:${PORT}`,
    networkUrls: getNetworkUrls(),
  });
});

app.get("/api/admin/system-status", requireElevated, (_request, response) => {
  response.json({
    ok: true,
    database: USE_LOCAL_DB ? "local-file" : "postgres",
    backupTime: AUTO_DAILY_BACKUP_TIME,
    cookieSecure: COOKIE_SECURE,
    trustProxy: TRUST_PROXY,
    warnings: getProductionWarnings(),
  });
});

app.get("/api/outlets", async (_request, response, next) => {
  try {
    response.json({ ok: true, outlets: await getActiveOutlets() });
  } catch (error) {
    next(error);
  }
});

app.get("/api/owner/daily-audit-report", requireOwner, async (request, response, next) => {
  const date = request.query.date ?? getProfitLossDate();
  if (!isProfitLossDate(date) || date > getProfitLossDate()) {
    return response.status(400).json({ error: "Choose today or a past report date." });
  }
  try {
    const outlets = withMainOutlet(await getStateValue(OUTLETS_KEY));
    const read = (key, outletId) => getStateValue(outletId ? getOutletStateKey(key, outletId) : key);
    const report = await buildDailyAuditReport(date, outlets, read, {
      orders: ORDERS_KEY, expenses: EXPENSES_KEY, transfers: TRANSFER_HISTORY_KEY,
      ledger: "sweet-shop-pos:ledger-entries", warehouse: WAREHOUSE_KEY,
    });
    response.setHeader("Cache-Control", "no-store");
    return response.json(report);
  } catch (error) {
    return next(error);
  }
});

app.get("/api/admin/backup", requireElevated, async (_request, response) => {
  const filePath = await createBackupFile();
  await recordAuditLog(_request.sessionUser, "db.backup", "database", {
    filePath: path.basename(filePath),
  });
  response.download(filePath);
});

app.post("/api/admin/restore", requireElevated, async (request, response) => {
  const sql = request.body?.sql;
  if (!sql || typeof sql !== "string") {
    response.status(400).json({ ok: false, error: "SQL backup content is required." });
    return;
  }

  await restoreBackup(sql);
  await recordAuditLog(request.sessionUser, "db.restore", "database", {});
  response.json({ ok: true });
});

app.get("/api/admin/audit-logs", requireElevated, async (_request, response) => {
  const result = await pool.query(
    `
      SELECT id, actor_username, actor_role, action, target, details, created_at
      FROM audit_logs
      ORDER BY created_at DESC
      LIMIT 30
    `
  );
  response.json({ ok: true, logs: result.rows });
});

app.get("/api/owner/employees", requireOwner, async (_request, response) => {
  const result = await pool.query(
    `
      SELECT username, display_name, access_scope, role, outlet_id, updated_at
      FROM app_users
      WHERE role <> 'Owner'
      ORDER BY updated_at DESC
    `
  );
  response.json({ ok: true, employees: result.rows.map((user) => ({
    ...user, outlet_id: allowsRole(user.access_scope, "Cashier") ? cashierOutlet(user.username, user.outlet_id) : null,
  })) });
});

async function employeeOutlet(access, outletId) {
  if (!allowsRole(access, "Cashier")) return null;
  return (await getActiveOutlets()).find(({ id }) => id === outletId)?.id;
}

app.post("/api/owner/employees", requireOwner, async (request, response) => {
  const name = String(request.body?.name || "").trim();
  const access = String(request.body?.access || "").trim();
  const password = String(request.body?.password || "");

  if (!name || !["Admin", "Cashier", "Both", "Warehouse"].includes(access) || password.length < 4) {
    response.status(400).json({ ok: false, error: "Valid employee details are required." });
    return;
  }

  const usernameBase = normalizeUsername(name);
  const username = `${usernameBase}-${crypto.randomBytes(5).toString("hex")}`;
  const role = access === "Both" ? "Cashier" : access;
  const outletId = await employeeOutlet(access, request.body?.outletId);
  if (outletId === undefined) return response.status(400).json({ ok: false, error: "Select an active outlet for this cashier." });
  await upsertUser(username, name, role, access, password, outletId);
  await recordAuditLog(request.sessionUser, "owner.employee.create", username, {
    name,
    access,
    outletId,
  });
  response.json({
    ok: true,
    employee: {
      username,
      display_name: name,
      access_scope: access,
      role,
      outlet_id: outletId,
    },
  });
});

app.put("/api/owner/employees/:username", requireOwner, async (request, response) => {
  const username = String(request.params.username || "").trim();
  const name = String(request.body?.name || "").trim();
  const access = String(request.body?.access || "").trim();
  const password = String(request.body?.password || "");

  if (!username || !name || !["Admin", "Cashier", "Both", "Warehouse"].includes(access)) {
    response.status(400).json({ ok: false, error: "Valid employee details are required." });
    return;
  }

  const existingResult = await pool.query(
    `
      SELECT username
      FROM app_users
      WHERE username = $1 AND role <> 'Owner'
      LIMIT 1
    `,
    [username]
  );

  if (!existingResult.rowCount) {
    response.status(404).json({ ok: false, error: "Employee not found." });
    return;
  }

  const role = access === "Both" ? "Cashier" : access;
  const outletId = await employeeOutlet(access, request.body?.outletId);
  if (outletId === undefined) return response.status(400).json({ ok: false, error: "Select an active outlet for this cashier." });
  let passwordHash = null;

  if (password) {
    if (password.length < 4) {
      response.status(400).json({ ok: false, error: "Password must be at least 4 characters." });
      return;
    }
    passwordHash = await bcrypt.hash(password, 10);
  }

  await pool.query(
    `
      UPDATE app_users
      SET display_name = $1,
          access_scope = $2,
          role = $3,
          outlet_id = $4,
          password_hash = COALESCE($6, password_hash),
          updated_at = NOW()
      WHERE username = $5 AND role <> 'Owner'
    `,
    [name, access, role, outletId, username, passwordHash]
  );

  await recordAuditLog(request.sessionUser, "owner.employee.update", username, {
    name,
    access,
    outletId,
    passwordChanged: Boolean(password),
  });

  response.json({
    ok: true,
    employee: {
      username,
      display_name: name,
      access_scope: access,
      role,
      outlet_id: outletId,
    },
  });
});

app.delete("/api/owner/employees/:username", requireOwner, async (request, response) => {
  const username = String(request.params.username || "").trim();
  if (!username) {
    response.status(400).json({ ok: false, error: "Employee username is required." });
    return;
  }

  const result = await pool.query(
    `
      DELETE FROM app_users
      WHERE username = $1 AND role <> 'Owner'
      RETURNING username
    `,
    [username]
  );

  if (!result.rowCount) {
    response.status(404).json({ ok: false, error: "Employee not found." });
    return;
  }

  await recordAuditLog(request.sessionUser, "owner.employee.delete", username, {});
  response.json({ ok: true });
});

app.post("/api/state/load-many", requireAuth, async (request, response) => {
  const defaults = request.body?.defaults || {};
  const user = request.sessionUser;
  if (user.role === "Cashier" && Object.keys(defaults).some((key) => key !== OUTLETS_KEY &&
      !cashierReadKeys.some((base) => key === getOutletStateKey(base, user.outlet_id)))) {
    return response.status(403).json({ error: "This cashier can only access their assigned outlet." });
  }
  const entries = await Promise.all(
    Object.entries(defaults).map(async ([key, fallback]) => {
      if (key === OUTLETS_KEY) return [key, await getActiveOutlets()];
      if (matchesOutletStateKey(key, OWNER_PROFIT_LOSS_KEY) || key === COMBINED_PROFIT_LOSS_KEY ||
          matchesOutletStateKey(key, BOX_PACKINGS_KEY) || isWorkspaceKey(key)) return [key, null];
      let value = await getStateValue(key);
      if (isCatalogKey(key) || isTransferKey(key) || matchesOutletStateKey(key, ORDERS_KEY) ||
          matchesOutletStateKey(key, EXPENSES_KEY) || LEDGER_KEYS.has(key)) {
        return [key, Array.isArray(value) ? value : []];
      }
      if (value === undefined) {
        value = fallback;
        await saveStateValue(key, fallback);
      }
      return [key, value];
    })
  );

  response.json({ values: Object.fromEntries(entries) });
});

app.put("/api/state/:key", requireAuth, serializeLocalCatalogWrite(async (request, response, next) => {
  const { key } = request.params;
  const user = request.sessionUser;
  if (user.role === "Cashier" && key !== getOutletStateKey(EXPENSES_KEY, user.outlet_id)) {
    return response.status(403).json({ error: "This cashier can only record expenses for their assigned outlet here." });
  }
  if (key === OUTLETS_KEY) {
    return response.status(403).json({ error: "Use the outlet management controls." });
  }
  if (matchesOutletStateKey(key, BOX_PACKINGS_KEY)) {
    return response.status(403).json({ error: "Historical packing records cannot be changed." });
  }
  if (isWorkspaceKey(key)) {
    return response.status(403).json({ error: "This stock record cannot be edited directly." });
  }
  if (matchesOutletStateKey(key, OWNER_PROFIT_LOSS_KEY) || key === COMBINED_PROFIT_LOSS_KEY) {
    return response.status(403).json({ error: "Use the Owner P&L controls." });
  }
  if (isCatalogKey(key) && request.sessionUser.role !== "Owner") {
    return response.status(403).json({ error: "Only the Owner can manage items." });
  }
  if (isTransferKey(key) || (matchesOutletStateKey(key, ORDERS_KEY) &&
      (!Array.isArray(request.body?.value) || request.body.value.length))) {
    return response.status(403).json({ error: "Use the stock transfer or bill controls." });
  }
  if (isCatalogKey(key) && !Array.isArray(request.body?.value)) {
    return response.status(400).json({ error: "An array of records is required." });
  }
  if (key === "sweet-shop-pos:employee-profiles" && user.role !== "Owner") {
    return response.status(403).json({ error: "Only the Owner can manage employee profiles." });
  }
  if (matchesOutletStateKey(key, EXPENSES_KEY) || LEDGER_KEYS.has(key)) {
    const value = request.body?.value;
    if (!Array.isArray(value) || value.some((entry) => !entry ||
        typeof entry !== "object" || !["string", "number"].includes(typeof entry.id) || !entry.id) ||
        new Set(value.map(({ id }) => id)).size !== value.length) {
      return response.status(400).json({ error: "An array of entries with unique IDs is required." });
    }
    const client = await pool.connect().catch(next);
    if (!client) return;
    try {
      await client.query("BEGIN");
      const stored = await readInventoryLocked(client, key, []);
      const prior = new Map((Array.isArray(stored) ? stored : []).map((entry) => [entry.id, entry]));
      const actor = actorFields(user);
      const saved = value.map(({ createdBy, createdByUsername, updatedBy, updatedByUsername, ...entry }) => {
        const previous = prior.get(entry.id);
        if (!previous) return { ...entry, ...actor };
        const { createdBy: author, createdByUsername: authorId, updatedBy: editor, updatedByUsername: editorId, ...rest } = previous;
        const changed = !isDeepStrictEqual(rest, entry);
        return { ...entry, createdBy: author, createdByUsername: authorId,
          updatedBy: changed ? actor.createdBy : editor, updatedByUsername: changed ? actor.createdByUsername : editorId };
      });
      await saveInventoryValues(client, [[key, saved]]);
      await client.query("COMMIT");
      await recordAuditLog(user, "state.update", key, {});
      return response.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  }
  await saveStateValue(key, request.body?.value ?? null);
  await recordAuditLog(request.sessionUser, "state.update", key, {});
  response.json({ ok: true });
}, (request) => request.params.key));

const localCatalogWrites = new Map();

function serializeLocalCatalogWrite(handler, getLockKey = () => "inventory") {
  if (!USE_LOCAL_DB) {
    return handler;
  }
  // The local database implements transactions without row locks.
  return (request, response, next) => {
    const key = getLockKey(request);
    const previous = localCatalogWrites.get(key) || Promise.resolve();
    const current = previous.then(() => handler(request, response, next)).catch(next).finally(() => {
      if (localCatalogWrites.get(key) === current) {
        localCatalogWrites.delete(key);
      }
    });
    localCatalogWrites.set(key, current);
  };
}

async function readInventoryLocked(client, key, fallback) {
  if (!USE_LOCAL_DB) {
    await client.query("INSERT INTO app_state (key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO NOTHING",
      [key, JSON.stringify(fallback)]);
  }
  return (await client.query("SELECT value FROM app_state WHERE key = $1 FOR UPDATE", [key])).rows[0]?.value ?? fallback;
}

async function saveInventoryValues(client, entries) {
  if (USE_LOCAL_DB) return pool.saveStateBatch(entries);
  for (const [key, value] of entries) await saveStateValue(key, value, client);
}

registerStockWorkspace(app, {
  pool, requireAuth, requireOwner, serializeLocalCatalogWrite,
  getActiveOutlets, getStateValue, getOutletStateKey, normalizeOutletId, readInventoryLocked, saveInventoryValues,
  PRODUCTS_KEY, INVENTORY_KEY, BOX_PACKINGS_KEY, TRANSFER_HISTORY_KEY,
});

registerWarehouse(app, {
  pool, requireWarehouse, serializeLocalCatalogWrite, getStateValue, readInventoryLocked, saveInventoryValues,
  key: WAREHOUSE_KEY,
});

app.all(["/api/box-packing", "/api/stock-workspace/dispatch", "/api/stock-workspace/receive", "/api/stock-workspace/closing"], (_request, response) => {
  response.status(410).json({ error: "This feature is no longer available." });
});

async function getCombinedProfitLossData(date) {
  const [storedOutlets, ledger, attendance] = await Promise.all([
    getStateValue(OUTLETS_KEY),
    getStateValue("sweet-shop-pos:ledger-entries"),
    getStateValue("sweet-shop-pos:employee-attendance"),
  ]);
  const outlets = withMainOutlet(storedOutlets);
  const totals = { billCount: 0, billed: 0, discounts: 0, gst: 0, netSales: 0, recordedExpenses: 0 };
  const rows = await Promise.all(outlets.map(async (outlet) => {
    const [orders, expenses, settings] = await Promise.all([
      getStateValue(getOutletStateKey("sweet-shop-pos:orders", outlet.id)),
      getStateValue(getOutletStateKey("sweet-shop-pos:expenses", outlet.id)),
      getStateValue(getOutletStateKey(OWNER_PROFIT_LOSS_KEY, outlet.id)),
    ]);
    const inventory = new Set(settings?.inventoryExpenses || []);
    const expenseEntries = filterProfitLossDay(date, expenses || []).map((expense, index) => ({
      key: JSON.stringify([outlet.id, expense.id || `legacy-${index}`]),
      outletId: outlet.id,
      outlet: outlet.name || outlet.id,
      title: expense.title || "Expense",
      amount: toPaise(expense.amount),
      inventory: inventory.has(expense.id),
    }));
    return {
      id: outlet.id,
      name: outlet.name || outlet.id,
      archived: Boolean(outlet.archivedAt),
      ...summarizeProfitLossSales(filterProfitLossDay(date, orders || [])),
      recordedExpenses: expenseEntries.reduce((sum, expense) => sum + expense.amount, 0),
      expenseEntries,
    };
  }));
  for (const row of rows) {
    for (const field of Object.keys(totals)) totals[field] += row[field];
  }
  const signature = JSON.stringify(rows.filter((row) => row.billCount).map((row) =>
    [row.id, row.billCount, row.billed, row.discounts, row.gst]
  ).sort(([left], [right]) => left.localeCompare(right)));
  return {
    totals,
    outlets: rows.filter((row) => !row.archived || row.billCount || row.recordedExpenses)
      .map(({ expenseEntries, ...row }) => row)
      .sort((left, right) => left.name.localeCompare(right.name)),
    signature,
    sources: {
      ...summarizeLedgerCosts(date, ledger || [], attendance || []),
      expenses: rows.flatMap((row) => row.expenseEntries),
    },
  };
}

function combinedCloseSignature(data, automatic, method) {
  return automatic ? JSON.stringify([data.signature, automatic.purchases, automatic.labour, automatic.operatingExpenses,
    ...(method === "stock" ? [] : [automatic.inventoryPurchases])])
    : data.signature;
}

async function getLiveShopStock(date, selling = false) {
  const outlets = await getActiveOutlets();
  return Promise.all(outlets.map(async ({ id, name }) => {
    const [products, settings] = await Promise.all([
      getStateValue(getOutletStateKey(PRODUCTS_KEY, id)),
      selling ? null : getStateValue(getOutletStateKey(OWNER_PROFIT_LOSS_KEY, id)),
    ]);
    if (selling) {
      let amount = 0;
      const missingItems = [];
      for (const product of products || []) {
        const quantity = Number(product.stock);
        if (!(quantity > 0)) continue;
        const rate = Number(product.price);
        if (!Number.isFinite(rate) || rate <= 0) missingItems.push({ name: product.name || "Unnamed Item" });
        else amount += toPaise(quantity * rate);
      }
      return { id, name: name || id, amount: !missingItems.length && combinedProfitLoss.isAmount(amount) ? amount : null, missingItems };
    }
    const { amount, missingItems } = valueProfitLossStock(date, products || [], settings || {});
    return { id, name: name || id, amount, missingItems };
  }));
}

function captureShopStock(outlets, outletIds) {
  const selected = outlets.filter((outlet) => outletIds.includes(outlet.id));
  if (!selected.length || selected.length !== outletIds.length ||
      selected.some((outlet) => !combinedProfitLoss.isAmount(outlet.amount))) return null;
  const amount = selected.reduce((sum, outlet) => sum + outlet.amount, 0);
  if (!combinedProfitLoss.isAmount(amount)) return null;
  return { amount, outlets: selected.map(({ id, name, amount }) => ({ id, name, amount })), capturedAt: new Date().toISOString() };
}

function getSavedShopSelection(days, date, liveShopStock) {
  const previousDate = Object.keys(days || {}).filter((key) => key < date && days[key]?.shopStock?.outletIds?.length)
    .sort().at(-1);
  const previous = previousDate ? days[previousDate].shopStock.outletIds : [];
  return previous.filter((id) => liveShopStock.some((shop) => shop.id === id));
}

app.get("/api/owner/combined-profit-loss", requireOwner, async (request, response, next) => {
  const today = getProfitLossDate();
  const date = request.query.date || today;
  const selling = request.query.basis === "selling";
  if (!isProfitLossDate(date) || date > today) {
    return response.status(400).json({ error: "Select today or a past date." });
  }
  try {
    const [data, stored, liveShopStock] = await Promise.all([
      getCombinedProfitLossData(date), getStateValue(COMBINED_PROFIT_LOSS_KEY),
      date === today ? getLiveShopStock(date, selling) : null,
    ]);
    const days = selling ? stored?.selling : stored;
    const day = days?.[date];
    const method = selling ? "selling" : day?.method || (day ? "stock" : "recorded");
    const previousDate = new Date(Date.parse(`${date}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
    const previous = days?.[previousDate];
    const carryOpeningStock = day?.values?.openingStock == null &&
      Boolean(previous?.closedAt) && previous.method !== "recorded" &&
      combinedProfitLoss.isAmount(previous.values?.closingStock);
    const values = Object.fromEntries(combinedProfitLoss.fields.map((field) => [
      field, day?.values?.[field] ?? null,
    ]));
    if (carryOpeningStock) values.openingStock = previous.values.closingStock;
    const costMode = day?.costMode || (day ? "manual" : "automatic");
    const excludedExpenses = day?.excludedExpenses || [];
    const automatic = costMode === "automatic"
      ? combinedProfitLoss.getAutomaticCosts(data.sources, excludedExpenses) : null;
    const shopStock = day?.shopStock || null;
    const currentSnapshot = liveShopStock && shopStock && captureShopStock(liveShopStock, shopStock.outletIds);
    const shopStockChanged = Boolean(method !== "recorded" && day?.closedAt && shopStock?.snapshot && liveShopStock &&
      (!currentSnapshot || currentSnapshot.outlets.some((outlet) =>
        shopStock.snapshot.outlets.find(({ id }) => id === outlet.id)?.amount !== outlet.amount)));
    const suggestedShopIds = liveShopStock ? getSavedShopSelection(days, date, liveShopStock) : [];
    response.setHeader("Cache-Control", "no-store");
    return response.json({
      date, today, values, revision: day?.revision || 0, totals: data.totals, outlets: data.outlets,
      method, costMode, excludedExpenses, sources: data.sources,
      shopStock, liveShopStock, shopStockChanged,
      suggestedShopIds: selling && liveShopStock && !suggestedShopIds.length
        ? liveShopStock.map(({ id }) => id) : suggestedShopIds,
      openingStockFrom: carryOpeningStock ? previousDate : null,
      closedAt: day?.closedAt || null,
      needsReview: shopStockChanged || Boolean(day?.closedAt && day.salesSignature !== combinedCloseSignature(data, automatic, method)),
    });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/owner/combined-profit-loss", requireOwner, serializeLocalCatalogWrite(async (request, response, next) => {
  const { date, values, revision, close, method = "stock", costMode = "manual", excludedExpenses = [], shopStock = null } = request.body || {};
  const selling = method === "selling";
  if (!isProfitLossDate(date) || date > getProfitLossDate() ||
      !Number.isSafeInteger(revision) || revision < 0 || typeof close !== "boolean" ||
      !["recorded", "stock", "selling"].includes(method) || !["manual", "automatic"].includes(costMode) || !Array.isArray(excludedExpenses) ||
      excludedExpenses.some((key) => typeof key !== "string" || key.length > 512) ||
      (shopStock !== null && (!Array.isArray(shopStock.outletIds) ||
        shopStock.outletIds.some((id) => typeof id !== "string" || id !== normalizeOutletId(id)) ||
        (shopStock.otherValue !== null && !combinedProfitLoss.isAmount(shopStock.otherValue)))) ||
      !values || combinedProfitLoss.fields.some((field) =>
        values[field] !== null && !combinedProfitLoss.isAmount(values[field]))) {
    return response.status(400).json({ error: "Check the date and amounts before saving." });
  }
  const entries = Object.fromEntries(combinedProfitLoss.fields.map((field) => [field, values[field]]));
  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const [data, liveShopStock] = await Promise.all([
      close ? getCombinedProfitLossData(date) : null,
      method !== "recorded" && shopStock && date === getProfitLossDate() ? getLiveShopStock(date, selling) : null,
    ]);
    const automatic = data && costMode === "automatic"
      ? combinedProfitLoss.getAutomaticCosts(data.sources, excludedExpenses) : null;
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO app_state (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`,
      [COMBINED_PROFIT_LOSS_KEY, "{}"]
    );
    const result = await client.query("SELECT value FROM app_state WHERE key = $1 FOR UPDATE", [COMBINED_PROFIT_LOSS_KEY]);
    const stored = result.rows[0]?.value || {};
    const days = selling ? stored.selling || {} : stored;
    if ((days[date]?.revision || 0) !== revision) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "This day was updated elsewhere. Reopen the date before saving." });
    }
    let savedShopStock = null;
    if (method === "recorded") {
      entries.openingStock = days[date]?.values?.openingStock ?? null;
      entries.closingStock = days[date]?.values?.closingStock ?? null;
      savedShopStock = days[date]?.shopStock || null;
    } else if (shopStock) {
      const outletIds = [...new Set(shopStock.outletIds)];
      const previous = days[date]?.shopStock;
      const snapshot = liveShopStock
        ? captureShopStock(liveShopStock, outletIds)
        : previous?.snapshot && outletIds.length === previous.outletIds.length &&
          outletIds.every((id) => previous.outletIds.includes(id)) ? previous.snapshot : null;
      const total = snapshot && shopStock.otherValue !== null ? snapshot.amount + shopStock.otherValue : null;
      entries.closingStock = combinedProfitLoss.isAmount(total) ? total : null;
      savedShopStock = { outletIds, otherValue: shopStock.otherValue, snapshot };
    }
    if (close && !combinedProfitLoss.calculate(entries, data.totals.netSales, automatic, method).valid) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: selling ? "Enter the opening and closing stock at selling rate before closing the day."
        : method === "recorded" ? "Check the recorded costs before closing the day."
        : "Enter all amounts and check the closing stock before closing the day." });
    }
    const day = {
      values: entries,
      shopStock: savedShopStock,
      method,
      costMode,
      excludedExpenses: [...new Set(excludedExpenses)],
      revision: revision + 1,
      closedAt: close ? new Date().toISOString() : null,
      salesSignature: data ? combinedCloseSignature(data, automatic, method) : null,
    };
    const updated = { ...days, [date]: day };
    await saveStateValue(COMBINED_PROFIT_LOSS_KEY, selling ? { ...stored, selling: updated } : updated, client);
    await client.query("COMMIT");
    return response.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}, () => COMBINED_PROFIT_LOSS_KEY));

app.get("/api/owner/profit-loss", requireOwner, async (request, response, next) => {
  const today = getProfitLossDate();
  const date = request.query.date || today;
  const outletId = normalizeOutletId(request.query.outletId);
  if (!isProfitLossDate(date)) return response.status(400).json({ error: "Select a valid date." });
  try {
    const outlets = await getActiveOutlets();
    const outlet = outlets.find(({ id }) => id === outletId);
    if (!outlet) return response.status(404).json({ error: "Outlet not found." });
    const [orders, expenses, settings, products] = await Promise.all([
      getStateValue(getOutletStateKey("sweet-shop-pos:orders", outletId)),
      getStateValue(getOutletStateKey("sweet-shop-pos:expenses", outletId)),
      getStateValue(getOutletStateKey(OWNER_PROFIT_LOSS_KEY, outletId)),
      date === today ? getStateValue(getOutletStateKey(PRODUCTS_KEY, outletId)) : [],
    ]);
    const report = buildProfitLoss(date, orders || [], expenses || [], settings || {});
    const soldKeys = new Set(report.soldItems.map(({ itemKey }) => itemKey));
    const stockCostItems = valueProfitLossStock(date, products || [], settings || {}).items
      .filter(({ itemKey }) => !soldKeys.has(itemKey));
    response.setHeader("Cache-Control", "no-store");
    return response.json({
      outlet: outlet.name,
      today, ...report, stockCostItems,
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/owner/sweet-costs", requireOwner, async (request, response, next) => {
  try {
    const date = getProfitLossDate();
    const outlets = await getActiveOutlets();
    const outlet = outlets.find(({ id }) => id === normalizeOutletId(request.query.outletId));
    if (!outlet) return response.status(404).json({ error: "Outlet not found." });
    const [products, settings] = await Promise.all([
      getStateValue(getOutletStateKey(PRODUCTS_KEY, outlet.id)),
      getStateValue(getOutletStateKey(OWNER_PROFIT_LOSS_KEY, outlet.id)),
    ]);
    response.setHeader("Cache-Control", "no-store");
    return response.json({
      date, outletId: outlet.id, outlets: outlets.map(({ id, name }) => ({ id, name })),
      items: listCatalogItemCosts(date, products || [], settings || {}),
    });
  } catch (error) {
    return next(error);
  }
});

app.patch(["/api/owner/profit-loss", "/api/owner/sweet-costs"], requireOwner, serializeLocalCatalogWrite(async (request, response, next) => {
  const { date, costs = [], expenses = [] } = request.body || {};
  const sweetCosts = request.path.replace(/\/$/, "").toLowerCase() === "/api/owner/sweet-costs";
  const outletId = normalizeOutletId(request.body?.outletId);
  const isId = (value) => typeof value === "string" && value.length > 0 && value.length <= 512;
  if (!isProfitLossDate(date) || !Array.isArray(costs) || !Array.isArray(expenses) ||
      costs.some((entry) => !isId(entry?.itemKey) || !(entry.costPaise === null ||
        (Number.isSafeInteger(entry.costPaise) && entry.costPaise >= 0 && entry.costPaise <= 10000000000))) ||
      expenses.some((entry) => !isId(entry?.id) || typeof entry.inventory !== "boolean") ||
      (sweetCosts && (date > getProfitLossDate() || expenses.length))) {
    return response.status(400).json({ error: "Check the cost and expense entries." });
  }

  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    if (!(await getActiveOutlets()).some(({ id }) => id === outletId)) {
      return response.status(404).json({ error: "Outlet not found." });
    }
    if (sweetCosts) {
      const products = await getStateValue(getOutletStateKey(PRODUCTS_KEY, outletId));
      const itemKeys = new Set((products || []).map(getProfitLossItemKey));
      if (costs.some(({ itemKey }) => !itemKeys.has(itemKey))) {
        return response.status(409).json({ error: "An item changed. Refresh the catalog before saving." });
      }
    }
    const key = getOutletStateKey(OWNER_PROFIT_LOSS_KEY, outletId);
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO app_state (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`,
      [key, "{}"]
    );
    const result = await client.query("SELECT value FROM app_state WHERE key = $1 FOR UPDATE", [key]);
    const settings = result.rows[0]?.value || {};
    const revisions = new Map((settings.costs || []).map((cost) => [JSON.stringify([cost.itemKey, cost.date]), cost]));
    for (const { itemKey, costPaise } of costs) {
      revisions.set(JSON.stringify([itemKey, date]), { itemKey, date, costPaise });
    }
    const inventoryExpenses = new Set(settings.inventoryExpenses || []);
    for (const { id, inventory } of expenses) {
      if (inventory) inventoryExpenses.add(id);
      else inventoryExpenses.delete(id);
    }
    await saveStateValue(key, { ...settings, costs: [...revisions.values()], inventoryExpenses: [...inventoryExpenses] }, client);
    await client.query("COMMIT");
    return response.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}));

function transferInput(transfer) {
  const { productId, quantity, transferType, destinationOutletId } = transfer || {};
  const roundedQuantity = Number.isFinite(quantity) ? Number(quantity.toFixed(2)) : 0;
  if (typeof productId !== "string" || !productId || roundedQuantity <= 0 ||
      !Number.isSafeInteger(Math.round(roundedQuantity * 100)) || !["in", "out"].includes(transferType) ||
      (destinationOutletId != null && (typeof destinationOutletId !== "string" || !destinationOutletId))) return null;
  return { productId, quantity: roundedQuantity, transferType, destinationOutletId };
}

function transferDetails(input, product, destination) {
  const rate = Number(product.price || 0);
  return {
    productId: product.id, productName: product.name, quantity: input.quantity, unit: product.unit, rate,
    amount: Number((rate * input.quantity).toFixed(2)), transferType: input.transferType,
    destinationOutletId: destination?.id ?? null, destinationOutletName: destination?.name ?? null,
  };
}

async function readTransferLists(client, outletId) {
  const productsKey = getOutletStateKey(PRODUCTS_KEY, outletId);
  const pendingKey = getOutletStateKey(PENDING_TRANSFERS_KEY, outletId);
  const historyKey = getOutletStateKey(TRANSFER_HISTORY_KEY, outletId);
  // The stock row is locked first for both accepting and editing.
  const products = await readInventoryLocked(client, productsKey, []);
  const pending = await readInventoryLocked(client, pendingKey, []);
  const history = await readInventoryLocked(client, historyKey, []);
  return { productsKey, pendingKey, historyKey, products, pending, history };
}

app.post("/api/stock-transfers/send", requireElevated, serializeLocalCatalogWrite(async (request, response, next) => {
  const { transfer } = request.body || {};
  const id = transfer?.id;
  const input = transferInput(transfer);
  const outletId = normalizeOutletId(request.body?.outletId);
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) || !input) {
    return response.status(400).json({ error: "Check the item, quantity and transfer type." });
  }
  const { productId, transferType, destinationOutletId } = input;

  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const outlets = await getActiveOutlets();
    const outlet = outlets.find((entry) => entry.id === outletId);
    if (!outlet) {
      return response.status(409).json({ error: "This outlet is no longer active." });
    }
    const destination = transferType === "in" ? outlet : outlets.find((entry) => entry.id === destinationOutletId);
    if (destinationOutletId != null && destinationOutletId !== destination?.id) {
      return response.status(409).json({ error: "Choose an active destination shop for this transfer." });
    }
    if (transferType === "out" && destination?.id === outletId) {
      return response.status(400).json({ error: "Choose a destination other than the shop sending the stock." });
    }
    await client.query("BEGIN");
    const { products, pendingKey, historyKey, pending: pendingTransfers, history: transferHistory } = await readTransferLists(client, outletId);
    const product = products.find((entry) => entry.id === productId);
    if (!product || (transferType === "out" && input.quantity > Number(product.stock))) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: product ? "Not enough stock to send this transfer." : "Item not found." });
    }
    if (pendingTransfers.some((entry) => entry.id === id) || transferHistory.some((entry) => entry.id === id)) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "This transfer has already been sent." });
    }
    const saved = {
      id, ...transferDetails(input, product, destination), revision: 0,
      createdAt: new Date().toISOString(),
      requestedBy: actorFields(request.sessionUser).createdBy, requestedByUsername: request.sessionUser.username,
    };
    const pending = [saved, ...pendingTransfers];
    const history = [{ ...saved, status: "Pending", acceptedAt: null, acceptedBy: null }, ...transferHistory];
    await saveInventoryValues(client, [[pendingKey, pending], [historyKey, history]]);
    await client.query("COMMIT");
    return response.json({ transfer: saved, pendingTransfers: pending, transferHistory: history });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}));

function changePendingTransfer(edit) {
  return serializeLocalCatalogWrite(async (request, response, next) => {
    const id = request.params.id;
    const outletId = normalizeOutletId(request.body?.outletId);
    const revision = request.body?.revision;
    const input = edit ? transferInput(request.body?.transfer) : null;
    if (!Number.isSafeInteger(revision) || revision < 0 || (edit && !input)) {
      return response.status(400).json({ error: "Check the request, item and quantity." });
    }
    const client = await pool.connect().catch(next);
    if (!client) return;
    try {
      const outlets = await getActiveOutlets();
      const source = outlets.find((entry) => entry.id === outletId);
      const destination = input && outlets.find((entry) => entry.id === input.destinationOutletId);
      if (!source || (edit && ((input.transferType === "in" || input.destinationOutletId != null) && !destination))) {
        return response.status(409).json({ error: "Choose an active shop for this transfer." });
      }
      if (input?.transferType === "out" && destination?.id === outletId) {
        return response.status(400).json({ error: "Choose a destination other than the shop sending the stock." });
      }
      const targetId = input?.transferType === "in" ? destination.id : outletId;
      await client.query("BEGIN");
      const lists = new Map();
      for (const key of [...new Set([outletId, targetId])].sort()) lists.set(key, await readTransferLists(client, key));
      const original = lists.get(outletId);
      const target = lists.get(targetId);
      const current = original.pending.find((entry) => entry.id === id);
      const historyEntry = original.history.find((entry) => entry.id === id);
      if (!current || (historyEntry && historyEntry.status && historyEntry.status !== "Pending") || (current.revision ?? 0) !== revision) {
        await client.query("ROLLBACK");
        return response.status(409).json({ error: "This request was changed or is no longer pending. Refresh the list." });
      }
      let replacement = null;
      if (edit) {
        const product = target.products.find((entry) => entry.id === input.productId);
        if (!product || (input.transferType === "out" && input.quantity > Number(product.stock))) {
          await client.query("ROLLBACK");
          return response.status(409).json({ error: product ? "Not enough stock for this request." : "Item not found in this shop." });
        }
        if (target !== original && [...target.pending, ...target.history].some((entry) => entry.id === id)) {
          await client.query("ROLLBACK");
          return response.status(409).json({ error: "This request already exists at the destination." });
        }
        const { manufacturedDate, useByDate, shelfLife, labelTitle, ...prior } = current;
        replacement = { ...prior, ...transferDetails(input, product, destination), revision: revision + 1,
          updatedAt: new Date().toISOString(), updatedBy: actorFields(request.sessionUser).createdBy,
          updatedByUsername: request.sessionUser.username };
      }
      const replace = (rows, nextEntry) => {
        if (!nextEntry) return rows.filter((entry) => entry.id !== id);
        return rows.some((entry) => entry.id === id)
          ? rows.map((entry) => entry.id === id ? nextEntry : entry)
          : [nextEntry, ...rows];
      };
      const historyRow = replacement && { ...replacement, status: "Pending", acceptedAt: null, acceptedBy: null };
      const pending = replace(original.pending, target === original ? replacement : null);
      const history = replace(original.history, target === original ? historyRow : null);
      const writes = [[original.pendingKey, pending], [original.historyKey, history]];
      if (replacement && target !== original) writes.push([target.pendingKey, [replacement, ...target.pending]],
        [target.historyKey, [historyRow, ...target.history]]);
      await saveInventoryValues(client, writes);
      await client.query("COMMIT");
      await recordAuditLog(request.sessionUser, edit ? "stock-transfer.edit" : "stock-transfer.delete", id, {
        outletId, targetId, previous: current, replacement,
      }).catch((error) => console.warn("Could not record transfer audit:", error.message));
      return response.json({ pendingTransfers: pending, transferHistory: history, outletId: targetId, transfer: replacement });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  });
}

app.patch("/api/stock-transfers/:id", requireOwner, changePendingTransfer(true));
app.delete("/api/stock-transfers/:id", requireOwner, changePendingTransfer(false));

app.post("/api/stock-transfers/accept", requireAuth, serializeLocalCatalogWrite(async (request, response, next) => {
  const { transferId, revision = 0 } = request.body || {};
  const outletId = normalizeOutletId(request.body?.outletId);
  if (!outletAllowed(request.sessionUser, outletId)) return response.status(403).json({ error: "This cashier can only access their assigned outlet." });
  if (typeof transferId !== "string" || !transferId || !Number.isSafeInteger(revision) || revision < 0) {
    return response.status(400).json({ error: "A stock transfer is required." });
  }

  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    if (!(await getActiveOutlets()).some((outlet) => outlet.id === outletId)) {
      return response.status(409).json({ error: "This outlet is no longer active." });
    }
    await client.query("BEGIN");
    const { productsKey, pendingKey, historyKey, products, pending: pendingTransfers, history: transferHistory } =
      await readTransferLists(client, outletId);
    const transfer = pendingTransfers.find((entry) => entry.id === transferId);
    if (!transfer || transferHistory.some((entry) => entry.id === transferId && entry.status === "Accepted")) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "This transfer is no longer pending." });
    }
    if ((transfer.revision ?? 0) !== revision) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "This request was edited. Review the latest details before accepting." });
    }

    const product = products.find((entry) => entry.id === transfer.productId);
    const stock = Number(product?.stock);
    const quantity = Number(transfer.quantity);
    if (!product || !Number.isFinite(stock) || !Number.isFinite(quantity) || quantity <= 0 ||
        !["in", "out"].includes(transfer.transferType)) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "This transfer has invalid item or quantity details." });
    }
    const nextStock = stock + (transfer.transferType === "out" ? -quantity : quantity);
    if (nextStock < 0) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: `Only ${stock} ${product.unit} available in stock.` });
    }

    const nextProducts = products.map((entry) => entry.id === product.id
      ? { ...entry, stock: Number(nextStock.toFixed(2)) }
      : entry);
    const nextPending = pendingTransfers.filter((entry) => entry.id !== transferId);
    const accepted = {
      ...transfer,
      status: "Accepted",
      acceptedAt: new Date().toISOString(),
      acceptedBy: actorFields(request.sessionUser).createdBy,
      acceptedByUsername: request.sessionUser.username,
    };
    const nextHistory = transferHistory.some((entry) => entry.id === transferId)
      ? transferHistory.map((entry) => entry.id === transferId ? accepted : entry)
      : [accepted, ...transferHistory];
    const inventoryKey = getOutletStateKey(INVENTORY_KEY, outletId);
    const inventory = inventoryOps.normalizeInventory(await readInventoryLocked(client, inventoryKey, {}));
    if (transfer.transferType === "out") {
      inventory.batches = inventoryOps.reduceBatches(inventory.batches, products,
        [{ productId: product.id, amount: quantity }]).batches;
    } else if (isProfitLossDate(transfer.manufacturedDate) && isProfitLossDate(transfer.useByDate)) {
      inventory.batches = [...inventoryOps.batchesAtStock(inventory.batches, products), {
        id: `transfer:${transfer.id}`, productId: product.id, name: product.name, unit: product.unit, quantity,
        manufacturedDate: transfer.manufacturedDate, useByDate: transfer.useByDate,
      }];
    }
    await saveInventoryValues(client, [
      [productsKey, nextProducts], [pendingKey, nextPending], [historyKey, nextHistory], [inventoryKey, inventory],
    ]);
    await client.query("COMMIT");
    return response.json({ products: nextProducts, pendingTransfers: nextPending, transferHistory: nextHistory });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}));

function changeOutlet(action) {
  return serializeLocalCatalogWrite(async (request, response, next) => {
    const id = request.params.id;
    const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
    if (action !== "delete" && (!name || name.length > 80)) {
      return response.status(400).json({ error: "Enter an outlet name between 1 and 80 characters." });
    }
    if (action === "delete" && id === "main") {
      return response.status(400).json({ error: "The main outlet can be renamed but cannot be deleted." });
    }

    const client = await pool.connect();
    let outlet;
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO app_state (key, value, updated_at)
         VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (key) DO NOTHING`,
        [OUTLETS_KEY, JSON.stringify([MAIN_OUTLET])]
      );
      const result = await client.query("SELECT value FROM app_state WHERE key = $1 FOR UPDATE", [OUTLETS_KEY]);
      const outlets = withMainOutlet(result.rows[0]?.value);
      const index = outlets.findIndex((entry) => entry.id === id && !entry.archivedAt);
      if (action !== "create" && index < 0) {
        await client.query("ROLLBACK");
        return response.status(404).json({ error: "Outlet not found." });
      }
      if (action !== "delete" && outlets.some((entry) =>
        !entry.archivedAt && entry.id !== id && String(entry.name || entry.id).toLowerCase() === name.toLowerCase()
      )) {
        await client.query("ROLLBACK");
        return response.status(409).json({ error: "An outlet with this name already exists." });
      }

      if (action === "create") {
        const baseId = normalizeOutletId(name);
        let newId = baseId;
        for (let suffix = 2; outlets.some((entry) => entry.id === newId); suffix += 1) {
          newId = `${baseId}-${suffix}`;
        }
        outlet = { id: newId, name, createdAt: new Date().toISOString() };
        outlets.push(outlet);
      } else {
        outlet = { ...outlets[index], ...(action === "rename" ? { name } : { archivedAt: new Date().toISOString() }) };
        outlets[index] = outlet;
      }
      await client.query(
        `INSERT INTO app_state (key, value, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [OUTLETS_KEY, JSON.stringify(outlets)]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }

    try {
      await recordAuditLog(request.sessionUser, `outlet.${action}`, outlet.id, { name: outlet.name });
      return response.json({ ok: true, outlet });
    } catch (error) {
      return next(error);
    }
  }, () => OUTLETS_KEY);
}

app.post("/api/outlets", requireElevated, changeOutlet("create"));
app.patch("/api/outlets/:id", requireOwner, changeOutlet("rename"));
app.delete("/api/outlets/:id", requireOwner, changeOutlet("delete"));

function isProductPhoto(value) {
  return typeof value === "string" && value.length <= 18_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

function getProductPhotoIdentity(product) {
  const parts = [product.name, product.category, product.unit]
    .map((value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase());
  return parts.every(Boolean) ? JSON.stringify(parts) : "";
}

app.get("/api/product-photos", requireAuth, async (request, response, next) => {
  try {
    const outletId = normalizeOutletId(request.query.outletId);
    if (!outletAllowed(request.sessionUser, outletId)) return response.status(403).json({ error: "This cashier can only access their assigned outlet." });
    const outlets = await getActiveOutlets();
    const outletIds = [...new Set(["main", ...outlets.map((outlet) => normalizeOutletId(outlet.id || outlet.name)), outletId])];
    const catalogs = await Promise.all(outletIds.map((id) => getStateValue(getOutletStateKey("sweet-shop-pos:products", id))));
    const photoByIdentity = new Map();
    catalogs.forEach((products, index) => {
      if (outletIds[index] === outletId || !Array.isArray(products)) {
        return;
      }
      for (const product of products) {
        const identity = getProductPhotoIdentity(product);
        if (identity && isProductPhoto(product.photo)) {
          const previous = photoByIdentity.get(identity);
          photoByIdentity.set(identity, previous === undefined || previous === product.photo ? product.photo : "");
        }
      }
    });
    const products = catalogs[outletIds.indexOf(outletId)];
    const photos = (Array.isArray(products) ? products : [])
      .filter((product) => product.photo == null)
      .map((product) => [product.id, photoByIdentity.get(getProductPhotoIdentity(product))])
      .filter(([, photo]) => photo);
    response.setHeader("Cache-Control", "private, no-store");
    response.json({ photos: Object.fromEntries(photos) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/orders/complete", requireAuth, serializeLocalCatalogWrite(async (request, response) => {
  const draft = request.body?.order;
  const outletId = normalizeOutletId(request.body?.outletId || "main");
  if (!outletAllowed(request.sessionUser, outletId)) return response.status(403).json({ error: "This cashier can only bill at their assigned outlet." });
  if (!draft || !Array.isArray(draft.items) || !draft.items.length) {
    response.status(400).json({ ok: false, error: "Order payload is required." });
    return;
  }
  const client = await pool.connect();
  try {
    if (!(await getActiveOutlets()).some((outlet) => outlet.id === outletId)) {
      return response.status(409).json({ error: "This outlet is no longer active. Select another outlet before billing." });
    }
    await client.query("BEGIN");

    const productsKey = getOutletStateKey("sweet-shop-pos:products", outletId);
    const ordersKey = getOutletStateKey("sweet-shop-pos:orders", outletId);
    const products = await readInventoryLocked(client, productsKey, []);
    const orders = await readInventoryLocked(client, ordersKey, []);
    const sold = new Map();
    for (const item of draft.items) {
      if (!products.some(({ id }) => id === item?.id) || !Number.isFinite(item.quantity) || item.quantity <= 0) {
        throw new Error("Check the products and quantities in this bill.");
      }
      sold.set(item.id, (sold.get(item.id) || 0) + item.quantity);
    }
    const stockDeductions = [];

    const nextProducts = products.map((product) => {
      if (!sold.has(product.id)) return product;
      const stock = Number(product.stock);
      const soldQuantity = sold.get(product.id);
      if (!Number.isFinite(stock) || stock < soldQuantity) {
        throw new Error(`Insufficient stock for ${product.name}.`);
      }
      const next = Number((stock - soldQuantity).toFixed(2));
      stockDeductions.push({ productId: product.id, name: product.name, unit: product.unit, amount: inventoryOps.quantity(stock - next) });
      return {
        ...product,
        stock: next,
      };
    });
    const inventoryKey = getOutletStateKey(INVENTORY_KEY, outletId);
    const inventory = inventoryOps.normalizeInventory(await readInventoryLocked(client, inventoryKey, {}));
    const batchResult = inventoryOps.reduceBatches(inventory.batches, products, stockDeductions);

    const invoiceResult = await client.query("SELECT nextval('invoice_number_seq') AS value");
    const invoiceId = `INV-${String(invoiceResult.rows[0].value).padStart(4, "0")}`;
    const order = {
      ...draft,
      ...actorFields(request.sessionUser),
      outletId,
      invoiceId,
      stockDeductions,
      batchAllocations: batchResult.allocations,
      printOnce: true,
      createdAt: new Date().toISOString(),
    };
    const nextOrders = [order, ...orders];

    await saveInventoryValues(client, [[productsKey, nextProducts], [ordersKey, nextOrders],
      [inventoryKey, { ...inventory, batches: batchResult.batches }]]);

    const audit = client.query(
      `
        INSERT INTO audit_logs (actor_username, actor_role, action, target, details)
        VALUES ($1, $2, $3, $4, $5::jsonb)
      `,
      [
        request.sessionUser.username,
        request.sessionUser.role,
        "order.complete",
        invoiceId,
        JSON.stringify({
          total: order.total,
          paymentMethod: order.paymentMethod,
          itemCount: order.items.length,
          outletId,
        }),
      ]
    );
    if (USE_LOCAL_DB) await audit.catch((error) => console.warn("Could not record sale audit:", error.message));
    else await audit;

    await client.query("COMMIT");
    response.json({ ok: true, order, products: nextProducts, orders: nextOrders });
  } catch (error) {
    await client.query("ROLLBACK");
    response.status(400).json({ ok: false, error: error.message });
  } finally {
    client.release();
  }
}));

app.post("/api/orders/claim-print", requireAuth, async (request, response, next) => {
  try {
    const { invoiceId, mode } = request.body || {};
    const outletId = normalizeOutletId(request.body?.outletId || "main");
    if (!outletAllowed(request.sessionUser, outletId)) return response.status(403).json({ error: "This cashier can only print bills for their assigned outlet." });
    if (typeof invoiceId !== "string" || !["bill", "token"].includes(mode)) {
      return response.status(400).json({ error: "A bill or KOT and its invoice are required." });
    }
    const orders = (await getStateValue(getOutletStateKey("sweet-shop-pos:orders", outletId))) || [];
    const order = orders.find((entry) => entry.invoiceId === invoiceId);
    if (!order) {
      return response.status(404).json({ error: "Order not found." });
    }
    if (order.printOnce !== true) {
      return response.json({ claimed: false });
    }
    const key = `sweet-shop-pos:order-print:${outletId}:${invoiceId}:${mode}`;
    const result = await pool.query(
      `INSERT INTO app_state (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify({ requestedAt: new Date().toISOString(), user: request.sessionUser.username })]
    );
    return response.json({ claimed: result.rowCount === 1 });
  } catch (error) {
    next(error);
  }
});

app.get("*", (_request, response) => {
  response.sendFile(path.join(__dirname, "index.html"));
});

app.use((error, _request, response, _next) => {
  console.error(error);
  response.status(500).json({ ok: false, error: error.message || "Unexpected server error." });
});

let backupSchedulerStarted = false;

async function startServer() {
  await ensureSchema();
  logProductionWarnings();

  return new Promise((resolve, reject) => {
    const listener = app
      .listen(PORT, HOST, () => {
        console.log(`Sweet Shop POS server running on http://localhost:${PORT}`);
        getNetworkUrls().forEach((url) => console.log(`LAN access: ${url}`));
        if (!backupSchedulerStarted) {
          scheduleAutomaticBackups();
          backupSchedulerStarted = true;
        }
        resolve(listener);
      })
      .on("error", reject);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Failed to start server", error);
    process.exit(1);
  });
}

module.exports = {
  app,
  createBackupFile,
  ensureSchema,
  startServer,
};
