# 顾家情感闭环 PRD · 心意罐 + 每日心意签到 + 顾家勋章

> **版本：** v0.1（方案定稿，待开发）  
> **适用范围：** 厚宁生活超市会员 App · 试点店 `STORE-PILOT-001`  
> **关联文档：**  
> - [`agent-development-roadmap.md`](./agent-development-roadmap.md)  
> - [`assistant-floating-ball-session-prd.md`](./assistant-floating-ball-session-prd.md)  
> **关联决策：** 统一叙事「为家人攒心意」；签到奖励 **部分进心意罐**；新增 **顾家勋章** 与现有广场勋章并存；合规仍为 **换券非提现**

---

## 1. 文档目的

将现有三个独立能力：

| 代号 | 现有模块 | 现状问题 |
|------|----------|----------|
| **JAR** | 家庭 · 心意罐（`care-savings`） | 仅购后触达，与日常活跃脱节 |
| **CHK** | 签到领现金（`cash-rewards`） | 拼多多式「领红包」，与顾家叙事冲突 |
| **BDG** | 广场勋章（`plaza` / `member_badges`） | 计分来自晒菜互动，与进罐/签到无关联 |

合并为 **一条情感闭环**：

> **每天一点心意，攒成给家人的礼物；坚持的人，厚宁会记住并表彰。**

本文档定义：产品原则、用户旅程、状态机、数据模型、API、埋点、Admin 配置、分期与验收标准。

---

## 2. 范围与非范围

### 2.1 本期范围（Loop v1）

| 包含 | 说明 |
|------|------|
| 叙事统一 | 全链路文案从「领现金/红包」改为「每日心意 / 进罐 / 换礼物」 |
| 购后枢纽 | 购后推荐页统一展示：关怀语 + 进罐结果 + 引导签到/设目标 |
| 签到改造 v1 | 签到奖励 **70% 进 active 心意罐**、**30% 进签到钱包**（可配置）；7 日 streak 视觉改造 |
| 签到任务改造 | 5 个每日任务中 **至少 2 个** 链到心意罐/目标商品（可配置） |
| 顾家勋章 v1 | 新增 3 枚硬绑定勋章 + 1 枚改造计分规则（见 §6） |
| 展示统一 | 首页 Banner、我的页、心意罐页展示 **主数字「已为 XX 攒 ¥YY」** + streak + 最近勋章 |
| Admin | 闭环开关、分流比例、勋章阈值、任务映射；与现有 Admin 页扩展 |
| 埋点 | 闭环漏斗事件（§11） |

### 2.2 本期不包含

| 不包含 | 说明 |
|--------|------|
| 真实微信现金打款 | 仍为满额兑换超市券（`cashRewards` 现有机制） |
| 子女实时推送「妈妈换购了」 | 依赖家庭组通知，Loop v2 |
| 小宁 LLM 自动生成祝贺语 | Loop v2；v1 用模板 + 可选 DeepSeek 润色 |
| 删除现有广场勋章体系 | **并存**；厨神/勤俭/孝子榜单保留 |
| 微信小程序原生包 | 当前 Web MVP；接口兼容未来迁移 |
| 跨店 / 多目标并行进罐 | v1 仍 **单 active 目标**（与现 `care_savings_goals` 一致） |

---

## 3. 产品原则

| 原则 | 说明 |
|------|------|
| **一个主数字** | 会员端只强调「已为 {beneficiary} 攒 ¥X」；签到钱包降为次要 |
| **关系先于价格** | 文案主语是「妈妈/爸爸/孩子」，不是「省了多少钱」 |
| **进罐须可追溯** | 每一笔进罐写 `care_savings_ledger`，来源区分 `purchase` / `checkin` / `task` / `streak_bonus` |
| **勋章少而准** | Loop v1 仅 4 枚顾家勋章；避免通胀 |
| **无目标有出路** | 未设目标时，签到仍可完成，奖励暂存 **pending_pool**，设目标后一次性并入（见 §5.3） |
| **合规** | 不出现「提现/打款到微信」；统一「兑换心意券 / 换购礼物」 |

