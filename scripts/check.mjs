/**
 * CI / pre-push: TypeScript + recommendation fixture tests.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";

function run(label, command) {
  console.log(`\n[check] ${label}…`);
  const result = spawnSync(command, {
    cwd: root,
    stdio: "inherit",
    shell: isWin,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run("server tsc", "npm run check:types --workspace=server");
run("client tsc", "npm run check:types --workspace=client");
run("recommendation fixtures", "npm run test:recommend --workspace=server");

console.log("\n[check] 全部通过\n");
