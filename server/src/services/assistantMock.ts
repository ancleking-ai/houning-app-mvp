import type { ChatMessage } from "./chatSessions.js";
import { requestSessionHandoff } from "./chatSessions.js";
import type { AssistantQuickReply } from "./assistantCards.js";
import { serializeQuickReplies } from "./assistantCards.js";
import type { AssistantIntent } from "./assistantRegistry.js";
import {
  buildConfirmProfileCard,
  buildConfirmElderProfileCard,
  buildConfirmDeliveryCard,
  buildConfirmReorderCard,
  buildPriceWatchConfirmCard,
  cardMessage,
  getUserProfileSnapshot,
  toolComplaintMatch,
  toolFamilyProfileGet,
  toolMealSuggest,
  toolPlazaPublishDraft,
  toolPriceCancelWatch,
  toolPriceListWatches,
  toolPriceSearch,
  toolReorderProduct,
  toolSnackAdvice,
} from "./assistantTools.js";
import { buildComplaintConfirmCard } from "./assistantActions.js";
import { getProductById } from "./products.js";
import { getUserById } from "./users.js";
import { getCareLoopOverview } from "./careLoopOverview.js";
import {
  parseDeliveryFromText,
  parseElderProfileFromText,
} from "./elderAssistantParsing.js";
import { listFrequentProductsForUser } from "./frequentProducts.js";
import type { WatchType } from "./priceWatches.js";

type Reply = Omit<ChatMessage, "message_id" | "session_id" | "user_id" | "created_at">;

function isElderContext(entry_context?: Record<string, unknown>): boolean {
  return entry_context?.elder_mode === true || entry_context?.layout_preference === "elder";
}

function buildElderReorderReplies(userId: string, text: string): Reply[] {
  const { keyword, candidates } = toolReorderProduct({ user_id: userId, query: text });

  if (candidates.length === 0) {
    return [
      {
        role: "assistant",
        content_type: "text",
        content:
          "暂时没找到对应商品。您可以说出商品名，比如「大米」「鸡蛋」，或点呼叫店员帮忙。这只是建议，不买也可以。",
        metadata: { intent: "shop.reorder" },
        client_message_id: null,
      },
    ];
  }

  if (candidates.length === 1) {
    const item = candidates[0];
    return [
      {
        role: "assistant",
        content_type: "text",
        content: keyword
          ? `找到了「${item.product_name}」。是这个吗？请点确认加入清单。这只是建议，不买也可以。`
          : `给您找到常买的「${item.product_name}」。要加入清单吗？这只是建议，不买也可以。`,
        metadata: { intent: "shop.reorder" },
        client_message_id: null,
      },
      cardMessage(
        buildConfirmReorderCard({
          product_id: item.product_id,
          product_name: item.product_name,
          unit_price: item.unit_price,
          purchase_count: item.purchase_count,
          match_reason: item.match_reason,
        })
      ),
    ];
  }

  const replies: Reply[] = [
    {
      role: "assistant",
      content_type: "text",
      content: keyword
        ? `关于「${keyword}」，找到 ${candidates.length} 个可能的商品。请点选一个确认（这只是建议，不买也可以）：`
        : `找到 ${candidates.length} 个常买商品，请点选要加入的（这只是建议，不买也可以）：`,
      metadata: { intent: "shop.reorder" },
      client_message_id: null,
    },
  ];

  for (const item of candidates) {
    replies.push(
      cardMessage(
        buildConfirmReorderCard({
          product_id: item.product_id,
          product_name: item.product_name,
          unit_price: item.unit_price,
          purchase_count: item.purchase_count,
          match_reason: item.match_reason,
        })
      )
    );
  }

  return replies;
}