---

## 4. 统一叙事与话术

### 4.1 功能更名（会员可见）

| 原名称 | 新名称（默认） | 备注 |
|--------|----------------|------|
| 签到领现金 | **每日心意** | 路由可保留 `/cash-checkin` |
| 签到红包 | **心意加一笔** | Admin 可切回「经典皮肤」 |
| 提现 | **兑换心意券** | 满 ¥20 → 超市券（现有逻辑） |
| 心意罐 | **家庭 · 心意罐** | 不变 |
| 我的徽章 | **我的荣誉** | 分「顾家成就」「广场荣誉」两 Tab |

### 4.2 关键文案模板

| 场景 | 文案 |
|------|------|
| 购后进罐 | 「本单为{beneficiary}攒入 ¥{amount}，心意罐 {pct}%」 |
| 购后无目标 | 「本单帮你省了 ¥{saved}，设个心意目标，下次就能攒起来」 |
| 每日签到 | 「今日心意 +¥{amount}，已连续陪伴 {n} 天」 |
| 第 7 天签到 | 「本周第 7 天，厚宁为你多添一份心意」 |
| 解锁勋章 | 「你获得了「{badge_label}」，厚宁记住了你的坚持」 |
| 换购成功 | 「给{beneficiary}的礼物已就绪，到店/线上下单即可使用」 |
| 厚宁收口 | 必须含「厚宁」（与关怀语体系一致） |

---

## 5. 情感闭环 · 用户旅程

### 5.1 闭环总览

```mermaid
flowchart LR
  subgraph see [1 被看见]
    A[完成采购] --> B[关怀语]
    B --> C[心意罐入账]
  end
  subgraph stay [2 被陪伴]
    D[每日心意签到] --> E[streak + 进罐]
    F[每日任务] --> E
  end
  subgraph honor [3 被认可]
    G[进罐 / streak / 换购] --> H[顾家勋章]
  end
  subgraph reward [4 被回报]
    I[罐满换购] --> J[再次采购]
    J --> A
  end
  see --> stay --> honor --> reward
```

### 5.2 标准旅程（子女为妈妈设「补钙日常」）

| 阶段 | 用户行为 | 系统响应 |
|------|----------|----------|
| D0 购后 | 完成配送/门店采购 | 关怀语 + 进罐 ¥3.2 + 解锁「心意守护者」+ CTA「明日来签到添心意」 |
| D1 | 打开每日心意签到 | streak=1，70% 进罐 + 展示「已为妈妈攒 ¥X.X」 |
| D3 | 完成任务「加购目标商品」+ 采购 | 进罐 + 签到任务奖励 + streak 续 |
| D7 | 第 7 天签到 | streak 加成进罐 + 解锁「坚持顾家」 |
| D14 | 进度 100% | 心意罐页 CTA「去换礼物」 |
| D15 | 确认换购 | 发券 + 清单 + 解锁「礼物已送达」+ 引导设下一目标 |

### 5.3 无 active 目标时的行为

| 情况 | 签到/任务奖励 | 用户提示 |
|------|---------------|----------|
| 无目标 | 写入 `care_savings_pending`（用户级暂存池） | 「先选一个心意目标，攒下的钱会自动并入」 |
| 新建目标 | `pending` 一次性转入该目标 ledger | 「已并入 ¥X.X，开始为妈妈攒礼物」 |
| 取消目标 | pending 保留，active ledger 保留历史 | 与现逻辑一致 |

**v1 简化备选（若 pending 开发成本高）：** 无目标时签到仅累积钱包 100%，不进罐；首页强引导 `/care-jar/pick`。**默认采用 pending 池方案。**

---

## 6. 功能规格

### 6.1 心意罐（JAR · 增强）

**复用：** `server/src/services/careSavings.ts`、`careSavingsConfig.ts`、`CareJarPage.tsx`、`HomeCareJarBanner.tsx`

