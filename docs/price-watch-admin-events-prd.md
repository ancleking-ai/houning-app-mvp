# 价格 Watch + Admin 改价事件 PRD

> **版本：** v0.1（方案定稿，待开发）  
> **适用范围：** 厚宁超市会员 App · 小宁提醒 Agent · 试点店 `STORE-PILOT-001`  
> **关联文档：** [`complaint-ticket-redeem-code-prd.md`](./complaint-ticket-redeem-code-prd.md)  
> **关联决策：** 微信登录可用 Agent；**Admin 手动改价与 POS 同步均产生价格事件**；完整聊天记录入库；统一角色「小宁」  

---

## 1. 文档目的

定义会员通过 **小宁** 订阅商品价格提醒（如「鸡蛋降到 5 元以下通知我」）时：

1. **价格事件**如何从 POS 同步、Admin 改价、CSV 导入写入统一流水；
2. **Watch 规则**如何创建、评估、触发、通知；
3. 与现有 `products`、`inventoryMock`、`updateProduct`、通知系统的对接方式。

本文档 **不包含 LLM 实现细节**，仅定义事件模型、Watch 状态机、评估逻辑与 API 契约。

---

## 2. 范围与非范围

### 2.1 本期范围（MVP）

| 包含 | 说明 |
|------|------|
| Watch 类型 | 单价阈值（`price_lte` / `price_gte`）、进入特价（`on_sale_enter`）、降价幅度（`drop_pct`，V1 可选） |
| 监控对象 | 单个 `product_id`；V1 不支持分类/关键词 watch |
| 价格来源 | POS 同步（含 mock inventory）、Admin `PATCH` 单品改价、Admin CSV 导入（可静默） |
| 门店 | 单试点店 `POS_PILOT_STORE_ID` |
| 触达 | 应用内通知 + 小宁对话卡片；微信订阅消息预留 |
| 用户门槛 | 须 **微信登录**（Bearer Session） |
| 会话关联 | `chat_session_id` 写入 watch 记录 |

### 2.2 本期不包含

| 不包含 | 说明 |
|--------|------|
| 跨店比价 / 最近门店 | V3 多店 |
| 库存到货提醒 | 独立「到货 watch」，V2 |
| 自动下单 / 锁价 | 仅通知 + 一键加采购篮 |
| 非微信用户创建 watch | 与 Agent 门槛一致 |
| 实时秒级推送 | 评估为 **事件驱动 + 定时补偿**（见 §7） |

---

## 3. 核心概念

### 3.1 有效售价（effective_price）

Watch 评估统一使用 **有效售价**，与 App 展示一致：

```
effective_price = products.price   （当前门店售价，元，2 位小数）
is_on_sale      = products.is_on_sale === 1
list_price      = products.list_price（原价，仅展示/降幅计算）
```

**说明：** 特价时 `price` 即为特价，`list_price` 为划线价（见 `client/src/utils/price.ts` 中 `showListPrice`）。

### 3.2 价格事件（Price Event）

任意来源导致 **有效售价或特价状态** 变化时，追加一条不可变事件到 `price_events`，供 Watch 引擎消费。

**应产生事件的情况：**

| 变更 | 是否产生事件 |
|------|-------------|
| `price` 变化 | ✅ |
| `is_on_sale` 0→1 或 1→0 | ✅ |
| `list_price` 单独变化（售价不变） | ❌（不影响 effective_price） |
| `product_name` / 货架 / 图片 | ❌ |
| 新建商品 | ✅（`event_type=product_created`，可选，便于「上架提醒」扩展） |

### 3.3 Watch（价格监控规则）

用户（或小宁代建）对某 `product_id` 订阅的条件；状态为 **active** 时参与评估；触发后变为 **triggered** 并发送通知。

---

## 4. 价格事件来源与写入

### 4.1 来源一览

