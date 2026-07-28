import type { User } from "../types/api";

interface SettingsProfileHeaderProps {
  user: User;
  isWechatLoggedIn: boolean;
  familySize: number;
  activeBadgeLabel?: string | null;
}

export default function SettingsProfileHeader({
  user,
  isWechatLoggedIn,
  familySize,
  activeBadgeLabel,
}: SettingsProfileHeaderProps) {
  const displayName = isWechatLoggedIn
    ? (user.wechat_nickname ?? "微信会员")
    : "厚宁会员";

  const memberInfo = user.pos_member_card_no
    ? `会员卡${user.pos_member_card_no}`
    : isWechatLoggedIn
      ? "已绑定微信" : "登录享会员价";

  const points =
    user.pos_member_points != null ? `积分 ${user.pos_member_points}` : null;

  return (
    <section className="pdd-profile-header">
      <div className="flex items-center gap-3">
        {isWechatLoggedIn && user.wechat_avatar_url ? (
          <img
            src={user.wechat_avatar_url}
            alt=""
            className="h-14 w-14 rounded-full border-2 border-white/40 object-cover"
          />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/20 text-2xl">
            👤
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="pdd-profile-name">{displayName}</p>
          <p className="pdd-profile-desc">
            {memberInfo} · {familySize} 人用餐
          </p>
          {activeBadgeLabel && (
            <span className="pdd-profile-badge mt-1 inline-block">{activeBadgeLabel}</span>
          )}
          {points && <span className="pdd-profile-badge">{points}</span>}
        </div>
      </div>
    </section>
  );
}
