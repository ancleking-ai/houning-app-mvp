import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { useUser } from "../context/UserContext";
import { trackEvent } from "../utils/analytics";
import type { DeliveryOrder } from "../types/api";
import { getSelectedProducts, setLastSuggestions, setSelectedProducts, clearLastPurchaseContext, clearPostPurchaseAssistantPushed } from "../utils/storage";
export function useSelectedProducts() {
  const { user } = useUser();
  const userId = user?.user_id;

  const [selectedProducts, setSelectedProductsState] = useState<string[]>(() =>
    getSelectedProducts()
  );
  const [syncReady, setSyncReady] = useState(false);
  const [purchaseCompletedAt, setPurchaseCompletedAt] = useState<string | null>(
    null
  );
  const [lastOrder, setLastOrder] = useState<DeliveryOrder | null>(null);
  const persistTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!userId) {
      setSyncReady(true);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const cart = await api.getCart(userId);
        if (!cancelled) {
          setSelectedProducts(cart.product_ids);
          setSelectedProductsState(cart.product_ids);
          setPurchaseCompletedAt(cart.purchase_completed_at);
          setLastOrder(cart.last_order ?? null);
        }
      } catch {
        if (!cancelled) {
          setSelectedProductsState(getSelectedProducts());
        }
      } finally {
        if (!cancelled) {
          setSyncReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const persist = useCallback(
    (next: string[]) => {
      setSelectedProductsState(next);
      setSelectedProducts(next);
      window.dispatchEvent(new Event("selected-products-updated"));

      if (!userId || !syncReady) {
        return;
      }

      if (persistTimer.current) {
        window.clearTimeout(persistTimer.current);
      }
      persistTimer.current = window.setTimeout(() => {
        void api.saveCart(userId, next).catch(() => {});
      }, 300);
    },
    [userId, syncReady]
  );

  const toggleProduct = useCallback(
    (productId: string) => {
      const current = getSelectedProducts();
      const selected = !current.includes(productId);
      const next = selected
        ? [...current, productId]
        : current.filter((id) => id !== productId);
      trackEvent("product_toggled", {
        product_id: productId,
        selected,
        cart_size: next.length,
      });
      persist(next);
    },
    [persist]
  );

  const seedProducts = useCallback(
    (productIds: string[]) => {
      const unique = [...new Set(productIds)];
      trackEvent("shopping_list_to_store", {
        product_count: unique.length,
        product_ids: unique,
      });
      persist(unique);
    },
    [persist]
  );

  const clearProducts = useCallback(() => {
    persist([]);
    setPurchaseCompletedAt(null);
  }, [persist]);

  const completePurchase = useCallback(async () => {
    if (!userId) {
      throw new Error("用户未初始化");
    }
    const result = await api.completePurchase(userId);
    setPurchaseCompletedAt(result.purchase_completed_at);
    return result;
  }, [userId]);

  const resetPurchase = useCallback(async () => {
    if (userId) {
      await api.resetCart(userId);
    }
    persist([]);
    setPurchaseCompletedAt(null);
    setLastOrder(null);
    clearLastPurchaseContext();
    clearPostPurchaseAssistantPushed();
    setLastSuggestions([]);
  }, [userId, persist]);

  return {
    selectedProducts,
    syncReady,
    purchaseCompletedAt,
    lastOrder,
    toggleProduct,
    seedProducts,
    clearProducts,
    completePurchase,
    resetPurchase,
  };
}
