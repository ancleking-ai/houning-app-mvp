import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { CareLoopOverview } from "../types/api";
import { CARE_LOOP_UPDATED } from "../utils/careLoopEvents";

export function useCareLoopOverview(userId: string | undefined, refreshToken?: string) {
  const [overview, setOverview] = useState<CareLoopOverview | null>(null);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!userId) {
      setOverview(null);
      setLoaded(false);
      return;
    }
    setLoaded(false);
    try {
      setOverview(await api.getCareLoopOverview(userId));
    } catch {
      setOverview(null);
    } finally {
      setLoaded(true);
    }
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload, refreshToken]);

  useEffect(() => {
    const onUpdated = () => void reload();
    window.addEventListener(CARE_LOOP_UPDATED, onUpdated);
    return () => window.removeEventListener(CARE_LOOP_UPDATED, onUpdated);
  }, [reload]);

  return { overview, loaded, reload };
}
