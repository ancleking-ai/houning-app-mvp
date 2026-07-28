# 长辈模式 PRD v1 · 常买清单 · 极简下单 · 叫人帮忙

> **版本：** v1.0（方案定稿，待开发）  
> **适用范围：** 厚宁生活超市会员 App · 试点店 `STORE-PILOT-001`  
> **关联文档：**  
> - [`assistant-floating-ball-session-prd.md`](./assistant-floating-ball-session-prd.md)  
> - [`agent-development-roadmap.md`](./agent-development-roadmap.md)  
> - [`care-jar-checkin-badge-loop-prd.md`](./care-jar-checkin-badge-loop-prd.md)  
> **关联决策：** 长辈模式 **不是家庭版换肤**，而是独立页面树；Wave E1 目标 **「点常买 → 确认 → 支付 → 看进度」**；购后 **跳过** 菜谱/广场/心意罐；药品 **不进** 语音/常买自动下单

---

## 1. 文档目的

将现有 `layout_preference = elder`（老年版）从「大字号 + 3 Tab + 小宁全屏」升级为 **可独立完成买菜的长辈专用体验**：

> **不用搜、不用记、不用怕点错——常买的点一下，有疑问叫人帮忙。**

本文档定义：产品原则、设计 Token、页面树、用户旅程、功能规格、数据模型、API、埋点、Admin 配置、Wave E2/E3  backlog、验收标准。

### 1.1 现有模块与差距

| 代号 | 现有模块 | 现状 | v1 目标 |
|------|----------|------|---------|
| **LAY** | `layout_preference` / `index.css [data-layout=elder]` | 根字号 `text-xl`，部分页仍灰字小字 | 全页 Token 统一 |
| **NAV** | `ELDER_NAV` 3 Tab | 首页仍是拼多多 feed | 长辈专用首页 |
| **AST** | 小宁助手 + 语音 | 悬浮球 + drawer；语音仅在助手内 | 全屏对话 + 首页语音条 |
| **CHK** | `ElderCheckoutConfirm` | 仅结算二次确认 | 抽象为全链路确认组件 |
| **VOX** | `speechSynthesis` / `speechRecognition` | 结算朗读 | 加购/支付/成功全反馈 |
| **ORD** | `OrdersPage` / `OrderDetailPage` | 普通文字状态 | 大字三态进度条 |
| **FREQ** | — | 无常买清单 | 新增 API + 首页 |
| **HELP** | 设置页「找店长」 | 入口深 | 底部常驻 Dock |

---

## 2. 范围与非范围

### 2.1 本期范围（Wave E1 · 长辈模式 v1）

| 包含 | 说明 |
|------|------|
| 设计 Token | 字号、对比度、主按钮规范；禁止 elder 下 `text-wx-xs` 做正文 |
| 长辈专用首页 | `ElderHomePage`：常买清单 + 单一主 CTA「去结算」 |
| 常买清单 API | 历史订单聚合 + 店员置顶；排除处方药/保健品类（可配置） |
| 极简购物车 | 长辈模式下 `/cart` 简化为确认清单页，无促销条 |
| 极简结算 | 地址/时段默认值；券自动最优；隐藏优惠券选择分支 |
| 全链路二次确认 | 加购、删购、支付；按钮「是 / 否」大字 |
| 操作后语音反馈 | 复用 `speakText`；关键步骤可「再听一遍」 |
| 底部 Help Dock | 「长辈模式 · 叫人帮忙」+ 双按钮：说话找小宁 / 呼叫店员 |
| 结算页店员协助 | `tel:` 门店电话 + 小宁 handoff「找店长」 |
| 订单大字进度条 | 三态：已下单 → 配送中 → 已送达 |
| 购后极简 | 支付成功页仅进度 + 语音；**不进入** 菜谱推荐/广场/心意罐 |
| 隐藏模块 | 秒杀、feed、广场、签到、心意罐、StepBar、悬浮 FAB |
| Admin | 门店电话、常买置顶 SKU、排除类目、异常订单阈值 |
| 埋点 | 长辈漏斗事件（§11） |

### 2.2 本期不包含（Wave E2 / E3 backlog）

