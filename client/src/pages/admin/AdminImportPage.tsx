import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AdminApiError, adminApi } from "../../api/admin";
import AdminImportTableEditor from "../../components/admin/AdminImportTableEditor";
import type { ImportResult } from "../../types/api";
import {
  IMPORT_KIND_DESC,
  IMPORT_KIND_LABEL,
  type ImportKind,
  type ImportTableRow,
  countFilledRows,
  createDefaultRows,
  downloadCsvTemplate,
  rowsFromCsv,
  rowsToCsv,
} from "../../utils/adminImportTable";

type ImportMode = "table" | "file";

const KIND_OPTIONS: ImportKind[] = ["products", "recipes", "recipe_ingredients"];

export default function AdminImportPage() {
  const [mode, setMode] = useState<ImportMode>("table");
  const [kind, setKind] = useState<ImportKind>("products");
  const [tableRows, setTableRows] = useState<ImportTableRow[]>(() =>
    createDefaultRows("products")
  );
  const [fileCsv, setFileCsv] = useState("");
  const [upsert, setUpsert] = useState(true);
  const [replaceIngredients, setReplaceIngredients] = useState(false);
  const [templates, setTemplates] = useState<Record<string, string>>({});
  const [shelfZones, setShelfZones] = useState<string[]>([]);
  const [nextProductId, setNextProductId] = useState("");
  const [nextRecipeId, setNextRecipeId] = useState("");
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const meta = await adminApi.getMeta();
      setTemplates(meta.csv_templates ?? {});
      setShelfZones(meta.shelf_zones ?? []);
      setNextProductId(meta.next_product_id);
      setNextRecipeId(meta.next_recipe_id);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const resetForKind = (nextKind: ImportKind) => {
    setKind(nextKind);
    setTableRows(createDefaultRows(nextKind));
    setFileCsv("");
    setResult(null);
    setError(null);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      const text = await file.text();
      setFileCsv(text);
      setTableRows(rowsFromCsv(kind, text));
    } catch {
      setError("读取文件失败，请确认是 Excel 另存为的 CSV 文件");
    }
  };

  const activeCsv =
    mode === "table" ? rowsToCsv(kind, tableRows) : fileCsv.trim();

  const filledCount =
    mode === "table"
      ? countFilledRows(kind, tableRows)
      : Math.max(0, fileCsv.trim().split(/\r?\n/).length - 1);

  const handleImport = async () => {
    if (!activeCsv.trim()) {
      setError(mode === "table" ? "请至少填写一行数据" : "请先上传填好的表格文件");
      return;
    }
    setImporting(true);
    setError(null);
    setResult(null);
    try {
      let importResult: ImportResult;
      if (kind === "products") {
        importResult = await adminApi.importProducts(activeCsv, upsert);
      } else if (kind === "recipes") {
        importResult = await adminApi.importRecipes(activeCsv, upsert);
      } else {
        importResult = await adminApi.importRecipeIngredients(
          activeCsv,
          replaceIngredients ? "replace" : "upsert"
        );
      }
      setResult(importResult);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "导入失败");
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const template = templates[kind];
    if (template) {
      downloadCsvTemplate(kind, template);
    }
  };

  const nextIdHint =
    kind === "products"
      ? nextProductId
      : kind === "recipes"
        ? nextRecipeId
        : null;

  if (loading) {
    return <p className="text-sm text-gray-500">加载中…</p>;
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm ring-1 ring-emerald-100">
        <h2 className="text-lg font-semibold text-gray-900">批量录入</h2>
        <p className="mt-1 text-sm text-gray-600">
          不用懂 CSV。推荐直接在网页里像填表一样录入；习惯用 Excel 的店长也可以下载模板、填好后上传。
        </p>
        <p className="mt-2 text-xs text-gray-500">
          只改一两条？去
          <Link to="/admin/products" className="mx-1 text-emerald-700 underline">
            商品
          </Link>
          或
          <Link to="/admin/recipes" className="mx-1 text-emerald-700 underline">
            菜谱
          </Link>
          页单独编辑更方便。
        </p>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h3 className="font-medium text-gray-900">第 1 步：选择要录入什么</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {KIND_OPTIONS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => resetForKind(value)}
              className={[
                "rounded-xl border px-3 py-3 text-left transition",
                kind === value
                  ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-200"
                  : "border-gray-200 bg-white hover:border-gray-300",
              ].join(" ")}
            >
              <p className="font-medium text-gray-900">{IMPORT_KIND_LABEL[value]}</p>
              <p className="mt-1 text-xs text-gray-500">{IMPORT_KIND_DESC[value]}</p>
            </button>
          ))}
        </div>
        {nextIdHint && (
          <p className="mt-3 text-xs text-gray-500">
            提示：下一个可用编号是 <span className="font-mono text-gray-700">{nextIdHint}</span>
          </p>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-medium text-gray-900">第 2 步：填写数据</h3>
          <div className="flex rounded-lg bg-gray-100 p-1 text-sm">
            <button
              type="button"
              onClick={() => setMode("table")}
              className={[
                "rounded-md px-3 py-1.5",
                mode === "table" ? "bg-white text-emerald-700 shadow-sm" : "text-gray-600",
              ].join(" ")}
            >
              在线填表（推荐）
            </button>
            <button
              type="button"
              onClick={() => setMode("file")}
              className={[
                "rounded-md px-3 py-1.5",
                mode === "file" ? "bg-white text-emerald-700 shadow-sm" : "text-gray-600",
              ].join(" ")}
            >
              Excel / CSV 文件
            </button>
          </div>
        </div>

        {mode === "table" ? (
          <div className="mt-4">
            <AdminImportTableEditor
              kind={kind}
              rows={tableRows}
              shelfZones={shelfZones}
              onChange={(rows) => {
                setTableRows(rows);
                setResult(null);
              }}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-600">
              <li>
                点击「下载空白表格」，用 Excel 或 WPS 打开
              </li>
              <li>按列填写，保存时选「CSV（逗号分隔）」或「UTF-8 CSV」</li>
              <li>回到本页上传文件，确认预览无误后导入</li>
            </ol>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
              >
                下载空白表格
              </button>
              <label className="cursor-pointer rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">
                上传填好的文件
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(event) => void handleFile(event.target.files?.[0])}
                />
              </label>
            </div>

            {fileCsv && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                <p className="text-sm text-gray-700">
                  已读取约 <strong>{filledCount}</strong> 行，下方为预览（只读）
                </p>
                <AdminImportTableEditor
                  kind={kind}
                  rows={tableRows}
                  shelfZones={shelfZones}
                  readOnly
                  onChange={() => {}}
                />
                <p className="mt-2 text-xs text-gray-500">
                  如需修改，请重新编辑 Excel 文件后再次上传
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h3 className="font-medium text-gray-900">第 3 步：确认并导入</h3>

        {kind !== "recipe_ingredients" ? (
          <label className="mt-3 flex items-start gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={upsert}
              onChange={(event) => setUpsert(event.target.checked)}
              className="mt-1"
            />
            <span>
              编号已存在时，用新内容覆盖更新
              <span className="block text-xs text-gray-400">
                关闭后，重复编号会跳过并记为失败
              </span>
            </span>
          </label>
        ) : (
          <label className="mt-3 flex items-start gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={replaceIngredients}
              onChange={(event) => setReplaceIngredients(event.target.checked)}
              className="mt-1"
            />
            <span>
              导入前先清空表格里涉及菜谱的原有食材
              <span className="block text-xs text-gray-400">
                适合整份菜谱食材重新配置；不勾选则追加/更新
              </span>
            </span>
          </label>
        )}

        <p className="mt-3 text-sm text-gray-600">
          即将导入 <strong>{filledCount}</strong> 行{IMPORT_KIND_LABEL[kind]}数据
        </p>

        <button
          type="button"
          disabled={importing || filledCount === 0}
          onClick={() => void handleImport()}
          className="mt-4 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {importing ? "导入中，请稍候…" : `确认导入${IMPORT_KIND_LABEL[kind]}`}
        </button>
      </section>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {result && (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
          <h3 className="font-medium text-gray-900">导入完成</h3>
          <ul className="mt-2 space-y-1 text-sm text-gray-600">
            <li>新增 {result.created} 条</li>
            <li>更新 {result.updated} 条</li>
            {result.failed > 0 && (
              <li className="text-red-600">失败 {result.failed} 条（见下方说明）</li>
            )}
          </ul>
          {result.errors.length > 0 && (
            <div className="mt-3 max-h-48 overflow-y-auto rounded-lg bg-gray-50 p-3">
              <p className="text-xs font-medium text-gray-500">需要修改的地方</p>
              <ul className="mt-1 space-y-1 text-xs text-red-700">
                {result.errors.slice(0, 20).map((item) => (
                  <li key={`${item.row}-${item.message}`}>
                    第 {item.row} 行：{item.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.failed === 0 && (
            <p className="mt-2 text-sm text-emerald-700">全部成功，可以去对应页面查看。</p>
          )}
        </section>
      )}
    </div>
  );
}
