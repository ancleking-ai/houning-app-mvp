/**
 * Stop dev servers, reinstall better-sqlite3 for current Node, verify load.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { stopDevServers } from "./stop-dev.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";
const nodeMajor = Number.parseInt(process.version.slice(1).split(".")[0], 10);
const sqliteDir = path.join(root, "node_modules", "better-sqlite3");

function run(args, { label, cwd = root } = {}) {
  if (label) {
    console.log(`[fix:native] ${label}…`);
  }
  const result = spawnSync(npmCmd, args, {
    cwd,
    stdio: "inherit",
    encoding: "utf-8",
  });
  return result.status ?? 1;
}

function runNodeGypRebuild() {
  const gyp = path.join(sqliteDir, "node_modules", "node-gyp", "bin", "node-gyp.js");
  const gypAlt = path.join(root, "node_modules", "node-gyp", "bin", "node-gyp.js");
  const gypBin = fs.existsSync(gyp) ? gyp : gypAlt;
  if (!fs.existsSync(gypBin)) {
    console.error("[fix:native] 未找到 node-gyp，将尝试 npm rebuild");
    return 1;
  }
  console.log("[fix:native] node-gyp rebuild…");
  const result = spawnSync(process.execPath, [gypBin, "rebuild", "--release"], {
    cwd: sqliteDir,
    stdio: "inherit",
    encoding: "utf-8",
  });
  return result.status ?? 1;
}

function verifySqlite() {
  const result = spawnSync(
    process.execPath,
    [
      "-e",
      "import('better-sqlite3').then(({ default: Database }) => { const db = new Database(':memory:'); db.close(); }).catch((e) => { console.error(e.message); process.exit(1); })",
    ],
    { cwd: root, stdio: "pipe", encoding: "utf-8" }
  );
  if (result.status !== 0) {
    const err = (result.stderr || result.stdout || "").trim();
    if (err) {
      console.error(err);
    }
  }
  return result.status === 0;
}

function removeSqliteModule() {
  if (!fs.existsSync(sqliteDir)) {
    return;
  }
  try {
    fs.rmSync(sqliteDir, { recursive: true, force: true });
    console.log("[fix:native] 已删除 node_modules/better-sqlite3");
  } catch (err) {
    console.warn(
      `[fix:native] 无法删除 better-sqlite3: ${err instanceof Error ? err.message : err}`
    );
  }
}

function printHelp() {
  console.error("\n若仍失败，在项目根目录执行彻底重装：");
  console.error("  Remove-Item -Recurse -Force node_modules");
  console.error("  npm install");
  console.error("  npm run fix:native\n");
  if (isWin && nodeMajor >= 24) {
    console.error("Windows + Node 24 建议改用 Node 22 LTS（见 .nvmrc）\n");
  }
}

console.log(`\n[fix:native] Node ${process.version}`);
console.log("[fix:native] 停止占用 3001/5173 的进程…");
stopDevServers();
await delay(1500);

if (verifySqlite()) {
  console.log("[fix:native] better-sqlite3 已就绪，无需重建\n");
  process.exit(0);
}

removeSqliteModule();

let ok = false;

if (run(["install", "better-sqlite3@12.11.1", "--foreground-scripts"], {
  label: "安装 better-sqlite3@12.11.1",
}) === 0 && verifySqlite()) {
  ok = true;
}

if (!ok) {
  removeSqliteModule();
  if (run(["install", "better-sqlite3@12.11.1", "--foreground-scripts"], {
    label: "重试安装 better-sqlite3",
  }) === 0 && verifySqlite()) {
    ok = true;
  }
}

if (!ok && fs.existsSync(sqliteDir)) {
  if (runNodeGypRebuild() === 0 && verifySqlite()) {
    ok = true;
  }
}

if (!ok) {
  console.error("\n[fix:native] 安装/编译失败。");
  printHelp();
  process.exit(1);
}

console.log("[fix:native] 完成！请运行:");
console.log("  npm run seed");
console.log("  npm run dev\n");