| 不包含 | 归属 | 说明 |
|--------|------|------|
| 语音「买上次的 XX」历史匹配下单 | E2 | 需 `reorder_product` tool |
| 拍照识物自动加购 | E2 | 仅候选确认，非 v1 |
| 一句话复杂推荐（「孙子要来」） | E2 | 最多 3 SKU + disclaimer |
| 购买周期补货主动推送 | E2 | 扩展 `foodReminders` |
| 健康温和换购提示 | E2 | 加购时软提示，不拦截 |
| 异常订单风控 + 子女通知 | E3 | 金额/品类偏离基线 |
| 子女 AI 采购白/黑名单 | E3 | `caregiver_purchase_policy` |
| 真实微信支付 | 平台 | v1 仍为模拟支付 + 文案「可到店店员代付」 |
| POS Desk 弹窗代下单 | E2 | v1 优先电话通道 |
| 微信小程序原生包 | 平台 | Web MVP；接口兼容迁移 |

---

## 3. 产品原则

| 原则 | 说明 |
|------|------|
| **一屏一事** | 每屏最多 1 个 filled 主按钮；次要操作用 outline |
| **点击优先** | 禁止依赖横向 swipe、长按、隐藏手势；数量用 `+` / `-` 按钮 |
| **图标必带字** | Tab、商品行、帮助入口均 **图标 + 中文标签** |
| **确认再执行** | 加购、删购、支付前弹窗；支付额外语音朗读 |
| **说完再做** | 每步操作后有文字 + 可选语音反馈，减少「是不是点错了」焦虑 |
| **help 随时在** | 底部 Dock 常驻，降低求助心理门槛 |
| **AI 是帮手不是老板** | 小宁不声称已替用户下单；推荐带「不买也可以」 |
| **药品到店** | 处方药、OTC 药品不进常买/语音直购；引导「到店咨询药师」 |
| **支付不出界** | 无第三方链接、无私人转账引导；固定安全声明条 |

---

## 4. 设计 Token（长辈模式专用）

### 4.1 字号与对比度

| Token | 家庭版参考 | 长辈模式 v1 |
|-------|------------|-------------|
| 根字号 | 17px (`text-wx`) | **18px** 起（`text-lg`） |
| 正文 | 14–17px | **18–20px** |
| 标题 / NavBar | 17–20px | **22–24px**，字重 ≥ 700 |
| 按钮文字 | 14–17px | **≥ 16px**，主按钮 **18–20px** |
| 说明文字 | `text-wx-xs` 11px | **最低 16px**；禁止 `#999` 做正文 |
| 正文色 | `text-wx-text` | **`#111111` on `#FFFFFF`** |
| 背景 | `#f4f4f4` | 页面 `#FFFFFF`；分组卡片 `#F7F7F7` 边框 1px `#E5E5E5` |

**CSS 实现：** 扩展 `html[data-layout="elder"]`；新增 utility `.elder-forbid-xs` 在 CI 或 lint 中告警 elder 路由使用 `text-wx-xs`。

### 4.2 按钮层级

| 层级 | 样式 | 每屏数量 |
|------|------|----------|
| **主 CTA** | `bg-emerald-600` 白字，min-height 52px，圆角 12px | **≤ 1** |
| **次操作** | 白底 + 2px `#E5E5E5` 边框 | ≤ 2 |
| **文字链** | `#047857` 仅辅助（「再听一遍」） | 不限 |

**禁止：** 长辈页同时使用红色促销按钮与绿色主 CTA 争抢注意力；促销模块在 E1 **整体隐藏**。

### 4.3 图标规范

| 位置 | 规范 |
|------|------|
| TabBar | 现有 `TabIcon` + 标签，min-height 60px |
| 商品行 | 左 48×48 图 + **全名** + 右侧「加一个」文字按钮 |
| Help Dock | 左 🎤「按住说话」+ 右 📞「呼叫店员」（emoji 或 SVG + 文字） |

---

## 5. 页面树与路由

### 5.1 长辈模式可见页面（E1）