function buildElderPhotoIdentifyReplies(userId: string): Reply[] {
  const frequent = listFrequentProductsForUser(userId).products.slice(0, 3);
  if (frequent.length === 0) {
    return [
      {
        role: "assistant",
        content_type: "text",
        content:
          "照片已收到。暂时看不清包装上的字，请对着商品名再拍一张，或直接说出商品名。这只是建议，不买也可以。",
        metadata: { intent: "shop.photo_identify" },
        client_message_id: null,
      },
    ];
  }

  const replies: Reply[] = [
    {
      role: "assistant",
      content_type: "text",
      content:
        "照片已收到。试点环境还不能精确识别包装，先根据您常买的猜了几样——请点选是哪一个。看不清也可以再说商品名。这只是建议，不买也可以。",
      metadata: { intent: "shop.photo_identify" },
      client_message_id: null,
    },
  ];

  for (const item of frequent) {
    replies.push(
      cardMessage(
        buildConfirmReorderCard({
          product_id: item.product_id,
          product_name: item.product_name,
          unit_price: item.unit_price,
          purchase_count: item.purchase_count,
          match_reason: "frequent",
        })
      )
    );
  }

  return replies;
}

/** 一句话场景：孙子要来 / 买点爱吃的 → 最多 3 个具体 SKU */
function buildElderSceneSuggestReplies(userId: string, text: string): Reply[] {
  const wantsKids = /孙子|孙女|孩子|小朋友|宝宝/.test(text);
  const catalog = wantsKids
    ? ["P063", "P064", "P018"].map((id) => getProductById(id)).filter(Boolean)
    : listFrequentProductsForUser(userId)
        .products.slice(0, 3)
        .map((item) => getProductById(item.product_id))
        .filter(Boolean);

  const products = catalog.slice(0, 3) as NonNullable<ReturnType<typeof getProductById>>[];

  if (products.length === 0) {
    return [
      {
        role: "assistant",
        content_type: "text",
        content:
          "暂时没有合适推荐。您可以说具体商品名，或找店员帮忙。这只是建议，不买也可以。",
        metadata: { intent: "shop.scene_suggest", disclaimer: true },
        client_message_id: null,
      },
    ];
  }

  const names = products.map((p) => p.product_name).join("、");
  const replies: Reply[] = [
    {
      role: "assistant",
      content_type: "text",
      content: wantsKids
        ? `家里有小朋友来，可以考虑这几样：${names}。下面点「是，加入清单」即可，不买也完全没关系。`
        : `结合您平时买的，建议这几样：${names}。这只是建议，不买也可以。`,
      metadata: { intent: "shop.scene_suggest", disclaimer: true },
      client_message_id: null,
    },
  ];

  for (const product of products) {
    replies.push(
      cardMessage(
        buildConfirmReorderCard({
          product_id: product.product_id,
          product_name: product.product_name,
          unit_price: product.price,
          match_reason: "catalog",
        })
      )
    );
  }

  return replies;
}

function familyProfileQuickReplies(profileComplete: boolean): AssistantQuickReply[] {
  const replies: AssistantQuickReply[] = [
    {
      id: "fp-edit",
      label: profileComplete ? "查看/修改档案" : "完善家庭档案",
      action: "open_url",
      value: "/settings/family-members",
    },
  ];
  if (!profileComplete) {
    replies.push({
      id: "fp-meal",
      label: "今晚吃什么",
      action: "send_text",
      value: "今晚吃什么",
    });
  }
  return replies;
}

function mealSuggestReplies(
  recipes: { recipe_id: string; recipe_name: string }[]
): Reply[] {
  if (recipes.length === 0) {
    return [];
  }
  return [
    {
      role: "assistant",
      content_type: "quick_replies",
      content: serializeQuickReplies([
        ...recipes.slice(0, 3).map((recipe) => ({
          id: `meal-${recipe.recipe_id}`,
          label: recipe.recipe_name.slice(0, 8),
          action: "open_url" as const,
          value: `/recipes/${recipe.recipe_id}`,
        })),
        {
          id: "meal-more",
          label: "更多推荐",
          action: "open_url" as const,
          value: "/recommendations",
        },
      ]),
      metadata: {},
      client_message_id: null,
    },
  ];
}

