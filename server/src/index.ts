import fs from "node:fs";
import { ensureDevAdminToken, loadEnvFiles } from "./loadEnv.js";
import { getDbPath, getTableCounts, runSchema, verifyUserSchema } from "./db/connection.js";
import { createApp, CLIENT_DIST_DIR, shouldServeStatic } from "./app.js";
import { startInventorySyncScheduler } from "./services/inventoryMock.js";
import { startClosingSpecialScheduler } from "./services/closingSpecialScheduler.js";
import { startMaintenanceScheduler } from "./services/complaintScheduler.js";

const PORT = Number(process.env.PORT) || 3001;

loadEnvFiles();
ensureDevAdminToken();

try {
  runSchema();
} catch (err) {
  console.error("\n[db] 启动失败:", err instanceof Error ? err.message : err);
  console.error("\n修复步骤:");
  console.error("  npm run rebuild:native");
  console.error("  npm run seed");
  console.error("  npm run dev\n");
  process.exit(1);
}

const schemaMissing = verifyUserSchema();
if (schemaMissing.length > 0) {
  console.error(
    `[db] users 表缺少字段: ${schemaMissing.join(", ")}。请停止服务后运行: npm run seed`
  );
}

if (!fs.existsSync(getDbPath())) {
  console.warn(
    "Warning: database not found. Run `npm run seed` from project root first."
  );
}

const staticEnabled = shouldServeStatic();
const staticDir = staticEnabled ? CLIENT_DIST_DIR : null;

if (staticEnabled && !fs.existsSync(CLIENT_DIST_DIR)) {
  console.warn(
    "Warning: client build not found. Run `npm run build` from project root first."
  );
}

const app = createApp({ staticDir: staticEnabled ? CLIENT_DIST_DIR : null });

const server = app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  if (staticEnabled && fs.existsSync(CLIENT_DIST_DIR)) {
    console.log(`Serving frontend from ${CLIENT_DIST_DIR}`);
  } else if (!staticEnabled) {
    console.log("Development mode: API only. Run client dev server separately.");
    console.log("  Member app: http://localhost:5173  (npm run dev:client or npm run dev)");
    console.log("  Do NOT open 5173 until dev:client is running.");
  }

  if (fs.existsSync(getDbPath())) {
    startInventorySyncScheduler();
    startMaintenanceScheduler();
    startClosingSpecialScheduler();
    try {
      const { products, recipes } = getTableCounts();
      if (products === 0) {
        console.warn(
          "\nWarning: products table is empty. Homepage will show no items."
        );
        console.warn("Fix: stop this server, then from project root run:");
        console.warn("  npm run rebuild:native   (if seed fails on Node version)");
        console.warn("  npm run seed");
        console.warn("Then start the server again.\n");
      } else {
        console.log(`Database ready: ${products} products, ${recipes} recipes`);
      }
    } catch {
      // ignore count errors during startup
    }
  }
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`\nError: port ${PORT} is already in use.`);
    console.error("Try one of the following:");
    console.error("  1. Stop the other process, then run npm run start again");
    console.error(
      "  2. Use another port (PowerShell): $env:PORT=3002; npm run start"
    );
    console.error(`  3. Find the process: netstat -ano | findstr :${PORT}`);
    console.error("     Then kill it: taskkill /PID <pid> /F\n");
    process.exit(1);
  }
  throw err;
});
