import { getAnalyticsSummary } from "./analytics.js";
import { getAdminInsights } from "./adminInsights.js";
import { getAdminMembersOverview } from "./adminMembers.js";
import { countPendingComplaints, listAdminComplaintTickets } from "./complaintAdmin.js";
import { getInventoryStatus } from "./inventoryMock.js";
import { getPlazaAdminStats } from "./posCouponRedeem.js";
import { getPriceWatchAdminStats } from "./priceWatches.js";
import { getDb } from "../db/connection.js";

export type AdminAgentId =
  | "ops"
  | "complaint"
  | "catalog"
  | "member"
  | "plaza"
  | "coordinator";

export interface AdminAgentDefinition {
  id: AdminAgentId;
  label: string;
  emoji: string;
  role: string;
  specialties: string[];
}

export const ADMIN_AGENT_TEAM: AdminAgentDefinition[] = [
  {
    id: "coordinator",
    label: "值班长",
    emoji: "🎯",
    role: "协调各专员，给出今日优先事项",
    specialties: ["概览", "待办", "路由"],
  },
  {
    id: "ops",
    label: "运营助手",
    emoji: "📊",
    role: "转化漏斗、库存特价、每日事件",
    specialties: ["概览", "漏斗", "特价同步"],
  },
  {
    id: "complaint",
    label: "客诉专员",
    emoji: "🛡️",
    role: "客诉工单、换货码、人工会话",
    specialties: ["客诉", "审批", "小宁会话"],
  },
  {
    id: "catalog",
    label: "商品菜谱",
    emoji: "🥬",
    role: "目录健康、缺图、配方缺失",
    specialties: ["商品", "菜谱", "导入"],
  },
  {
    id: "member",
    label: "会员洞察",
    emoji: "👥",
    role: "会员绑定、家庭档案、购后行为",
    specialties: ["会员", "家庭档案", "POS"],
  },
  {
    id: "plaza",
    label: "广场运营",
    emoji: "📸",
    role: "晒菜、优惠券、互动数据",
    specialties: ["广场", "券包", "排行榜"],
  },
];

export type AdminAgentIntent =
  | "coordinator.briefing"
  | "ops.dashboard"
  | "complaint.pending"
  | "catalog.health"
  | "member.overview"
  | "plaza.stats"
  | "general.greeting"
  | "general.fallback";

export interface AdminAgentQuickAction {
  id: string;
  label: string;
  path: string;
}

export interface AdminAgentChatReply {
  agent_id: AdminAgentId;
  agent_label: string;
  agent_emoji: string;
  content: string;
  intent: AdminAgentIntent;
  quick_actions: AdminAgentQuickAction[];
  suggested_prompts: string[];
  llm_used?: boolean;
  llm_provider_label?: string | null;
}

export interface AdminAgentChatInput {
  message: string;
  entry_page?: string;
  history?: { role: "user" | "assistant"; content: string }[];
}

function getFamilyProfileStats(): {
  profiles_started: number;
  profiles_completed: number;
  coupon_issued: number;
} {
  const db = getDb();
  const profiles_started = (
    db
      .prepare(`SELECT COUNT(DISTINCT user_id) AS n FROM family_member_profiles`)
      .get() as { n: number }
  ).n;
  const profiles_completed = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM users WHERE family_profile_completed_at IS NOT NULL`
      )
      .get() as { n: number }
  ).n;
  const coupon_issued = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM member_coupons WHERE campaign_type = 'family_profile_complete'`
      )
      .get() as { n: number }
  ).n;
  return { profiles_started, profiles_completed, coupon_issued };
}

interface AdminPageContext {
  label: string;
  defaultIntent: AdminAgentIntent;
  suggested_prompts: string[];
}

