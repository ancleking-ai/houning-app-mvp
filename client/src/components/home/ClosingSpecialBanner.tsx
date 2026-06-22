import { Link } from "react-router-dom";
import type { ClosingSpecialStatus } from "../../types/api";

interface ClosingSpecialBannerProps {
  status: ClosingSpecialStatus | null;
}

export default function ClosingSpecialBanner({ status }: ClosingSpecialBannerProps) {
  if (!status?.message) {
    return null;
  }

  return (
    <Link
      to="/?highlight=flash-deals"
      className="mx-3 mt-2 block rounded-xl px-4 py-3 text-white active:opacity-90"
      style={{ background: "linear-gradient(135deg, #ff6034, #e02e24)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium opacity-90">
          {status.title ?? "关门前特价"}
        </p>
        <span className="rounded bg-white/20 px-2 py-0.5 text-[10px]">
          {status.close_time} 关门
        </span>
      </div>
      <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug">{status.message}</p>
      <p className="mt-1 text-xs opacity-90">点击查看限时特价 · 临期好物优先</p>
    </Link>
  );
}
