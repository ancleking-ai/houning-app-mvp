import { useCallback, useEffect, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminCareLoopConfig, AdminCareLoopStats } from "../../types/api";

const FUNNEL_LABELS: [string, keyof AdminCareLoopStats["funnel"]][] = [
  ["完成采购", "purchase_completed"],
  ["购后枢纽曝光", "hub_view"],
  ["设心意目标", "goal_created"],
  ["签到进罐", "checkin_with_jar"],
  ["换购礼物", "redeemed"],
];

const BADGE_LABELS: Record<string, string> = {
  care_guardian: "心意守护者",
  care_streak_7: "坚持顾家",
  care_redeemed: "礼物已送达",
  care_saver_month: "顾家达人",
};

function pct(value: number, prev: number | null): string {
  if (prev === null || prev <= 0) {
    return "";
  }
  return `${Math.round((value / prev) * 1000) / 10}%`;
}

function formatPct(value: number | null): string {
  if (value === null) {
    return "—";
  }
  return `${value}%`;
}

function formatTime(value: string | null): string {
  if (!value) {
    return "—";
  }
  return new Date(value).toLocaleString();
}

export default function AdminCareLoopPage() {
  const [config, setConfig] = useState<AdminCareLoopConfig | null>(null);
  const [stats, setStats] = useState<AdminCareLoopStats | null>(null);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [settling, setSettling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [uiSkin, setUiSkin] = useState<"care_loop" | "classic_cash">("care_loop");
  const [jarSplitRatio, setJarSplitRatio] = useState("0.7");
  const [streakMultiplier, setStreakMultiplier] = useState("1.5");
  const [combinedBanner, setCombinedBanner] = useState(true);
  const [checkinTitle, setCheckinTitle] = useState("每日心意");
  const [walletLabel, setWalletLabel] = useState("兑换心意券");
  const [hubTitle, setHubTitle] = useState("为家人攒心意");

  const applyConfig = useCallback((data: AdminCareLoopConfig) => {
    setConfig(data);
    setEnabled(data.enabled);
    setUiSkin(data.ui_skin);
    setJarSplitRatio(String(data.jar_split_ratio));
    setStreakMultiplier(String(data.streak_day7_multiplier));
    setCombinedBanner(data.show_combined_home_banner);
    setCheckinTitle(data.copy.checkin_page_title);
    setWalletLabel(data.copy.wallet_action_label);
    setHubTitle(data.copy.hub_title);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [configData, statsData] = await Promise.all([
        adminApi.getCareLoopConfig(),
        adminApi.getCareLoopStats(days),
      ]);
      applyConfig(configData);
      setStats(statsData);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [applyConfig, days]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const data = await adminApi.updateCareLoopConfig({
        enabled,
        ui_skin: uiSkin,
        jar_split_ratio: Number(jarSplitRatio),
        streak_day7_multiplier: Number(streakMultiplier),
        show_combined_home_banner: combinedBanner,
        copy: {
          checkin_page_title: checkinTitle.trim(),
          wallet_action_label: walletLabel.trim(),
          hub_title: hubTitle.trim(),
        },
      });
      applyConfig(data);
      setMessage("配置已保存");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm("确定恢复顾家闭环默认配置？")) {
      return;
    }
    setResetting(true);
    setError(null);
    try {
      applyConfig(await adminApi.resetCareLoopConfig());
      setMessage("已恢复默认配置");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "恢复失败");
    } finally {
      setResetting(false);
    }
  };

  const handleSettleCareSaver = async () => {
    if (!window.confirm("结算上月顾家达人榜 Top 10？")) {
      return;
    }
    setSettling(true);
    setError(null);
    try {
      const result = await adminApi.settleCareSaverMonthly();
      setMessage(`已结算 ${result.period_key}，授予 ${result.badges.length} 人`);
      setStats(await adminApi.getCareLoopStats(days));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "结算失败");
    } finally {
      setSettling(false);
    }
  };

  if (loading) {
    return <p className="p-6 text-sm text-gray-500">加载顾家闭环配置…</p>;
  }

  const maxDaily = Math.max(
    1,
    ...(stats?.daily.map(
      (item) => item.hub_views + item.goal_created + item.checkin_jar + item.redeems
    ) ?? [1])
  );

  return (
    <div className="space-y-6 p-4 pb-12">
      <div>
        <h1 className="text-xl font-bold text-gray-900">顾家情感闭环</h1>
        <p className="mt-1 text-sm text-gray-500">
          心意罐 · 每日心意 · 顾家勋章 · 购后漏斗
          {config?.updated_at && ` · 更新于 ${formatTime(config.updated_at)}`}
          {config?.is_custom ? " · 已自定义" : " · 默认规则"}
        </p>
      </div>

      {message && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>
      )}
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <h2 className="font-semibold text-gray-900">闭环配置</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            启用顾家闭环
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={combinedBanner}
              onChange={(event) => setCombinedBanner(event.target.checked)}
            />
            首页合并 Banner（L5）
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">UI 皮肤</span>
            <select
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
              value={uiSkin}
              onChange={(event) =>
                setUiSkin(event.target.value as "care_loop" | "classic_cash")
              }
            >
              <option value="care_loop">care_loop（签到进罐）</option>
              <option value="classic_cash">classic_cash（纯现金签到）</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">签到进罐比例 jar_split_ratio</span>
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              disabled={uiSkin === "classic_cash"}
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 disabled:bg-gray-50"
              value={jarSplitRatio}
              onChange={(event) => setJarSplitRatio(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">第 7 天进罐加成</span>
            <input
              type="number"
              min={1}
              step={0.1}
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
              value={streakMultiplier}
              onChange={(event) => setStreakMultiplier(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">签到页标题</span>
            <input
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
              value={checkinTitle}
              onChange={(event) => setCheckinTitle(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">钱包兑换文案</span>
            <input
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
              value={walletLabel}
              onChange={(event) => setWalletLabel(event.target.value)}
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="text-gray-600">购后枢纽标题</span>
            <input
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
              value={hubTitle}
              onChange={(event) => setHubTitle(event.target.value)}
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-gray-900">近 {days} 日闭环漏斗</h2>
          <select
            className="rounded-lg border border-gray-200 px-2 py-1 text-sm"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            {[7, 14, 30].map((value) => (
              <option key={value} value={value}>
                {value} 日
              </option>
            ))}
          </select>
        </div>
        {!stats ? (
          <p className="mt-3 text-sm text-gray-500">暂无数据</p>
        ) : (
          <>
            <div className="mt-3 space-y-2">
              {FUNNEL_LABELS.map(([label, key], index) => {
                const value = stats.funnel[key];
                const prevKey = index > 0 ? FUNNEL_LABELS[index - 1][1] : null;
                const prevValue = prevKey ? stats.funnel[prevKey] : null;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-lg bg-rose-50/60 px-3 py-2 text-sm"
                  >
                    <span className="text-gray-700">
                      {label}
                      {prevValue !== null && (
                        <span className="ml-2 text-xs text-gray-400">
                          步间转化 {pct(value, prevValue)}
                        </span>
                      )}
                    </span>
                    <span className="font-semibold text-gray-900">{value}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-gray-50 p-2">
                购后→枢纽 {formatPct(stats.conversion.purchase_to_hub_pct)}
              </div>
              <div className="rounded-lg bg-gray-50 p-2">
                枢纽→设目标 {formatPct(stats.conversion.hub_to_goal_pct)}
              </div>
              <div className="rounded-lg bg-gray-50 p-2">
                目标→签到进罐 {formatPct(stats.conversion.goal_to_checkin_pct)}
              </div>
              <div className="rounded-lg bg-gray-50 p-2">
                进罐→换购 {formatPct(stats.conversion.checkin_to_redeem_pct)}
              </div>
              <div className="rounded-lg bg-gray-50 p-2">
                购后→换购 {formatPct(stats.conversion.purchase_to_redeem_pct)}
              </div>
            </div>
          </>
        )}
      </section>

      {stats && (
        <>
          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
            <h2 className="font-semibold text-gray-900">运营快照</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-gray-500">进行中目标</dt>
                <dd className="font-semibold">{stats.operational.active_goals}</dd>
              </div>
              <div>
                <dt className="text-gray-500">pending 用户</dt>
                <dd className="font-semibold">{stats.operational.pending_users}</dd>
              </div>
              <div>
                <dt className="text-gray-500">pending 金额</dt>
                <dd className="font-semibold">¥{stats.operational.pending_yuan_total}</dd>
              </div>
              <div>
                <dt className="text-gray-500">今日签到</dt>
                <dd className="font-semibold">{stats.operational.checkins_today}</dd>
              </div>
              <div>
                <dt className="text-gray-500">期间进罐</dt>
                <dd className="font-semibold">¥{stats.operational.jar_credits_period_yuan}</dd>
              </div>
              <div>
                <dt className="text-gray-500">顾家勋章累计</dt>
                <dd className="font-semibold">{stats.operational.care_badges_awarded}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-gray-900">顾家勋章分布</h2>
              <button
                type="button"
                disabled={settling}
                onClick={() => void handleSettleCareSaver()}
                className="rounded-lg border border-amber-300 px-3 py-1 text-xs text-amber-900 disabled:opacity-50"
              >
                {settling ? "结算中…" : "结算上月达人榜"}
              </button>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {Object.entries(stats.badge_distribution).map(([type, count]) => (
                <li key={type} className="flex justify-between rounded-lg bg-gray-50 px-3 py-2">
                  <span>{BADGE_LABELS[type] ?? type}</span>
                  <span className="font-semibold">{count}</span>
                </li>
              ))}
            </ul>
          </section>

          {stats.daily.length > 0 && (
            <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
              <h2 className="font-semibold text-gray-900">每日闭环事件</h2>
              <div className="mt-4 flex items-end gap-1 overflow-x-auto pb-1">
                {stats.daily.map((item) => {
                  const total =
                    item.hub_views + item.goal_created + item.checkin_jar + item.redeems;
                  return (
                    <div key={item.date} className="flex min-w-[2rem] flex-col items-center gap-1">
                      <span className="text-[10px] text-gray-500">{total}</span>
                      <div
                        className="w-6 rounded-t bg-rose-400"
                        style={{ height: `${Math.max(8, (total / maxDaily) * 96)}px` }}
                        title={`${item.date}: 枢纽${item.hub_views} 目标${item.goal_created} 进罐${item.checkin_jar} 换购${item.redeems}`}
                      />
                      <span className="text-[9px] text-gray-400">{item.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