```mermaid
flowchart TB
  HOME["/ 长辈首页<br/>ElderHomePage"]
  CART["/cart 确认清单<br/>ElderCartPage"]
  CHECKOUT["/checkout 确认订单<br/>CheckoutPage elder 分支"]
  SUCCESS["支付成功<br/>ElderOrderSuccessPage"]
  ORDER["/settings/orders/:id<br/>ElderOrderDetail"]
  AST["小宁全屏<br/>AssistantDrawer fullscreen"]
  SETTINGS["/settings 简化<br/>SettingsPage elder 分支"]

  HOME -->|"去结算"| CART
  CART -->|"确认下单"| CHECKOUT
  CHECKOUT -->|"是，支付"| SUCCESS
  SUCCESS --> ORDER
  HOME -->|"按住说话"| AST
  HELP["ElderHelpDock 全局"] --> AST
  HELP -->|"呼叫店员"| PHONE["tel: / handoff"]
```

### 5.2 长辈模式下隐藏/重定向

| 原路由 | E1 行为 |
|--------|---------|
| `/categories` | Tab 移除；深链重定向 `/` |
| `/shopping-list` | Tab 改为「清单」→ 实际指向 `/cart`（常买+已选） |
| `/recipes/*` | 重定向 `/` |
| `/recipe-suggestions` | 支付成功后 **不进入**；改 `/settings/orders/:id` |
| `/plaza/*` | 403 或重定向 `/` |
| `/cash-checkin` `/care-jar/*` | 隐藏 |
| 小宁 FAB 悬浮球 | **隐藏**；仅 Help Dock 进入 |

### 5.3 底部 Tab（E1）

| Tab | 路由 | 标签 |
|-----|------|------|
| 首页 | `/` | 首页 |
| 清单 | `/cart` | 清单 |
| 我的 | `/settings` | 我的 |

---

## 6. 用户旅程

### 6.1 标准旅程 · 独立完成一单

| 步骤 | 用户行为 | 系统响应 |
|------|----------|----------|
| 1 | 打开 App（已是长辈模式） | 首页展示 6–8 项常买；底部 Help Dock |
| 2 | 点「加一个」在「东北大米 5kg」 | 弹窗：「要把东北大米加入清单吗？」→ **是 / 否** |
| 3 | 点「是」 | 语音：「已经加入清单」；清单角标 +1 |
| 4 | 点主按钮「去结算（共 1 件）」 | 进入 `/cart` 大字清单 |
| 5 | 点「确认下单」 | 进入 `/checkout`；预填默认地址/最近时段 |
| 6 | 点「听一遍并支付 ¥XX」 | 弹 `ElderCheckoutConfirm` + 语音朗读全文 |
| 7 | 点绿色「确认支付」 | 模拟支付；语音：「已经帮您下单啦」 |
| 8 | 进入成功页 | 三态进度条「已下单」；CTA「查看订单」 |

### 6.2 求助旅程

| 步骤 | 用户行为 | 系统响应 |
|------|----------|----------|
| A | 点 Help Dock「呼叫店员」 | 弹窗：「要打电话给厚宁试点店吗？」→ 是 → `tel:` |
| B | 点「按住说话找小宁」 | 全屏小宁；默认提示「您可以说出想买的东西，或说找店长」 |
| C | 说「找店长」 | handoff + 文案「店长会尽快回复，您也可以直接打电话」 |

### 6.3 冷启动（无常买历史）

| 情况 | 展示 |
|------|------|
| 新用户 / 无订单 | Admin 配置的 **「店长推荐常买」** 6 项 + 说明「买过几次后会自动排在前面」 |
| 未微信登录 | 常买可用；结算前引导登录（现有逻辑） |

---

## 7. 功能规格

### 7.1 长辈首页（`ElderHomePage`）

**新建：** `client/src/pages/elder/ElderHomePage.tsx`  
**挂载：** `HomePage` 内 `if (isElderMode) return <ElderHomePage />`

| 区块 | 规格 |
|------|------|
| 顶栏 | 店名 + 「长辈模式」标签；字号 22px |
| 常买清单 | 6–8 行；每行：图 + 名 + 单价 + 「加一个」 |
| 空态 | 「店长推荐」列表 + 电话求助 |
| 主 CTA | 固定底栏上方：「去结算（共 {n} 件 · ¥{total}）」；n=0 时 disabled |
| 语音条 | 主 CTA 上方：「说出你要买的东西」→ 打开小宁全屏 |
| 安全条 | 顶栏下灰条：「只在厚宁官方页面付款，不向私人账户转账」 |