```mermaid
flowchart LR
  POS[inventoryMock / Live POS] --> PE[price_events]
  AdminPatch[Admin PATCH 单品] --> PE
  AdminCSV[Admin CSV 导入] --> PE
  Seed[npm run seed] --> PE

  PE --> Eval[Watch 评估引擎]
  Eval --> Notify[通知 + 小宁卡片]
```

| source | 触发点 | 现有代码落点 |
|--------|--------|-------------|
| `pos_sync` | 定时/手动 `syncMockInventory`；未来 Live POS 价同步 | `server/src/services/inventoryMock.ts` |
| `admin_patch` | `PATCH /admin/products/:id` | `server/src/services/products.ts` → `updateProduct` |
| `admin_import` | `POST /admin/import/products` | `server/src/services/adminImport.ts` |
| `seed` | 初始化/迁移 | `server/src/db/seed.ts` |

### 4.2 统一写入函数（规划）

所有改价路径 **必须** 调用同一服务，避免漏事件：

```typescript
// 规划：server/src/services/priceEvents.ts
recordPriceEvent(input: {
  product_id: string;
  store_id: string;
  source: "pos_sync" | "admin_patch" | "admin_import" | "seed";
  old_price: number;
  new_price: number;
  old_is_on_sale: 0 | 1;
  new_is_on_sale: 0 | 1;
  silent?: boolean;        // true → 写事件但不触发 watch（见 §4.4）
  actor?: string;          // admin / system / cashier
  metadata?: Record<string, unknown>;
}): PriceEvent
```

**改造点：**

1. `updateProduct`：更新前读旧值 → UPDATE → `recordPriceEvent`（除非 `silent: true`）  
2. `importProductsFromCsv`：批量导入默认 `silent: true`（见 §4.4）  
3. `syncMockInventory`：当前仅改 `is_on_sale`；扩展为 **可选同步 price** 或至少对 `is_on_sale` 变化写事件  

### 4.3 Mock POS 与价格（MVP 补充）

当前 `inventoryMock` **只随机特价位**，不改 `price`。为让「降价提醒」可演示，MVP 二选一（**推荐 A**）：

| 方案 | 行为 |
|------|------|
| **A（推荐）** | Mock 同步时对部分特价 SKU **随机下调 price 5%–15%** 并写 `price_events` |
| B | 不改 mock；降价提醒仅依赖 **Admin 改价** 演示 |

Live POS 对接后：`pos_sync` 事件携带 POS 行价，`source=pos_sync`。

### 4.4 静默更新（silent）

| 场景 | 默认 silent | 说明 |
|------|-------------|------|
| Admin 单品 PATCH | **false** | 店长改价应触发会员 watch |
| Admin CSV 批量导入 | **true** | 避免一次导入触发数百条通知 |
| `npm run seed` | **true** | 初始化不骚扰 |
| Mock POS 定时同步 | **false** | 模拟真实门店变价 |
| Admin PATCH 带 `silent: true` | **true** | 请求体显式传参（测试改价） |

**Admin UI：** 单品编辑页增加复选框「静默更新（不触发会员价格提醒）」，默认不勾选。

**CSV 导入：** Admin 导入页增加「本次导入静默（推荐）」默认勾选。

---

## 5. 数据模型

### 5.1 表：`price_events`

| 字段 | 类型 | 说明 |
|------|------|------|
| `event_id` | TEXT PK | `PE` + uuid 短码 |
| `product_id` | TEXT FK | |
| `store_id` | TEXT | 默认试点店 |
| `source` | TEXT | `pos_sync` \| `admin_patch` \| `admin_import` \| `seed` |
| `old_price` | REAL | |
| `new_price` | REAL | |
| `old_is_on_sale` | INTEGER | 0/1 |
| `new_is_on_sale` | INTEGER | 0/1 |
| `price_delta` | REAL | `new_price - old_price` |
| `silent` | INTEGER | 0/1 |
| `actor` | TEXT NULL | |
| `metadata` | TEXT JSON | 如 `{ admin_token_hash, sync_batch_id }` |
| `created_at` | TEXT ISO8601 | |

