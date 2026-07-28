import { getAdminToken } from "../utils/adminAuth";

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
  }
}

async function adminRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getAdminToken();
  let response: Response;

  try {
    response = await fetch(`/api/v1/admin${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "X-Admin-Token": token } : {}),
        ...options?.headers,
      },
      ...options,
    });
  } catch {
    throw new AdminApiError(
      "无法连接后端。请确认 npm run dev:server 已在 3001 端口运行",
      0
    );
  }

  if (!response.ok) {
    let message = `请求失败 (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) {
        message = body.error;
      }
    } catch {
      // ignore
    }
    throw new AdminApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export const adminApi = {
  getStatus() {
    return adminRequest<{ configured: boolean; pilot_store_id: string }>("/status");
  },

  verify(token: string) {
    return adminRequest<{ ok: boolean }>("/verify", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },

  getDashboard(days = 7) {
    return adminRequest<{
      analytics: import("../types/api.js").AnalyticsSummary;
      inventory: import("../types/api.js").InventoryStatus;
    }>(`/dashboard?days=${days}`);
  },

  getInsights(days = 7) {
    return adminRequest<import("../types/api.js").AdminInsights>(
      `/insights?days=${days}`
    );
  },

  debugRecommendations(body: {
    scene: "browse" | "post_purchase" | "meal_plan";
    limit?: number;
    user_id?: string;
    health_boost?: boolean;
    product_ids?: string[];
    meal_plan_mode?: "quick" | "healthy" | "family";
    day_count?: number;
  }) {
    return adminRequest<import("../types/api.js").AdminRecommendDebugResult>(
      "/recommendations/debug",
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    );
  },

  getRecommendStoreContext() {
    return adminRequest<import("../types/api.js").AdminRecommendStoreContext>(
      "/recommendations/store-context"
    );
  },

  setFeaturedTags(body: { tags: string[]; note?: string | null }) {
    return adminRequest<import("../types/api.js").AdminRecommendStoreContext>(
      "/recommendations/featured-tags",
      {
        method: "PUT",
        body: JSON.stringify(body),
      }
    );
  },

  getMembers(limit = 50, query?: string) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (query?.trim()) {
      params.set("q", query.trim());
    }
    return adminRequest<import("../types/api.js").AdminMembersOverview>(
      `/members?${params.toString()}`
    );
  },

  getMemberDetail(userId: string) {
    return adminRequest<import("../types/api.js").AdminMemberDetail>(
      `/members/${encodeURIComponent(userId)}`
    );
  },

  refreshMemberHabitTags(userId: string) {
    return adminRequest<import("../types/api.js").AdminMemberHabitTagsSnapshot>(
      `/members/${encodeURIComponent(userId)}/habit-tags/refresh`,
      { method: "POST" }
    );
  },

  getPurchases(input?: {
    days?: number;
    q?: string;
    user_id?: string;
    limit?: number;
    offset?: number;
  }) {
    const params = new URLSearchParams();
    if (input?.days) params.set("days", String(input.days));
    if (input?.q?.trim()) params.set("q", input.q.trim());
    if (input?.user_id) params.set("user_id", input.user_id);
    if (input?.limit) params.set("limit", String(input.limit));
    if (input?.offset) params.set("offset", String(input.offset));
    const query = params.toString();
    return adminRequest<import("../types/api.js").AdminPurchasesListResult>(
      `/purchases${query ? `?${query}` : ""}`
    );
  },

  getCoupons(input?: {
    status?: "active" | "used" | "expired";
    campaign_type?: string;
    q?: string;
    user_id?: string;
    limit?: number;
    offset?: number;
  }) {
    const params = new URLSearchParams();
    if (input?.status) params.set("status", input.status);
    if (input?.campaign_type) params.set("campaign_type", input.campaign_type);
    if (input?.q?.trim()) params.set("q", input.q.trim());
    if (input?.user_id) params.set("user_id", input.user_id);
    if (input?.limit) params.set("limit", String(input.limit));
    if (input?.offset) params.set("offset", String(input.offset));
    const query = params.toString();
    return adminRequest<import("../types/api.js").AdminCouponsListResult>(
      `/coupons${query ? `?${query}` : ""}`
    );
  },

  lookupCoupon(code: string) {
    return adminRequest<{ coupon: import("../types/api.js").AdminCouponListItem }>(
      `/coupons/lookup?code=${encodeURIComponent(code)}`
    );
  },

  issueCoupon(input: {
    user_id: string;
    title: string;
    discount_yuan: number;
    min_spend_yuan: number;
    campaign_type?: string;
    expires_days?: number;
  }) {
    return adminRequest<{ coupon: import("../types/api.js").AdminCouponListItem }>(
      "/coupons/issue",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  revokeCoupon(couponId: string, reason?: string) {
    return adminRequest<{ coupon: import("../types/api.js").AdminCouponListItem }>(
      `/coupons/${encodeURIComponent(couponId)}/revoke`,
      {
        method: "POST",
        body: JSON.stringify({ reason: reason ?? null }),
      }
    );
  },

  getAuditLogs(input?: {
    days?: number;
    action?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }) {
    const params = new URLSearchParams();
    if (input?.days) params.set("days", String(input.days));
    if (input?.action) params.set("action", input.action);
    if (input?.q?.trim()) params.set("q", input.q.trim());
    if (input?.limit) params.set("limit", String(input.limit));
    if (input?.offset) params.set("offset", String(input.offset));
    const query = params.toString();
    return adminRequest<import("../types/api.js").AdminAuditLogsListResult>(
      `/audit-logs${query ? `?${query}` : ""}`
    );
  },

  lookupRedeemCode(code: string) {
    return adminRequest<{ lookup: import("../types/api.js").AdminRedeemLookup }>(
      `/redeem/lookup?code=${encodeURIComponent(code)}`
    );
  },

  getRecentRedemptions(limit = 30) {
    return adminRequest<{ items: import("../types/api.js").AdminRedeemRecentItem[] }>(
      `/redeem/recent?limit=${limit}`
    );
  },

  lookupPosMember(input: { phone?: string; member_card_no?: string; user_id?: string }) {
    const params = new URLSearchParams();
    if (input.phone) params.set("phone", input.phone);
    if (input.member_card_no) params.set("member_card_no", input.member_card_no);
    if (input.user_id) params.set("user_id", input.user_id);
    return adminRequest<import("../types/api.js").PosTransactionLookup>(
      `/pos/lookup?${params.toString()}`
    );
  },

  simulatePosTransaction(input: {
    phone?: string;
    member_card_no?: string;
    user_id?: string;
    product_ids: string[];
    receipt_no?: string;
  }) {
    return adminRequest<import("../types/api.js").PosTransactionResult>(
      "/pos/simulate-transaction",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  getRecentPosTransactions(limit = 20) {
    return adminRequest<{ purchases: import("../types/api.js").PosPurchase[] }>(
      `/pos/recent-transactions?limit=${limit}`
    );
  },

  getMemberPurchases(userId: string, limit = 10) {
    return adminRequest<{ purchases: import("../types/api.js").PosPurchase[] }>(
      `/members/${userId}/purchases?limit=${limit}`
    );
  },

  getProducts() {
    return adminRequest<{ products: import("../types/api.js").Product[] }>("/products");
  },

  patchProduct(
    productId: string,
    patch: {
      product_name?: string;
      price?: number;
      list_price?: number | null;
      is_on_sale?: boolean;
      shelf_zone?: string;
      silent?: boolean;
    }
  ) {
    return adminRequest<import("../types/api.js").Product>(`/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  getRecipes() {
    return adminRequest<{ recipes: import("../types/api.js").RecipeSummary[] }>(
      "/recipes"
    );
  },

  getRecipe(recipeId: string) {
    return adminRequest<import("../types/api.js").RecipeDetail>(`/recipes/${recipeId}`);
  },

  patchRecipe(
    recipeId: string,
    patch: {
      recipe_name?: string;
      category_tags?: string;
      cooking_time_minutes?: number | null;
      difficulty?: string | null;
      health_tags?: string;
      steps?: string;
    }
  ) {
    return adminRequest<import("../types/api.js").RecipeDetail>(`/recipes/${recipeId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  syncInventory() {
    return adminRequest<import("../types/api.js").InventoryStatus>("/inventory/sync", {
      method: "POST",
    });
  },

  getMeta() {
    return adminRequest<{
      shelf_zones: string[];
      next_product_id: string;
      next_recipe_id: string;
      csv_templates?: Record<string, string>;
      image_upload?: Record<string, { max_bytes: number; allowed_types: string[] }>;
    }>("/meta");
  },

  createProduct(input: {
    product_id?: string;
    product_name: string;
    shelf_zone: string;
    category?: string | null;
    unit?: string | null;
    price?: number;
    list_price?: number | null;
    is_on_sale?: boolean;
  }) {
    return adminRequest<import("../types/api.js").Product>("/products", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  deleteProduct(productId: string) {
    return adminRequest<{ ok: boolean }>(`/products/${productId}`, {
      method: "DELETE",
    });
  },

  createRecipe(input: {
    recipe_id?: string;
    recipe_name: string;
    category_tags?: string;
    base_servings?: number;
    cooking_time_minutes?: number | null;
    difficulty?: string | null;
    health_tags?: string;
    steps?: string;
    ingredients?: import("../types/api.js").RecipeIngredientInput[];
  }) {
    return adminRequest<import("../types/api.js").RecipeDetail>("/recipes", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  deleteRecipe(recipeId: string) {
    return adminRequest<{ ok: boolean }>(`/recipes/${recipeId}`, {
      method: "DELETE",
    });
  },

  saveRecipeIngredients(
    recipeId: string,
    ingredients: import("../types/api.js").RecipeIngredientInput[]
  ) {
    return adminRequest<import("../types/api.js").RecipeDetail>(
      `/recipes/${recipeId}/ingredients`,
      {
        method: "PUT",
        body: JSON.stringify({ ingredients }),
      }
    );
  },

  uploadProductImage(productId: string, image_base64: string, content_type: string) {
    return adminRequest<{
      image_url: string;
      product: import("../types/api.js").Product;
    }>(`/products/${productId}/image`, {
      method: "POST",
      body: JSON.stringify({ image_base64, content_type }),
    });
  },

  uploadRecipeImage(recipeId: string, image_base64: string, content_type: string) {
    return adminRequest<{
      image_url: string;
      recipe: import("../types/api.js").RecipeDetail;
    }>(`/recipes/${recipeId}/image`, {
      method: "POST",
      body: JSON.stringify({ image_base64, content_type }),
    });
  },

  importProducts(csv: string, upsert = true) {
    return adminRequest<import("../types/api.js").ImportResult>("/import/products", {
      method: "POST",
      body: JSON.stringify({ csv, upsert }),
    });
  },

  importRecipes(csv: string, upsert = true) {
    return adminRequest<import("../types/api.js").ImportResult>("/import/recipes", {
      method: "POST",
      body: JSON.stringify({ csv, upsert }),
    });
  },

  importRecipeIngredients(csv: string, mode: "upsert" | "replace" = "upsert") {
    return adminRequest<import("../types/api.js").ImportResult>(
      "/import/recipe-ingredients",
      {
        method: "POST",
        body: JSON.stringify({ csv, mode }),
      }
    );
  },

  getPlazaPosts(status?: "published" | "hidden") {
    const qs = status ? `?status=${status}` : "";
    return adminRequest<{
      posts: (import("../types/api.js").PlazaPost & { status: string })[];
    }>(`/plaza/posts${qs}`);
  },

  hidePlazaPost(postId: string) {
    return adminRequest<{ ok: boolean }>(`/plaza/posts/${postId}/hide`, {
      method: "POST",
    });
  },

  restorePlazaPost(postId: string) {
    return adminRequest<{ ok: boolean }>(`/plaza/posts/${postId}/restore`, {
      method: "POST",
    });
  },

  settlePlazaLeaderboard(type: import("../types/api.js").PlazaBadgeType) {
    return adminRequest<{
      settled: boolean;
      period_key: string;
      badges: import("../types/api.js").MemberBadge[];
    }>("/plaza/leaderboard/settle", {
      method: "POST",
      body: JSON.stringify({ type }),
    });
  },

  redeemCoupon(code: string) {
    return adminRequest<{
      ok: boolean;
      coupon: import("../types/api.js").MemberCoupon;
      redemption: import("../types/api.js").CouponRedemption;
    }>("/coupons/redeem", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
  },

  getPlazaStats() {
    return adminRequest<import("../types/api.js").PlazaAdminStats>("/plaza/stats");
  },

  getPlazaRedemptions(limit = 30) {
    return adminRequest<{
      redemptions: import("../types/api.js").CouponRedemption[];
    }>(`/plaza/redemptions?limit=${limit}`);
  },

  seedPlazaDemo() {
    return adminRequest<{
      ok: boolean;
      skipped: boolean;
      users: number;
      posts: number;
      already_had_demo: boolean;
    }>("/plaza/seed-demo", { method: "POST" });
  },

  getComplaintsPendingCount() {
    return adminRequest<{ count: number }>("/complaints/pending-count");
  },

  getComplaints(status?: import("../types/api.js").ComplaintStatus | "pending", limit = 50) {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    params.set("limit", String(limit));
    const qs = params.toString();
    return adminRequest<{ tickets: import("../types/api.js").AdminComplaintTicket[] }>(
      `/complaints?${qs}`
    );
  },

  getComplaint(ticketId: string) {
    return adminRequest<{ ticket: import("../types/api.js").AdminComplaintTicket }>(
      `/complaints/${ticketId}`
    );
  },

  approveComplaint(ticketId: string, note?: string) {
    return adminRequest<{ ticket: import("../types/api.js").AdminComplaintTicket }>(
      `/complaints/${ticketId}/approve`,
      { method: "POST", body: JSON.stringify({ note: note ?? null }) }
    );
  },

  rejectComplaint(ticketId: string, reason: string) {
    return adminRequest<{ ticket: import("../types/api.js").AdminComplaintTicket }>(
      `/complaints/${ticketId}/reject`,
      { method: "POST", body: JSON.stringify({ reason }) }
    );
  },

  revokeComplaintCode(ticketId: string, reason: string) {
    return adminRequest<{ ticket: import("../types/api.js").AdminComplaintTicket }>(
      `/complaints/${ticketId}/revoke-code`,
      { method: "POST", body: JSON.stringify({ reason }) }
    );
  },

  lookupComplaintCode(code: string) {
    return adminRequest<import("../types/api.js").ComplaintCodeLookup>(
      `/complaints/redeem/lookup?code=${encodeURIComponent(code)}`
    );
  },

  redeemComplaintCode(code: string, note?: string) {
    return adminRequest<{
      ok: boolean;
      ticket: import("../types/api.js").ComplaintTicket;
      redemption: import("../types/api.js").ComplaintRedemption;
    }>("/complaints/redeem", {
      method: "POST",
      body: JSON.stringify({ code, note: note ?? null }),
    });
  },

  getComplaintRedemptions(limit = 30) {
    return adminRequest<{ redemptions: import("../types/api.js").ComplaintRedemption[] }>(
      `/complaints/redemptions?limit=${limit}`
    );
  },

  getPriceInsights(days = 7) {
    return adminRequest<import("../types/api.js").PriceInsights>(
      `/price-insights?days=${days}`
    );
  },

  getAssistantSession(sessionId: string) {
    return adminRequest<import("../types/api.js").AdminChatSessionView>(
      `/assistant/sessions/${encodeURIComponent(sessionId)}`
    );
  },

  getAssistantInboxCount() {
    return adminRequest<{ count: number }>("/assistant/inbox/count");
  },

  getAssistantInbox(filter: "queue" | "human" | "all" = "queue", limit = 50) {
    return adminRequest<{ items: import("../types/api.js").AdminAssistantInboxItem[] }>(
      `/assistant/inbox?filter=${filter}&limit=${limit}`
    );
  },

  replyAssistantSession(sessionId: string, content: string) {
    return adminRequest<{ message: import("../types/api.js").ChatMessage }>(
      `/assistant/sessions/${encodeURIComponent(sessionId)}/reply`,
      {
        method: "POST",
        body: JSON.stringify({ content }),
      }
    );
  },

  getAgentTeam() {
    return adminRequest<import("../types/api.js").AdminAgentTeamInfo>(
      "/agent-team/agents"
    );
  },

  getAgentBriefing() {
    return adminRequest<import("../types/api.js").AdminAgentChatReply>(
      "/agent-team/briefing"
    );
  },

  getAgentPageContext(entryPage: string) {
    return adminRequest<import("../types/api.js").AdminAgentPageContext>(
      `/agent-team/context?entry_page=${encodeURIComponent(entryPage)}`
    );
  },

  chatAgentTeam(input: {
    message: string;
    entry_page?: string;
    history?: { role: "user" | "assistant"; content: string }[];
  }) {
    return adminRequest<import("../types/api.js").AdminAgentChatReply>(
      "/agent-team/chat",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  },

  getCashRewardConfig() {
    return adminRequest<import("../types/api.js").AdminCashRewardConfig>(
      "/cash-rewards/config"
    );
  },

  updateCashRewardConfig(body: Partial<import("../types/api.js").AdminCashRewardConfig>) {
    return adminRequest<import("../types/api.js").AdminCashRewardConfig>(
      "/cash-rewards/config",
      {
        method: "PUT",
        body: JSON.stringify(body),
      }
    );
  },

  resetCashRewardConfig() {
    return adminRequest<import("../types/api.js").AdminCashRewardConfig>(
      "/cash-rewards/config/reset",
      { method: "POST" }
    );
  },

  getCareSavingsConfig() {
    return adminRequest<import("../types/api.js").AdminCareSavingsConfig>(
      "/care-savings/config"
    );
  },

  updateCareSavingsConfig(body: import("../types/api.js").AdminCareSavingsConfigUpdate) {
    return adminRequest<import("../types/api.js").AdminCareSavingsConfig>(
      "/care-savings/config",
      {
        method: "PUT",
        body: JSON.stringify(body),
      }
    );
  },

  resetCareSavingsConfig() {
    return adminRequest<import("../types/api.js").AdminCareSavingsConfig>(
      "/care-savings/config/reset",
      { method: "POST" }
    );
  },

  getCareLoopConfig() {
    return adminRequest<import("../types/api.js").AdminCareLoopConfig>(
      "/care-loop/config"
    );
  },

  updateCareLoopConfig(body: import("../types/api.js").AdminCareLoopConfigUpdate) {
    return adminRequest<import("../types/api.js").AdminCareLoopConfig>(
      "/care-loop/config",
      {
        method: "PUT",
        body: JSON.stringify(body),
      }
    );
  },

  resetCareLoopConfig() {
    return adminRequest<import("../types/api.js").AdminCareLoopConfig>(
      "/care-loop/config/reset",
      { method: "POST" }
    );
  },

  getCareLoopStats(days = 7) {
    return adminRequest<import("../types/api.js").AdminCareLoopStats>(
      `/care-loop/stats?days=${days}`
    );
  },

  settleCareSaverMonthly() {
    return adminRequest<{
      settled: boolean;
      period_key: string;
      badges: import("../types/api.js").MemberBadge[];
    }>("/care-loop/settle-care-saver", { method: "POST" });
  },

  getClosingNoteConfig() {
    return adminRequest<import("../types/api.js").AdminClosingNoteConfig>(
      "/closing-notes/config"
    );
  },

  updateClosingNoteConfig(body: import("../types/api.js").AdminClosingNoteConfigUpdate) {
    return adminRequest<import("../types/api.js").AdminClosingNoteConfig>(
      "/closing-notes/config",
      {
        method: "PUT",
        body: JSON.stringify(body),
      }
    );
  },

  resetClosingNoteConfig() {
    return adminRequest<import("../types/api.js").AdminClosingNoteConfig>(
      "/closing-notes/config/reset",
      { method: "POST" }
    );
  },

  getElderModeConfig() {
    return adminRequest<{
      store_id: string;
      store_phone: string;
      excluded_categories: string[];
      anomaly_amount_yuan: number;
      payment_safety_hint: string;
      updated_at: string;
    }>("/elder-mode/config");
  },

  updateElderModeConfig(body: {
    store_phone?: string;
    excluded_categories?: string[];
    anomaly_amount_yuan?: number;
  }) {
    return adminRequest<{
      store_id: string;
      store_phone: string;
      excluded_categories: string[];
      anomaly_amount_yuan: number;
      payment_safety_hint: string;
      updated_at: string;
    }>("/elder-mode/config", {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },

  getElderModePins() {
    return adminRequest<{
      store_id: string;
      pins: {
        product_id: string;
        sort_order: number;
        label: string | null;
        product_name: string;
        category: string | null;
        unit_price: number | null;
      }[];
    }>("/elder-mode/pins");
  },

  updateElderModePins(productIds: string[]) {
    return adminRequest<{
      store_id: string;
      pins: {
        product_id: string;
        sort_order: number;
        label: string | null;
        product_name: string;
        category: string | null;
        unit_price: number | null;
      }[];
    }>("/elder-mode/pins", {
      method: "PUT",
      body: JSON.stringify({ product_ids: productIds }),
    });
  },

  listElderAssistRequests() {
    return adminRequest<{
      requests: import("../types/api.js").ElderAssistRequest[];
    }>("/elder-mode/assist-requests");
  },

  ackElderAssistRequest(requestId: string) {
    return adminRequest<{ request: import("../types/api.js").ElderAssistRequest }>(
      `/elder-mode/assist-requests/${encodeURIComponent(requestId)}/ack`,
      { method: "POST" }
    );
  },

  resolveElderAssistRequest(requestId: string) {
    return adminRequest<{ request: import("../types/api.js").ElderAssistRequest }>(
      `/elder-mode/assist-requests/${encodeURIComponent(requestId)}/resolve`,
      { method: "POST" }
    );
  },
};
