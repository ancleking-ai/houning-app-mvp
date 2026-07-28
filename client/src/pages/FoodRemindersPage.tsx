import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import { ErrorState, LoadingState } from "../components/AsyncState";
import MpNavBar, { MpCellGroup, MpPage, MpPanel } from "../components/mp";
import { useUser } from "../context/UserContext";
import type { FoodReminder, FoodReminderKind } from "../types/api";

const KIND_LABELS: Record<FoodReminderKind, string> = {
  storage_summary: "总览",
  storage_tip: "存放建议",
  consume_by: "预计吃完",
  use_by: "最佳食用期",
  near_expiry: "临期提醒",
  replenish: "补货提醒",
};

const KIND_ORDER: FoodReminderKind[] = [
  "storage_summary",
  "storage_tip",
  "near_expiry",
  "consume_by",
  "replenish",
  "use_by",
];

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusLabel(reminder: FoodReminder): string {
  if (reminder.status === "sent") {
    return reminder.notified_at ? `已推送 · ${formatWhen(reminder.notified_at)}` : "已推送";
  }
  if (reminder.status === "pending") {
    return `计划 ${formatWhen(reminder.notify_at)}`;
  }
  return "";
}

export default function FoodRemindersPage() {
  const { user, familySize } = useUser();
  const [reminders, setReminders] = useState<FoodReminder[]>([]);
  const [purchasedAt, setPurchasedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.user_id) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const batch = await api.getLatestFoodReminders(user.user_id);
      setReminders(batch.reminders);
      setPurchasedAt(batch.purchased_at);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [user?.user_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<FoodReminderKind, FoodReminder[]>();
    for (const kind of KIND_ORDER) {
      map.set(kind, []);
    }
    for (const reminder of reminders) {
      const list = map.get(reminder.reminder_kind) ?? [];
      list.push(reminder);
      map.set(reminder.reminder_kind, list);
    }
    return KIND_ORDER.map((kind) => ({ kind, items: map.get(kind) ?? [] })).filter(
      (group) => group.items.length > 0
    );
  }, [reminders]);

  return (
    <MpPage>
      <MpNavBar
        title="储鲜提醒"
        subtitle={
          purchasedAt
            ? `最近采购 · ${familySize} 人用餐 · ${formatWhen(purchasedAt)}`
            : `按 ${familySize} 人用餐估算存放与食用时间`
        }
        showBack
      />

      {loading && <LoadingState text="加载储鲜提醒…" />}
      {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}

      {!loading && !error && reminders.length === 0 && (
        <div className="px-6 py-16 text-center">
          <p className="text-wx text-wx-text">完成采购后，这里会推算存放与食用时间</p>
          <p className="mt-2 text-wx-sm text-wx-secondary">
            含冷藏/冷冻建议、预计吃完时间、临期特价提醒等
          </p>
        </div>
      )}

      {!loading && !error && reminders.length > 0 && (
        <>
          <MpPanel className="mx-3 mt-2 px-4 py-3">
            <p className="text-wx-sm leading-relaxed text-wx-secondary">
              根据购物清单与家庭人数，为您推算存放方式、预计吃完时间与保质期提醒。到期前会通过通知中心推送。
            </p>
          </MpPanel>

          {grouped.map((group) => (
            <MpPanel key={group.kind} title={KIND_LABELS[group.kind]}>
              <MpCellGroup>
                {group.items.map((reminder) => (
                  <div key={reminder.reminder_id} className="mp-cell items-start py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mp-cell-label">{reminder.title}</span>
                        <span className="rounded bg-[#fff8f0] px-1.5 py-0.5 text-[10px] text-[#8a4b12]">
                          {reminder.storage_label}
                        </span>
                      </div>
                      <p className="mt-1 text-wx-sm leading-relaxed text-wx-secondary">
                        {reminder.body}
                      </p>
                      <p className="mt-1 text-[11px] text-wx-secondary/80">{statusLabel(reminder)}</p>
                    </div>
                  </div>
                ))}
              </MpCellGroup>
            </MpPanel>
          ))}
        </>
      )}
    </MpPage>
  );
}