**索引：** `(product_id, created_at DESC)`、`(store_id, created_at DESC)`、`(silent, created_at)`

### 5.2 表：`price_watches`

| 字段 | 类型 | 说明 |
|------|------|------|
| `watch_id` | TEXT PK | `PW` + 短码 |
| `user_id` | TEXT FK | 微信用户 |
| `chat_session_id` | TEXT NULL | 小宁会话 |
| `store_id` | TEXT | |
| `product_id` | TEXT FK | |
| `product_name` | TEXT | 冗余快照 |
| `watch_type` | TEXT | 见 §6.1 |
| `target_price` | REAL NULL | `price_lte` / `price_gte` 阈值 |
| `drop_pct` | REAL NULL | 降幅百分比阈值（可选） |
| `baseline_price` | REAL | 创建 watch 时的 effective_price |
| `status` | TEXT | 见 §6 状态机 |
| `triggered_at` | TEXT NULL | |
| `triggered_price` | REAL NULL | 触发时价格 |
| `trigger_event_id` | TEXT NULL FK | 关联 `price_events` |
| `expires_at` | TEXT | 默认创建后 30 天 |
| `notify_count` | INTEGER | 已通知次数，防重复 |
| `created_at` | TEXT | |
| `updated_at` | TEXT | |
| `cancelled_at` | TEXT NULL | |

**索引：** `(user_id, status)`、`(product_id, status)`、`(status, expires_at)`

### 5.3 表：`price_watch_triggers`（触发审计，可选与 watch 合并）

| 字段 | 类型 | 说明 |
|------|------|------|
| `trigger_id` | TEXT PK | |
| `watch_id` | TEXT FK | |
| `user_id` | TEXT | |
| `event_id` | TEXT FK | |
| `notified_at` | TEXT | |
| `channel` | TEXT | `in_app` \| `wechat` \| `chat_card` |
| `notification_id` | TEXT NULL | 关联 `notifications` |

---

## 6. Watch 状态机

### 6.1 Watch 类型

| watch_type | 含义 | 触发条件（effective_price） |
|------------|------|---------------------------|
| `price_lte` | 降到 X 元及以下 | `new_price <= target_price` |
| `price_gte` | 涨到 X 元及以上 | `new_price >= target_price`（补货/行情场景，少用） |
| `on_sale_enter` | 进入特价 | `old_is_on_sale=0` 且 `new_is_on_sale=1` |
| `drop_pct` | 较 baseline 降幅 ≥ X% | `(baseline_price - new_price) / baseline_price * 100 >= drop_pct` |

**MVP 优先实现：** `price_lte`、`on_sale_enter`；`drop_pct` 可 Phase B 上线。

### 6.2 状态一览

| 状态 | 含义 | 会员可见 |
|------|------|---------|
| `active` | 监控中 | 「监控中，当前 ¥x.xx」 |
| `triggered` | 已触发并通知 | 「已提醒，点击查看」 |
| `expired` | 超过 expires_at 未触发 | 「已过期」 |
| `cancelled` | 用户或小宁取消 | 「已取消」 |

### 6.3 状态流转

```mermaid
stateDiagram-v2
  [*] --> active: 创建 watch
  active --> triggered: 条件满足且非 silent 事件
  active --> expired: 定时任务 expires_at
  active --> cancelled: 用户/小宁取消
  triggered --> cancelled: 用户关闭（可选）
  triggered --> [*]
  expired --> [*]
  cancelled --> [*]
```

**规则：**

- 每个 watch **最多触发一次**（`notify_count` 0→1）；触发后 `status=triggered`，不自动续订。  
- 用户可说「继续监控」→ 小宁 **新建** 一条 watch（新 baseline）。  
- `silent=1` 的事件：**写入 price_events 但不评估 watch**（或评估但不通知，推荐前者省略评估以省算力）。