const ADMIN_PAGE_CONTEXT: Record<string, AdminPageContext> = {
  "/admin": {
    label: "运营概览",
    defaultIntent: "ops.dashboard",
    suggested_prompts: ["近7日转化怎么样", "今日待办", "特价同步建议"],
  },
  "/admin/agents": {
    label: "AI 团队",
    defaultIntent: "general.greeting",
    suggested_prompts: ["今日待办", "客诉待处理", "目录健康"],
  },
  "/admin/products": {
    label: "商品管理",
    defaultIntent: "catalog.health",
    suggested_prompts: ["哪些商品缺图", "目录健康检查", "会员热搜什么"],
  },
  "/admin/recipes": {
    label: "菜谱管理",
    defaultIntent: "catalog.health",
    suggested_prompts: ["哪些菜谱缺食材", "目录健康检查", "会员搜什么多"],
  },
  "/admin/import": {
    label: "批量录入",
    defaultIntent: "catalog.health",
    suggested_prompts: ["怎么批量加商品", "目录还缺什么", "商品缺图情况"],
  },
  "/admin/complaints": {
    label: "客诉管理",
    defaultIntent: "complaint.pending",
    suggested_prompts: ["客诉待处理", "最近待审批工单", "今日待办"],
  },
  "/admin/assistant": {
    label: "人工会话",
    defaultIntent: "complaint.pending",
    suggested_prompts: ["待处理会话有多少", "客诉待人工", "今日待办"],
  },
  "/admin/redeem": {
    label: "核销台",
    defaultIntent: "plaza.stats",
    suggested_prompts: ["如何核销券码", "换货码怎么核销", "最近核销记录"],
  },
  "/admin/members": {
    label: "会员管理",
    defaultIntent: "member.overview",
    suggested_prompts: ["家庭档案完成情况", "会员绑定 POS 情况", "今日待办"],
  },
  "/admin/purchases": {
    label: "全店订单",
    defaultIntent: "ops.dashboard",
    suggested_prompts: ["近7日订单量", "今日待办", "会员档案"],
  },
  "/admin/coupons": {
    label: "优惠券管理",
    defaultIntent: "plaza.stats",
    suggested_prompts: ["优惠券核销情况", "有效券有多少", "广场数据"],
  },
  "/admin/audit": {
    label: "操作审计",
    defaultIntent: "ops.dashboard",
    suggested_prompts: ["最近批准了哪些客诉", "今天发了多少券", "最近导入记录"],
  },
  "/admin/plaza": {
    label: "广场管理",
    defaultIntent: "plaza.stats",
    suggested_prompts: ["广场数据", "优惠券核销情况", "近7日广场转化"],
  },
  "/admin/insights": {
    label: "数据洞察",
    defaultIntent: "ops.dashboard",
    suggested_prompts: ["近7日转化", "会员热搜", "目录健康"],
  },
  "/admin/price-insights": {
    label: "价格监控",
    defaultIntent: "ops.dashboard",
    suggested_prompts: ["价格监控概况", "近7日转化", "今日待办"],
  },
  "/admin/care-savings": {
    label: "心意罐",
    defaultIntent: "member.overview",
    suggested_prompts: ["心意罐活动情况", "会员档案", "今日待办"],
  },
  "/admin/closing-notes": {
    label: "关怀语",
    defaultIntent: "ops.dashboard",
    suggested_prompts: ["关怀语润色是否开启", "近7日订单量", "今日待办"],
  },
};

function resolveAdminPageContext(entryPage?: string): AdminPageContext | null {
  if (!entryPage) return null;
  const exact = ADMIN_PAGE_CONTEXT[entryPage];
  if (exact) return exact;
  if (entryPage.startsWith("/admin/assistant/sessions/")) {
    return {
      label: "小宁人工会话",
      defaultIntent: "complaint.pending",
      suggested_prompts: ["客诉待处理", "这单怎么处理", "今日待办"],
    };
  }
  const prefix = Object.keys(ADMIN_PAGE_CONTEXT)
    .filter((path) => path !== "/admin")
    .sort((a, b) => b.length - a.length)
    .find((path) => entryPage.startsWith(path));
  return prefix ? ADMIN_PAGE_CONTEXT[prefix] : null;
}

