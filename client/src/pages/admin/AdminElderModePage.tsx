import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";

interface ElderConfig {
  store_id: string;
  store_phone: string;
  excluded_categories: string[];
  anomaly_amount_yuan: number;
  updated_at: string;
}

interface ElderPin {
  product_id: string;
  sort_order: number;
  label: string | null;
  product_name: string;
  category: string | null;
  unit_price: number | null;
}

export default function AdminElderModePage() {
  const [config, setConfig] = useState<ElderConfig | null>(null);
  const [pins, setPins] = useState<ElderPin[]>([]);
  const [products, setProducts] = useState<
    { product_id: string; product_name: string; category: string | null }[]
  >([]);
  const [storePhone, setStorePhone] = useState("");
  const [excludedText, setExcludedText] = useState("");
  const [anomalyAmount, setAnomalyAmount] = useState("200");
  const [selectedPinIds, setSelectedPinIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [configData, pinsData, productPayload] = await Promise.all([
        adminApi.getElderModeConfig(),
        adminApi.getElderModePins(),
        adminApi.getProducts(),
      ]);
      setConfig(configData);
      setStorePhone(configData.store_phone);
      setExcludedText(configData.excluded_categories.join("、"));
      setAnomalyAmount(String(configData.anomaly_amount_yuan));
      setPins(pinsData.pins);
      setSelectedPinIds(pinsData.pins.map((pin) => pin.product_id));
      setProducts(
        productPayload.products.map((row) => ({
          product_id: row.product_id,
          product_name: row.product_name,
          category: row.category,
        }))
      );
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pinNameById = useMemo(() => {
    const map = new Map(products.map((item) => [item.product_id, item.product_name]));
    for (const pin of pins) {
      map.set(pin.product_id, pin.product_name);
    }
    return map;
  }, [pins, products]);

  const saveConfig = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const excluded = excludedText
        .split(/[、,，\n]/)
        .map((item) => item.trim())
        .filter(Boolean);
      const amount = Number(anomalyAmount);
      const next = await adminApi.updateElderModeConfig({
        store_phone: storePhone.trim(),
        excluded_categories: excluded,
        anomaly_amount_yuan: amount,
      });
      setConfig(next);
      setMessage("长辈模式配置已保存，会员端下次打开立即生效");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const savePins = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await adminApi.updateElderModePins(selectedPinIds);
      setPins(result.pins);
      setMessage(`店长推荐常买已更新（${result.pins.length} 项）`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const togglePin = (productId: string) => {
    setSelectedPinIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    );
  };

  if (loading) {
    return <p className="text-sm text-gray-500">加载长辈模式配置…</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">长辈模式</h2>
        <p className="mt-1 text-sm text-gray-500">
          配置门店协助电话、常买排除类目、店长推荐常买清单（冷启动用）
        </p>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      {message && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </p>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <h3 className="text-base font-semibold text-gray-900">门店协助与风控</h3>
        <div className="mt-3 space-y-3">
          <label className="block text-sm">
            <span className="text-gray-600">门店电话（store_phone）</span>
            <input
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={storePhone}
              onChange={(event) => setStorePhone(event.target.value)}
              placeholder="021-50887766"
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">常买排除类目（顿号/逗号分隔）</span>
            <input
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={excludedText}
              onChange={(event) => setExcludedText(event.target.value)}
              placeholder="营养保健"
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">异常订单金额阈值（元）</span>
            <input
              className="mt-1 w-40 rounded-lg border border-gray-300 px-3 py-2"
              value={anomalyAmount}
              onChange={(event) => setAnomalyAmount(event.target.value)}
              inputMode="decimal"
            />
          </label>
          {config && (
            <p className="text-xs text-gray-400">
              门店 {config.store_id} · 上次更新 {new Date(config.updated_at).toLocaleString()}
            </p>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveConfig()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            保存配置
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <h3 className="text-base font-semibold text-gray-900">店长推荐常买（置顶）</h3>
        <p className="mt-1 text-sm text-gray-500">
          无购买历史时首页展示这些商品；有历史时也会置顶显示。
        </p>

        {selectedPinIds.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {selectedPinIds.map((id, index) => (
              <span
                key={id}
                className="rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-800"
              >
                {index + 1}. {pinNameById.get(id) ?? id}
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 max-h-80 overflow-y-auto rounded-lg border border-gray-100">
          {products.map((product) => {
            const checked = selectedPinIds.includes(product.product_id);
            return (
              <label
                key={product.product_id}
                className="flex cursor-pointer items-center gap-3 border-b border-gray-50 px-3 py-2 text-sm last:border-b-0 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => togglePin(product.product_id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-gray-900">{product.product_name}</span>
                  <span className="ml-2 text-gray-400">
                    {product.product_id}
                    {product.category ? ` · ${product.category}` : ""}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void savePins()}
          className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          保存常买置顶
        </button>
      </section>
    </div>
  );
}