| 项 | v1 变更 |
|----|---------|
| ledger 来源 | 新增 `source_type`: `checkin` \| `checkin_task` \| `streak_bonus` \| `pending_release`（现有 `delivery_order` / `pos_purchase` 保留） |
| 购后枢纽 | `RecipeSuggestionsPage` / `HouningClosingNoteCard` 下方固定 **CareLoopHubCard**（进罐 + 签到入口 + 进度条） |
| 主数字 | overview API 增加 `display_headline`、`beneficiary_label`、`streak_days` |
| 换购后 | 弹层 + 可选跳转广场晒「礼物已送达」模板（Loop v1.1 可只做分享图） |

### 6.2 每日心意签到（CHK · 改造）

**复用：** `server/src/services/cashRewards.ts`、`CheckInCashPage.tsx`、`CheckInCalendar.tsx`、`HomeCashCheckInBanner.tsx`

#### 6.2.1 奖励分流

签到基础奖励 `reward_yuan`（来自 `CHECKIN_BASE_REWARDS` / Admin 配置）拆分：

```
jar_share   = round(reward_yuan * jar_split_ratio, 2)   // 默认 0.7
wallet_share = reward_yuan - jar_share                   // 默认 0.3
```

- `jar_share > 0` 且存在 active goal → 调用 `creditCareSavingsFromCheckin()`
- 无 active goal → 进入 `care_savings_pending`
- `wallet_share` → 现有 `cash_reward_wallets.balance`

**第 7 天加成：** 当日 `jar_share` × `streak_day7_multiplier`（默认 1.5，Admin 可配）。

#### 6.2.2 任务改造

| task_id | 现 title | v1 建议 title | link_path 变更 |
|---------|----------|---------------|----------------|
| browse_home | 逛逛首页 | 看看今日特价 | `/` |
| view_recipe | 看一道菜谱 | 看一道适合家人的菜 | `/recipes` |
| add_cart | 加购一件商品 | 加购礼物清单里的商品 | `/care-jar` 或目标商品 |
| visit_plaza | 逛逛跟做广场 | 看看邻居晒的家常菜 | `/plaza` |
| complete_purchase | 完成一笔采购 | 完成本周家庭采购 | `/categories` |

任务奖励同样按 **jar_split_ratio** 分流。

#### 6.2.3 UI 改造要点

| 组件 | 变更 |
|------|------|
| `CheckInCashPage` 标题 | 「每日心意」；Hero 展示 **进罐主数字** + 次要钱包余额 |
| `CheckInCalendar` | 文案「连续陪伴 N 天」；第 7 格标注「加倍进罐」 |
| `HomeCashCheckInBanner` | 「今日心意待签」/「已为妈妈攒 ¥X」 |
| 庆祝动画 | `CheckInCelebration` 增加一行进罐金额 |

#### 6.2.4 Admin 皮肤

`cash_reward_config` 增加：

```typescript
ui_skin: "care_loop" | "classic_cash";  // 默认 care_loop
jar_split_ratio: number;                 // 0.5–1.0，默认 0.7
streak_day7_multiplier: number;          // 默认 1.5
```

`classic_cash` 时 jar_split_ratio=0，行为与现网一致。

### 6.3 顾家勋章（BDG · 新增）

**复用：** `server/src/services/plazaBadges.ts`、`member_badges` 表、`PlazaBadgesPage.tsx`

#### 6.3.1 勋章定义（Loop v1）

| badge_type | 展示名 | 触发条件 | 有效期 | 奖励 |
|------------|--------|----------|--------|------|
| `care_guardian` | 心意守护者 | 首次创建 active goal 且至少有 1 条 ledger | 永久（`expires_at` 远未来） | 无 |
| `care_streak_7` | 坚持顾家 | 连续 7 日签到且 7 日内 ≥1 次 checkin 进罐 | 30 天 | ¥2 心意券（可选） |
| `care_redeemed` | 礼物已送达 | 首次 `care_savings_goals.status → redeemed` | 永久 | 广场晒单模板解锁 |
| `care_saver_month` | 顾家达人 | 自然月内进罐金额 Top 10（新榜，非广场） | 当月 | 券档位见 Admin |

