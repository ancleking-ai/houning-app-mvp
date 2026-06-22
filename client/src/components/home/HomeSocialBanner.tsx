import { Link } from "react-router-dom";

interface HomeSocialBannerProps {
  hotRecipeName?: string;
  followCount?: number;
}

export default function HomeSocialBanner({
  hotRecipeName = "西红柿炒蛋",
  followCount = 12,
}: HomeSocialBannerProps) {
  return (
    <Link to="/plaza" className="pdd-social-banner">
      <span className="pdd-social-hot">跟做</span>
      <span className="pdd-social-text">
        今日 {hotRecipeName} · {followCount} 人跟做中
      </span>
      <span className="text-[12px] text-wx-secondary"></span>
    </Link>
  );
}
