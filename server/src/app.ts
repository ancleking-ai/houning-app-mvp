import express, { type Express, type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getTableCounts } from "./db/connection.js";
import { PUBLIC_PRODUCTS_DIR } from "./utils/productImagePath.js";
import { PUBLIC_RECIPES_DIR } from "./utils/entityImage.js";
import { PUBLIC_POSTS_DIR } from "./utils/postImage.js";
import { PUBLIC_CHAT_DIR } from "./utils/chatImage.js";
import recipesRouter from "./routes/recipes.js";
import productsRouter from "./routes/products.js";
import usersRouter from "./routes/users.js";
import shoppingListRouter from "./routes/shoppingList.js";
import householdsRouter from "./routes/households.js";
import inventoryRouter from "./routes/inventory.js";
import notificationsRouter from "./routes/notifications.js";
import authRouter from "./routes/auth.js";
import membersRouter from "./routes/members.js";
import analyticsRouter from "./routes/analytics.js";
import adminRouter from "./routes/admin.js";
import plazaRouter from "./routes/plaza.js";
import posRouter from "./routes/pos.js";
import mealPlansRouter from "./routes/mealPlans.js";
import assistantRouter from "./routes/assistant.js";
import complaintsRouter from "./routes/complaints.js";
import promotionsRouter from "./routes/promotions.js";
import foodRemindersRouter from "./routes/foodReminders.js";
import groupBuysRouter from "./routes/groupBuys.js";
import priceWatchesRouter from "./routes/priceWatches.js";
import ordersRouter from "./routes/orders.js";
import cashRewardsRouter from "./routes/cashRewards.js";
import careSavingsRouter from "./routes/careSavings.js";
import elderModeRouter from "./routes/elderMode.js";
import { optionalAuth } from "./middleware/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const CLIENT_DIST_DIR = path.resolve(__dirname, "../../client/dist");

export function resolveStaticDir(): string | null {
  if (!fs.existsSync(CLIENT_DIST_DIR)) {
    return null;
  }
  return CLIENT_DIST_DIR;
}

export function shouldServeStatic(): boolean {
  return (
    process.env.NODE_ENV === "production" || process.env.SERVE_STATIC === "true"
  );
}

function setupStatic(app: Express, staticDir: string): void {
  app.use(express.static(staticDir, { index: false }));

  app.get("*", (req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) {
      next();
      return;
    }
    res.sendFile(path.join(staticDir, "index.html"), (err) => {
      if (err) {
        next(err);
      }
    });
  });
}

export function createApp(options?: { staticDir?: string | null }) {
  const app = express();

  app.use(express.json({ limit: "5mb" }));

  // 店长上传的图片保存在 public，生产环境优先从此目录提供
  app.use("/products", express.static(PUBLIC_PRODUCTS_DIR));
  app.use("/recipes", express.static(PUBLIC_RECIPES_DIR));
  app.use("/posts", express.static(PUBLIC_POSTS_DIR));
  app.use("/chat", express.static(PUBLIC_CHAT_DIR));

  app.get("/health", (_req, res) => {
    try {
      const { products } = getTableCounts();
      res.json({ status: "ok", db: true, products });
    } catch (err) {
      res.status(503).json({
        status: "error",
        db: false,
        error: err instanceof Error ? err.message : "database unavailable",
      });
    }
  });

  const api = express.Router();
  api.use(optionalAuth);
  api.use("/auth", authRouter);
  api.use("/members", membersRouter);
  api.use("/analytics", analyticsRouter);
  api.use("/admin", adminRouter);
  api.use("/plaza", plazaRouter);
  api.use("/pos", posRouter);
  api.use("/meal-plans", mealPlansRouter);
  api.use("/recipes", recipesRouter);
  api.use("/products", productsRouter);
  api.use("/users", usersRouter);
  api.use("/shopping-list", shoppingListRouter);
  api.use("/orders", ordersRouter);
  api.use("/households", householdsRouter);
  api.use("/inventory", inventoryRouter);
  api.use("/notifications", notificationsRouter);
  api.use("/assistant", assistantRouter);
  api.use("/complaints", complaintsRouter);
  api.use("/price-watches", priceWatchesRouter);
  api.use("/group-buys", groupBuysRouter);
  api.use("/food-reminders", foodRemindersRouter);
  api.use("/promotions", promotionsRouter);
  api.use("/cash-rewards", cashRewardsRouter);
  api.use("/care-savings", careSavingsRouter);
  api.use("/elder-mode", elderModeRouter);
  app.use("/api/v1", api);

  const staticDir =
    options?.staticDir !== undefined ? options.staticDir : resolveStaticDir();

  if (staticDir && shouldServeStatic()) {
    setupStatic(app, staticDir);
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error("[API Error]", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Internal Server Error",
    });
  });

  return app;
}
