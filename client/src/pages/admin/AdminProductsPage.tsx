import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import AdminImageUpload from "../../components/admin/AdminImageUpload";
import type { Product } from "../../types/api";
import { formatPriceYuan } from "../../utils/price";

const EMPTY_FORM = {
  product_id: "",
  product_name: "",
  shelf_zone: "蔬菜区",
  category: "",
  unit: "",
  price: "0",
  list_price: "",
  is_on_sale: false,
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [shelfZones, setShelfZones] = useState<string[]>([]);
  const [nextId, setNextId] = useState("");
  const [query, setQuery] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [silentPriceChange, setSilentPriceChange] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [productData, meta] = await Promise.all([
        adminApi.getProducts(),
        adminApi.getMeta(),
      ]);
      setProducts(productData.products);
      setShelfZones(meta.shelf_zones);
      setNextId(meta.next_product_id);
      setForm((prev) => ({ ...prev, product_id: meta.next_product_id }));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return products;
    }
    return products.filter(
      (product) =>
        product.product_id.toLowerCase().includes(q) ||
        product.product_name.toLowerCase().includes(q) ||
        product.shelf_zone.toLowerCase().includes(q)
    );
  }, [products, query]);

  const updateField = async (
    productId: string,
    patch: Parameters<typeof adminApi.patchProduct>[1]
  ) => {
    setSavingId(productId);
    setError(null);
    try {
      const updated = await adminApi.patchProduct(productId, patch);
      setProducts((prev) =>
        prev.map((item) => (item.product_id === productId ? updated : item))
      );
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setSavingId(null);
    }
  };

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    setMessage(null);
    try {
      const created = await adminApi.createProduct({
        product_id: form.product_id.trim() || undefined,
        product_name: form.product_name.trim(),
        shelf_zone: form.shelf_zone,
        category: form.category.trim() || null,
        unit: form.unit.trim() || null,
        price: Number(form.price) || 0,
        list_price: form.list_price.trim() ? Number(form.list_price) : null,
        is_on_sale: form.is_on_sale,
      });
      setProducts((prev) => [...prev, created].sort((a, b) => a.product_id.localeCompare(b.product_id)));
      setMessage(`已新增 ${created.product_id} ${created.product_name}`);
      setShowCreate(false);
      setForm({ ...EMPTY_FORM, product_id: "", shelf_zone: form.shelf_zone });
      const meta = await adminApi.getMeta();
      setNextId(meta.next_product_id);
      setForm((prev) => ({ ...prev, product_id: meta.next_product_id }));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "创建失败");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (!window.confirm(`确定删除 ${product.product_id} ${product.product_name}？`)) {
      return;
    }
    setError(null);
    setMessage(null);
    try {
      await adminApi.deleteProduct(product.product_id);
      setProducts((prev) => prev.filter((item) => item.product_id !== product.product_id));
      setMessage(`已删除 ${product.product_id}`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "删除失败");
    }
  };

  if (loading) {
    return <p className="text-sm text-gray-500">加载商品...</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索 ID / 名称 / 货架"
          className="w-full max-w-xs rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-gray-500">共 {filtered.length} 个 SKU</p>
          <label className="inline-flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={silentPriceChange}
              onChange={(event) => setSilentPriceChange(event.target.checked)}
            />
            静默改价（不触发会员降价提醒）
          </label>
          <button
            type="button"
            onClick={() => {
              setShowCreate((value) => !value);
              setForm((prev) => ({ ...prev, product_id: nextId }));
            }}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white"
          >
            {showCreate ? "取消新增" : "新增商品"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {showCreate && (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
          <h2 className="mb-3 font-semibold text-gray-900">新增商品</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-sm">
              <span className="text-gray-600">ID（可留空自动生成）</span>
              <input
                value={form.product_id}
                onChange={(event) => setForm({ ...form, product_id: event.target.value })}
                placeholder={nextId}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-gray-600">名称 *</span>
              <input
                value={form.product_name}
                onChange={(event) => setForm({ ...form, product_name: event.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-gray-600">货架 *</span>
              <select
                value={form.shelf_zone}
                onChange={(event) => setForm({ ...form, shelf_zone: event.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                {shelfZones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-gray-600">分类</span>
              <input
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-gray-600">单位</span>
              <input
                value={form.unit}
                onChange={(event) => setForm({ ...form, unit: event.target.value })}
                placeholder="斤 / 棵 / 袋"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="text-gray-600">售价</span>
              <input
                type="number"
                step="0.01"
                value={form.price}
                onChange={(event) => setForm({ ...form, price: event.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          </div>
          <label className="mt-3 inline-flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={form.is_on_sale}
              onChange={(event) => setForm({ ...form, is_on_sale: event.target.checked })}
            />
            设为特价
          </label>
          <button
            type="button"
            disabled={creating || !form.product_name.trim()}
            onClick={() => void handleCreate()}
            className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {creating ? "创建中..." : "确认新增"}
          </button>
        </section>
      )}

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-gray-200">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2">图片</th>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">名称</th>
              <th className="px-3 py-2">货架</th>
              <th className="px-3 py-2">售价</th>
              <th className="px-3 py-2">原价</th>
              <th className="px-3 py-2">特价</th>
              <th className="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((product) => (
              <tr key={product.product_id} className="border-b border-gray-100">
                <td className="px-3 py-2">
                  <AdminImageUpload
                    entity="product"
                    entityId={product.product_id}
                    imageUrl={product.image_url}
                    alt={product.product_name}
                    onUploaded={(imageUrl) => {
                      setProducts((prev) =>
                        prev.map((item) =>
                          item.product_id === product.product_id
                            ? { ...item, image_url: imageUrl }
                            : item
                        )
                      );
                    }}
                  />
                </td>
                <td className="px-3 py-2 font-mono text-xs text-gray-500">
                  {product.product_id}
                </td>
                <td className="px-3 py-2">
                  <input
                    key={`${product.product_id}-${product.product_name}`}
                    defaultValue={product.product_name}
                    disabled={savingId === product.product_id}
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value && value !== product.product_name) {
                        void updateField(product.product_id, { product_name: value });
                      }
                    }}
                    className="w-full min-w-[8rem] rounded border border-transparent px-1 py-0.5 hover:border-gray-200 focus:border-emerald-500 focus:outline-none"
                  />
                </td>
                <td className="px-3 py-2">
                  <select
                    value={product.shelf_zone}
                    disabled={savingId === product.product_id}
                    onChange={(event) => {
                      void updateField(product.product_id, {
                        shelf_zone: event.target.value,
                      });
                    }}
                    className="rounded border border-gray-200 px-2 py-1 text-xs"
                  >
                    {shelfZones.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={product.price}
                    disabled={savingId === product.product_id}
                    onBlur={(event) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value) && value !== product.price) {
                        void updateField(product.product_id, {
                          price: value,
                          silent: silentPriceChange,
                        });
                      }
                    }}
                    className="w-20 rounded border border-gray-200 px-2 py-1"
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={product.list_price ?? ""}
                    placeholder="—"
                    disabled={savingId === product.product_id}
                    onBlur={(event) => {
                      const raw = event.target.value.trim();
                      const next = raw === "" ? null : Number(raw);
                      const prev = product.list_price;
                      if (next === prev || (next !== null && !Number.isFinite(next))) {
                        return;
                      }
                      void updateField(product.product_id, { list_price: next });
                    }}
                    className="w-20 rounded border border-gray-200 px-2 py-1"
                  />
                </td>
                <td className="px-3 py-2">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={product.is_on_sale === 1}
                      disabled={savingId === product.product_id}
                      onChange={(event) => {
                        void updateField(product.product_id, {
                          is_on_sale: event.target.checked,
                          silent: silentPriceChange,
                        });
                      }}
                    />
                    <span className="text-xs text-gray-500">
                      {product.is_on_sale === 1 ? formatPriceYuan(product.price) : "否"}
                    </span>
                  </label>
                </td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => void handleDelete(product)}
                    className="text-xs text-red-600"
                  >
                    删除
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
