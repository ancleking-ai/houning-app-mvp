import type { CareLoopOverview } from "../../types/api";
import HomeCareLoopBanner from "./HomeCareLoopBanner";
import HomeCashCheckInBanner from "./HomeCashCheckInBanner";
import HomeCareJarBanner from "./HomeCareJarBanner";

interface HomeCareLoopBannerSectionProps {
  overview: CareLoopOverview | null;
  loaded: boolean;
}

/**
 * Renders merged CareLoop banner or legacy dual banners per Admin config.
 */
export default function HomeCareLoopBannerSection({
  overview,
  loaded,
}: HomeCareLoopBannerSectionProps) {
  if (!loaded) {
    return null;
  }

  const useCombined = Boolean(
    overview?.enabled &&
      overview.ui_skin === "care_loop" &&
      overview.show_combined_home_banner
  );

  if (useCombined && overview) {
    return <HomeCareLoopBanner overview={overview} />;
  }

  return (
    <>
      <HomeCashCheckInBanner />
      <HomeCareJarBanner />
    </>
  );
}
