/**
 * 下载商品摄影图到 client/public/products/{id}.jpg
 * 来源：Lorem Picsum（https://picsum.photos）演示用随机摄影图
 * 每商品固定 seed，同 ID 始终同一张图
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "client/public/products");
const CSV_PATH = path.join(ROOT, "seed_data/products.csv");
const ATTRIBUTION_PATH = path.join(OUT_DIR, "ATTRIBUTION.txt");

const PRODUCTS = {
  P001: "napa-cabbage",
  P002: "potato",
  P003: "tomato",
  P004: "cucumber",
  P005: "green-beans",
  P006: "eggplant",
  P007: "bell-pepper",
  P008: "carrot",
  P009: "spinach",
  P010: "chives",
  P011: "scallion",
  P012: "ginger",
  P013: "garlic",
  P014: "winter-melon",
  P015: "luffa",
  P016: "tofu",
  P017: "noodles",
  P018: "egg",
  P019: "pork-belly",
  P020: "pork-loin",
  P021: "ground-pork",
  P022: "beef",
  P023: "chicken-leg",
  P024: "chicken-breast",
  P025: "pork-ribs",
  P026: "sea-bass",
  P027: "hairtail-fish",
  P028: "shrimp",
  P029: "dumpling-wrapper",
  P030: "flour",
  P031: "rice",
  P032: "cooking-oil",
  P033: "soy-sauce",
  P034: "dark-soy",
  P035: "salt",
  P036: "sugar",
  P037: "vinegar",
  P038: "cooking-wine",
  P039: "oyster-sauce",
  P040: "doubanjiang",
  P041: "star-anise",
  P042: "sichuan-pepper",
  P043: "green-onion",
  P044: "cilantro",
  P045: "wood-ear",
  P046: "vermicelli",
  P047: "tofu-skin",
  P048: "shiitake",
  P049: "kelp",
  P050: "kung-pao",
  P051: "yuxiang-pork",
  P052: "stir-fry-veg",
  P053: "dumplings",
  P054: "meatball",
  P055: "sausage",
  P056: "corn",
  P057: "mushroom",
  P058: "celery",
  P059: "onion",
  P060: "pumpkin",
};

function readProducts() {
  const lines = fs.readFileSync(CSV_PATH, "utf-8").trim().split(/\r?\n/);
  return lines.slice(1).map((line) => {
    const [product_id, product_name] = line.split(",");
    return { product_id, product_name };
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadPhoto(productId, seed) {
  const url = `https://picsum.photos/seed/houning-${productId}-${seed}/480/360.jpg`;
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "houning-app-mvp/1.0" },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 2048) {
    throw new Error("file too small");
  }
  return buffer;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const rows = readProducts();
  let ok = 0;
  let fail = 0;

  for (const row of rows) {
    const seed = PRODUCTS[row.product_id] ?? row.product_name;
    const dest = path.join(OUT_DIR, `${row.product_id}.jpg`);
    process.stdout.write(`${row.product_id} ${row.product_name} … `);
    try {
      const buffer = await downloadPhoto(row.product_id, seed);
      fs.writeFileSync(dest, buffer);
      console.log("ok");
      ok += 1;
    } catch (err) {
      console.log(`fail (${err instanceof Error ? err.message : err})`);
      fail += 1;
    }
    await sleep(250);
  }

  fs.writeFileSync(
    ATTRIBUTION_PATH,
    `厚宁超市 MVP 商品图来源说明
来源：Lorem Picsum (https://picsum.photos) — 演示用摄影图
每商品按 product_id 固定 seed，生成时间：${new Date().toISOString()}
正式环境请替换为自有商品摄影图。
`,
    "utf-8"
  );

  console.log(`\nDone: ${ok} ok, ${fail} failed`);
  console.log("Run: npm run sync:product-images");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
