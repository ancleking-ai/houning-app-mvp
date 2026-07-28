const BASE_URL = "/api/v1";

import {
  clearStoredSessionToken,
  getStoredSessionToken,
} from "../utils/storage";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function authHeaders(): Record<string, string> {
  const token = getStoredSessionToken();
  if (!token) {
    return {};
  }
  return { Authorization: `Bearer ${token}` };
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
        ...options?.headers,
      },
      ...options,
    });
  } catch {
    throw new ApiError(
      "无法连接后端。请在项目根目录运行: npm run dev",
      0
    );
  }

  if (!response.ok) {
    let message = `请求失败 (${response.status})`;
    let code: string | undefined;
    try {
      const body = (await response.json()) as { error?: string; message?: string };
      if (body.message) {
        message = body.message;
        code = body.error;
      } else if (body.error) {
        message = body.error;
        code = body.error;
      }
    } catch {
      if (response.status === 503 || response.status === 502) {
        message =
          "后端未启动。请在项目根目录运行: npm run dev（会自动启动前后端）";
      } else if (response.status >= 500) {
        message =
          "后端异常。请确认已运行 npm run dev；若仍失败请执行 npm run rebuild:native && npm run seed";
      }
    }
    throw new ApiError(message, response.status, code);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

async function streamAssistantMessage(
  sessionId: string,
  input: {
    content: string;
    client_message_id?: string;
    entry_context?: Record<string, unknown>;
  },
  onChunk?: (text: string) => void
): Promise<import("../types/api.js").AssistantSendMessageResult> {
  let response: Response;
  try {
    response = await fetch(
      `${BASE_URL}/assistant/sessions/${encodeURIComponent(sessionId)}/messages?stream=true`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          ...authHeaders(),
        },
        body: JSON.stringify(input),
      }
    );
  } catch {
    throw new ApiError("无法连接后端。请在项目根目录运行: npm run dev", 0);
  }

  if (!response.ok || !response.body) {
    throw new ApiError(`流式请求失败 (${response.status})`, response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: import("../types/api.js").AssistantSendMessageResult | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      const lines = part.split("\n");
      let event = "message";
      let data = "";
      for (const line of lines) {
        if (line.startsWith("event:")) {
          event = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          data += line.slice(5).trim();
        }
      }
      if (!data) {
        continue;
      }
      if (event === "chunk") {
        const parsed = JSON.parse(data) as { text?: string };
        if (parsed.text) {
          onChunk?.(parsed.text);
        }
      } else if (event === "done") {
        result = JSON.parse(data) as import("../types/api.js").AssistantSendMessageResult;
      }
    }
  }

  if (!result) {
    throw new ApiError("流式响应不完整", 500);
  }
  return result;
}

