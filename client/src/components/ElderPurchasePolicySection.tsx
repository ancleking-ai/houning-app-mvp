import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { useUser } from "../context/UserContext";
import type { ElderFamilyPolicyMember } from "../types/api";

const POLICY_CATEGORY_OPTIONS = ["营养保健", "酒水饮料", "休闲零食"] as const;

function ElderPolicyEditor({
  elder,
  caregiverUserId,
  onSaved,
}: {
  elder: ElderFamilyPolicyMember;
  caregiverUserId: string;
  onSaved: () => void;
}) {
  const [blockedCategories, setBlockedCategories] = useState<string[]>(
    elder.policy?.blocked_categories ?? ["营养保健"]
  );
  const [notifyOnAi, setNotifyOnAi] = useState(elder.policy?.notify_on_ai_order ?? true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBlockedCategories(elder.policy?.blocked_categories ?? ["营养保健"]);
    setNotifyOnAi(elder.policy?.notify_on_ai_order ?? true);
  }, [elder]);

  const toggleCategory = (category: string) => {
    setBlockedCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await api.updateElderPurchasePolicy({
        caregiver_user_id: caregiverUserId,
        elder_user_id: elder.user_id,
        blocked_categories: blockedCategories,
        notify_on_ai_order: notifyOnAi,
        blocked_product_ids: elder.policy?.blocked_product_ids ?? [],
      });
      setMessage("已保存采购限制");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-wx-border bg-wx-bg px-3 py-3">
      <p className="text-wx-sm font-medium text-wx-text">
        为「{elder.display_name}」设置采购限制
      </p>
      <p className="mt-1 text-wx-xs text-wx-secondary">
        勾选的类目不会出现在长辈常买推荐，小宁也不会主动加购。
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {POLICY_CATEGORY_OPTIONS.map((category) => {
          const active = blockedCategories.includes(category);
          return (
            <button
              key={category}
              type="button"
              onClick={() => toggleCategory(category)}
              className={[
                "rounded-full border px-3 py-1.5 text-wx-sm",
                active
                  ? "border-pdd-red bg-red-50 text-pdd-red"
                  : "border-wx-border bg-white text-wx-secondary",
              ].join(" ")}
            >
              {active ? "限制 · " : ""}
              {category}
            </button>
          );
        })}
      </div>
      <label className="mt-3 flex items-center gap-2 text-wx-sm text-wx-text">
        <input
          type="checkbox"
          checked={notifyOnAi}
          onChange={(event) => setNotifyOnAi(event.target.checked)}
        />
        小宁帮 TA 加购时通知我
      </label>
      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSave()}
        className="mp-btn-primary mt-3 min-h-[44px] px-4 text-wx-sm disabled:opacity-50"
      >
        {saving ? "保存中…" : "保存限制"}
      </button>
      {message && <p className="mt-2 text-wx-xs text-emerald-700">{message}</p>}
      {error && <p className="mt-2 text-wx-xs text-red-600">{error}</p>}
    </div>
  );
}

/** 子女端 · 长辈采购黑名单（挂在家庭组下方） */
export default function ElderPurchasePolicySection() {
  const { user } = useUser();
  const [elders, setElders] = useState<ElderFamilyPolicyMember[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) {
      return;
    }
    setLoading(true);
    try {
      const data = await api.listFamilyEldersForPolicy(user.user_id);
      setElders(data.elders);
    } catch {
      setElders([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!user || loading || elders.length === 0) {
    return null;
  }

  return (
    <section className="mt-4">
      <div className="mp-panel-title">长辈采购保护</div>
      <div className="mp-cell-group px-4 py-4">
        <p className="text-wx-sm text-wx-secondary">
          限制保健品等品类进入常买与语音加购；大额订单可同步通知。
        </p>
        {elders.map((elder) => (
          <ElderPolicyEditor
            key={elder.user_id}
            elder={elder}
            caregiverUserId={user.user_id}
            onSaved={() => void load()}
          />
        ))}
      </div>
    </section>
  );
}
