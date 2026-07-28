import { useCallback, useEffect, useRef, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import type {
  ElderAssistRequest,
  PosTransactionLookup,
  PosPurchase,
  Product,
} from "../../types/api";

function formatTime(value: string): string {
  return new Date(value).toLocaleString("zh-CN");
}

const ASSIST_POLL_MS = 5000;

export default function AdminPosDeskPage() {
  const [phone, setPhone] = useState("13800001234");
  const [lookup, setLookup] = useState<PosTransactionLookup | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recent, setRecent] = useState<PosPurchase[]>([]);
  const [lookingUp, setLookingUp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [assistRequests, setAssistRequests] = useState<ElderAssistRequest[]>([]);
  const [activeAssist, setActiveAssist] = useState<ElderAssistRequest | null>(null);
  const [assistActing, setAssistActing] = useState(false);
  const seenPendingIdsRef = useRef<Set<string>>(new Set());

  const loadProducts = useCallback(async () => {
    try {
      const data = await adminApi.getProducts();
      setProducts(data.products);
    } catch {
      // ignore
    }
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const data = await adminApi.getRecentPosTransactions(15);
      setRecent(data.purchases);
    } catch {
      // ignore
    }
  }, []);

  const loadAssistRequests = useCallback(async () => {
    try {
      const data = await adminApi.listElderAssistRequests();
      setAssistRequests(data.requests);
      const pending = data.requests.filter((item) => item.status === "pending");
      for (const item of pending) {
        if (!seenPendingIdsRef.current.has(item.request_id)) {
          seenPendingIdsRef.current.add(item.request_id);
          setActiveAssist((current) => current ?? item);
          break;
        }
      }
      if (pending.length === 0) {
        setActiveAssist((current) =>
          current && current.status === "pending" ? null : current
        );
      }
    } catch {
      // ignore polling errors
    }
  }, []);

  useEffect(() => {
    void loadProducts();
    void loadRecent();
    void loadAssistRequests();
  }, [loadProducts, loadRecent, loadAssistRequests]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadAssistRequests();
    }, ASSIST_POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadAssistRequests]);

  const handleLookup = async () => {
    setLookingUp(true);
    setError(null);
    setMessage(null);
    setLookup(null);
    try {
      const result = await adminApi.lookupPosMember({ phone: phone.trim() });
      setLookup(result);
      if (result.store_plan_product_ids.length > 0) {
        setSelectedIds(result.store_plan_product_ids);
      }
      if (!result.bound) {
        setError("该会员尚未在 APP 绑定会员卡，请会员先在「我的」完成绑定");
      }
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "查询失败");
    } finally {
      setLookingUp(false);
    }
  };

  const toggleProduct = (productId: string) => {
    setSelectedIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    );
  };

  const handleSubmit = async () => {
    if (selectedIds.length === 0) {
      setError("请至少选择一件商品");
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const result = await adminApi.simulatePosTransaction({
        phone: phone.trim(),
        user_id: lookup?.user_id ?? undefined,
        product_ids: selectedIds,
      });
      setMessage(
        `小票回传成功 · ${result.purchase.receipt_no ?? result.purchase.purchase_id.slice(0, 8)} · ¥${result.purchase.total_amount.toFixed(2)} · 已触发购后推荐`
      );
      setSelectedIds([]);
      await loadRecent();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "回传失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAckAssist = async (requestId: string) => {
    setAssistActing(true);
    try {
      const { request } = await adminApi.ackElderAssistRequest(requestId);
      setActiveAssist(request);
      if (request.phone) {
        setPhone(request.phone);
      }
      await loadAssistRequests();
      setMessage(`已确认接待 · ${request.display_name}`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "确认失败");
    } finally {
      setAssistActing(false);
    }
  };

  const handleResolveAssist = async (requestId: string) => {
    setAssistActing(true);
    try {
      await adminApi.resolveElderAssistRequest(requestId);
      setActiveAssist(null);
      await loadAssistRequests();
      setMessage("长辈协助已标记完成");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "完成失败");
    } finally {
      setAssistActing(false);
    }
  };

  const pendingCount = assistRequests.filter((item) => item.status === "pending").length;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      {activeAssist && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="presentation"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="elder-assist-pos-title"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
              长辈请求协助
            </p>
            <h2 id="elder-assist-pos-title" className="mt-1 text-xl font-semibold text-gray-900">
              {activeAssist.display_name} 需要帮忙
            </h2>
            <p className="mt-2 text-sm text-gray-700">
              来源：{activeAssist.source}
              {activeAssist.phone ? ` · ${activeAssist.phone}` : ""}
            </p>
            {activeAssist.note && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {activeAssist.note}
              </p>
            )}
            <p className="mt-2 text-xs text-gray-500">{formatTime(activeAssist.created_at)}</p>
            <div className="mt-4 flex flex-col gap-2">
              {activeAssist.status === "pending" && (
                <button
                  type="button"
                  disabled={assistActing}
                  onClick={() => void handleAckAssist(activeAssist.request_id)}
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  我来接待
                </button>
              )}
              <button
                type="button"
                disabled={assistActing}
                onClick={() => void handleResolveAssist(activeAssist.request_id)}
                className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-800 disabled:opacity-50"
              >
                标记完成
              </button>
              <button
                type="button"
                onClick={() => setActiveAssist(null)}
                className="rounded-lg px-4 py-2 text-sm text-gray-500"
              >
                稍后处理
              </button>
            </div>
          </div>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-gray-900">虚拟 POS · 小票回传</h2>
        <p className="mt-1 text-sm text-gray-500">
          模拟门店收银结账后，将交易数据推送给会员 APP，触发购后拿手菜推荐。长辈「通知门店」会在此弹窗提示。
        </p>
      </div>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-amber-900">长辈协助队列</h3>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs text-amber-800">
            待处理 {pendingCount}
          </span>
        </div>
        {assistRequests.length === 0 ? (
          <p className="mt-2 text-sm text-amber-800/80">暂无协助请求</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {assistRequests.slice(0, 5).map((item) => (
              <li
                key={item.request_id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium text-gray-900">{item.display_name}</p>
                  <p className="text-xs text-gray-500">
                    {item.status} · {item.source} · {formatTime(item.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  className="shrink-0 text-xs text-emerald-700"
                  onClick={() => setActiveAssist(item)}
                >
                  打开
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-medium text-gray-800">1. 识别会员</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            className="min-w-[200px] flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="会员手机号"
          />
          <button
            type="button"
            onClick={() => void handleLookup()}
            disabled={lookingUp}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {lookingUp ? "查询中…" : "查询会员"}
          </button>
        </div>
        {lookup?.member && (
          <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
            <p>
              {lookup.member.member_name} · {lookup.member.tier} · 卡号{" "}
              {lookup.member.member_card_no}
            </p>
            <p className="text-xs text-gray-500">
              APP 绑定：{lookup.bound ? "已绑定" : "未绑定"}
              {lookup.display_name ? ` · 昵称 ${lookup.display_name}` : ""}
            </p>
            {lookup.store_plan_product_ids.length > 0 && (
              <p className="mt-1 text-xs text-emerald-700">
                已载入会员到店清单 {lookup.store_plan_product_ids.length} 件
              </p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-medium text-gray-800">2. 小票商品（勾选实购）</h3>
        <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
          {products.map((product) => {
            const checked = selectedIds.includes(product.product_id);
            return (
              <label
                key={product.product_id}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleProduct(product.product_id)}
                />
                <span className="flex-1 text-sm text-gray-800">{product.product_name}</span>
                <span className="text-xs text-gray-500">{product.shelf_zone}</span>
                <span className="text-sm text-gray-700">¥{product.price.toFixed(2)}</span>
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-gray-500">已选 {selectedIds.length} 件</p>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={submitting || !lookup?.bound}
          className="w-full rounded-lg bg-emerald-600 py-3 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? "回传中…" : "模拟收银 · 小票回传"}
        </button>
        {!lookup?.bound && (
          <p className="mt-2 text-center text-xs text-amber-700">
            请先查询已绑定 APP 的会员（演示：13800001234）
          </p>
        )}
      </section>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      {message && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-medium text-gray-800">最近回传</h3>
        {recent.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">暂无</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {recent.map((item) => (
              <li key={item.purchase_id} className="rounded-lg bg-gray-50 px-3 py-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="font-medium text-gray-800">
                    {item.receipt_no ?? item.purchase_id.slice(0, 8)}
                  </span>
                  <span className="text-gray-500">{formatTime(item.purchased_at)}</span>
                </div>
                <div className="mt-1 text-gray-600">
                  {item.product_names.join("、")} · ¥{item.total_amount.toFixed(2)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