**不要：** 搜索框、秒杀、feed、快捷图标、Banner 轮播。

### 7.2 常买清单 API

**新建：** `GET /api/v1/members/:userId/frequent-products`

**算法（v1）：**

```
1. 拉取近 90 天 delivery_orders + pos_purchases 的 product_ids
2. 计数排序，取 Top 8
3. 合并 admin 置顶 SKU（elder_frequent_pins，见 §9）
4. 过滤 excluded_categories（默认含 保健、处方）
5. 去重，最多返回 8 条
6. 每条含：product_id, product_name, unit_price, image_url, purchase_count, is_pinned
```

**冷启动：** 若步骤 1 为空，返回 pins + `source: "store_recommended"`。

### 7.3 加购 / 删购确认（`ElderConfirmDialog`）

**新建：** `client/src/components/elder/ElderConfirmDialog.tsx`  
**抽象自：** `ElderCheckoutConfirm` 的按钮与语音模式

| 场景 | 标题 | 主按钮 | 次按钮 |
|------|------|--------|--------|
| 加购 | 加入清单？ | **是，加入** | 否 |
| 删购 | 从清单移除？ | **是，移除** | 否 |
| 支付 | 订单确认 | **确认支付 ¥X** | 再检查一下 |

**规格：**

- 按钮 min-height 52px；主按钮 emerald；次按钮 outline
- 打开时可选自动 `speakText(summary)`；提供「再听一遍」
- `role="dialog"` + `aria-modal`；点击遮罩 **不** 关闭（防误触）

### 7.4 极简购物车（`ElderCartPage`）

**实现：** `CartPage` elder 分支或独立组件

| 项 | 长辈模式 |
|----|----------|
| 列表 | 大字品名 + 数量 `- 1 +` 按钮 |
| 改数量 | 每次变更走 `ElderConfirmDialog`（删到 0 视为删购） |
| 隐藏 | 凑单提示、StepBar、FlowHint、关联菜谱 |
| 主 CTA | 「确认下单（¥X）」唯一 filled |
| 次 CTA | 「继续选购」→ `/` |

### 7.5 极简结算（`CheckoutPage` elder 分支）

**复用：** `CheckoutPage.tsx`、`ElderCheckoutConfirm.tsx`

| 项 | 长辈模式 |
|----|----------|
| 地址/手机 | 预填上次成功订单；仅 1 个「修改」入口进简化表单 |
| 配送时段 | 默认 **最近可用** 1 个；「改时间」展开列表（点击非滑动） |
| 优惠券 | **不展示**；服务端 `applyBestPromotion()` 自动最优 |
| 价格明细 | 只显示「实付 ¥X」；明细折叠默认收起 |
| 主 CTA | 「听一遍并支付 ¥X」（现有 copy） |
| 店员协助 | 主 CTA 下方 outline：「一键呼叫店员协助」 |
| 支付成功 | **不** 跳转 `/recipe-suggestions`；改 `ElderOrderSuccessPage` |

**店员协助按钮：**

```typescript
// 优先 tel:；其次 openAssistantWithPrompt('找店长')
onClick: () => showElderConfirm({
  title: '呼叫店员协助？',
  summary: '可以打电话给门店，或让小宁帮您联系店长。',
  primary: '打电话',
  secondary: '找小宁',
})
```

**配置：** `elder_mode_config.store_phone`（Admin §9）。

### 7.6 支付成功页（`ElderOrderSuccessPage`）

**新建：** `client/src/pages/elder/ElderOrderSuccessPage.tsx`

| 区块 | 内容 |
|------|------|
| 大字 | 「已经帮您下单啦」 |
| 语音 | 自动朗读上一句 + 实付金额 + 预计送达时段 |
| 进度条 | `ElderOrderProgress` activeStep=0（已下单） |
| 主 CTA | 「查看订单」→ `/settings/orders/:id` |
| 次 CTA | 「再买常买的」→ `/` |

### 7.7 订单进度（`ElderOrderProgress`）

**新建：** `client/src/components/elder/ElderOrderProgress.tsx`

| 步骤 | 图标 | 标签 | 映射 status |
|------|------|------|-------------|
| 0 | ✓ 圈 | **已下单** | `paid` |
| 1 | 🚚 | **配送中** | `delivering` |
| 2 | 🏠 | **已送达** | `delivered` |