function isPageContextQuery(text: string): boolean {
  return /这页|当前页|这里|本页|此页|帮我看看|分析一下|有什么建议|能帮我/.test(text);
}

export function classifyAdminAgentIntent(
  text: string,
  entryPage?: string
): AdminAgentIntent {
  const t = text.trim();
  const pageCtx = resolveAdminPageContext(entryPage);

  if (/你好|您好|帮助|怎么用|团队|who|hello/i.test(t)) {
    return "general.greeting";
  }
  if (/今日|优先|待办|简报|值班|概况/.test(t)) {
    return "coordinator.briefing";
  }
  if (pageCtx && (isPageContextQuery(t) || (t.length <= 12 && /看看|帮|查|怎么样|情况|建议/.test(t)))) {
    return pageCtx.defaultIntent;
  }
  if (/客诉|投诉|换货|工单|小宁.*会话|人工/.test(t)) {
    return "complaint.pending";
  }
  if (/商品|菜谱|目录|缺图|导入|配方|食材/.test(t)) {
    return "catalog.health";
  }
  if (/会员|家庭档案|绑定|完善资料|pos/i.test(t)) {
    return "member.overview";
  }
  if (/广场|晒菜|优惠券|券|互动|点赞/.test(t)) {
    return "plaza.stats";
  }
  if (/漏斗|转化|概览|运营|特价|库存|同步|数据|事件|价格监控/.test(t)) {
    return "ops.dashboard";
  }
  return "general.fallback";
}

function agentMeta(id: AdminAgentId): AdminAgentDefinition {
  return ADMIN_AGENT_TEAM.find((item) => item.id === id) ?? ADMIN_AGENT_TEAM[0];
}

function reply(
  agentId: AdminAgentId,
  intent: AdminAgentIntent,
  content: string,
  quick_actions: AdminAgentQuickAction[],
  suggested_prompts: string[]
): AdminAgentChatReply {
  const agent = agentMeta(agentId);
  return {
    agent_id: agent.id,
    agent_label: agent.label,
    agent_emoji: agent.emoji,
    content,
    intent,
    quick_actions,
    suggested_prompts,
  };
}

export function getAdminAgentBriefing(): AdminAgentChatReply {
  return buildBaselineAdminAgentReply({ message: "今日待办" });
}

function buildBaselineAdminAgentReply(input: AdminAgentChatInput): AdminAgentChatReply {
  const intent = classifyAdminAgentIntent(input.message, input.entry_page);

  let result: AdminAgentChatReply;
  switch (intent) {
    case "coordinator.briefing":
      result = buildCoordinatorBriefing();
      break;
    case "ops.dashboard":
      result = buildOpsReply();
      break;
    case "complaint.pending":
      result = buildComplaintReply();
      break;
    case "catalog.health":
      result = buildCatalogReply();
      break;
    case "member.overview":
      result = buildMemberReply();
      break;
    case "plaza.stats":
      result = buildPlazaReply();
      break;
    case "general.greeting":
      result = buildGreetingReply();
      break;
    default:
      result = buildFallbackReply(input.entry_page);
  }

  return applyPageSuggestedPrompts(result, input.entry_page);
}

export async function generateAdminAgentReply(
  input: AdminAgentChatInput
): Promise<AdminAgentChatReply> {
  const baseline = buildBaselineAdminAgentReply(input);
  const { enhanceAdminAgentReplyWithLlm, getAdminAgentLlmStatus } = await import(
    "./adminAgentLlm.js"
  );
  const llmStatus = getAdminAgentLlmStatus();

  if (!llmStatus.configured) {
    return baseline;
  }

  const enhanced = await enhanceAdminAgentReplyWithLlm({ chat: input, baseline });
  if (enhanced) {
    return {
      ...baseline,
      content: enhanced,
      llm_used: true,
      llm_provider_label: llmStatus.provider_label,
    };
  }

  return {
    ...baseline,
    llm_used: false,
    llm_provider_label: llmStatus.provider_label,
  };
}

