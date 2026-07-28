import { useCallback, useEffect, useState } from "react";
import { AdminApiError, adminApi } from "../../api/admin";
import type { AdminCashRewardConfig } from "../../types/api";

function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

export default function AdminCashRewardsPage() {
  const [config, setConfig] = useState<AdminCashRewardConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [withdrawThreshold, setWithdrawThreshold] = useState("20");
  const [couponDiscount, setCouponDiscount] = useState("5");
  const [couponMinSpend, setCouponMinSpend] = useState("30");
  const [couponTitle, setCouponTitle] = useState("签到红包兑换券");
  const [checkinRewards, setCheckinRewards] = useState<string[]>(
    Array.from({ length: 7 }, () => "0")
  );
  const [shareBoost, setShareBoost] = useState("0.12");
  const [maxShareHelps, setMaxShareHelps] = useState("5");
  const [initialMin, setInitialMin] = useState("12.8");
  const [initialMax, setInitialMax] = useState("18.3");
  const [taskRewards, setTaskRewards] = useState<Record<string, string>>({});

  const applyConfig = useCallback((data: AdminCashRewardConfig) => {
    setConfig(data);
    setWithdrawThreshold(String(data.withdraw_threshold));
    setCouponDiscount(String(data.coupon_discount));
    setCouponMinSpend(String(data.coupon_min_spend));
    setCouponTitle(data.coupon_title);
    setCheckinRewards(data.checkin_base_rewards.map((value) => String(value)));
    setShareBoost(String(data.share_boost_yuan));
    setMaxShareHelps(String(data.max_share_helps_per_day));
    setInitialMin(String(data.initial_balance_min));
    setInitialMax(String(data.initial_balance_max));
    const rewards: Record<string, string> = {};
    for (const task of data.tasks) {
      rewards[task.task_id] = String(task.reward_yuan);
    }
    setTaskRewards(rewards);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      applyConfig(await adminApi.getCashRewardConfig());
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const task_rewards: Record<string, number> = {};
      for (const [taskId, value] of Object.entries(taskRewards)) {
        task_rewards[taskId] = Number(value);
      }
      const data = await adminApi.updateCashRewardConfig({
        withdraw_threshold: Number(withdrawThreshold),
        coupon_discount: Number(couponDiscount),
        coupon_min_spend: Number(couponMinSpend),
        coupon_title: couponTitle.trim(),
        checkin_base_rewards: checkinRewards.map((value) => Number(value)),
        share_boost_yuan: Number(shareBoost),
        max_share_helps_per_day: Number(maxShareHelps),
        initial_balance_min: Number(initialMin),
        initial_balance_max: Number(initialMax),
        task_rewards,
      });
      applyConfig(data);
      setMessage("规则已保存，会员端立即生效");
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
      applyConfig(await adminApi.resetCashRewardConfig());
      setMessage("已恢复默认规则");
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "恢复失败");
    } finally {
      setResetting(false);
    }
  };

  if (loading || !config) {
    return <p className="text-sm text-gray-500">加载签到领现金配置…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">签到领现金 · 活动配置</h2>
        <p className="mt-1 text-sm text-gray-500">
          调整提现门槛、7 日签到奖励、任务金额与好友助力规则。保存后会员端实时生效。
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
          { label: "参与钱包", value: config.stats.wallet_count },
          { label: "今日签到", value: config.stats.checkins_today },
          { label: "累计兑换", value: config.stats.withdrawals_total },
          { label: "今日助力", value: config.stats.share_helps_today },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-white p-3 shadow-sm">
            <p className="text-xs text-gray-500">{item.label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{item.value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">提现与兑换券</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-gray-600">满额门槛（元）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={withdrawThreshold}
              onChange={(e) => setWithdrawThreshold(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">兑换券名称</span>
            <input
              type="text"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={couponTitle}
              onChange={(e) => setCouponTitle(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">券面额（满减减多少）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={couponDiscount}
              onChange={(e) => setCouponDiscount(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">券使用门槛（满多少可用）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={couponMinSpend}
              onChange={(e) => setCouponMinSpend(e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">7 日连签随机上限（元）</h3>
        <p className="mt-1 text-xs text-gray-500">会员端不展示具体金额，实际在约 35%–100% 上限区间内随机</p>
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
          {checkinRewards.map((value, index) => (
            <label key={index} className="block text-center text-xs">
              <span className="text-gray-500">第{index + 1}天</span>
              <input
                type="number"
                step="0.01"
                className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-center text-sm"
                value={value}
                onChange={(e) => {
                  const next = [...checkinRewards];
                  next[index] = e.target.value;
                  setCheckinRewards(next);
                }}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">好友助力随机上限</h3>
        <p className="mt-1 text-xs text-gray-500">会员端不展示具体金额，每次助力在约 35%–100% 上限内随机</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-gray-600">单次助力上限（元）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={shareBoost}
              onChange={(e) => setShareBoost(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">每日助力上限（人次）</span>
            <input
              type="number"
              step="1"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={maxShareHelps}
              onChange={(e) => setMaxShareHelps(e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">新用户初始红包区间</h3>
        <p className="mt-1 text-xs text-gray-500">首次进入或兑换后重置时，在此区间随机</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-gray-600">最低（元）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={initialMin}
              onChange={(e) => setInitialMin(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="text-gray-600">最高（元）</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={initialMax}
              onChange={(e) => setInitialMax(e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">任务随机上限</h3>
        <p className="mt-1 text-xs text-gray-500">会员完成任务后领取，金额在约 35%–100% 上限内随机</p>
        <ul className="mt-3 space-y-2">
          {config.tasks.map((task) => (
            <li
              key={task.task_id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-100 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900">{task.title}</p>
                <p className="text-xs text-gray-500">{task.description}</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <span className="text-gray-500">上限 ¥</span>
                <input
                  type="number"
                  step="0.01"
                  className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-right"
                  value={taskRewards[task.task_id] ?? "0"}
                  onChange={(e) =>
                    setTaskRewards((prev) => ({
                      ...prev,
                      [task.task_id]: e.target.value,
                    }))
                  }
                />
              </label>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60"
        >
          {saving ? "保存中…" : "保存配置"}
        </button>
        <button
          type="button"
          disabled={resetting}
          onClick={() => void handleReset()}
          className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm text-gray-700 disabled:opacity-60"
        >
          {resetting ? "恢复中…" : "恢复默认"}
        </button>
        <a href="/cash-checkin" className="rounded-lg px-3 py-2.5 text-sm text-emerald-600">
          预览会员页 →
        </a>
      </div>
    </div>
  );
}
