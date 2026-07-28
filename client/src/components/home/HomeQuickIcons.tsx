import { Link } from "react-router-dom";
import type { CareLoopOverview } from "../../types/api";

type HomeIconItem = {
  label: string;
  emoji: string;
  to: string;
  scrollTarget?: string;
  badge?: boolean;
};

const BASE_ICONS: HomeIconItem[] = [
  { to: "/cash-checkin", label: "签到现金", emoji: "💰" },
  { to: "/#flash-deals", label: "限时秒杀", emoji: "⏰", scrollTarget: "flash-deals" },
  { to: "/categories", label: "全部分类", emoji: "📦" },
  { to: "/recipes", label: "菜谱", emoji: "📖" },
  { to: "/quick-dishes", label: "快手菜", emoji: "🍳" },
  { to: "/meal-plan", label: "一周计划", emoji: "📅" },
  { to: "/plaza", label: "跟做广场", emoji: "👨‍🍳" },
  { to: "/plaza/coupons", label: "领券", emoji: "🎫" },
  { to: "/recommendations", label: "购后推荐", emoji: "🔥", badge: true },
  { to: "/settings", label: "会员价", emoji: "👑" },
];

function handleScrollClick(event: React.MouseEvent, targetId: string) {
  event.preventDefault();
  const el = document.getElementById(targetId);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function resolveCheckinLabel(overview: CareLoopOverview | null): string {
  if (overview?.enabled && overview.ui_skin === "care_loop") {
    return overview.copy.hub_checkin_cta;
  }
  return "签到现金";
}

export default function HomeQuickIcons({
  hasPostPurchase = false,
  careLoopOverview = null,
}: {
  hasPostPurchase?: boolean;
  careLoopOverview?: CareLoopOverview | null;
}) {
  const checkinLabel = resolveCheckinLabel(careLoopOverview);
  const icons = BASE_ICONS.map((item, index) =>
    index === 0 ? { ...item, label: checkinLabel } : item
  );

  return (
    <section className="pdd-icons" aria-label="快捷入口">
      <div className="pdd-icons-grid">
        {icons.map((item) =>
          item.scrollTarget ? (
            <a
              key={item.to}
              href={item.to}
              onClick={(event) => handleScrollClick(event, item.scrollTarget!)}
              className="pdd-icon-item"
            >
              <span className="pdd-icon-circle" aria-hidden>
                {item.emoji}
              </span>
              <span className="pdd-icon-label">{item.label}</span>
            </a>
          ) : (
            <Link key={item.to} to={item.to} className="pdd-icon-item relative">
              <span className="pdd-icon-circle" aria-hidden>
                {item.emoji}
              </span>
              {item.badge && hasPostPurchase && (
                <span className="absolute right-2 top-0 h-2 w-2 rounded-full bg-pdd-red" aria-hidden />
              )}
              <span className="pdd-icon-label">{item.label}</span>
            </Link>
          )
        )}
      </div>
    </section>
  );
}
