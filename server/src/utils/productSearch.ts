import { pinyin } from "pinyin-pro";

interface SearchableProduct {
  product_name: string;
  category: string | null;
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

function getPinyinIndex(text: string): {
  full: string;
  initials: string;
  syllables: string[];
} {
  const syllables = pinyin(text, { toneType: "none", type: "array" }).map((item) =>
    item.toLowerCase()
  );

  return {
    full: syllables.join(""),
    initials: syllables.map((item) => item[0] ?? "").join(""),
    syllables,
  };
}

function textMatchesPinyin(text: string, query: string): boolean {
  if (!text) {
    return false;
  }

  const index = getPinyinIndex(text);
  const q = query.replace(/\s/g, "");

  if (index.full.includes(q)) {
    return true;
  }

  if (index.initials.includes(q)) {
    return true;
  }

  if (index.syllables.some((syllable) => syllable.startsWith(q))) {
    return true;
  }

  return false;
}

export function matchesProductSearch(
  product: SearchableProduct,
  rawQuery: string
): boolean {
  const query = normalizeQuery(rawQuery);
  if (!query) {
    return true;
  }

  const name = product.product_name;
  const category = product.category ?? "";

  if (name.toLowerCase().includes(query) || category.toLowerCase().includes(query)) {
    return true;
  }

  if (textMatchesPinyin(name, query)) {
    return true;
  }

  if (textMatchesPinyin(category, query)) {
    return true;
  }

  return false;
}