### 6.4 评估伪代码

```
function onPriceEvent(event):
  if event.silent: return

  watches = findActiveWatches(event.product_id, event.store_id)

  for w in watches:
    if w.status != 'active' or now > w.expires_at: continue

    matched = false
    switch w.watch_type:
      case price_lte:  matched = event.new_price <= w.target_price
      case price_gte:  matched = event.new_price >= w.target_price
      case on_sale_enter:
        matched = event.old_is_on_sale == 0 and event.new_is_on_sale == 1
      case drop_pct:
        matched = pctDrop(w.baseline_price, event.new_price) >= w.drop_pct

    if matched and w.notify_count == 0:
      triggerWatch(w, event)
```

**边界：**

- 创建 watch 时若 **已满足条件**：**不立即触发**，仅当 **后续事件** 使价格从「不满足→满足」时触发（避免一创建就轰炸）。  
  - 例外：用户明确说「现在就要是这个价也通知我」→ 创建时若已满足，可 **延迟 5 分钟** 发一次（可选，V1 建议 **不立即触发** 更简单）。  
- 价格从 6 元降到 4 再涨回 6：仅 **第一次** 穿越阈值时触发（已 triggered 不再触发）。

---

## 7. 评估调度策略

| 机制 | 说明 |
|------|------|
| **同步评估** | `recordPriceEvent` 写入后 **同事务或异步队列** 调用 `evaluateWatchesForProduct` |
| **补偿扫描** | 每 **15 分钟** 扫 `active` 且 `expires_at < now` → `expired` |
| **幂等** | 同一 `watch_id` + `event_id` 仅触发一次（`price_watch_triggers` 唯一约束） |

**性能：** MVP 商品 ~200、active watch 预计 <500，同步评估足够；后续可批量化。

---

## 8. 小宁 Agent 工具契约

> 须微信登录；创建/取消需用户确认卡片。

| 工具名 | 说明 |
|--------|------|
| `price_search_product` | 按名称/拼音搜商品，返回候选 SKU |
| `price_get_current` | 返回 effective_price、是否特价、最近 3 条 price_events |
| `price_create_watch` | 创建 watch（解析「5块以下」「特价时通知」） |
| `price_list_watches` | 我的监控列表 |
| `price_cancel_watch` | 取消 |
| `price_add_to_cart` | 触发后一键加采购篮（调用现有清单/采购篮 API） |

### 8.1 对话示例：鸡蛋降价

```
用户：鸡蛋降到 5 块以下通知我。
小宁：正在为您查找「鸡蛋」…
      找到：P018 鲜鸡蛋，当前 ¥5.80/斤，试点店售价。
      [监控 ¥5.00 以下] [改成 5.5 元] [取消]

用户：就第一个。
小宁：已设置价格提醒
      · 商品：鲜鸡蛋
      · 条件：≤ ¥5.00
      · 有效期：30 天
      · 当前：¥5.80
      降价后我会通知您，也可一键加入采购篮。
```

### 8.2 触发后卡片

```json
{
  "type": "price_alert_card",
  "watch_id": "PW240618X1",
  "product_id": "P018",
  "product_name": "鲜鸡蛋",
  "watch_type": "price_lte",
  "target_price": 5.0,
  "triggered_price": 4.8,
  "store_id": "STORE-PILOT-001",
  "triggered_at": "2025-06-18T09:00:00+08:00",
  "disclaimer": "价格以门店为准，更新于 2025-06-18 09:00",
  "actions": ["加入采购篮", "查看商品", "继续监控新价格"]
}
```

### 8.3 NLU 解析规则（小宁 / 规则引擎）