**与现有勋章关系：**

| 现有 | 处理 |
|------|------|
| `chef` / `frugal` / `filial` | **保留**；`PlazaBadgesPage` 分 Tab 展示 |
| `filial`（孝子贤孙） | 计分 **增加**：当月进罐且 `audience=parent` 的目标换购 +1 分（与评论「适合老人」并行取高） |

#### 6.3.2 结算任务

| 任务 | cron | 说明 |
|------|------|------|
| `settle_care_saver_monthly` | 每月 1 日 02:00 | 统计上月 `care_savings_ledger` 汇总 |
| `expire_care_streak_badges` | 每日 | 与现有 badge expires 一致 |

#### 6.3.3 展示

| 位置 | 内容 |
|------|------|
| 设置页 Profile | `getActiveBadgeLabel()` 优先展示 **顾家勋章** > 广场勋章 |
| 心意罐页 | 勋章条 + 「再签 X 天得坚持顾家」 |
| 每日心意页 | 最近一枚未读勋章 toast |

---

## 7. 数据模型

### 7.1 新增 / 变更表

#### `care_savings_pending`（新表）

| 字段 | 类型 | 说明 |
|------|------|------|
| user_id | TEXT PK | |
| pending_yuan | REAL | 暂存金额 |
| updated_at | TEXT | |

#### `care_savings_ledger`（扩展）

| 字段 | 变更 |
|------|------|
| source_type | 增加枚举：`checkin` \| `checkin_task` \| `streak_bonus` \| `pending_release` |
| meta_json | 可选：`{ streak_day, task_id, jar_split_ratio }` |

#### `cash_reward_checkins`（扩展）

| 字段 | 变更 |
|------|------|
| jar_credited_yuan | REAL DEFAULT 0 | 本次进罐部分 |
| wallet_credited_yuan | REAL DEFAULT 0 | 本次钱包部分 |

#### `member_badges.badge_type`（扩展枚举）

增加：`care_guardian` \| `care_streak_7` \| `care_redeemed` \| `care_saver_month`

#### `app_meta`（配置）

| key | 说明 |
|-----|------|
| `care_loop_config` | 闭环总开关 + 分流比例 + 文案皮肤 |
| 现有 `care_savings_config` | 保留 |
| 现有 `cash_reward_config` | 增加 `ui_skin`、`jar_split_ratio` 等 |

### 7.2 状态机（心意目标 · 无变更）

```
active → unlocked → redeemed
active → cancelled
```

换购仍走 `redeemCareGoal()`；redeemed 时触发 `care_redeemed` 勋章评估。

---

## 8. API 设计

Base: `/api/v1`

### 8.1 会员 · 闭环概览（新）

**GET** `/care-savings/loop-overview?user_id=`

聚合 JAR + CHK + BDG，减少前端多次请求。

```typescript
interface CareLoopOverview {
  enabled: boolean;
  ui_skin: "care_loop" | "classic_cash";
  beneficiary_label: string | null;
  jar: {
    progress_yuan: number;
    target_yuan: number;
    progress_pct: number;
    pending_yuan: number;
    display_headline: string;
    active_goal: CareGoalView | null;
  };
  checkin: {
    checked_in_today: boolean;
    streak_days: number;
    wallet_balance_yuan: number;
    withdraw_threshold: number;
    next_streak_day: number;
    calendar_headline: string;
  };
  badges: {
    care_badges: MemberBadge[];
    latest_unlock: MemberBadge | null;
  };
}
```

### 8.2 签到（变更响应）

**POST** `/cash-rewards/checkin`

响应增加：

```typescript
{
  reward_yuan: number;
  jar_credited_yuan: number;
  wallet_credited_yuan: number;
  streak_day: number;
  care_headline: string;        // 「已为妈妈攒入 ¥0.35」
  badge_unlocked?: MemberBadge; // 若本次触发勋章
}
```

### 8.3 任务领取（变更响应）

