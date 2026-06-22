/**
 * Warn when Vite starts without a healthy backend (non-blocking).
 */
const port = process.env.PORT || "3001";
const healthUrl = `http://127.0.0.1:${port}/health`;

try {
  const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
  if (res.ok) {
    process.exit(0);
  }
} catch {
  // fall through
}

console.warn("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.warn("⚠️  后端 API 未就绪 (http://127.0.0.1:" + port + ")");
console.warn("   页面会出现「加载失败 / 无法连接后端 / 登录失败」");
console.warn("");
console.warn("   推荐（一条命令启前后端）:");
console.warn("     npm run dev");
console.warn("");
console.warn("   或分开两个终端:");
console.warn("     终端1: npm run dev:server   ← 先启动");
console.warn("     终端2: npm run dev:client   ← 再启动");
console.warn("");
console.warn("   会员端请访问: http://localhost:5173");
console.warn("   不要只开 dev:server 后访问 5173（会连接被拒绝）");
console.warn("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
