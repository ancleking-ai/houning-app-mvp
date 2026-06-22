import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const publicDir = path.join(root, "client/public/products");
const dbPath = path.join(root, "server/data/houning.db");

const EXTENSIONS = [".jpg", ".jpeg", ".webp", ".png"];

function resolveUrl(productId) {
  for (const ext of EXTENSIONS) {
    const file = path.join(publicDir, `${productId}${ext}`);
    if (fs.existsSync(file)) {
      return `/products/${productId}${ext}`;
    }
  }
  return `/products/${productId}.svg`;
}

if (!fs.existsSync(dbPath)) {
  console.error("Database not found. Run: npm run seed");
  process.exit(1);
}

const db = new Database(dbPath);
const products = db
  .prepare(`SELECT product_id, image_url FROM products ORDER BY product_id`)
  .all();

let changed = 0;
const update = db.prepare(
  `UPDATE products SET image_url = @image_url WHERE product_id = @product_id`
);

for (const row of products) {
  if (row.image_url && /^https?:\/\//i.test(row.image_url)) {
    continue;
  }
  const resolved = resolveUrl(row.product_id);
  if (resolved !== row.image_url) {
    update.run({ product_id: row.product_id, image_url: resolved });
    changed += 1;
    console.log(`${row.product_id}: ${resolved}`);
  }
}

const localFiles = fs.existsSync(publicDir)
  ? fs.readdirSync(publicDir).filter((name) =>
      EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext))
    )
  : [];

console.log(`\nLocal photos: ${localFiles.length} file(s) in client/public/products`);
console.log(`Updated image_url: ${changed} product(s)`);
db.close();