function parsePriceWatchIntent(text: string): {
  productKeyword: string;
  targetPrice: number | null;
  watchType: WatchType;
} | null {
  const onSale = /特价|打折|促销/.test(text);
  const priceMatch =
    text.match(/(.+?)(?:降到|降至|低于|小于|≤|<=?\s*¥?\s*)([\d.]+)/) ??
    text.match(/([\d.]+)(?:元|块)?以下.*?(?:通知|提醒|监控)/);

  if (onSale && !priceMatch) {
    const productKeyword = text.replace(/进入特价|特价|通知|提醒|监控|我|请/g, "").trim();
    return {
      productKeyword: productKeyword || text,
      targetPrice: null,
      watchType: "on_sale_enter",
    };
  }

  if (!priceMatch) {
    return null;
  }

  let productKeyword = "";
  let targetPrice: number;

  if (priceMatch[2] !== undefined) {
    productKeyword = priceMatch[1].replace(/通知|提醒|监控|我|请/g, "").trim();
    targetPrice = Number(priceMatch[2]);
  } else {
    targetPrice = Number(priceMatch[1]);
    productKeyword = text
      .replace(String(priceMatch[0]), "")
      .replace(/通知|提醒|监控|我|请/g, "")
      .trim();
  }

  if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
    return null;
  }

  return {
    productKeyword,
    targetPrice,
    watchType: "price_lte",
  };
}

function detectComplaintType(text: string): "spoiled" | "damaged" | "expired" | "other" {
  if (/变质|坏了|臭|胀袋|发霉/.test(text)) {
    return "spoiled";
  }
  if (/破损|压坏|漏/.test(text)) {
    return "damaged";
  }
  if (/过期/.test(text)) {
    return "expired";
  }
  return "other";
}

function extractProductKeyword(text: string): string {
  const cleaned = text
    .replace(/变质|破损|坏了|胀袋|投诉|换货|怎么办|帮我|处理/g, "")
    .trim();
  return cleaned.slice(0, 20) || "商品";
}