**POST** `/cash-rewards/tasks/:taskId/claim`

同上增加 `jar_credited_yuan`、`care_headline`。

### 8.4 勋章

**GET** `/plaza/users/:userId/badges?scope=care|plaza|all`

默认 `all`；`scope=care` 仅顾家勋章。

**GET** `/care-savings/leaderboard?period=month&limit=10`

顾家达人榜（进罐金额）。

### 8.5 Admin

| 方法 | 路径 | 说明 |
|------|------|------|
| GET/PATCH | `/admin/care-loop/config` | 闭环总配置 |
| GET | `/admin/care-loop/stats` | 漏斗：设目标率、签到率、换购率、勋章分布 |

---

## 9. 前端页面变更清单

| 页面/组件 | 变更 |
|-----------|------|
| `RecipeSuggestionsPage` | 新增 `CareLoopHubCard` |
| `CareJarPage` | 主数字 + streak + 勋章条 + pending 提示 |
| `CareJarPickPage` | 选目标后展示 pending 并入动画 |
| `CheckInCashPage` | 皮肤 `care_loop`；双金额展示 |
| `HomeCareJarBanner` / `HomeCashCheckInBanner` | 合并为 **HomeCareLoopBanner**（A/B：保留双 Banner 可配置） |
| `PlazaBadgesPage` | Tab：顾家成就 / 广场荣誉 |
| `SettingsProfileHeader` | 优先展示顾家 active 勋章 |
| `SettingsShortcutGrid` | 「每日心意」文案更新 |

---

## 10. 埋点事件

| event_name | 触发 | 关键属性 |
|------------|------|----------|
| `care_loop_hub_view` | 购后枢纽曝光 | `has_goal`, `credited_yuan` |
| `care_loop_hub_click_checkin` | 点签到 CTA | `entry: post_purchase` |
| `care_loop_hub_click_jar` | 点进罐 CTA | |
| `care_checkin_jar_credit` | 签到进罐成功 | `jar_yuan`, `wallet_yuan`, `streak_day` |
| `care_pending_release` | pending 并入目标 | `pending_yuan`, `goal_id` |
| `care_badge_unlock` | 解锁顾家勋章 | `badge_type` |
| `care_loop_funnel` | 漏斗汇总（服务端日批） | 见 Admin stats |

现有 `cash_checkin`、`care_jar_redeem` **保留**，增加属性 `ui_skin`、`jar_credited_yuan`。

---

## 11. Admin 配置项

### 11.1 `care_loop_config` 默认值

```json
{
  "enabled": true,
  "ui_skin": "care_loop",
  "jar_split_ratio": 0.7,
  "streak_day7_multiplier": 1.5,
  "show_combined_home_banner": true,
  "copy": {
    "checkin_page_title": "每日心意",
    "wallet_action_label": "兑换心意券"
  }
}
```

### 11.2 Admin UI（`/admin/care-loop` 新页或扩展现有心意罐页 Tab）

| 配置块 | 字段 |
|--------|------|
| 总开关 | `enabled` |
| 签到分流 | `jar_split_ratio`、`streak_day7_multiplier` |
| 皮肤 | `ui_skin` |
| 顾家勋章 | 各勋章券奖励、Top N |
| 数据看板 | 7 日漏斗：购后→设目标→签到→换购 |

---

## 12. 开发分期

| 阶段 | 交付 | 估时（1 人全栈） | 可演示 |
|------|------|------------------|--------|
| **L1 叙事 + 购后枢纽** | 文案、`CareLoopHubCard`、overview API 只读聚合 | 3–4 人日 | 购后看到闭环入口 |
| **L2 签到进罐** | 分流逻辑、pending 池、checkin 响应扩展、UI 皮肤 | 5–6 人日 | 签到后罐进度增加 |
| **L3 顾家勋章** | 4 枚勋章评估 + Badges Tab + Profile 展示 | 4–5 人日 | 解锁「心意守护者」 |
| **L4 Admin + 埋点** | 配置页、stats、漏斗 | 2–3 人日 | 店长看转化 |
| **L5  polish** | 首页 Banner 合并、换购祝贺、小宁模板句 | 2–3 人日 | 完整闭环走查 |

