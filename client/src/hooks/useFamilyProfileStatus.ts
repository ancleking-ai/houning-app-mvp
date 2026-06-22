import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { useUser } from "../context/UserContext";
import type { FamilyProfileStatus } from "../types/api";

const SESSION_DISMISS_KEY = "family_profile_nudge_dismissed";

export function isFamilyProfileNudgeDismissed(): boolean {
  try {
    return sessionStorage.getItem(SESSION_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissFamilyProfileNudge(): void {
  try {
    sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function useFamilyProfileStatus() {
  const { user, familySize } = useUser();
  const [status, setStatus] = useState<FamilyProfileStatus | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!user) {
      setStatus(null);
      return;
    }
    setLoading(true);
    try {
      const data = await api.getFamilyProfile(user.user_id);
      setStatus(data);
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const profileComplete = status?.profile_complete ?? false;
  const couponClaimed = status?.coupon_claimed ?? false;
  const needsNudge = Boolean(status && (!profileComplete || !couponClaimed));

  return {
    status,
    loading,
    familySize,
    profileComplete,
    couponClaimed,
    needsNudge,
    reload,
  };
}