export function getAdminPageSuggestedPrompts(entryPage?: string): string[] {
  const ctx = resolveAdminPageContext(entryPage);
  return ctx?.suggested_prompts ?? ["今日待办", "客诉待处理", "目录健康", "会员档案", "广场数据"];
}

export function getAdminPageContext(entryPage?: string): {
  label: string | null;
  suggested_prompts: string[];
} {
  const ctx = resolveAdminPageContext(entryPage);
  return {
    label: ctx?.label ?? null,
    suggested_prompts: getAdminPageSuggestedPrompts(entryPage),
  };
}

export async function getAdminAgentBriefingAsync(): Promise<AdminAgentChatReply> {
  return generateAdminAgentReply({ message: "今日待办" });
}

function buildCoordinatorBriefing(): AdminAgentChatReply {
  const pending = countPendingComplaints();
  const inventory = getInventoryStatus();
  const analytics = getAnalyticsSummary(7);
  const family = getFamilyProfileStats();
  const plaza = getPlazaAdminStats();

  const lines = [
    "今日店长台优先事项：",
    pending > 0 ? `1. 客诉待处理 ${pending} 单，建议先审批或跟进小宁会话` : "1. 客诉暂无积压 ✓",
    `2. 特价商品 ${inventory.on_sale_count} 个${inventory.synced_at ? `（${inventory.synced_at.slice(0, 16).replace("T", " ")} 同步）` : ""}`,
    `3. 近 7 日完成采购 ${analytics.funnel.purchase_completed} 次 · 广场互动 ${analytics.plaza_funnel.interactions} 次`,
    `4. 家庭档案：${family.profiles_completed} 人已完善 · 已发完善资料券 ${family.coupon_issued} 张`,
    `5. 广场晒菜 ${plaza.posts_published} 篇 · 有效券 ${plaza.coupons_active} 张`,
  ];

  return reply(
    "coordinator",
    "coordinator.briefing",
    lines.join("\n"),
    [
      { id: "go-complaints", label: "去客诉", path: "/admin/complaints" },
      { id: "go-dashboard", label: "运营概览", path: "/admin" },
      { id: "go-members", label: "会员", path: "/admin/members" },
    ],
    ["客诉待处理情况", "目录健康检查", "会员与家庭档案"]
  );
}

function buildOpsReply(): AdminAgentChatReply {
  const analytics = getAnalyticsSummary(7);
  const inventory = getInventoryStatus();
  const priceWatches = getPriceWatchAdminStats();

  const content = [
    "近 7 日会员转化漏斗：",
    `· 选菜谱浏览 ${analytics.funnel.recipe_browse_views}`,
    `· 加入清单 ${analytics.funnel.recipe_added_to_list}`,
    `· 生成清单 ${analytics.funnel.shopping_list_generated}`,
    `· 按清单选购 ${analytics.funnel.shopping_list_to_store}`,
    `· 完成采购 ${analytics.funnel.purchase_completed}`,
    "",
    `广场：浏览 ${analytics.plaza_funnel.feed_views} · 晒菜分享 ${analytics.plaza_funnel.shared}`,
    "",
    `当前特价 ${inventory.on_sale_count} 个；活跃价格监控 ${priceWatches.active_watches} 个。`,
    inventory.on_sale_count === 0
      ? "建议点击概览页「立即同步特价」拉取试点店促销。"
      : "特价数据正常，可关注漏斗中「按清单选购→完成采购」转化。",
  ].join("\n");

  return reply(
    "ops",
    "ops.dashboard",
    content,
    [
      { id: "go-home", label: "运营概览", path: "/admin" },
      { id: "go-insights", label: "数据洞察", path: "/admin/insights" },
      { id: "go-price", label: "价格监控", path: "/admin/price-insights" },
    ],
    ["广场转化怎么样", "今日待办", "目录缺什么"]
  );
}

