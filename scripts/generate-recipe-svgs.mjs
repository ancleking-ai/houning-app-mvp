import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "../client/public/recipes");

const RECIPES = {
  R001: { emoji: "🥬", hue: 95, name: "白菜炖豆腐" },
  R002: { emoji: "🍅", hue: 8, name: "西红柿炒鸡蛋" },
  R003: { emoji: "🥩", hue: 350, name: "猪肉炖粉条" },
  R004: { emoji: "🐟", hue: 200, name: "清蒸鲈鱼" },
  R005: { emoji: "🥒", hue: 130, name: "丝瓜炒鸡蛋" },
  R006: { emoji: "🥟", hue: 45, name: "韭菜鸡蛋饺子" },
  R007: { emoji: "🍗", hue: 25, name: "宫保鸡丁" },
  R008: { emoji: "🍲", hue: 210, name: "冬瓜排骨汤" },
  R009: { emoji: "🥓", hue: 340, name: "鱼香肉丝" },
  R010: { emoji: "🥓", hue: 355, name: "蒜苗炒腊肉" },
  R011: { emoji: "🥔", hue: 35, name: "土豆炖牛肉" },
  R012: { emoji: "🥬", hue: 145, name: "菠菜鸡蛋汤" },
  R013: { emoji: "🫑", hue: 115, name: "青椒炒肉丝" },
  R014: { emoji: "🍗", hue: 30, name: "香菇蒸鸡腿" },
  R015: { emoji: "🥚", hue: 50, name: "五香茶叶蛋" },
  R016: { emoji: "🥕", hue: 28, name: "炒三丝" },
  R017: { emoji: "🌽", hue: 48, name: "玉米排骨汤" },
  R018: { emoji: "🥬", hue: 100, name: "清炒油菜" },
  R019: { emoji: "🥒", hue: 125, name: "木须肉" },
  R020: { emoji: "🎃", hue: 32, name: "南瓜小米粥" },
  R021: { emoji: "🍱", hue: 18, name: "宫保鸡丁(快手版)" },
  R022: { emoji: "🍱", hue: 340, name: "鱼香肉丝(快手版)" },
  R023: { emoji: "🥗", hue: 135, name: "快手蔬菜大杂烩" },
  R024: { emoji: "🥟", hue: 42, name: "冬季水饺套餐" },
  R025: { emoji: "🍡", hue: 22, name: "香煎丸子时蔬" },
};

function svg({ id, emoji, hue, name }) {
  const c1 = `hsl(${hue} 55% 42%)`;
  const c2 = `hsl(${hue} 45% 32%)`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300" role="img" aria-label="${name}">
  <defs>
    <linearGradient id="bg-${id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="300" fill="url(#bg-${id})"/>
  <circle cx="200" cy="118" r="72" fill="rgba(255,255,255,0.12)"/>
  <text x="200" y="138" font-size="72" text-anchor="middle">${emoji}</text>
  <text x="200" y="252" fill="#fff" font-size="26" font-weight="600" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif">${name}</text>
</svg>`;
}

fs.mkdirSync(outDir, { recursive: true });

for (const [id, meta] of Object.entries(RECIPES)) {
  fs.writeFileSync(
    path.join(outDir, `${id}.svg`),
    svg({ id, ...meta }),
    "utf-8"
  );
}

fs.writeFileSync(
  path.join(outDir, "default.svg"),
  svg({ id: "default", emoji: "🍳", hue: 145, name: "家常菜谱" }),
  "utf-8"
);

console.log(`Generated ${Object.keys(RECIPES).length + 1} recipe SVGs in ${outDir}`);
