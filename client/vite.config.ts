import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, "");
  const apiTarget = env.VITE_DEV_API_TARGET || "http://127.0.0.1:3001";

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("error", (_err, _req, res) => {
              if (!res || res.headersSent) {
                return;
              }
              res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
              res.end(
                JSON.stringify({
                  error:
                    "后端未启动或无法连接。请在项目根目录运行: npm run dev（会自动启动前后端）",
                })
              );
            });
          },
        },
        "/health": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