| 用户表述 | watch_type | 参数 |
|---------|------------|------|
| 「降到 X 以下 / 不超过 X」 | `price_lte` | target_price=X |
| 「涨到 X 以上」 | `price_gte` | target_price=X |
| 「特价时 / 打折时通知」 | `on_sale_enter` | — |
| 「便宜 X% 再告诉我」 | `drop_pct` | drop_pct=X |
| 「30 天内」 | — | expires_at=now+30d（可解析覆盖默认） |

**商品指代：** 优先当前页 SKU → 对话上文 → 搜索 → 让用户点选。

---

## 9. API 设计

Base: `/api/v1`  
会员侧需 **Bearer Session**（微信登录）。

### 9.1 会员 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/price-watches` | 我的列表 `?status=active` |
| POST | `/price-watches` | 创建 |
| GET | `/price-watches/:id` | 详情 |
| POST | `/price-watches/:id/cancel` | 取消 |
| GET | `/products/:id/price-history` | 近 N 条 events（会员可读，脱敏 actor） |

**创建 body 示例：**

```json
{
  "product_id": "P018",
  "watch_type": "price_lte",
  "target_price": 5.0,
  "store_id": "STORE-PILOT-001",
  "expires_in_days": 30,
  "chat_session_id": "CS-xxx"
}
```

**响应含：** `baseline_price`、`status`、`current_price`（实时查 products）。

### 9.2 Admin API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/admin/price-events` | 事件流水 `?product_id=&days=7` |
| GET | `/admin/price-watches/stats` | active 数、今日触发数、TOP 监控 SKU |
| PATCH | `/admin/products/:id` | **扩展** body：`silent?: boolean` |

现有 `PATCH /admin/products/:productId` 增加可选字段：

```json
{
  "price": 4.8,
  "silent": false
}
```

### 9.3 内部 API（无 HTTP，服务间）

| 函数 | 调用方 |
|------|--------|
| `recordPriceEvent(...)` | updateProduct, adminImport, inventorySync |
| `evaluateWatchesForProduct(product_id, store_id)` | recordPriceEvent 之后 |
| `expireStaleWatches()` | 定时任务 |

---

## 10. 通知事件（扩展）

在 `notifications.event_type` 新增：

| event_type | 标题示例 | body 示例 | link_path |
|------------|---------|----------|-----------|
| `price_watch_triggered` | 价格提醒 | 鲜鸡蛋已降至 ¥4.80 | `/assistant?watch=` 或 `/` + 商品高亮 |

**payload：**

```json
{
  "watch_id": "PW…",
  "product_id": "P018",
  "triggered_price": 4.8,
  "target_price": 5.0,
  "watch_type": "price_lte",
  "link_path": "/?highlight=P018"
}
```

复用 `list_push_enabled`；价格提醒可独立开关 `price_alert_enabled`（users 表扩展，默认 1）。

---

## 11. Admin 界面要点

### 11.1 商品编辑（现有 AdminProductsPage 扩展）

- 改价时展示「当前有效售价」  
- 复选框：**静默更新（不触发会员价格提醒）**  
- 保存后 toast：「已更新，已触发 N 条价格事件 / 静默跳过 watch」

### 11.2 新页：价格洞察（可选 Phase B）

路径建议 `/admin/price-insights`：

| 区块 | 内容 |
|------|------|
| 近 7 日变价事件 | 按 source 分组柱状 |
| 监控排行 | 被 watch 最多的 SKU → 促销参考 |
| 今日触发 | 已通知会员数 |
| 静默导入记录 | 最近 CSV silent 批次 |

---

## 12. 限额与防骚扰

| 规则 | 值 |
|------|-----|
| 每用户 active watch 总数 | ≤ 20 |
| 同一 user + product + watch_type + target | 仅 1 条 active |
| 每用户每日触发通知 | ≤ 10 条 |
| 同一 SKU 全站每小时触发 | ≤ 500 次（防 bug 风暴） |
| Watch 最短有效期 | 1 天 |
| Watch 最长有效期 | 90 天（默认 30） |

---

## 13. 聊天记录关联