function buildComplaintReply(): AdminAgentChatReply {
  const pending = countPendingComplaints();
  const tickets = listAdminComplaintTickets({ status: "pending", limit: 5 });

  const lines = [
    pending > 0
      ? `当前有 ${pending} 单客诉待店长/人工处理。`
      : "当前没有积压客诉，状态良好。",
  ];

  if (tickets.length > 0) {
    lines.push("", "最近待审批：");
    for (const ticket of tickets) {
      lines.push(
        `· ${ticket.product_name}（${ticket.status}）¥${ticket.claimed_amount_yuan.toFixed(2)}`
      );
    }
    lines.push("", "可在客诉页审批；若会员从小宁转人工，可进入会话页回复。");
  }

  return reply(
    "complaint",
    "complaint.pending",
    lines.join("\n"),
    [
      { id: "go-complaints", label: "客诉列表", path: "/admin/complaints" },
      { id: "go-assistant", label: "人工会话", path: "/admin/assistant" },
    ],
    ["今日待办", "会员家庭档案情况"]
  );
}

function buildCatalogReply(): AdminAgentChatReply {
  const insights = getAdminInsights(7);
  const catalog = insights.catalog;

  const issues =
    catalog.products_without_recipe.length +
    catalog.recipes_without_ingredients.length +
    catalog.products_missing_photo.length +
    catalog.recipes_missing_photo.length;

  const lines = [
    issues > 0
      ? `目录健康检查发现 ${issues} 项待完善：`
      : "目录健康良好，未发现明显缺口。",
  ];

  if (catalog.products_missing_photo.length > 0) {
    lines.push(`· ${catalog.products_missing_photo.length} 个商品缺图`);
  }
  if (catalog.recipes_missing_photo.length > 0) {
    lines.push(`· ${catalog.recipes_missing_photo.length} 道菜谱缺图`);
  }
  if (catalog.recipes_without_ingredients.length > 0) {
    lines.push(`· ${catalog.recipes_without_ingredients.length} 道菜谱无食材`);
  }
  if (catalog.products_without_recipe.length > 0) {
    lines.push(`· ${catalog.products_without_recipe.length} 个商品未关联菜谱`);
  }

  if (insights.search_terms.length > 0) {
    const top = insights.search_terms.slice(0, 3);
    lines.push("", "会员热搜：");
    for (const term of top) {
      lines.push(
        `· 「${term.query}」${term.search_count} 次${term.no_result_count > 0 ? `（${term.no_result_count} 次无结果）` : ""}`
      );
    }
  }

  lines.push("", "可通过 CSV 导入或商品/菜谱页补全。");

  return reply(
    "catalog",
    "catalog.health",
    lines.join("\n"),
    [
      { id: "go-products", label: "商品管理", path: "/admin/products" },
      { id: "go-recipes", label: "菜谱管理", path: "/admin/recipes" },
      { id: "go-import", label: "批量导入", path: "/admin/import" },
    ],
    ["会员搜什么多", "运营漏斗", "客诉待处理"]
  );
}

function buildMemberReply(): AdminAgentChatReply {
  const overview = getAdminMembersOverview(5);
  const family = getFamilyProfileStats();

  const content = [
    `会员总数 ${overview.total_users} · 微信登录 ${overview.wechat_users} · 绑定 POS ${overview.pos_bound_users}`,
    "",
    `家庭档案：${family.profiles_started} 人已开始填写 · ${family.profiles_completed} 人已完善`,
    `完善资料券已发放 ${family.coupon_issued} 张（家庭档案营销活动）`,
    "",
    overview.members.length > 0 ? "最近活跃会员：" : "",
    ...overview.members.slice(0, 5).map(
      (member) =>
        `· ${member.display_name}${member.pos_member_tier ? `（${member.pos_member_tier}）` : ""} · 购 ${member.purchase_count} 次`
    ),
    "",
    "完善家庭档案的会员，购后推荐与小宁回答会更精准，有利于复购。",
  ]
    .filter(Boolean)
    .join("\n");

  return reply(
    "member",
    "member.overview",
    content,
    [{ id: "go-members", label: "会员列表", path: "/admin/members" }],
    ["广场数据", "目录健康", "今日待办"]
  );
}

