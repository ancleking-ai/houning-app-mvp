/**
 * Start backend first, wait until healthy, then start Vite.
 */
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";
const port = process.env.PORT || "3001";
const healthUrl = `http://127.0.0.1:${port}/health`;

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

function spawnNpm(script) {
  // Windows: npm.cmd 需 shell，否则 Node 22 可能 spawn EINVAL
  return spawn(isWin ? `npm run ${script}` : npmCmd, isWin ? [] : ["run", script], {
    cwd: root,
    stdio: "inherit",
    shell: isWin,
    env: { ...process.env, FORCE_COLOR: "1" },
  });
}

async function waitForBackend(maxMs = 60_000) {
  const deadline = Date.now() + maxMs;
  let lastError = "连接被拒绝";

  while (Date.now() < deadline) {
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(2000) });
      if (res.ok) {
        const body = await res.json().catch(() => ({}));
        if (body.db === true) {
          return true;
        }
        lastError =
          body.db === false
            ? "数据库未就绪"
            : "端口被旧服务占用（/health 无 db 字段），请先运行 npm run stop:dev";
      } else {
        lastError = `HTTP ${res.status}`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await delay(500);
  }

  console.error(`\n[dev] 后端在 ${maxMs / 1000}s 内未就绪 (${healthUrl})`);
  console.error(`[dev] 最后错误: ${lastError}`);
  console.error("\n请尝试:");
  console.error("  npm run fix:native    # 停止占用进程 + 重建 sqlite");
  console.error("  npm run seed");
  console.error("  npm run dev\n");
  return false;
}

if (!verifySqlite()) {
  console.error("\n[dev] better-sqlite3 与当前 Node 版本不匹配。");
  console.error(`[dev] 当前 Node: ${process.version}`);
  const major = Number.parseInt(process.version.slice(1).split(".")[0], 10);
  if (process.platform === "win32" && major >= 24) {
    console.error("\nWindows + Node 24 建议改用 Node 22 LTS（见项目根目录 .nvmrc）:");
    console.error("  安装 Node 22 → 重开终端 → node -v 确认 v22.x");
  }
  console.error("\n请先运行:");
  console.error("  npm run fix:native");
  console.error("  npm run seed");
  console.error("  npm run dev\n");
  process.exit(1);
}

const children = [];
let serverReady = false;
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill(isWin ? undefined : "SIGTERM");
    }
  }
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

console.log(`\n[dev] 启动后端 (端口 ${port})…`);
const server = spawnNpm("dev:server");
children.push(server);

server.on("exit", (code) => {
  if (shuttingDown) {
    return;
  }
  if (!serverReady) {
    console.error(`\n[dev] 后端启动失败 (code ${code ?? "unknown"})`);
    console.error("[dev] 常见原因: better-sqlite3 不匹配 → npm run fix:native\n");
    shutdown(code || 1);
    return;
  }
  if (code && code !== 0) {
    console.error(`\n[dev] 后端异常退出 (code ${code})`);
    shutdown(code);
  }
});

const ready = await waitForBackend();
if (!ready) {
  shutdown(1);
}

serverReady = true;
console.log("[dev] 后端已就绪，启动前端 (端口 5173)…\n");
const client = spawnNpm("dev:client");
children.push(client);

client.on("exit", (code) => shutdown(code ?? 0));

void (async () => {
  await delay(4000);
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("  厚宁生活超市 · 开发环境");
  console.log("  会员端:   http://localhost:5173");
  console.log("  店长登录: http://localhost:5173/admin/login");
  console.log("  后端 API: http://127.0.0.1:" + port + "/health");
  console.log("");
  console.log("  请用 5173 访问 App；仅 dev:server 时 5173 无法打开");
  console.log("  提交前可运行: npm run check");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
})();
