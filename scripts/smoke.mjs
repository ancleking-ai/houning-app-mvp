/**
 * Smoke test against a running server (default http://127.0.0.1:3001).
 */
const port = process.env.PORT || "3001";
const base = process.env.SMOKE_BASE_URL || `http://127.0.0.1:${port}`;

const checks = [
  { name: "health", url: `${base}/health`, expect: (body) => body.status === "ok" && body.db === true },
  {
    name: "products",
    url: `${base}/api/v1/products`,
    expect: (body) => typeof body.total === "number" && body.total > 0 && Array.isArray(body.groups),
  },
  {
    name: "recipes",
    url: `${base}/api/v1/recipes`,
    expect: (body) => Array.isArray(body.recipes) && body.recipes.length > 0,
  },
];

let failed = 0;

for (const check of checks) {
  process.stdout.write(`[smoke] ${check.name}… `);
  try {
    const res = await fetch(check.url, { signal: AbortSignal.timeout(8000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !check.expect(body)) {
      console.log("FAIL");
      console.error(`  ${check.url} → HTTP ${res.status}`, body);
      failed += 1;
      continue;
    }
    console.log("ok");
  } catch (err) {
    console.log("FAIL");
    console.error(`  ${check.url} →`, err instanceof Error ? err.message : err);
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\n[smoke] ${failed} check(s) failed\n`);
  process.exit(1);
}

console.log("\n[smoke] 全部通过\n");
