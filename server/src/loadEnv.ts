import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ENV = path.resolve(__dirname, "../../.env");
const CWD_ENV = path.resolve(process.cwd(), ".env");
const PARENT_ENV = path.resolve(process.cwd(), "../.env");

function applyEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const content = fs.readFileSync(filePath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function loadEnvFiles(): void {
  for (const filePath of [PROJECT_ENV, CWD_ENV, PARENT_ENV]) {
    applyEnvFile(filePath);
  }
}

// Dev fallback when .env is missing
export function ensureDevAdminToken(): void {
  if (!process.env.ADMIN_TOKEN?.trim() && process.env.NODE_ENV !== "production") {
    process.env.ADMIN_TOKEN = "houning-admin-dev";
    console.log("[env] ADMIN_TOKEN not set, using dev default houning-admin-dev");
  }
}
