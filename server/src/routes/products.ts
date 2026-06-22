import { Router } from "express";
import {
  listAllProducts,
  listOnSaleProducts,
  listProductsGrouped,
  searchProductsGrouped,
} from "../services/products.js";
import { getSaleUpdatedAtLabel } from "../services/saleUpdatedAt.js";
import { SPEND_PROMO_TIERS, formatPromoBannerText } from "../constants/promotions.js";

const router = Router();

router.get("/", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const groups = q ? searchProductsGrouped(q) : listProductsGrouped();
  const total = listAllProducts().length;
  res.json({
    groups,
    query: q || undefined,
    total,
    seeded: total >= 60,
    promotions: {
      tiers: SPEND_PROMO_TIERS,
      banner: formatPromoBannerText(),
    },
  });
});

router.get("/on-sale", (_req, res) => {
  res.json({
    products: listOnSaleProducts(),
    sale_updated_at: getSaleUpdatedAtLabel(),
  });
});

router.get("/all", (_req, res) => {
  res.json({ products: listAllProducts() });
});

export default router;