function buildPlazaReply(): AdminAgentChatReply {
  const plaza = getPlazaAdminStats();
  const analytics = getAnalyticsSummary(7);

  const content = [
    "广场与券包概况：",
    `· 已发布晒菜 ${plaza.posts_published} 篇（隐藏 ${plaza.posts_hidden}）`,
    `· 总点赞 ${plaza.total_likes} · 评论 ${plaza.total_comments}`,
    `· 近 7 日广场浏览 ${analytics.plaza_funnel.feed_views} · 晒菜分享 ${analytics.plaza_funnel.shared}`,
    "",
    `优惠券：累计发放 ${plaza.coupons_issued} · 有效 ${plaza.coupons_active} · 已核销 ${plaza.coupons_redeemed}`,
    `POS 核销 ${plaza.redemptions_pos} 次 · 累计赠积分 ${plaza.points_awarded_total}`,
    "",
    "可在广场管理页隐藏不当内容，或执行排行榜结算。",
  ].join("\n");

  return reply(
    "plaza",
    "plaza.stats",
    content,
    [
      { id: "go-plaza", label: "广场管理", path: "/admin/plaza" },
      { id: "go-insights", label: "数据洞察", path: "/admin/insights" },
    ],
    ["会员情况", "客诉待处理", "目录健康"]
  );
}

function buildGreetingReply(): AdminAgentChatReply {
  const teamList = ADMIN_AGENT_TEAM.filter((a) => a.id !== "coordinator")
    .map((a) => `${a.emoji} ${a.label}：${a.role}`)
    .join("\n");

  return reply(
    "coordinator",
    "general.greeting",
    [
      "您好，我是值班长，为您协调店长台 AI 团队：",
      "",
      teamList,
      "",
      "直接提问即可，例如「今日待办」「客诉待处理」「目录缺什么」「会员档案情况」。",
    ].join("\n"),
    [{ id: "go-brief", label: "今日待办", path: "/admin/agents" }],
    ["今日待办", "客诉待处理", "目录健康检查", "会员与家庭档案", "广场数据"]
  );
}

function buildFallbackReply(entryPage?: string): AdminAgentChatReply {
  const pageCtx = resolveAdminPageContext(entryPage);
  const pageHint = pageCtx
    ? `您当前在「${pageCtx.label}」页面，我可以结合该模块给出建议。`
    : "";

  return reply(
    "coordinator",
    "general.fallback",
    [
      pageHint,
      "我可以帮您查看运营漏斗、客诉积压、目录健康、会员家庭档案或广场数据。",
      pageCtx
        ? `试试：「${pageCtx.suggested_prompts[0]}」`
        : "试试：「今日待办」或「近 7 日转化怎么样」。",
    ]
      .filter(Boolean)
      .join("\n"),
    [
      { id: "go-dash", label: "概览", path: "/admin" },
      { id: "go-agents", label: "AI 团队", path: "/admin/agents" },
    ],
    getAdminPageSuggestedPrompts(entryPage)
  );
}

function applyPageSuggestedPrompts(
  base: AdminAgentChatReply,
  entryPage?: string
): AdminAgentChatReply {
  const pagePrompts = getAdminPageSuggestedPrompts(entryPage);
  if (pagePrompts.length === 0) return base;
  const merged = [...new Set([...pagePrompts.slice(0, 2), ...base.suggested_prompts])].slice(
    0,
    5
  );
  return { ...base, suggested_prompts: merged };
}