- 当前步高亮 emerald + 加粗 20px；未完成步 `#666` 16px
- **禁止** 展示 `paid` / `delivering` 等英文状态码
- 用于：`ElderOrderSuccessPage`、`OrderDetailPage` elder 分支

### 7.8 Help Dock（`ElderHelpDock`）

**新建：** `client/src/components/elder/ElderHelpDock.tsx`  
**挂载：** `ConsumerLayout` 内 `isElderMode && !hideNav`

| 元素 | 规格 |
|------|------|
| 提示条 | 「我是长辈模式，随时可以叫人帮忙」14px → **16px** 居中 |
| 左按钮 | 「按住说话找小宁」→ 长按触发 `listenForSpeech` 或打开全屏小宁 |
| 右按钮 | 「呼叫店员」→ §7.5 协助流程 |
| 位置 | 固定 bottom：TabBar 上方；safe-area |
| z-index | 50；不遮挡主 CTA（页面 footer 需 `pb-safe-elder-dock`） |

**隐藏条件：** 小宁全屏打开时、分享页、Admin。

### 7.9 小宁（长辈分支增强）

**复用：** `AssistantContext`（`isElderMode → setFullscreen(true)`）、`AssistantInput`、`assistantLlm` elder 规则

| 项 | v1 变更 |
|----|---------|
| 入口 | 仅 Help Dock + 首页语音条；**无 FAB** |
| 快捷语 | `["帮我登记资料", "送货地址", "找店长", "再说一遍"]` |
| System prompt | 追加：「每句推荐末尾加：这只是建议，不买也可以」 |
| 卡片 | 涉及下单仍须 `confirm_*` 卡片，禁止口头声称已下单 |

### 7.10 设置页（长辈简化）

**复用：** `SettingsPage.tsx` elder 分支（已有「小宁帮您」）

| 保留 | 隐藏 |
|------|------|
| 会员账号 / 微信登录 | 漏斗分析、家庭关怀详情、价格监控 |
| 界面版本切换 | 勋章、广场入口 |
| 健康偏好（简化 4 标签） | 通知中心折叠为「有问题找店员」 |
| 我的订单入口 | 清单推送开关 |
| 小宁帮您三按钮 | — |

### 7.11 语音反馈脚本（`elderFeedbackScripts.ts`）

| 事件 | 朗读文案 |
|------|----------|
| `cart_add` | 已经帮您把 {name} 加入清单了 |
| `cart_remove` | 已经帮您移除了 {name} |
| `checkout_confirm_open` | 请听订单确认（见 `buildCheckoutSummary`） |
| `pay_success` | 已经帮您下单啦，实付 {amount} 元，{slot} 送达 |
| `pay_fail` | 支付没成功，您可以点再试一次，或找店员帮忙 |

**实现：** 薄封装 `speakElderFeedback(event, params)` → `speakText()`。

---

## 8. 数据模型

### 8.1 新增表

#### `elder_mode_config`（单店单行，试点）

| 字段 | 类型 | 说明 |
|------|------|------|
| store_id | TEXT PK | 默认 `STORE-PILOT-001` |
| store_phone | TEXT | 门店 assist 电话 |
| excluded_category_ids | TEXT JSON | 常买/加购排除类目 |
| anomaly_amount_yuan | REAL | 异常订单阈值，默认 200 |
| updated_at | TEXT | |

#### `elder_frequent_pins`

| 字段 | 类型 | 说明 |
|------|------|------|
| store_id | TEXT | |
| product_id | TEXT | |
| sort_order | INT | 小在前 |
| label | TEXT NULL | 可选「店长推荐」角标 |

PK：`(store_id, product_id)`

#### `member_elder_profile`（可选，v1 可合并 users）

| 字段 | 类型 | 说明 |
|------|------|------|
| user_id | TEXT PK | |
| default_contact_name | TEXT | |
| default_contact_phone | TEXT | |
| default_address | TEXT | |
| default_delivery_slot_id | TEXT | |
| updated_at | TEXT | |

**v1 简化：** 默认地址/时段从 **最近一单** 读取，不强制新表；若结算重复填表再落库。

### 8.2 既有表（只读）

