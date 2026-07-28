import { useCallback, useEffect, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminCareSavingsConfig, AdminCareSavingsTemplateRow, Product } from "../../types/api";
import { isCustomCareTemplateId } from "../../utils/careJarCopy";

function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function pct(ratio: number): string {
  return String(Math.round(ratio * 1000) / 10);
}

function ratioFromPct(value: string): number {
  return Number(value) / 100;
}

type TemplateDraft = AdminCareSavingsTemplateRow;

export default function AdminCareSavingsPage() {
  const [config, setConfig] = useState<AdminCareSavingsConfig | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [deliveryCapPct, setDeliveryCapPct] = useState("15");
  const [posFallbackPct, setPosFallbackPct] = useState("8");
  const [posFallbackMax, setPosFallbackMax] = useState("20");
  const [posCapPct, setPosCapPct] = useState("15");
  const [posCapMax, setPosCapMax] = useState("25");
  const [couponExpiresDays, setCouponExpiresDays] = useState("14");
  const [templates, setTemplates] = useState<TemplateDraft[]>([]);

  const applyConfig = useCallback((data: AdminCareSavingsConfig) => {
    setConfig(data);
    setDeliveryCapPct(pct(data.delivery_subtotal_cap_ratio));
    setPosFallbackPct(pct(data.pos_fallback_ratio));
    setPosFallbackMax(String(data.pos_fallback_max_yuan));
    setPosCapPct(pct(data.pos_cap_ratio));
    setPosCapMax(String(data.pos_cap_max_yuan));
    setCouponExpiresDays(String(data.unlock_coupon_expires_days));
    setTemplates(data.template_rows.map((row) => ({ ...row })));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [configData, productData] = await Promise.all([
        adminApi.getCareSavingsConfig(),
        adminApi.getProducts(),
      ]);
      applyConfig(configData);
      setProducts(productData.products);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateTemplate = (templateId: string, patch: Partial<TemplateDraft>) => {
    setTemplates((rows) =>
      rows.map((row) => {
        if (row.template_id !== templateId) {
          return row;
        }
        const next = { ...row, ...patch };
        if (patch.audience) {
          next.audience_label = patch.audience === "child" ? "给孩子" : "给爸妈";
        }
        return next;
      })
    );
  };

  const handleAddCustomTemplate = () => {
    const defaultProduct = products[0];
    if (!defaultProduct) {
      setError("请先录入商品后再新增模板");
      return;
    }
    const template_id = `custom_${Date.now()}`;
    setTemplates((rows) => [
      ...rows,
      {
        template_id,
        audience: "parent",
        enabled: true,
        product_id: defaultProduct.product_id,
        title: "自定义 · 礼物目标",
        subtitle: "填写一句打动人心的说明",
        default_beneficiary_label: "家人",
        compliance_note: "营养/休闲食品，请按说明食用",
        audience_label: "给爸妈",
        product_name: defaultProduct.product_name,
        product_price: defaultProduct.price,
        is_custom: true,
        sort_order: rows.length * 10,
      },
    ]);
  };

  const handleRemoveTemplate = (templateId: string) => {
    if (!isCustomCareTemplateId(templateId)) {
      return;
    }
    setTemplates((rows) => rows.filter((row) => row.template_id !== templateId));
  };

  const moveTemplate = (templateId: string, direction: -1 | 1) => {
    setTemplates((rows) => {
      const index = rows.findIndex((row) => row.template_id === templateId);
      if (index < 0) {
        return rows;
      }
      const target = index + direction;
      if (target < 0 || target >= rows.length) {
        return rows;
      }
      const next = [...rows];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next.map((row, rowIndex) => ({ ...row, sort_order: rowIndex * 10 }));
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const data = await adminApi.updateCareSavingsConfig({
        delivery_subtotal_cap_ratio: ratioFromPct(deliveryCapPct),
        pos_fallback_ratio: ratioFromPct(posFallbackPct),
        pos_fallback_max_yuan: Number(posFallbackMax),
        pos_cap_ratio: ratioFromPct(posCapPct),
        pos_cap_max_yuan: Number(posCapMax),
        unlock_coupon_expires_days: Number(couponExpiresDays),
        templates: templates.map((row, index) => ({
          template_id: row.template_id,
          audience: row.audience,
          enabled: row.enabled,
          product_id: row.product_id,
          title: row.title.trim(),
          subtitle: row.subtitle.trim(),
          default_beneficiary_label: row.default_beneficiary_label.trim(),
          compliance_note: row.compliance_note.trim(),
          sort_order: index * 10,
        })),
      });
      applyConfig(data);
      setMessage("心意罐规则已保存，会员端立即生效");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm("确定恢复为系统默认规则？当前自定义配置将被清除。")) {
      return;
    }
    setResetting(true);
    setMessage(null);
    setError(null);
    try {
      applyConfig(await adminApi.resetCareSavingsConfig());
      setMessage("已恢复默认规则");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "恢复失败");
    } finally {
      setResetting(false);
    }
  };

  if (loading || !config) {
    return <p className="text-sm text-gray-500">加载心意罐配置…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">家庭 · 心意罐 · 活动配置</h2>
        <p className="mt-1 text-sm text-gray-500">
          调整攒入规则、解锁券有效期与礼物模板。保存后会员端选目标页与购后攒入立即生效。模板顺序即会员端展示顺序。
        </p>
        <p className="mt-1 text-xs text-gray-400">
          当前状态：{config.is_custom ? "已自定义" : "系统默认"}
          {config.updated_at ? ` · 上次更新 ${formatTime(config.updated_at)}` : ""}
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "进行中目标", value: config.stats.active_goals },
          { label: "待换购", value: config.stats.unlocked_goals },
          { label: "已换购", value: config.stats.redeemed_goals },
          { label: "今日攒入笔数", value: config.stats.credits_today },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-white p-3 shadow-sm">
            <p className="text-xs text-gray-500">{item.label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{item.value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">攒入规则</h3>
        <p className="mt-1 text-xs text-gray-500">
          线上按订单小计封顶比例；门店优先用标价差，无差价时按兜底比例估算。
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-gray-600">线上配送 · 单笔上限（占小计 %）</span>
            <input
              type="number"
              step="0.1"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={deliveryCapPct}
              onChange={(e) => setDeliveryCapPct(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">门店 · 兜底比例（占小计 %）</span>
            <input
              type="number"
              step="0.1"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={posFallbackPct}
              onChange={(e) => setPosFallbackPct(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">门店 · 兜底最高（元）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={posFallbackMax}
              onChange={(e) => setPosFallbackMax(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">门店 · 单笔上限（占小计 %）</span>
            <input
              type="number"
              step="0.1"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={posCapPct}
              onChange={(e) => setPosCapPct(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">门店 · 单笔最高（元）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={posCapMax}
              onChange={(e) => setPosCapMax(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">解锁券有效期（天）</span>
            <input
              type="number"
              step="1"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={couponExpiresDays}
              onChange={(e) => setCouponExpiresDays(e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-gray-900">礼物模板</h3>
          <button
            type="button"
            onClick={handleAddCustomTemplate}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700"
          >
            + 新增自定义模板
          </button>
        </div>
        {templates.map((row, index) => (
          <div key={row.template_id} className="rounded-xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  {row.audience_label}
                  {row.is_custom && (
                    <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-normal text-sky-800">
                      自定义
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-500">{row.template_id}</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveTemplate(row.template_id, -1)}
                    className="rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-600 disabled:opacity-40"
                    aria-label="上移"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={index === templates.length - 1}
                    onClick={() => moveTemplate(row.template_id, 1)}
                    className="rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-600 disabled:opacity-40"
                    aria-label="下移"
                  >
                    ↓
                  </button>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(e) =>
                      updateTemplate(row.template_id, { enabled: e.target.checked })
                    }
                  />
                  上架展示
                </label>
                {row.is_custom && (
                  <button
                    type="button"
                    onClick={() => handleRemoveTemplate(row.template_id)}
                    className="text-sm text-red-600"
                  >
                    删除
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {row.is_custom && (
                <label className="block text-sm">
                  <span className="text-gray-600">受众分组</span>
                  <select
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    value={row.audience}
                    onChange={(e) =>
                      updateTemplate(row.template_id, {
                        audience: e.target.value as "parent" | "child",
                      })
                    }
                  >
                    <option value="parent">给爸妈</option>
                    <option value="child">给孩子</option>
                  </select>
                </label>
              )}
              <label className="block text-sm sm:col-span-2">
                <span className="text-gray-600">关联商品</span>
                <select
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.product_id}
                  onChange={(e) => updateTemplate(row.template_id, { product_id: e.target.value })}
                >
                  {products.map((product) => (
                    <option key={product.product_id} value={product.product_id}>
                      {product.product_id} · {product.product_name} · ¥{product.price}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="text-gray-600">标题</span>
                <input
                  type="text"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.title}
                  onChange={(e) => updateTemplate(row.template_id, { title: e.target.value })}
                />
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="text-gray-600">副标题</span>
                <input
                  type="text"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.subtitle}
                  onChange={(e) => updateTemplate(row.template_id, { subtitle: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                <span className="text-gray-600">默认称呼</span>
                <input
                  type="text"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.default_beneficiary_label}
                  onChange={(e) =>
                    updateTemplate(row.template_id, {
                      default_beneficiary_label: e.target.value,
                    })
                  }
                />
              </label>
              <label className="block text-sm sm:col-span-2">
                <span className="text-gray-600">合规说明</span>
                <input
                  type="text"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  value={row.compliance_note}
                  onChange={(e) =>
                    updateTemplate(row.template_id, { compliance_note: e.target.value })
                  }
                />
              </label>
            </div>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {saving ? "保存中…" : "保存配置"}
        </button>
        <button
          type="button"
          disabled={resetting}
          onClick={() => void handleReset()}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-50"
        >
          {resetting ? "恢复中…" : "恢复默认"}
        </button>
      </div>
    </div>
  );
}
