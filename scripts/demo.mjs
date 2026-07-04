/**
 * Pilot / demo: build client, start production server, wait for health, run smoke.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";
const port = process.env.PORT || "3001";
const healthUrl = `http://127.0.0.1:${port}/health`;
const dbPath = path.join(root, "server", "data", "houning.db");
const distPath = path.join(root, "client", "dist");

function runSync(label, command) {
  console.log(`\n[demo] ${label}…`);
  const result = spawnSync(command, {
    cwd: root,
    stdio: "inherit",
    shell: isWin,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function verifySqlite() {
  const result = spawnSync(
    process.execPath,
    [
      "-e",
      "import('better-sqlite3').then(({ default: Database }) => { const db = new Database(':memory:'); db.close(); }).catch(() => process.exit(1))",
    ],
    { cwd: root, stdio: "ignore" }
  );
  return result.status === 0;
}

async function waitForHealth(maxMs = 60_000) {
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        const body = await res.json().catch(() => ({}));
        if (body.db === true && (body.products ?? 0) > 0) {
          return body;
        }
      }
    } catch {
      // retry
    }
    await delay(500);
  }
  return null;
}

if (!verifySqlite()) {
  console.error("\n[demo] better-sqlite3 不可用，请先运行: npm run fix:native\n");
  process.exit(1);
}

if (!fs.existsSync(dbPath)) {
  console.error("\n[demo] 未找到数据库 server/data/houning.db");
  console.error("请先运行: npm run seed\n");
  process.exit(1);
}

runSync("构建前端", isWin ? "npm run build" : `${npmCmd} run build`);

if (!fs.existsSync(distPath)) {
  console.error("\n[demo] client/dist 不存在，构建失败\n");
  process.exit(1);
}

console.log("\n[demo] 启动生产服务 (单端口 " + port + ")…\n");
const server = spawn(isWin ? "npm run start" : npmCmd, isWin ? [] : ["run", "start"], {
  cwd: root,
  stdio: "inherit",
  shell: isWin,
  env: { ...process.env, NODE_ENV: "production", FORCE_COLOR: "1" },
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  if (!server.killed) {
    server.kill(isWin ? undefined : "SIGTERM");
  }
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

server.on("exit", (code) => {
  if (!shuttingDown) {
    shutdown(code ?? 1);
  }
});

void (async () => {
  const health = await waitForHealth();
  if (!health) {
    console.error("\n[demo] 服务未在 60s 内就绪:", healthUrl);
    shutdown(1);
    return;
  }

  const smoke = spawnSync(isWin ? "npm run smoke" : npmCmd, isWin ? [] : ["run", "smoke"], {
    cwd: root,
    stdio: "inherit",
    shell: isWin,
    env: { ...process.env, PORT: port },
  });
  if (smoke.status !== 0) {
    shutdown(smoke.status ?? 1);
    return;
  }

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  厚宁生活超市 · 试点演示模式（单端口）");
  console.log("  会员端:   http://localhost:" + port);
  console.log("  店长登录: http://localhost:" + port + "/admin/login");
  console.log("  健康检查: " + healthUrl);
  console.log("  商品数:   " + health.products);
  console.log("");
  console.log("  开发调试请用: npm run dev  (5173 + 3001)");
  console.log("  提交前检查:   npm run release");
  console.log("  Ctrl+C 停止服务");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
})();