| 表 | 用途 |
|----|------|
| `delivery_orders` | 常买聚合、默认地址、进度状态 |
| `pos_purchases` | 常买聚合 |
| `users.layout_preference` | `elder` 开关 |

---

## 9. API

### 9.1 会员端

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/members/:userId/frequent-products` | 常买清单 §7.2 |
| GET | `/members/:userId/elder-checkout-defaults` | 默认地址/时段/联系人 |
| GET | `/elder-mode/config` | 门店电话、安全声明文案 |

**`frequent-products` 响应示例：**

```json
{
  "products": [
    {
      "product_id": "P001",
      "product_name": "东北大米 5kg",
      "unit_price": 39.9,
      "image_url": "/products/P001.svg",
      "purchase_count": 12,
      "is_pinned": false,
      "source": "history"
    }
  ],
  "source_summary": "history"
}
```

### 9.2 Admin

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/admin/elder-mode/config` | 读配置 |
| PUT | `/admin/elder-mode/config` | 电话、阈值、排除类目 |
| GET | `/admin/elder-mode/pins` | 置顶常买 |
| PUT | `/admin/elder-mode/pins` | body: `{ product_ids: string[] }` |

**新建页面：** `AdminElderModePage.tsx`（或并入 `AdminLayout` 侧栏「长辈模式」）。

---

## 10. 安全与合规

### 10.1 固定声明

| 位置 | 文案 |
|------|------|
| 长辈首页顶栏下 | 只在厚宁官方页面付款，不向私人账户转账 |
| 小宁对话首条 | 小宁是帮手，不会让您转账或点陌生链接 |
| 结算页 | 试点环境为模拟支付；正式环境改为「微信支付」 |

### 10.2 品类限制

| 类目 | 常买 | 语音/小宁加购 |
|------|------|----------------|
| 普通生鲜/粮油 | ✅ | ✅ |
| 保健品 | ❌ 默认排除 | 仅响应「到店咨询」 |
| 处方药 | ❌ | ❌ 固定回复「请到门店找药师」 |

### 10.3 防诈话术（小宁 hard rule）

若用户消息含「验证码」「转账」「安全账户」：

> 厚宁不会电话索要验证码或让您转账。请先挂断，再点下方「呼叫店员」。

---

## 11. 埋点

| 事件名 | 触发 | 属性 |
|--------|------|------|
| `elder_home_view` | 长辈首页 PV | `user_id`, `frequent_count` |
| `elder_frequent_add_tap` | 点「加一个」 | `product_id` |
| `elder_confirm_show` | 确认弹窗打开 | `scene`: add/remove/pay/phone |
| `elder_confirm_yes` | 点「是」 | `scene` |
| `elder_confirm_no` | 点「否」 | `scene` |
| `elder_checkout_start` | 进入结算 | `item_count`, `payable` |
| `elder_pay_success` | 支付成功 | `order_id`, `payable` |
| `elder_help_dock_voice` | Help 左钮 | — |
| `elder_help_dock_phone` | Help 右钮 | — |
| `elder_order_progress_view` | 看进度页 | `order_id`, `status` |

**漏斗（Admin 扩展）：** 常买曝光 → 加购确认 → 结算 → 支付成功 → 进度查看。

---

## 12. 分期与依赖

### 12.1 开发顺序（E1）

```mermaid
flowchart LR
  E1A[E1-A Token + HelpDock] --> E1B[E1-B frequent API]
  E1B --> E1C[E1-C ElderHomePage]
  E1C --> E1D[E1-D ConfirmDialog + Cart]
  E1D --> E1E[E1-E Checkout 简化 + 店员]
  E1E --> E1F[E1-F Success + Progress]
  E1F --> E1G[E1-G Admin + 埋点]
```

| 任务 | 文件级交付 |
|------|------------|
| E1-A | `index.css` elder tokens；`ElderHelpDock`；layout padding |
| E1-B | `frequentProducts.ts`；route；migration |
| E1-C | `ElderHomePage`；`HomePage` 分支 |
| E1-D | `ElderConfirmDialog`；`CartPage` elder |
| E1-E | `CheckoutPage` elder；`store_phone` config |
| E1-F | `ElderOrderSuccessPage`；`ElderOrderProgress` |
| E1-G | `AdminElderModePage`；analytics events |

