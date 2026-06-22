import { useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import {
  dismissFamilyProfileNudge,
  isFamilyProfileNudgeDismissed,
  useFamilyProfileStatus,
} from "../hooks/useFamilyProfileStatus";

interface FamilyProfileNudgeBannerProps {
  /** home: 可关闭；postPurchase: 购后场景强调转化 */
  variant?: "home" | "postPurchase";
}

export default function FamilyProfileNudgeBanner({
  variant = "home",
}: FamilyProfileNudgeBannerProps) {
  const { status, familySize, profileComplete, couponClaimed, needsNudge, loading } =
    useFamilyProfileStatus();
  const [dismissed, setDismissed] = useState(
    () => variant === "home" && isFamilyProfileNudgeDismissed()
  );

  if (loading || !needsNudge || dismissed || !status) {
    return null;
  }

  const completed = status.completed_count;
  const dismissible = variant === "home";

  const handleDismiss = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    dismissFamilyProfileNudge();
    setDismissed(true);
  };

  const title = !profileComplete
    ? "完善家庭过敏/忌口，推荐更精准"
    : "家庭资料已完善";

  const subtitle = !profileComplete
    ? `填写 ${familySize} 位成员健康档案，购后菜谱自动避开过敏食材 · 完善可领 ¥5 券（${completed}/${familySize}）`
    : "点击领取完善资料券 · 满 50 减 5";

  const cta = !profileComplete ? "去完善" : "领券";

  return (
    <div
      className={[
        "pdd-family-nudge",
        variant === "postPurchase" ? "pdd-family-nudge-post" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Link to="/settings/family-members" className="pdd-family-nudge-link">
        <span className="pdd-family-nudge-icon" aria-hidden>
          👨‍👩‍👧
        </span>
        <span className="pdd-family-nudge-body">
          <span className="pdd-family-nudge-title">{title}</span>
          <span className="pdd-family-nudge-sub">{subtitle}</span>
        </span>
        <span className="pdd-family-nudge-cta">{cta}</span>
      </Link>
      {dismissible && (
        <button
          type="button"
          className="pdd-family-nudge-close"
          aria-label="关闭提示"
          onClick={handleDismiss}
        >
          ×
        </button>
      )}
      {variant === "postPurchase" && !couponClaimed && (
        <button
          type="button"
          className="pdd-family-nudge-later"
          onClick={() => setDismissed(true)}
        >
          稍后再说
        </button>
      )}
    </div>
  );
}