- `price_watches.chat_session_id` 关联创建时的会话；  
- 触发时在 `chat_messages` 写入 `type=price_alert_card`（Agent 模块实现）；  
- Admin 可查某 SKU 的 watch 列表（脱敏 user，仅统计）。

---

## 14. 与现有模块改造清单

| 文件/模块 | 改造 |
|----------|------|
| `server/src/services/products.ts` | `updateProduct` 前后读旧值，调 `recordPriceEvent` |
| `server/src/routes/admin.ts` | PATCH 接收 `silent` |
| `server/src/services/adminImport.ts` | 批量 upsert 后按 SKU 写事件，`silent: true` 默认 |
| `server/src/services/inventoryMock.ts` | 扩展写 `is_on_sale` 变化事件；可选 mock 降价 |
| `server/src/services/notifications.ts` | 新增 `price_watch_triggered` |
| `server/src/db/schema.sql` | 新增 3 表 + users.price_alert_enabled |
| `client` | 小宁工具 + 触发卡片 + 「我的监控」列表（可放在设置/助手内） |

---

## 15. 开发分期

| 阶段 | 交付 | 依赖 |
|------|------|------|
| **P1** | `price_events` + `recordPriceEvent` 接入 Admin PATCH / import | schema |
| **P2** | `price_watches` CRUD + 评估引擎 + 通知 | P1 |
| **P3** | inventoryMock 写事件 + mock 降价演示 | P2 |
| **P4** | 小宁工具 + 对话卡片 + 悬浮球上下文 | Agent 壳 + 微信登录 |
| **P5** | Admin 洞察页 + `silent` UI | P1 |

**建议顺序：** P1 → P2 → P3（可演示端到端）→ P4 → P5  

与客诉模块 **可并行**：P1/P2 不依赖 complaint tickets。

---

## 16. 验收标准（试点店）

1. Admin 将 P018 鸡蛋 `price` 从 5.8 改为 4.8（非 silent）→ 订阅 `price_lte 5.0` 的会员 **60 秒内** 收到通知。  
2. CSV 批量导入改价（默认 silent）→ **不触发** 任何 watch。  
3. Admin PATCH 带 `silent: true` → 写 `price_events.silent=1`，**不触发** watch。  
4. Mock POS 将某 SKU 设为特价（`on_sale_enter` watch）→ 触发通知。  
5. 小宁对话创建 watch 后，「我的监控」列表可见，取消后变 `cancelled`。  
6. 未微信登录点击悬浮球 → 无法创建 watch（与 Agent 门槛一致）。  
7. 触发后卡片「加入采购篮」→ 商品出现在现有采购篮流程中。  

---

## 17. 待确认项

| # | 问题 | 本文档采用 |
|---|------|-----------|
| 1 | 创建 watch 时价格已低于阈值，是否立即通知？ | **否**；等下一次降价事件穿越阈值（简单可靠） |
| 2 | Mock POS 是否模拟 price 变动？ | **是（方案 A）**，否则演示依赖 Admin |
| 3 | `on_sale_enter` 是否要求必须降价？ | **否**；仅看 `is_on_sale` 0→1 |
| 4 | 触发后是否自动续订？ | **否**；用户说「继续监控」再建新 watch |

> §17 已与产品对齐；若实现中有歧义，以本文档为准。

---

## 18. 与客诉 PRD 的交叉引用

| 场景 | 协同 |
|------|------|
| 客服 Agent 处理「标价与收银不符」 | 查 `price_events` 时间线 + 创建 complaint ticket |
| 提醒 Agent 与 Kitchen Agent | 触发降价后小宁可问「要顺便加入本周清单吗？」 |
| Admin 静默改价 | 用于测试环境；生产批量维护默认 silent |

---

**文档维护：** 实现阶段若 `inventoryMock` 或 Live POS 价同步字段有变，请同步更新 §4.3 与 §16 验收用例。
