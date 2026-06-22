import { Link } from "react-router-dom";
import type { FoodReminderBatch } from "../types/api";

interface FoodRemindersBannerProps {
  batch: FoodReminderBatch | null;
  loading?: boolean;
}

export default function FoodRemindersBanner({ batch, loading }: FoodRemindersBannerProps) {
  if (loading || !batch?.reminders.length) {
    return null;
  }

  const summary = batch.reminders.find((item) => item.reminder_kind === "storage_summary");
  const nearExpiryCount = batch.reminders.filter((item) => item.reminder_kind === "near_expiry").length;

  return (
    <div className="mx-3 mt-3 rounded-xl bg-[#f0f9ff] px-4 py-3 ring-1 ring-[#bae6fd]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#0369a1]">储鲜提醒已生成</p>
          <p className="mt-1 text-xs leading-relaxed text-[#0c4a6e]/80">
            {summary?.body ??
              "已按家庭人数推算冷藏/冷冻存放、预计吃完与保质期提醒，到期前会推送通知。"}
          </p>
          {nearExpiryCount > 0 && (
            <p className="mt-1 text-xs font-medium text-pdd-red">
              含 {nearExpiryCount} 件临期/特价商品，请优先食用
            </p>
          )}
        </div>
        <Link
          to="/settings/food-reminders"
          className="shrink-0 rounded-full bg-[#0369a1] px-3 py-1.5 text-xs font-medium text-white"
        >
          查看
        </Link>
      </div>
    </div>
  );
}
