/**
 * Stop dev servers that hold port 3001/5173 or lock better-sqlite3 on Windows.
 */
import { execSync } from "node:child_process";

const isWin = process.platform === "win32";
const ports = [3001, 5173];

function killPortWin(port) {
  try {
    const out = execSync(`netstat -ano | findstr :${port}`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.includes("LISTENING")) {
        continue;
      }
      const parts = trimmed.split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && /^\d+$/.test(pid) && pid !== "0") {
        pids.add(pid);
      }
    }
    for (const pid of pids) {
      try {
        execSync(`taskkill /PID ${pid} /F /T`, { stdio: "ignore" });
        console.log(`[stop-dev] 已结束占用 :${port} 的进程 PID ${pid}`);
      } catch {
        // already gone
      }
    }
  } catch {
    // no listeners
  }
}

function killPortUnix(port) {
  try {
    execSync(`lsof -ti:${port} | xargs -r kill -9`, { stdio: "ignore" });
  } catch {
    // none
  }
}

export function stopDevServers() {
  for (const port of ports) {
    if (isWin) {
      killPortWin(port);
    } else {
      killPortUnix(port);
    }
  }
}

if (process.argv[1]?.endsWith("stop-dev.mjs")) {
  stopDevServers();
  console.log("[stop-dev] 完成");
}