export function generateMockAssistantReply(input: {
  userText: string;
  userId: string;
  sessionId: string;
  entry_page?: string;
  entry_context?: Record<string, unknown>;
  intent?: AssistantIntent;
  inputMode?: "text" | "image" | "voice";
  hasImage?: boolean;
}): Reply[] {
  const text = input.userText.trim();
  const lower = text.toLowerCase();
  const genericImagePrompt = text === "用户发送了一张图片";

  if (input.inputMode === "image" && input.hasImage && genericImagePrompt) {
    if (isElderContext(input.entry_context)) {
      return buildElderPhotoIdentifyReplies(input.userId);
    }
    return [
      {
        role: "assistant",
        content_type: "text",
        content:
          "已收到您的照片，提交客诉时会一并保存为凭证。请说明是什么问题，例如「这盒牛奶变质了」。",
        metadata: { intent: "service.complaint" },
        client_message_id: null,
      },
      {
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies([
          { id: "img-qr1", label: "牛奶变质", action: "send_text", value: "牛奶变质了" },
          { id: "img-qr2", label: "包装破损", action: "send_text", value: "商品包装破损" },
          { id: "img-qr3", label: "商品过期", action: "send_text", value: "买到过期商品" },
        ]),
        metadata: {},
        client_message_id: null,
      },
    ];
  }

  if (input.inputMode === "voice" && text) {
    // fall through with transcript as text
  }

  const intent = input.intent;
  const elderMode = isElderContext(input.entry_context);

  if (intent === "service.handoff" || /找店长|人工客服|转人工/.test(text)) {
    const handoff = requestSessionHandoff(input.sessionId, input.userId, text);
    return [
      {
        role: "assistant",
        content_type: "text",
        content: handoff.already_requested
          ? "店长已在跟进这条会话，请稍候。您也可以继续留言，我们会看到。"
          : "好的，已帮您联系店长。营业时间内会尽快回复；您也可以继续说明需要什么帮助。",
        metadata: { intent: "service.handoff", handoff: true },
        client_message_id: null,
      },
    ];
  }

  if (intent === "onboarding.elder_profile" || (elderMode && /登记|完善资料|个人档案/.test(text))) {
    const parsed = parseElderProfileFromText(text);
    const hasDetail =
      parsed.health_tags.length > 0 ||
      parsed.chronic_conditions.some((item) => item !== "无") ||
      /高血压|糖尿病|过敏|低盐|我叫|我是/.test(text);

    if (!hasDetail || text === "帮我登记资料" || text === "帮我登记个人资料") {
      return [
        {
          role: "assistant",
          content_type: "text",
          content:
            "我来帮您登记资料。您可以用说话的方式告诉我，例如：「我叫王阿姨，有高血压，要低盐，花生过敏」。说完我会给您确认卡片。",
          metadata: { intent: "onboarding.elder_profile" },
          client_message_id: null,
        },
        {
          role: "assistant",
          content_type: "quick_replies",
          content: serializeQuickReplies([
            {
              id: "elder-ex1",
              label: "示例：高血压低盐",
              action: "send_text",
              value: "我叫王阿姨，有高血压，要低盐",
            },
            {
              id: "elder-ex2",
              label: "示例：无过敏",
              action: "send_text",
              value: "我叫李叔叔，没有过敏，口味清淡",
            },
          ]),
          metadata: {},
          client_message_id: null,
        },
      ];
    }

    return [
      {
        role: "assistant",
        content_type: "text",
        content: "请核对以下资料，确认后保存：",
        metadata: { intent: "onboarding.elder_profile" },
        client_message_id: null,
      },
      cardMessage(buildConfirmElderProfileCard(parsed)),
    ];
  }

  if (intent === "onboarding.delivery" || (elderMode && /送货|收货|地址|送到/.test(text))) {
    const parsed = parseDeliveryFromText(text);
    const user = getUserById(input.userId);

    if (!parsed) {
      const hint = user?.delivery_address
        ? `您当前地址是「${user.delivery_address}」。若要修改，请说：我叫XX，手机号138…，住在XX小区X栋。`
        : "请告诉我收货人、手机号和地址，例如：「我叫王阿姨，手机13800138000，住在阳光小区3栋502」。";
      return [
        {
          role: "assistant",
          content_type: "text",
          content: hint,
          metadata: { intent: "onboarding.delivery" },
          client_message_id: null,
        },
      ];
    }

    return [
      {
        role: "assistant",
        content_type: "text",
        content: "请确认送货信息：",
        metadata: { intent: "onboarding.delivery" },
        client_message_id: null,
      },
      cardMessage(buildConfirmDeliveryCard(parsed)),
    ];
  }

  if (
    intent === "shop.reorder" ||
    (elderMode &&
      /买上次|再买|再来|常买|加入清单|我要买|帮我买|买点|买一|来一袋|来一箱|加一个/.test(
        text
      ))
  ) {
    return buildElderReorderReplies(input.userId, text);
  }

  if (intent === "shop.photo_identify" || (elderMode && /拍的|空瓶|包装|识别/.test(text))) {
    return buildElderPhotoIdentifyReplies(input.userId);
  }

  if (
    intent === "shop.scene_suggest" ||
    (elderMode && /孙子|孙女|孩子要来|客人来|爱吃的|家里来人/.test(text))
  ) {
    return buildElderSceneSuggestReplies(input.userId, text);
  }

  if (/你好|您好|hi|hello/.test(lower)) {
    if (elderMode) {
      return [
        {
          role: "assistant",
          content_type: "text",
          content:
            "您好，我是小宁。可以帮您登记资料、记下送货地址、推荐拿手菜，或联系店长同事。您点下面按钮或直接说话就行。",
          metadata: { intent: "general.greeting" },
          client_message_id: null,
        },
        {
          role: "assistant",
          content_type: "quick_replies",
          content: serializeQuickReplies([
            { id: "elder-p1", label: "买上次的", action: "send_text", value: "买上次买的" },
            { id: "elder-p2", label: "帮我登记资料", action: "send_text", value: "帮我登记资料" },
            { id: "elder-p3", label: "送货地址", action: "send_text", value: "我要设置送货地址" },
            { id: "elder-p4", label: "找店长", action: "send_text", value: "找店长" },
          ]),
          metadata: {},
          client_message_id: null,
        },
      ];
    }

    return [
      {
        role: "assistant",
        content_type: "text",
        content:
          "您好，我是小宁，您的厚宁超市助手。可以帮您按家庭档案推荐菜谱、设置价格提醒、饮食建议或处理商品售后。",
        metadata: { intent: "general.greeting" },
        client_message_id: null,
      },
      {
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies([
          { id: "qr-meal", label: "今晚吃什么", action: "send_text", value: "今晚吃什么" },
          { id: "qr1", label: "价格提醒", action: "send_text", value: "鸡蛋降到5块以下通知我" },
          { id: "qr2", label: "商品售后", action: "send_text", value: "牛奶变质了怎么办" },
          { id: "qr-fp", label: "家庭档案", action: "send_text", value: "我的家庭档案" },
        ]),
        metadata: {},
        client_message_id: null,
      },
    ];
  }

  if (/我的监控|价格监控|监控列表/.test(text)) {
    const { watches } = toolPriceListWatches(input.userId);
    const active = watches.filter((w) => w.status === "active");
    if (active.length === 0) {
      return [
        {
          role: "assistant",
          content_type: "text",
          content: "您还没有进行中的价格监控。可以说「鸡蛋降到5块以下通知我」。",
          metadata: { intent: "alert.price_watch_list" },
          client_message_id: null,
        },
      ];
    }

    const lines = active
      .slice(0, 8)
      .map((w) => {
        const cond =
          w.watch_type === "on_sale_enter"
            ? "特价"
            : w.target_price != null
              ? `≤¥${w.target_price.toFixed(2)}`
              : "";
        return `· ${w.product_name} ${cond}（现价 ¥${(w.current_price ?? w.baseline_price).toFixed(2)}）`;
      })
      .join("\n");

    return [
      {
        role: "assistant",
        content_type: "text",
        content: `您有 ${active.length} 个进行中的监控：\n${lines}`,
        metadata: { intent: "alert.price_watch_list" },
        client_message_id: null,
      },
      {
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies(
          active.slice(0, 3).map((w) => ({
            id: `cancel-${w.watch_id}`,
            label: `取消 ${w.product_name.slice(0, 6)}`,
            action: "invoke_tool" as const,
            value: JSON.stringify({ tool: "price_cancel_watch", watch_id: w.watch_id }),
          }))
        ),
        metadata: {},
        client_message_id: null,
      },
    ];
  }

  if (text.startsWith('{"tool"') || text.includes("price_cancel_watch")) {
    try {
      const parsed = JSON.parse(text) as { tool?: string; watch_id?: string };
      if (parsed.tool === "price_cancel_watch" && parsed.watch_id) {
        const watch = toolPriceCancelWatch(parsed.watch_id, input.userId);
        return [
          {
            role: "assistant",
            content_type: "text",
            content: `已取消「${watch.product_name}」的价格监控。`,
            metadata: { watch_id: watch.watch_id },
            client_message_id: null,
          },
        ];
      }
    } catch {
      // fall through
    }
  }

  const priceIntent = parsePriceWatchIntent(text);
  if (priceIntent || /降价|价格|通知|监控/.test(text)) {
    const contextProductId =
      typeof input.entry_context?.product_id === "string"
        ? input.entry_context.product_id
        : null;

    let product =
      (contextProductId ? getProductById(contextProductId) : null) ??
      toolPriceSearch(priceIntent?.productKeyword || text).products[0] ??
      null;

    if (!product && priceIntent?.productKeyword) {
      product = toolPriceSearch(priceIntent.productKeyword).products[0] ?? null;
    }

    if (!product) {
      return [
        {
          role: "assistant",
          content_type: "text",
          content: "没找到相关商品，请说具体一点，例如「鲜鸡蛋降到5块以下通知我」。",
          metadata: { intent: "alert.price_watch" },
          client_message_id: null,
        },
      ];
    }

    const fullProduct = getProductById(product.product_id)!;
    const watchType = priceIntent?.watchType ?? "price_lte";
    const targetPrice =
      watchType === "on_sale_enter" ? null : (priceIntent?.targetPrice ?? fullProduct.price);

    return [
      {
        role: "assistant",
        content_type: "text",
        content: `好的，请确认以下价格提醒：`,
        metadata: { intent: "alert.price_watch" },
        client_message_id: null,
      },
      cardMessage(
        buildPriceWatchConfirmCard({
          product_id: fullProduct.product_id,
          product_name: fullProduct.product_name,
          watch_type: watchType,
          target_price: targetPrice,
          current_price: fullProduct.price,
        })
      ),
    ];
  }

  if (/变质|破损|投诉|换货|胀袋|坏了|过期/.test(text)) {
    const productKeyword = extractProductKeyword(text);
    const contextProductId =
      typeof input.entry_context?.product_id === "string"
        ? input.entry_context.product_id
        : null;

    const match = toolComplaintMatch({
      user_id: input.userId,
      product_name: productKeyword,
      product_id: contextProductId,
    });

    const productName =
      match.product_name?.toString() ||
      (match.product_id ? getProductById(match.product_id)?.product_name : null) ||
      productKeyword;
    const purchase = match.purchases[0];

    return [
      {
        role: "assistant",
        content_type: "text",
        content: purchase
          ? `已找到您 ${purchase.purchased_at.slice(0, 10)} 的购买记录。请确认后提交客诉工单。`
          : "未匹配到 POS 购买记录，提交后可能需要店长审批。请确认信息：",
        metadata: { intent: "service.complaint" },
        client_message_id: null,
      },
      cardMessage(
        buildComplaintConfirmCard({
          product_id: match.product_id,
          product_name: productName,
          complaint_type: detectComplaintType(text),
          description: text,
          purchase_id: purchase?.purchase_id ?? null,
        })
      ),
    ];
  }

  if (/客诉|工单/.test(text) && /查询|进度|查看/.test(text)) {
    return [
      {
        role: "assistant",
        content_type: "text",
        content: "您可以在「我的 → 设置 → 通知中心」查看客诉进度，或描述商品问题我帮您提交新工单。",
        metadata: { intent: "service.complaint_status" },
        client_message_id: null,
      },
    ];
  }

  if (/家庭档案|过敏|忌口|慢性病|成员.*信息|我的家庭/.test(text)) {
    const profile = toolFamilyProfileGet(input.userId);
    const replies: Reply[] = [
      {
        role: "assistant",
        content_type: "text",
        content: `${profile.message}\n\n${profile.member_lines.join("\n")}`,
        metadata: { intent: "onboarding.family_profile" },
        client_message_id: null,
      },
      {
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies(familyProfileQuickReplies(profile.profile_complete)),
        metadata: {},
        client_message_id: null,
      },
    ];
    return replies;
  }

  if (/今晚|吃什么|推荐.*菜|做什么菜|拿手菜|晚餐|午饭|早餐/.test(text)) {
    const result = toolMealSuggest({ user_id: input.userId, limit: 5 });
    const replies: Reply[] = [
      {
        role: "assistant",
        content_type: "text",
        content: result.message,
        metadata: { intent: "kitchen.meal", recipe_ids: result.recipes.map((r) => r.recipe_id) },
        client_message_id: null,
      },
    ];

    if (result.recipes.length > 0 && result.recipes[0].recommend_labels?.length) {
      const hint = result.recipes[0].recommend_labels.join(" · ");
      replies[0].content += `\n\n例如「${result.recipes[0].recipe_name}」：${hint}`;
    }

    if (!result.profile_complete) {
      replies.push({
        role: "assistant",
        content_type: "text",
        content: `您已完善 ${result.completed_count}/${result.family_size} 位成员。补充过敏/忌口信息后，推荐会更精准，完善还可领 ¥5 券。`,
        metadata: { intent: "onboarding.family_profile" },
        client_message_id: null,
      });
      replies.push({
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies(familyProfileQuickReplies(false)),
        metadata: {},
        client_message_id: null,
      });
    } else {
      replies.push(...mealSuggestReplies(result.recipes));
    }

    replies.push({
      role: "assistant",
      content_type: "text",
      content: `⚠️ ${result.disclaimer}`,
      metadata: { disclaimer: true },
      client_message_id: null,
    });

    return replies;
  }

  if (/家庭|人数|健康|偏好|(\d)\s*口/.test(text)) {
    const sizeMatch = text.match(/(\d)\s*(?:口|人)/);
    const family_size = sizeMatch ? Number(sizeMatch[1]) : getUserProfileSnapshot(input.userId).family_size;
    const health_preferences: string[] = [];
    if (/低盐|少盐/.test(text)) {
      health_preferences.push("低盐");
    }
    if (/低糖|少糖/.test(text)) {
      health_preferences.push("低糖");
    }
    if (/低脂/.test(text)) {
      health_preferences.push("低脂");
    }

    return [
      {
        role: "assistant",
        content_type: "text",
        content: "请确认要更新的家庭信息：",
        metadata: { intent: "onboarding.profile" },
        client_message_id: null,
      },
      cardMessage(
        buildConfirmProfileCard({
          family_size,
          health_preferences:
            health_preferences.length > 0
              ? health_preferences
              : getUserProfileSnapshot(input.userId).health_preferences,
        })
      ),
    ];
  }

  if (/零食|晚上吃|怎么吃|能不能吃/.test(text)) {
    const advice = toolSnackAdvice({ user_id: input.userId, query: text });
    const profile = getUserProfileSnapshot(input.userId);
    const replies: Reply[] = [
      {
        role: "assistant",
        content_type: "text",
        content: advice.message,
        metadata: { intent: "kitchen.snack" },
        client_message_id: null,
      },
      {
        role: "assistant",
        content_type: "text",
        content: `⚠️ ${advice.disclaimer}`,
        metadata: { disclaimer: true },
        client_message_id: null,
      },
    ];
    if (!profile.family_profile_complete) {
      replies.push({
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies(familyProfileQuickReplies(false)),
        metadata: {},
        client_message_id: null,
      });
    }
    return replies;
  }

  if (
    intent === "care.jar" ||
    intent === "care.checkin" ||
    intent === "care.badge" ||
    /心意罐|攒心意|礼物目标|顾家|每日心意|签到领|今天签|顾家勋章|心意守护者|我的荣誉/.test(text)
  ) {
    const loop = getCareLoopOverview(input.userId);
    const resolvedIntent =
      intent === "care.jar" || intent === "care.checkin" || intent === "care.badge"
        ? intent
        : /每日心意|签到领|今天签|连续陪伴/.test(text)
          ? "care.checkin"
          : /顾家勋章|心意守护者|坚持顾家|礼物已送达|我的荣誉/.test(text)
            ? "care.badge"
            : "care.jar";

    if (resolvedIntent === "care.checkin") {
      if (!loop.enabled || loop.ui_skin !== "care_loop") {
        return [
          {
            role: "assistant",
            content_type: "text",
            content: "签到领现金在首页红色 Banner，点进去即可签到。",
            metadata: { intent: "care.checkin" },
            client_message_id: null,
          },
          {
            role: "assistant",
            content_type: "quick_replies",
            content: serializeQuickReplies([
              { id: "cash-checkin", label: "去签到", action: "open_url", value: "/cash-checkin" },
            ]),
            metadata: {},
            client_message_id: null,
          },
        ];
      }
      const jarHint =
        loop.jar.progress_yuan > 0 && loop.beneficiary_label
          ? `\n\n已为${loop.beneficiary_label}攒 ¥${loop.jar.progress_yuan.toFixed(2)}。`
          : "";
      return [
        {
          role: "assistant",
          content_type: "text",
          content: `${loop.checkin.calendar_headline}${jarHint} 厚宁记住了您的坚持。`,
          metadata: { intent: "care.checkin" },
          client_message_id: null,
        },
        {
          role: "assistant",
          content_type: "quick_replies",
          content: serializeQuickReplies([
            {
              id: "care-checkin-go",
              label: loop.checkin.checked_in_today ? "查看进度" : "去签到",
              action: "open_url",
              value: loop.checkin.checked_in_today ? "/care-jar" : "/cash-checkin",
            },
          ]),
          metadata: {},
          client_message_id: null,
        },
      ];
    }

    if (resolvedIntent === "care.badge") {
      const badges = loop.badges.care_badges;
      const latest = loop.badges.latest_unlock;
      const streakHint =
        loop.badges.streak_days_until_streak_7 > 0
          ? `再签 ${loop.badges.streak_days_until_streak_7} 天可解锁「坚持顾家」。`
          : "";
      const content =
        badges.length > 0
          ? latest
            ? `你获得了「${latest.badge_label}」，厚宁记住了你的坚持。${streakHint}`
            : `您有 ${badges.length} 枚顾家成就。${streakHint}`
          : streakHint || "坚持每日心意签到、完成换购，就能解锁顾家成就。厚宁陪您一起攒。";
      return [
        {
          role: "assistant",
          content_type: "text",
          content,
          metadata: { intent: "care.badge" },
          client_message_id: null,
        },
        {
          role: "assistant",
          content_type: "quick_replies",
          content: serializeQuickReplies([
            { id: "care-badges", label: "我的荣誉", action: "open_url", value: "/plaza/badges" },
            { id: "care-checkin-qr", label: "每日心意", action: "open_url", value: "/cash-checkin" },
          ]),
          metadata: {},
          client_message_id: null,
        },
      ];
    }

    if (!loop.enabled || loop.ui_skin !== "care_loop") {
      return [
        {
          role: "assistant",
          content_type: "text",
          content: "心意罐功能暂未开启，您可以先逛逛今日特价或看看菜谱推荐。",
          metadata: { intent: "care.jar" },
          client_message_id: null,
        },
      ];
    }
    const goal = loop.jar.active_goal;
    return [
      {
        role: "assistant",
        content_type: "text",
        content: goal
          ? loop.jar.display_headline
          : loop.jar.pending_yuan > 0
            ? `已有 ¥${loop.jar.pending_yuan.toFixed(2)} 心意暂存，选个目标后会自动并入。厚宁陪您慢慢攒。`
            : "设个心意目标，把日常省钱攒成送给家人的礼物。厚宁会帮您记每一笔。",
        metadata: { intent: "care.jar" },
        client_message_id: null,
      },
      {
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies([
          {
            id: "care-jar-open",
            label: goal ? "查看心意罐" : "选礼物目标",
            action: "open_url",
            value: goal ? "/care-jar" : "/care-jar/pick",
          },
          {
            id: "care-checkin",
            label: loop.copy.hub_checkin_cta,
            action: "open_url",
            value: "/cash-checkin",
          },
        ]),
        metadata: {},
        client_message_id: null,
      },
    ];
  }

  if (/晒菜|广场|分享.*菜|发布.*作品/.test(text)) {
    const caption =
      text
        .replace(/晒菜|广场|分享|发布|到|帮我|把|今天做的/g, "")
        .trim() || "今天在家做了拿手菜，分享给大家～";
    return [
      {
        role: "assistant",
        content_type: "text",
        content: `准备发布到邻里广场：\n「${caption}」\n确认后将使用占位图发布。`,
        metadata: { intent: "plaza.publish", draft_caption: caption },
        client_message_id: null,
      },
      {
        role: "assistant",
        content_type: "quick_replies",
        content: serializeQuickReplies([
          {
            id: "plaza-confirm",
            label: "确认发布",
            action: "invoke_tool",
            value: JSON.stringify({ tool: "plaza_publish_draft", caption }),
          },
        ]),
        metadata: {},
        client_message_id: null,
      },
    ];
  }

  const contextHint =
    input.entry_context?.product_name || input.entry_context?.product_id
      ? `看到您正在看「${input.entry_context.product_name ?? input.entry_context.product_id}」。`
      : "";

  return [
    {
      role: "assistant",
      content_type: "text",
      content: `${contextHint}我是小宁。您可以试试：「今晚吃什么」、「每日心意签到」或「我的心意罐」。`,
      metadata: { intent: "general.fallback" },
      client_message_id: null,
    },
  ];
}

export function handleQuickReplyInvoke(
  userId: string,
  sessionId: string,
  value: string
): Reply[] | null {
  try {
    const parsed = JSON.parse(value) as {
      tool?: string;
      watch_id?: string;
      caption?: string;
    };
    if (parsed.tool === "price_cancel_watch" && parsed.watch_id) {
      const watch = toolPriceCancelWatch(parsed.watch_id, userId);
      return [
        {
          role: "assistant",
          content_type: "text",
          content: `已取消「${watch.product_name}」的价格监控。`,
          metadata: { watch_id: watch.watch_id },
          client_message_id: null,
        },
      ];
    }
    if (parsed.tool === "plaza_publish_draft") {
      const draft = toolPlazaPublishDraft({
        user_id: userId,
        caption: parsed.caption ?? "今天在家做了拿手菜～",
      });
      return [
        {
          role: "assistant",
          content_type: "text",
          content: `已发布到邻里广场！`,
          metadata: {
            intent: "plaza.publish",
            post_id: draft.post_id,
            navigate: draft.link_path,
          },
          client_message_id: null,
        },
      ];
    }
  } catch {
    return null;
  }
  void sessionId;
  return null;
}
