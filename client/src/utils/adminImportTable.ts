export type ImportKind = "products" | "recipes" | "recipe_ingredients";

export interface ImportColumnDef {
  key: string;
  label: string;
  required?: boolean;
  hint?: string;
  placeholder?: string;
}

export const IMPORT_KIND_LABEL: Record<ImportKind, string> = {
  products: "商品",
  recipes: "菜谱",
  recipe_ingredients: "菜谱用了哪些商品",
};

export const IMPORT_KIND_DESC: Record<ImportKind, string> = {
  products: "一次录入多个商品的价格、货架位置等",
  recipes: "一次录入多个菜谱的名称、做法步骤等",
  recipe_ingredients: "把菜谱和商品对应起来（需先有商品和菜谱）",
};

export const IMPORT_COLUMNS: Record<ImportKind, ImportColumnDef[]> = {
  products: [
    {
      key: "product_id",
      label: "商品编号",
      required: true,
      hint: "如 P001，可与「商品」页显示的下一个编号一致",
      placeholder: "P001",
    },
    {
      key: "product_name",
      label: "商品名称",
      required: true,
      placeholder: "西红柿",
    },
    {
      key: "category",
      label: "分类",
      placeholder: "蔬菜",
    },
    {
      key: "shelf_zone",
      label: "货架区域",
      required: true,
      placeholder: "蔬菜区",
    },
    {
      key: "unit",
      label: "单位",
      placeholder: "斤",
    },
    {
      key: "is_on_sale",
      label: "是否特价",
      hint: "填「是」或「否」，默认否",
      placeholder: "否",
    },
    {
      key: "price",
      label: "售价（元）",
      placeholder: "3.5",
    },
    {
      key: "list_price",
      label: "原价（元）",
      placeholder: "4.5",
    },
  ],
  recipes: [
    {
      key: "recipe_id",
      label: "菜谱编号",
      required: true,
      placeholder: "R001",
    },
    {
      key: "recipe_name",
      label: "菜谱名称",
      required: true,
      placeholder: "番茄炒蛋",
    },
    {
      key: "category_tags",
      label: "标签",
      hint: "多个标签用 | 分隔，如 家常菜|快手菜",
      placeholder: "家常菜",
    },
    {
      key: "base_servings",
      label: "几人份",
      placeholder: "2",
    },
    {
      key: "cooking_time_minutes",
      label: "烹饪时间（分钟）",
      placeholder: "15",
    },
    {
      key: "difficulty",
      label: "难度",
      placeholder: "简单",
    },
    {
      key: "steps",
      label: "做法步骤",
      required: true,
      placeholder: "1. 打蛋。2. 下锅炒。",
    },
  ],
  recipe_ingredients: [
    {
      key: "recipe_id",
      label: "菜谱编号",
      required: true,
      placeholder: "R001",
    },
    {
      key: "product_id",
      label: "商品编号",
      required: true,
      placeholder: "P001",
    },
    {
      key: "quantity_per_base_serving",
      label: "每人份用量",
      required: true,
      placeholder: "0.5",
    },
    {
      key: "unit",
      label: "单位",
      placeholder: "个",
    },
  ],
};

export type ImportTableRow = Record<string, string>;

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

export function parseCsvToRows(csv: string): ImportTableRow[] {
  const normalized = csv.replace(/^\uFEFF/, "").trim();
  if (!normalized) return [];

  const lines = normalized.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((header) => header.trim());
  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const row: ImportTableRow = {};
    headers.forEach((header, index) => {
      row[header] = (cells[index] ?? "").trim();
    });
    return row;
  });
}

export function createEmptyRow(kind: ImportKind): ImportTableRow {
  const row: ImportTableRow = {};
  for (const column of IMPORT_COLUMNS[kind]) {
    row[column.key] = "";
  }
  return row;
}

export function createDefaultRows(kind: ImportKind, count = 3): ImportTableRow[] {
  return Array.from({ length: count }, () => createEmptyRow(kind));
}

export function rowsToCsv(kind: ImportKind, rows: ImportTableRow[]): string {
  const columns = IMPORT_COLUMNS[kind];
  const header = columns.map((column) => column.key).join(",");
  const dataLines = rows
    .filter((row) => columns.some((column) => row[column.key]?.trim()))
    .map((row) =>
      columns.map((column) => escapeCsvField(row[column.key]?.trim() ?? "")).join(",")
    );
  return [header, ...dataLines].join("\n");
}

export function rowsFromCsv(kind: ImportKind, csv: string): ImportTableRow[] {
  const parsed = parseCsvToRows(csv);
  const columns = IMPORT_COLUMNS[kind];
  if (parsed.length === 0) {
    return createDefaultRows(kind);
  }
  return parsed.map((row) => {
    const normalized = createEmptyRow(kind);
    for (const column of columns) {
      normalized[column.key] = row[column.key] ?? "";
    }
    return normalized;
  });
}

export function countFilledRows(kind: ImportKind, rows: ImportTableRow[]): number {
  const columns = IMPORT_COLUMNS[kind];
  return rows.filter((row) =>
    columns.some((column) => row[column.key]?.trim())
  ).length;
}

export function downloadCsvTemplate(
  kind: ImportKind,
  templateCsv: string,
  filename?: string
): void {
  const blob = new Blob(["\uFEFF", templateCsv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename ?? `厚宁_${IMPORT_KIND_LABEL[kind]}_导入模板.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