export const api = {
  getProductCatalog(query?: string) {
    const q = query?.trim();
    const suffix = q ? `?q=${encodeURIComponent(q)}` : "";
    return request<import("../types/api.js").ProductCatalog>(`/products${suffix}`);
  },

  getCart(userId: string) {
    return request<import("../types/api.js").UserCart>(
      `/shopping-list/cart?user_id=${encodeURIComponent(userId)}`
    );
  },

  saveCart(userId: string, productIds: string[]) {
    return request<{ user_id: string; product_ids: string[] }>(
      "/shopping-list/cart",
      {
        method: "PUT",
        body: JSON.stringify({ user_id: userId, product_ids: productIds }),
      }
    );
  },

  completePurchase(userId: string, limit = 6) {
    return request<import("../types/api.js").PurchaseCompleteResult>(
      "/shopping-list/cart/complete",
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId, limit }),
      }
    );
  },

  resetCart(userId: string) {
    return request<{ ok: boolean }>("/shopping-list/cart/reset", {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },

  getDeliveryConfig() {
    return request<import("../types/api.js").DeliveryConfig>("/orders/config");
  },

  checkoutDelivery(input: {
    user_id: string;
    contact_name: string;
    contact_phone: string;
    delivery_address: string;
    delivery_slot: string;
    save_profile?: boolean;
    limit?: number;
  }) {
    return request<import("../types/api.js").CheckoutResult>("/orders/checkout", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getLatestDeliveryOrder(userId: string) {
    return request<{ order: import("../types/api.js").DeliveryOrder | null }>(
      `/orders/latest?user_id=${encodeURIComponent(userId)}`
    );
  },

  getLatestClosingNote(userId: string) {
    return request<{ record: import("../types/api.js").PersistedClosingNoteRecord | null }>(
      `/orders/closing-note/latest?user_id=${encodeURIComponent(userId)}`
    );
  },

  listMemberOrders(userId: string, limit = 20) {
    return request<{ orders: import("../types/api.js").MemberOrderSummary[] }>(
      `/orders/history?user_id=${encodeURIComponent(userId)}&limit=${limit}`
    );
  },

  getFrequentProducts(userId: string) {
    return request<import("../types/api.js").FrequentProductsResponse>(
      `/members/${encodeURIComponent(userId)}/frequent-products`
    );
  },

  getElderModeConfig() {
    return request<import("../types/api.js").ElderModeConfigResponse>("/elder-mode/config");
  },

  createElderAssistRequest(input: {
    user_id: string;
    source: import("../types/api.js").ElderAssistSource;
    note?: string;
  }) {
    return request<{ request: import("../types/api.js").ElderAssistRequest }>(
      "/elder-mode/assist-request",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  checkElderOrderAnomaly(input: {
    user_id: string;
    payable: number;
    product_ids: string[];
  }) {
    return request<import("../types/api.js").ElderOrderAnomalyResult>(
      "/elder-mode/anomaly-check",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  notifyElderFamily(input: {
    user_id: string;
    product_names: string[];
    source: "assistant" | "checkout" | "anomaly";
    order_id?: string;
    amount?: number;
  }) {
    return request<{ notified: number }>("/elder-mode/family-notify", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  listFamilyEldersForPolicy(caregiverUserId: string) {
    return request<{ elders: import("../types/api.js").ElderFamilyPolicyMember[] }>(
      `/elder-mode/family-elders?caregiver_user_id=${encodeURIComponent(caregiverUserId)}`
    );
  },

  getElderPurchasePolicy(input: {
    elder_user_id: string;
    caregiver_user_id?: string;
  }) {
    const params = new URLSearchParams({ elder_user_id: input.elder_user_id });
    if (input.caregiver_user_id) {
      params.set("caregiver_user_id", input.caregiver_user_id);
    }
    return request<{
      policy: import("../types/api.js").CaregiverPurchasePolicy | null;
      merged: import("../types/api.js").CaregiverPurchasePolicy | null;
    }>(`/elder-mode/purchase-policy?${params.toString()}`);
  },

  updateElderPurchasePolicy(input: {
    caregiver_user_id: string;
    elder_user_id: string;
    blocked_categories?: string[];
    blocked_product_ids?: string[];
    notify_on_ai_order?: boolean;
  }) {
    return request<{ policy: import("../types/api.js").CaregiverPurchasePolicy }>(
      "/elder-mode/purchase-policy",
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
  },

  getDeliveryOrderDetail(userId: string, orderId: string) {
    return request<{ order: import("../types/api.js").DeliveryOrder }>(
      `/orders/${encodeURIComponent(orderId)}?user_id=${encodeURIComponent(userId)}`
    );
  },

  getPosOrderDetail(userId: string, purchaseId: string) {
    return request<{ order: import("../types/api.js").MemberPosOrderDetail }>(
      `/orders/pos/${encodeURIComponent(purchaseId)}?user_id=${encodeURIComponent(userId)}`
    );
  },

  getStorePlan(userId: string) {
    return request<import("../types/api.js").StorePlanStatus>(
      `/shopping-list/store-plan?user_id=${encodeURIComponent(userId)}`
    );
  },

  saveStorePlan(userId: string, productIds: string[]) {
    return request<{ user_id: string; store_plan_product_ids: string[] }>(
      "/shopping-list/store-plan",
      {
        method: "PUT",
        body: JSON.stringify({ user_id: userId, product_ids: productIds }),
      }
    );
  },

  getStorePlanDevSimEnabled() {
    return request<{ enabled: boolean }>("/shopping-list/store-plan/dev-sim");
  },

  simulateStorePosCheckout(userId: string) {
    return request<import("../types/api.js").PosTransactionResult>(
      "/shopping-list/store-plan/simulate-pos",
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  getCashRewardStatus(userId: string) {
    return request<import("../types/api.js").CashRewardStatus>(
      `/cash-rewards/status?user_id=${encodeURIComponent(userId)}`
    );
  },

  cashRewardCheckin(userId: string) {
    return request<import("../types/api.js").CashCheckinResult>(
      "/cash-rewards/checkin",
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  claimCashRewardTask(userId: string, taskId: string) {
    return request<import("../types/api.js").CashTaskClaimResult>(
      `/cash-rewards/tasks/${encodeURIComponent(taskId)}/claim`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  withdrawCashReward(userId: string) {
    return request<import("../types/api.js").CashWithdrawResult>(
      "/cash-rewards/withdraw",
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  shareHelpCashReward(userId: string, shareRef: string) {
    return request<import("../types/api.js").CashShareHelpResult>(
      "/cash-rewards/share/help",
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId, share_ref: shareRef }),
      }
    );
  },

  getCareSavingsOverview(userId: string) {
    return request<import("../types/api.js").CareSavingsOverview>(
      `/care-savings/overview?user_id=${encodeURIComponent(userId)}`
    );
  },

  getCareLoopOverview(userId: string) {
    return request<import("../types/api.js").CareLoopOverview>(
      `/care-savings/loop-overview?user_id=${encodeURIComponent(userId)}`
    );
  },

  createCareGoal(input: {
    user_id: string;
    template_id: string;
    beneficiary_label?: string;
    retroactive_source_type?: "delivery_order" | "pos_purchase";
    retroactive_source_ref?: string;
  }) {
    return request<import("../types/api.js").CreateCareGoalResult>("/care-savings/goals", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  cancelCareGoal(userId: string, goalId: string) {
    return request<{ ok: boolean }>(`/care-savings/goals/${encodeURIComponent(goalId)}/cancel`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },

  redeemCareGoal(userId: string, goalId: string) {
    return request<import("../types/api.js").RedeemCareGoalResult>(
      `/care-savings/goals/${encodeURIComponent(goalId)}/redeem`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  getPosPostPurchase() {
    return request<{
      purchase: import("../types/api.js").PosPurchase | null;
      post_purchase: import("../types/api.js").PurchaseCompleteResult | null;
    }>("/members/pos/post-purchase");
  },

  getRecommendations(limit = 4, userId?: string, options?: { health_boost?: boolean }) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (userId?.trim()) {
      params.set("user_id", userId.trim());
    }
    if (options?.health_boost) {
      params.set("health_boost", "true");
    }
    return request<{
      recipes: import("../types/api.js").RecipeSummary[];
      recommendation_context?: string | null;
      store_context?: import("../types/api.js").StoreRecommendContext;
      sale_updated_at?: string;
    }>(`/recipes/recommendations?${params.toString()}`);
  },

  getRecommendationsByProducts(input: {
    product_ids: string[];
    limit?: number;
    health_preferences?: string[];
    user_id?: string;
    health_boost?: boolean;
  }) {
    return request<{
      recipes: import("../types/api.js").RecipeSummary[];
      recommendation_context?: string | null;
      store_context?: import("../types/api.js").StoreRecommendContext;
    }>(
      "/recipes/recommendations/by-products",
      {
        method: "POST",
        body: JSON.stringify({
          product_ids: input.product_ids,
          limit: input.limit ?? 6,
          health_preferences: input.health_preferences,
          user_id: input.user_id,
          health_boost: input.health_boost === true,
        }),
      }
    );
  },

  getRecipes(tag?: string) {
    const query = tag ? `?tag=${encodeURIComponent(tag)}` : "";
    return request<{ recipes: import("../types/api.js").RecipeSummary[] }>(
      `/recipes${query}`
    );
  },

  getRecipe(recipeId: string) {
    return request<import("../types/api.js").RecipeDetail>(`/recipes/${recipeId}`);
  },

  generateMealPlan(input: {
    mode: import("../types/api.js").MealPlanMode;
    days?: number;
    health_preferences?: string[];
    exclude_recipe_ids?: string[];
    user_id?: string;
  }) {
    return request<import("../types/api.js").MealPlanResult>(
      "/meal-plans/generate",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  generateShoppingList(recipeIds: string[], familySize: number) {
    return request<import("../types/api.js").ShoppingListResult>(
      "/shopping-list/generate",
      {
        method: "POST",
        body: JSON.stringify({ recipe_ids: recipeIds, family_size: familySize }),
      }
    );
  },

  createUser(familySize = 2) {
    return request<import("../types/api.js").User>("/users", {
      method: "POST",
      body: JSON.stringify({ family_size: familySize }),
    });
  },

  getUser(userId: string) {
    return request<import("../types/api.js").User>(`/users/${userId}`);
  },

  updateUserFamilySize(userId: string, familySize: number) {
    return request<import("../types/api.js").User>(`/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ family_size: familySize }),
    });
  },

  patchUser(
    userId: string,
    patch: {
      family_size?: number;
      layout_preference?: import("../types/api.js").LayoutPreference;
      health_preferences?: string[];
      list_push_enabled?: boolean;
      price_alert_enabled?: boolean;
    }
  ) {
    return request<import("../types/api.js").User>(`/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  getHealthTags() {
    return request<{ tags: import("../types/api.js").HealthTag[] }>(
      "/users/health-tags"
    );
  },

  getFamilyMemberOptions() {
    return request<import("../types/api.js").FamilyMemberOptions>(
      "/users/family-members/options"
    );
  },

  getFamilyProfile(userId: string) {
    return request<import("../types/api.js").FamilyProfileStatus>(
      `/users/${userId}/family-members`
    );
  },

  saveFamilyMembers(userId: string, members: import("../types/api.js").FamilyMemberInput[]) {
    return request<import("../types/api.js").SaveFamilyMembersResult>(
      `/users/${userId}/family-members`,
      {
        method: "PUT",
        body: JSON.stringify({ members }),
      }
    );
  },

  claimFamilyProfileCoupon(userId: string) {
    return request<import("../types/api.js").ClaimFamilyProfileCouponResult>(
      `/users/${userId}/family-members/claim-coupon`,
      { method: "POST" }
    );
  },

  getSavedShoppingList(userId: string, actorUserId?: string) {
    const query = actorUserId
      ? `?user_id=${encodeURIComponent(userId)}&actor_user_id=${encodeURIComponent(actorUserId)}`
      : `?user_id=${encodeURIComponent(userId)}`;
    return request<import("../types/api.js").SavedShoppingList>(
      `/shopping-list/saved${query}`
    );
  },

  saveShoppingList(userId: string, recipeIds: string[]) {
    return request<import("../types/api.js").SavedShoppingList>(
      "/shopping-list/saved",
      {
        method: "PUT",
        body: JSON.stringify({ user_id: userId, recipe_ids: recipeIds }),
      }
    );
  },

  getMyHousehold(userId: string) {
    return request<
      | import("../types/api.js").HouseholdDetail
      | { household: null; members?: undefined; my_role?: undefined }
    >(`/households/mine?user_id=${encodeURIComponent(userId)}`);
  },

  createHousehold(userId: string, name: string, displayName: string) {
    return request<import("../types/api.js").HouseholdDetail>("/households", {
      method: "POST",
      body: JSON.stringify({
        user_id: userId,
        name,
        display_name: displayName,
      }),
    });
  },

  joinHousehold(
    userId: string,
    inviteCode: string,
    displayName: string,
    role: "member" | "caregiver"
  ) {
    return request<import("../types/api.js").HouseholdDetail>("/households/join", {
      method: "POST",
      body: JSON.stringify({
        user_id: userId,
        invite_code: inviteCode,
        display_name: displayName,
        role,
      }),
    });
  },

  leaveHousehold(userId: string) {
    return request<{ ok: boolean }>("/households/leave", {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },

  updateMemberFamilySize(
    actorUserId: string,
    targetUserId: string,
    familySize: number
  ) {
    return request<import("../types/api.js").User>(
      `/households/members/${targetUserId}/family-size`,
      {
        method: "PATCH",
        body: JSON.stringify({
          actor_user_id: actorUserId,
          family_size: familySize,
        }),
      }
    );
  },

  getInventoryStatus() {
    return request<import("../types/api.js").InventoryStatus>("/inventory/status");
  },

  syncInventory() {
    return request<import("../types/api.js").InventoryStatus>("/inventory/sync", {
      method: "POST",
    });
  },

  getNotifications(userId: string, limit = 30) {
    return request<import("../types/api.js").NotificationListResult>(
      `/notifications?user_id=${encodeURIComponent(userId)}&limit=${limit}`
    );
  },

  getUnreadNotificationCount(userId: string) {
    return request<{ unread_count: number }>(
      `/notifications/unread-count?user_id=${encodeURIComponent(userId)}`
    );
  },

  markNotificationRead(userId: string, notificationId: string) {
    return request<import("../types/api.js").AppNotification>(
      `/notifications/${encodeURIComponent(notificationId)}/read`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  markAllNotificationsRead(userId: string) {
    return request<{ updated: number; unread_count: number }>(
      "/notifications/read-all",
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  getAuthStatus() {
    return request<{ wechat_mode: "mock" | "live"; wechat_configured: boolean }>(
      "/auth/status"
    );
  },

  loginWithWechat(input: {
    code: string;
    merge_user_id?: string;
    nickname?: string;
    avatar_url?: string;
  }) {
    return request<import("../types/api.js").AuthLoginResult>("/auth/wechat/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getAuthMe() {
    return request<import("../types/api.js").User>("/auth/me");
  },

  logout() {
    return request<{ ok: boolean }>("/auth/logout", { method: "POST" }).finally(() => {
      clearStoredSessionToken();
    });
  },

  getPosStatus() {
    return request<{
      pos_mode: "mock" | "live";
      pos_configured: boolean;
      pilot_store_id: string;
    }>("/members/pos/status");
  },

  getPosDemoMembers() {
    return request<{ members: import("../types/api.js").PosDemoMember[] }>(
      "/members/pos/demo-members"
    );
  },

  bindPosMember(input: { phone?: string; member_card_no?: string }) {
    return request<import("../types/api.js").PosBindResult>("/members/pos/bind", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getPosPurchases(limit = 10) {
    return request<import("../types/api.js").PosPurchasesResult>(
      `/members/pos/purchases?limit=${limit}`
    );
  },

  getIntegrationStatus() {
    return Promise.all([this.getAuthStatus(), this.getPosStatus()]).then(
      ([auth, pos]) =>
        ({
          wechat_mode: auth.wechat_mode,
          wechat_configured: auth.wechat_configured,
          pos_mode: pos.pos_mode,
          pos_configured: pos.pos_configured,
          pilot_store_id: pos.pilot_store_id,
        }) satisfies import("../types/api.js").IntegrationStatus
    );
  },

  trackAnalyticsEvents(events: {
    user_id?: string | null;
    session_id?: string;
    event_name: string;
    properties?: Record<string, unknown>;
    path?: string;
  }[]) {
    return request<{ recorded: number }>("/analytics/events", {
      method: "POST",
      body: JSON.stringify({ events }),
    });
  },

  getAnalyticsSummary(days = 7) {
    return request<import("../types/api.js").AnalyticsSummary>(
      `/analytics/summary?days=${days}`
    );
  },

  getPlazaFeed(params: {
    sort?: "new" | "hot";
    limit?: number;
    offset?: number;
    user_id?: string;
  }) {
    const query = new URLSearchParams();
    if (params.sort) query.set("sort", params.sort);
    if (params.limit) query.set("limit", String(params.limit));
    if (params.offset) query.set("offset", String(params.offset));
    if (params.user_id) query.set("user_id", params.user_id);
    const qs = query.toString();
    return request<import("../types/api.js").PlazaFeedResult>(
      `/plaza/feed${qs ? `?${qs}` : ""}`
    );
  },

  getPlazaFollowAlong(params?: { limit?: number; offset?: number }) {
    const query = new URLSearchParams();
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.offset) query.set("offset", String(params.offset));
    const qs = query.toString();
    return request<{
      clusters: import("../types/api.js").PlazaRecipeCluster[];
      total: number;
    }>(`/plaza/follow-along${qs ? `?${qs}` : ""}`);
  },

  getPlazaRecipePosts(
    recipeId: string,
    params?: {
      sort?: "new" | "hot";
      limit?: number;
      offset?: number;
      user_id?: string;
    }
  ) {
    const query = new URLSearchParams();
    if (params?.sort) query.set("sort", params.sort);
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.offset) query.set("offset", String(params.offset));
    if (params?.user_id) query.set("user_id", params.user_id);
    const qs = query.toString();
    return request<import("../types/api.js").PlazaRecipePostsResult>(
      `/plaza/recipes/${encodeURIComponent(recipeId)}/posts${qs ? `?${qs}` : ""}`
    );
  },

  getPlazaPost(postId: string, userId?: string) {
    const qs = userId ? `?user_id=${encodeURIComponent(userId)}` : "";
    return request<import("../types/api.js").PlazaPost>(`/plaza/posts/${postId}${qs}`);
  },

  publishPlazaPost(input: {
    user_id: string;
    caption?: string;
    recipe_id?: string;
    images: { image_base64: string; content_type: string }[];
  }) {
    return request<import("../types/api.js").PublishPlazaPostResult>("/plaza/posts", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  togglePlazaPostLike(postId: string, userId: string) {
    return request<{ liked: boolean; like_count: number }>(
      `/plaza/posts/${postId}/like`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  togglePlazaPostFavorite(postId: string, userId: string) {
    return request<{ favorited: boolean; favorite_count: number }>(
      `/plaza/posts/${postId}/favorite`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  addPlazaComment(
    postId: string,
    userId: string,
    input: { content: string; quick_tag?: string | null }
  ) {
    return request<import("../types/api.js").PlazaComment>(
      `/plaza/posts/${postId}/comments`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId, ...input }),
      }
    );
  },

  getPlazaUserPosts(userId: string) {
    const qs = `?user_id=${encodeURIComponent(userId)}`;
    return request<{ posts: import("../types/api.js").PlazaPost[] }>(
      `/plaza/users/${userId}/posts${qs}`
    );
  },

  getPlazaUserFavorites(userId: string) {
    const qs = `?user_id=${encodeURIComponent(userId)}`;
    return request<{ posts: import("../types/api.js").PlazaPost[] }>(
      `/plaza/users/${userId}/favorites${qs}`
    );
  },

  getPlazaLeaderboard(type: import("../types/api.js").PlazaBadgeType = "chef") {
    return request<import("../types/api.js").PlazaLeaderboardResult>(
      `/plaza/leaderboard?type=${type}`
    );
  },

  getPlazaUserBadges(userId: string, scope: "all" | "care" | "plaza" = "all") {
    return request<{ badges: import("../types/api.js").MemberBadge[] }>(
      `/plaza/users/${userId}/badges?scope=${scope}`
    );
  },

  getActiveBadgeLabel(userId: string) {
    return request<{ label: string | null }>(`/plaza/users/${userId}/active-badge`);
  },

  getPlazaUserCoupons(userId: string) {
    return request<{ coupons: import("../types/api.js").MemberCoupon[] }>(
      `/plaza/users/${userId}/coupons`
    );
  },

  getAssistantStatus() {
    return request<import("../types/api.js").AssistantStatus>("/assistant/status");
  },

  openAssistant(input?: {
    entry_page?: string;
    entry_context?: Record<string, unknown>;
  }) {
    return request<import("../types/api.js").AssistantOpenResult>("/assistant/open", {
      method: "POST",
      body: JSON.stringify(input ?? {}),
    });
  },

  listAssistantSessions(limit = 20) {
    return request<{ sessions: import("../types/api.js").ChatSession[] }>(
      `/assistant/sessions?limit=${limit}`
    );
  },

  resumeAssistantSession(sessionId: string) {
    return request<{
      session: import("../types/api.js").ChatSession;
      messages: import("../types/api.js").ChatMessage[];
    }>(`/assistant/sessions/${encodeURIComponent(sessionId)}/resume`, {
      method: "POST",
    });
  },

  getAssistantMessages(sessionId: string, limit = 50) {
    return request<{ messages: import("../types/api.js").ChatMessage[] }>(
      `/assistant/sessions/${encodeURIComponent(sessionId)}/messages?limit=${limit}`
    );
  },

    sendAssistantMessage(
    sessionId: string,
    input: {
      content: string;
      content_type?: "text" | "image" | "voice";
      client_message_id?: string;
      entry_context?: Record<string, unknown>;
    },
    options?: { stream?: boolean; onChunk?: (text: string) => void }
  ) {
    if (options?.stream) {
      return streamAssistantMessage(sessionId, input, options.onChunk);
    }
    return request<import("../types/api.js").AssistantSendMessageResult>(
      `/assistant/sessions/${encodeURIComponent(sessionId)}/messages`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  listPriceWatches(status?: import("../types/api.js").PriceWatchStatus) {
    const qs = status ? `?status=${status}` : "";
    return request<{ watches: import("../types/api.js").PriceWatch[] }>(
      `/price-watches${qs}`
    );
  },

  searchPriceWatchProducts(q: string) {
    return request<{ products: import("../types/api.js").PriceWatchSearchProduct[] }>(
      `/price-watches/search?q=${encodeURIComponent(q)}`
    );
  },

  createPriceWatch(input: {
    product_id: string;
    watch_type: import("../types/api.js").PriceWatchType;
    target_price?: number | null;
    expires_in_days?: number;
  }) {
    return request<{ watch: import("../types/api.js").PriceWatch }>("/price-watches", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  cancelPriceWatch(watchId: string) {
    return request<{ watch: import("../types/api.js").PriceWatch }>(
      `/price-watches/${encodeURIComponent(watchId)}/cancel`,
      { method: "POST" }
    );
  },

  sendAssistantAction(sessionId: string, input: { message_id: string; action_id: string }) {
    return request<import("../types/api.js").AssistantActionResult>(
      `/assistant/sessions/${encodeURIComponent(sessionId)}/actions`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  invokeAssistantQuickReply(sessionId: string, value: string) {
    return request<import("../types/api.js").AssistantActionResult>(
      `/assistant/sessions/${encodeURIComponent(sessionId)}/quick-replies`,
      {
        method: "POST",
        body: JSON.stringify({ value }),
      }
    );
  },

  createGroupBuy(userId: string, productId: string) {
    return request<import("../types/api.js").GroupBuyDetail>("/group-buys", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, product_id: productId }),
    });
  },

  getGroupBuy(groupBuyId: string) {
    return request<import("../types/api.js").GroupBuyDetail>(
      `/group-buys/${encodeURIComponent(groupBuyId)}`
    );
  },

  joinGroupBuy(groupBuyId: string, userId: string) {
    return request<import("../types/api.js").GroupBuyDetail>(
      `/group-buys/${encodeURIComponent(groupBuyId)}/join`,
      {
        method: "POST",
        body: JSON.stringify({ user_id: userId }),
      }
    );
  },

  listActiveGroupBuysForProduct(productId: string) {
    return request<{ group_buys: import("../types/api.js").GroupBuyDetail[] }>(
      `/group-buys/product/${encodeURIComponent(productId)}/active`
    );
  },

  listMyGroupBuys(userId: string) {
    return request<{ group_buys: import("../types/api.js").GroupBuyDetail[] }>(
      `/group-buys/mine?user_id=${encodeURIComponent(userId)}`
    );
  },

  getFoodReminders(userId: string, batchId?: string) {
    const params = new URLSearchParams({ user_id: userId });
    if (batchId) {
      params.set("batch_id", batchId);
    }
    return request<{ reminders: import("../types/api.js").FoodReminder[] }>(
      `/food-reminders?${params.toString()}`
    );
  },

  getLatestFoodReminders(userId: string) {
    return request<import("../types/api.js").FoodReminderBatch>(
      `/food-reminders/latest?user_id=${encodeURIComponent(userId)}`
    );
  },

  getReplenishReminders(userId: string) {
    return request<{ reminders: import("../types/api.js").FoodReminder[] }>(
      `/food-reminders/replenish?user_id=${encodeURIComponent(userId)}`
    );
  },

  getClosingSpecials(userId?: string) {
    const params = userId ? `?user_id=${encodeURIComponent(userId)}` : "";
    return request<import("../types/api.js").ClosingSpecialStatus>(
      `/promotions/closing-specials${params}`
    );
  },
};