### 12.2 Wave E2 / E3（ backlog 摘要）

详见附录 A；不在 v1 排期，但 API/schema **不阻碍** 扩展。

---

## 13. 验收标准

### 13.1 视觉

- [ ] 长辈模式下所有 C 端页正文 **≥ 18px**（DevTools 抽检 5 页）
- [ ] 正文对比度 **≥ 4.5:1**（黑 `#111` on 白 `#FFF`）
- [ ] 每屏 filled 主按钮 **≤ 1**（首页、清单、结算、成功页）
- [ ] 无 `text-wx-xs` 用于长辈正文（搜索 grep CI）

### 13.2 交互

- [ ] 加购/删购/支付均有「是/否」确认弹窗
- [ ] 支付前自动语音朗读；「再听一遍」可用
- [ ] 无横向 swipe 才能完成的必要操作
- [ ] Help Dock 在 Tab 页常驻可见

### 13.3 流程

- [ ] 冷启动用户可见 **店长推荐常买** ≥ 6 项
- [ ] 有历史用户 Top 常买正确（手工下单 3 次同 SKU 后排第一）
- [ ] 结算 **无** 优惠券选择 UI；折扣仍生效
- [ ] 支付成功 **不进入** 菜谱推荐页
- [ ] 订单详情展示三态进度中文

### 13.4 求助

- [ ] 「呼叫店员」可拨号或 handoff
- [ ] 小宁全屏；无悬浮 FAB

### 13.5 Admin

- [ ] 可配置 `store_phone`、pins、排除类目
- [ ] 改 phone 后 App 立即生效

---

## 14. 关键文案表

| 场景 | 文案 |
|------|------|
| 首页主 CTA | 去结算（共 {n} 件） |
| 加购确认 | 要把「{name}」加入清单吗？ |
| 删购确认 | 要把「{name}」从清单移除吗？ |
| 支付成功 | 已经帮您下单啦 |
| Help 条 | 我是长辈模式，随时可以叫人帮忙 |
| 呼叫店员 | 要打电话给 {store_name} 吗？ |
| 安全条 | 只在厚宁官方页面付款，不向私人账户转账 |
| 小宁 disclaimer | 这只是建议，不买也可以 |
| 无历史常买 | 这些是店长帮您选的常买；买过几次后会自动排在前面 |

---

## 附录 A · Wave E2 / E3 backlog（摘要）

| Wave | 能力 | 要点 |
|------|------|------|
| E2 | 语音 reorder | tool `reorder_product`；匹配 `memberOrders`；confirm 卡片 |
| E2 | 拍照识物 | 相册 → Top3 候选；低置信度重拍 |
| E2 | 一句话推荐 | 家庭档案 + 3 SKU；强制 disclaimer |
| E2 | 补货提醒 | `foodReminders` 增 `replenish` kind |
| E2 | 健康软提示 | 加购时「换低盐款？」outline 按钮 |
| E2 | POS Desk 协助 | Admin 弹窗「长辈请求协助」 |
| E3 | 异常订单 | amount > threshold → 语音确认 + 可选通知家人 |
| E3 | 子女同步 | 通知「爸爸让 AI 买了 XX」 |
| E3 | 采购黑白名单 | `caregiver_purchase_policy` |

---

## 附录 B · 与现有代码映射

| PRD 项 | 现有文件 |
|--------|----------|
| 布局开关 | `UserContext.tsx` · `layout_preference` |
| Elder CSS | `client/src/index.css` `[data-layout=elder]` |
| Tab | `LayoutPreferencePicker.tsx` · `ELDER_NAV` |
| 结算确认 | `ElderCheckoutConfirm.tsx` |
| 语音 | `speechSynthesis.ts` · `speechRecognition.ts` |
| 小宁 elder | `AssistantContext.tsx` · `assistantLlm.ts` |
| 订单 | `memberOrders.ts` · `OrdersPage.tsx` |
| 结算 | `CheckoutPage.tsx` |
| handoff | `chatSessions.ts` · `assistantMock.ts` |

---

**文档维护：** 开发过程中若 E1 范围裁剪，须同步更新 §2.1 与 §13 验收项，并在 PR 描述中引用本文件章节号。
