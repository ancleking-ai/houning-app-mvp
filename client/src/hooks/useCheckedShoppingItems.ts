import { useCallback, useEffect, useMemo, useState } from "react";

const STORAGE_PREFIX = "houning_checked_items:";

export function buildCheckedItemsStorageKey(
  recipeIds: string[],
  familySize: number
): string {
  const sorted = [...recipeIds].sort().join(",");
  return `${STORAGE_PREFIX}${sorted}:${familySize}`;
}

function readCheckedIds(key: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) {
      return new Set();
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

function writeCheckedIds(key: string, ids: Set<string>): void {
  if (ids.size === 0) {
    sessionStorage.removeItem(key);
    return;
  }
  sessionStorage.setItem(key, JSON.stringify([...ids]));
}

export function useCheckedShoppingItems(
  recipeIds: string[],
  familySize: number,
  productIds: string[],
  enabled: boolean
) {
  const storageKey = useMemo(() => {
    if (!enabled || recipeIds.length === 0) {
      return null;
    }
    return buildCheckedItemsStorageKey(recipeIds, familySize);
  }, [enabled, recipeIds, familySize]);

  const validProductIds = useMemo(
    () => new Set(productIds),
    [productIds]
  );

  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!storageKey) {
      setCheckedIds(new Set());
      return;
    }
    setCheckedIds(readCheckedIds(storageKey));
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || productIds.length === 0) {
      return;
    }
    setCheckedIds((prev) => {
      const next = new Set([...prev].filter((id) => validProductIds.has(id)));
      if (next.size === prev.size) {
        return prev;
      }
      writeCheckedIds(storageKey, next);
      return next;
    });
  }, [storageKey, productIds, validProductIds]);

  const persist = useCallback(
    (next: Set<string>) => {
      if (storageKey) {
        writeCheckedIds(storageKey, next);
      }
    },
    [storageKey]
  );

  const toggleChecked = useCallback(
    (productId: string) => {
      setCheckedIds((prev) => {
        const next = new Set(prev);
        if (next.has(productId)) {
          next.delete(productId);
        } else {
          next.add(productId);
        }
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const clearChecked = useCallback(() => {
    setCheckedIds(new Set());
    if (storageKey) {
      sessionStorage.removeItem(storageKey);
    }
  }, [storageKey]);

  const isChecked = useCallback(
    (productId: string) => checkedIds.has(productId),
    [checkedIds]
  );

  const totalCount = productIds.length;
  const checkedCount = useMemo(
    () => productIds.filter((id) => checkedIds.has(id)).length,
    [productIds, checkedIds]
  );
  const allChecked = totalCount > 0 && checkedCount === totalCount;

  return {
    checkedCount,
    totalCount,
    allChecked,
    isChecked,
    toggleChecked,
    clearChecked,
  };
}
