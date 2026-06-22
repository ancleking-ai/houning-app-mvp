import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useUser } from "../context/UserContext";
import type { FamilyProfileStatus } from "../types/api";

export default function FamilyProfileSummary() {
  const { user, familySize } = useUser();
  const [status, setStatus] = useState<FamilyProfileStatus | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void api.getFamilyProfile(user.user_id).then((data) => {
      if (!cancelled) setStatus(data);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!user) return null;

  const completed = status?.completed_count ?? 0;
  const complete = status?.profile_complete ?? false;
  const claimed = status?.coupon_claimed ?? false;

  return (
    <Link
      to="/settings/family-members"
      className="mx-4 mb-3 flex items-center gap-3 rounded-lg bg-white px-4 py-3 ring-1 ring-wx-border active:bg-[#fafafa]"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff0f0] text-lg">
        👨‍👩‍👧
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-wx-sm font-medium text-wx-text">家庭成员资料</p>
        <p className="mt-0.5 text-wx-xs text-wx-secondary">
          {complete
            ? claimed
              ? "已完善 · 含过敏/慢性病档案"
              : "已完善 · 可领 ¥5 优惠券"
            : `完善 ${completed}/${familySize} 人 · 含过敏忌口`}
        </p>
      </div>
      {!complete && (
        <span className="shrink-0 rounded-full bg-pdd-red px-2 py-0.5 text-[10px] text-white">
          待完善
        </span>
      )}
      {complete && !claimed && (
        <span className="shrink-0 rounded-full bg-pdd-red px-2 py-0.5 text-[10px] text-white">
          领券
        </span>
      )}
      <span className="shrink-0 text-wx-secondary" aria-hidden>
        ›
      </span>
    </Link>
  );
}
