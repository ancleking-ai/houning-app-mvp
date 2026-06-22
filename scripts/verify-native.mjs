/**
 * Verify better-sqlite3 loads for the current Node version.
 * Does NOT rebuild during postinstall (nested npm install breaks native builds).
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function verify() {
  const result = spawnSync(
    process.execPath,
    [
      "-e",
      "import('better-sqlite3').then(({ default: Database }) => { const db = new Database(':memory:'); db.close(); }).catch((e) => { console.error(e.message); process.exit(1); })",
    ],
    { cwd: root, stdio: "pipe", encoding: "utf-8" }
  );
  return result.status === 0;
}

if (verify()) {
  process.exit(0);
}

console.warn("\n[postinstall] better-sqlite3 尚未就绪（Node 切换后常见）");
console.warn("[postinstall] 请运行: npm run fix:native\n");
process.exit(0);
