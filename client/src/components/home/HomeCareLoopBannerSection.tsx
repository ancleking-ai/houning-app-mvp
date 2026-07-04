import { useEffect, useState } from "react";
import { api } from "../../api/client";
import { useUser } from "../../context/UserContext";
import type { CareLoopOverview } from "../../types/api";
import HomeCareLoopBanner from "./HomeCareLoopBanner";
import HomeCashCheckInBanner from "./HomeCashCheckInBanner";
import HomeCareJarBanner from "./HomeCareJarBanner";

/**
 * Renders merged CareLoop banner or legacy dual banners per Admin config.
 */
export default function HomeCareLoopBannerSection() {
  const { user } = useUser();
  const [overview, setOverview] = useState<CareLoopOverview | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user?.user_id) {
      setOverview(null);
      setLoaded(false);
      return;
    }
    void api
      .getCareLoopOverview(user.user_id)
      .then(setOverview)
      .catch(() => setOverview(null))
      .finally(() => setLoaded(true));
  }, [user?.user_id]);

  if (!user?.user_id || !loaded) {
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