**建议顺序：** L1 → L2 → L3 → L4 → L5（与用户「一项一项来」一致）。

---

## 13. 验收标准（试点店）

### 13.1 闭环走查（必过）

1. 新用户购后 → 看到关怀语 + 进罐提示 +「去选心意目标」  
2. 选「给爸妈 · 补钙日常」→ pending（若有）并入 → 进度 > 0  
3. 每日心意签到 → 主数字增加；钱包次要增加；streak +1  
4. 连续 7 日签到（可 Admin 改日期模拟）→ 加倍进罐 + 获得「坚持顾家」  
5. 进度 100% → 换购 → 获得「礼物已送达」→ 券/清单可用  
6. 再次采购 → 购后枢纽仍展示，闭环可重复  

### 13.2 回归（必过）

- [ ] `classic_cash` 皮肤下行为与现网签到一致（jar_split=0）  
- [ ] 无 active goal 时不报错；pending 正确累积与释放  
- [ ] 广场勋章榜单结算不受影响  
- [ ] `npm run check` 通过  

### 13.3 合规（必过）

- [ ] 无「提现到微信/支付宝」文案  
- [ ] 营养类目标仍展示 `compliance_note`  
- [ ] 换购券规则与现 `cashRewards` 券一致  

---

## 14. 待确认项（开发前 1 次对齐）

| # | 问题 | 建议默认 |
|---|------|----------|
| 1 | pending 池是否 v1 必做 | **是**；否则无目标用户体验差 |
| 2 | jar_split_ratio 默认 0.7 是否合适 | 试点 0.7；Admin 可调 |
| 3 | 首页双 Banner 合并还是并存 | 默认 **合并为 CareLoopBanner**；可配置保留双 Banner |
| 4 | 「礼物已送达」是否强制引导广场晒单 | **不强制**；仅提供模板入口 |
| 5 | 顾家达人榜是否对用户可见 | **可见** Top 10；与广场榜分入口 |
| 6 | 老年版每日心意 | 大字 + 进罐主数字；签到页隐藏钱包细节 |

---

## 15. 与现有代码复用点

| 模块 | 路径 |
|------|------|
| 心意罐核心 | `server/src/services/careSavings.ts` |
| 心意罐配置 | `server/src/services/careSavingsConfig.ts` |
| 签到核心 | `server/src/services/cashRewards.ts` |
| 签到常量 | `server/src/constants/cashRewards.ts` |
| 广场勋章 | `server/src/services/plazaBadges.ts` |
| 购后关怀 | `server/src/services/postPurchaseClosingNote.ts` |
| 前端心意罐 | `client/src/pages/CareJarPage.tsx` |
| 前端签到 | `client/src/pages/CheckInCashPage.tsx` |
| 前端徽章 | `client/src/pages/PlazaBadgesPage.tsx` |
| Admin 心意罐 | `client/src/pages/admin/AdminCareSavingsPage.tsx` |
| Admin 签到 | `client/src/pages/admin/AdminCashRewardsPage.tsx` |

---

## 16. 附录 · 事件流（签到进罐）

```mermaid
sequenceDiagram
  participant U as 会员
  participant API as cash-rewards/checkin
  participant CR as cashRewards
  participant CS as careSavings
  participant BD as careBadges

  U->>API: POST checkin
  API->>CR: performCheckin
  CR->>CR: calc jar_share / wallet_share
  alt has active goal
    CR->>CS: creditCareSavingsFromCheckin
  else no goal
    CR->>CS: addPendingYuan
  end
  CR->>CR: credit wallet_share
  CR->>BD: evaluateCareBadges
  BD-->>API: optional badge_unlock
  API-->>U: reward + care_headline + badge
```

---

**文档维护：** 实现 L1 完成后更新 §12 勾选状态；配置字段以 `care_loop_config` 代码为准。
