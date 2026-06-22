# 小宁 Agent 体系 · 合并开发任务总表

> **版本：** v0.1  
> **更新：** 2025-06-18  
> **用途：** 统一排期、分工、验收；勾选跟踪进度  
> **来源 PRD：**  
> - [assistant-floating-ball-session-prd.md](./assistant-floating-ball-session-prd.md)  
> - [price-watch-admin-events-prd.md](./price-watch-admin-events-prd.md)  
> - [complaint-ticket-redeem-code-prd.md](./complaint-ticket-redeem-code-prd.md)  

**图例：** ☐ 未开始 · 🔄 进行中 · ✅ 完成 · ∥ 可并行

---

## 1. 总览

### 1.1 三条工作流

| 代号 | 模块 | 阶段数 | 说明 |
|------|------|--------|------|
| **AST** | 小宁壳层 + 会话 | A1–A5 → B1–B2 | 悬浮球、聊天、存储；**必须先于业务 Agent 接入** |
| **PRICE** | 价格 Watch | P1–P5 | 价格事件 + 监控 + 通知 |
| **TKT** | 客诉工单 + 换货码 | T1–T5 | 对应 PRD 内 C1–C5，此处用 T 避免与 AST 冲突 |

### 1.2 推荐实施波次（Waves）

```mermaid
flowchart LR
  W1[Wave 1 基础表与事件] --> W2[Wave 2 壳层可用]
  W2 --> W3[Wave 3 业务闭环]
  W3 --> W4[Wave 4 小宁工具接入]
  W4 --> W5[Wave 5 LLM与运营增强]

  W1 --- P1
  W1 --- T1
  W1 --- A1

  W2 --- A2
  W2 --- A3

  W3 --- P2
  W3 --- P3
  W3 --- T2
  W3 --- T3

  W4 --- A4
  W4 --- P4
  W4 --- T4

  W5 --- B1
  W5 --- P5
  W5 --- T5
  W5 --- A5
```

| Wave | 目标 | 完成后可演示 |
|------|------|-------------|
| **1** | 数据库 + 价格事件 + 工单状态机 + 会话 API | 接口级联调 |
| **2** | 悬浮球 + Mock 小宁能聊天并落库 | 「小宁能对话、有历史」 |
| **3** | 降价通知 + 客诉 Admin/POS 闭环（无 Agent） | 店长改价通知、工单审批核销 |
| **4** | 卡片确认 + 小宁创建 watch/工单 | 端到端 Agent 演示 |
| **5** | LLM、洞察页、定时任务、历史列表 | 试点店上线 |

### 1.3 关键路径

```
AST-A1 → AST-A2 → AST-A3 → AST-A4 → AST-B1
         P1 → P2 ─────────────────→ P4
         T1 → T2 → T3 ────────────→ T4
```

**瓶颈：** `AST-A4`（卡片确认流）是 P4、T4 的共同前置。

---

## 2. 合并任务总表

> **优先级：** P0 阻塞试点 · P1 核心 · P2 增强  
> **估时：** 人日，1 人全栈粗估，供排期参考  

### Wave 1 — 基础表与事件（P0）

| ID | 模块 | 任务 | 依赖 | 估时 | 交付物 / 验收 |
|:--:|------|------|------|:----:|----------------|
| ☐ **AST-A1a** | AST | `schema.sql` 新增 `chat_sessions` / `chat_messages` / `chat_tool_logs` | — | 0.5d | 迁移可跑；索引齐全 |
| ☐ **AST-A1b** | AST | 服务层 `chatSessions.ts`：创建/续聊/归档/列表 | A1a | 1d | 24h 续聊；单 active 会话 |
| ☐ **AST-A1c** | AST | API：`GET/POST /assistant/open`；`GET messages` | A1b | 1d | 微信门控 403；Postman 通 |
| ☐ **PRICE-P1a** | PRICE | 表 `price_events` + `recordPriceEvent()` | — | 0.5d | 事件 immutable 写入 |
| ☐ **PRICE-P1b** | PRICE | 改造 `updateProduct()`：改价前后写事件 | P1a | 0.5d | PATCH 后 events 有记录 |
| ☐ **PRICE-P1c** | PRICE | 改造 `adminImport`：默认 `silent: true` | P1a | 0.5d | CSV 导入不触发 watch |
| ☐ **PRICE-P1d** | PRICE | Admin PATCH 支持 `silent` 字段 | P1b | 0.25d | body.silent 生效 |
| ☐ **TKT-T1a** | TKT | 表：tickets / evidence / redeem_codes / events / redemptions | — | 1d | 5 表 + 索引 |
| ☐ **TKT-T1b** | TKT | `complaintTickets.ts` 状态机 + 路径 S/M/H 判定 | T1a | 2d | 单元测试覆盖转移表 |
| ☐ **TKT-T1c** | TKT | 会员 API：创建/列表/详情/取消/满意度 | T1b | 1d | PRD §9.1 对齐 |

**Wave 1 完成标志：** 三类 API 可独立 curl；**尚未要求 UI**。

---

### Wave 2 — 小宁壳层可用（P0）

| ID | 模块 | 任务 | 依赖 | 估时 | 交付物 / 验收 |
|:--:|------|------|------|:----:|----------------|
| ☐ **AST-A2a** | AST | `AssistantFab` 悬浮球（家庭/老年尺寸） | A1c | 0.5d | 右下固定；Admin 隐藏 |
| ☐ **AST-A2b** | AST | `AssistantDrawer` 半屏/全屏 + 遮罩 | A2a | 1d | 75vh；老年默认全屏 |
| ☐ **AST-A2c** | AST | `AssistantLoginGate` 微信门控 | 现有微信登录 | 0.5d | 匿名仅见门控 |
| ☐ **AST-A2d** | AST | `AssistantContext` + 打开时调 `/assistant/open` | A2b,A1c | 1d | 带入 entry_page/context |
| ☐ **AST-A3a** | AST | `POST .../messages` + 入库 user/assistant | A2d | 1d | 刷新后历史仍在 |
| ☐ **AST-A3b** | AST | Mock Router：关键词 → 固定回复 | A3a | 1d | 「你好」有回复 |
| ☐ **AST-A3c** | AST | `client_message_id` 幂等 | A3a | 0.25d | 重复发送不 duplicate |
| ☐ **AST-A3d** | AST | 速率限制 + 错误态 UI | A3a | 0.5d | 429/5xx 可重试 |

**Wave 2 完成标志：** AST §16 验收 1–4、6–7 通过（不含卡片、通知深链）。

---

### Wave 3 — 业务闭环（无 Agent 对话）（P0–P1）

| ID | 模块 | 任务 | 依赖 | 估时 | 交付物 / 验收 |
|:--:|------|------|------|:----:|----------------|
| ✅ **PRICE-P2a** | PRICE | 表 `price_watches` + CRUD API | P1a | 1d | 限额 20 条/用户 |
| ✅ **PRICE-P2b** | PRICE | `evaluateWatchesForProduct()` 评估引擎 | P2a | 1d | price_lte / on_sale_enter |
| ✅ **PRICE-P2c** | PRICE | 触发 → `notifications` `price_watch_triggered` | P2b | 0.5d | 60s 内触达 |
| ✅ **PRICE-P2d** | PRICE | 定时 `expireStaleWatches` | P2a | 0.25d | 过期变 expired |
| ✅ **PRICE-P3a** | PRICE | `inventoryMock` 写 is_on_sale 变化事件 | P1a | 0.5d | 同步后 events 增加 |
| ✅ **PRICE-P3b** | PRICE | Mock 随机降价（方案 A） | P3a | 0.5d | 可演示降价提醒 |
| ✅ **PRICE-P5a** | PRICE | Admin 商品页「静默改价」勾选 UI | P1d | 0.5d | 与 P1d 联调 |
| ✅ **TKT-T2a** | TKT | Admin `/admin/complaints` 列表+详情 | T1c | 1.5d | 待办角标 |
| ✅ **TKT-T2b** | TKT | Admin 批准/驳回 + 自动出码 HHxxxxxx | T2a,T1b | 1d | ≥100 须批准 |
| ✅ **TKT-T2c** | TKT | Admin 代核销 + 作废码 | T2b | 0.5d | |
| ✅ **TKT-T3a** | TKT | `POST /pos/complaints/redeem` + posAuth | T2b | 1d | 复用 POS token |
| ✅ **TKT-T3b** | TKT | Mock 收银核销页（或 Admin 内嵌） | T3a | 0.5d | 核销后 ticket=redeemed |
| ✅ **TKT-T5a** | TKT | 通知 event_type `complaint_*` | T2b | 0.5d | 会员收到进度 |
| ✅ **TKT-T5b** | TKT | 定时：码过期、redeemed→closed、SLA 提醒 | T3a | 0.5d | PRD §14 |

**Wave 3 完成标志：** PRICE §16 1–4；TKT §16 1–3、5（可不经过小宁，REST/Admin 测）。

---

### Wave 4 — 小宁工具 + 卡片（P0 演示）

| ID | 模块 | 任务 | 依赖 | 估时 | 交付物 / 验收 |
|:--:|------|------|------|:----:|----------------|
| ✅ **AST-A4a** | AST | 消息渲染：`text` / `card` / `quick_replies` | A3b | 1d | 卡片 UI 对齐微信风 |
| ✅ **AST-A4b** | AST | `POST .../actions` 卡片确认流 | A4a | 1d | 确认才调 tool |
| ✅ **AST-A4c** | AST | `X-Chat-Session-Id` 传入业务 API | A1b | 0.25d | watch/ticket 带 session |
| ✅ **PRICE-P4a** | PRICE | 工具：`price_search/get/create/list/cancel` | P2a,A4b | 1.5d | Mock 小宁可建 watch |
| ✅ **PRICE-P4b** | PRICE | 卡片 `price_watch_confirm` / `price_alert` | P4a,A4a | 0.5d | 触发后「加采购篮」 |
| ✅ **PRICE-P4c** | PRICE | 设置/助手内「我的监控」列表 UI | P4a | 0.5d | 可取消 |
| ✅ **TKT-T4a** | TKT | 工具：`complaint_match/create/get/cancel` | T1c,A4b | 2d | 对话走完整客诉流 |
| ✅ **TKT-T4b** | TKT | 卡片 `complaint_ticket` / `complaint_redeem` | T4a,A4a | 0.5d | 换货码展示 |
| ✅ **AST-A4d** | AST | 通知深链 → `/assistant/open` + context | A2d | 0.5d | 点通知打开小宁 |
| ✅ **AST-A4e** | AST | Mock 工具：引导 `confirm_profile`（人数/健康） | A4b | 1d | 写 users 表 |

**Wave 4 完成标志：** PRICE §16 5–7；TKT §16 1–4 经小宁完成；AST §16 5、8–9。

---

### Wave 5 — LLM 与运营增强（P1–P2）

| ID | 模块 | 任务 | 依赖 | 估时 | 交付物 / 验收 |
|:--:|------|------|------|:----:|----------------|
| ✅ **AST-B1a** | AST | LLM Router + 专职 Agent prompt 骨架 | A4e,P4a,T4a | 2d | 意图分类可用 |
| ✅ **AST-B1b** | AST | Tool calling 统一注册表 | B1a | 1d | 新增 tool 只注册一处 |
| ✅ **AST-B2a** | AST | SSE 流式回复 | B1a | 1d | 打字机效果 |
| ✅ **AST-A5** | AST | 设置页「与小宁的对话」历史 | A1b | 1d | AST §16-10 |
| ✅ **PRICE-P5b** | PRICE | Admin `/admin/price-insights` | P2a | 1d | 监控排行、变价图 |
| ✅ **PRICE-P2e** | PRICE | `users.price_alert_enabled` 开关 | P2c | 0.25d | 设置页可选 |
| ✅ **TKT-T4c** | TKT | Admin 工单详情 → 只读会话链接 | T4a,A1b | 0.5d | 审计对话 |
| ✅ **AST-ADM-C1** | AST | Admin 只读会话 + 人工回复（可选） | A5,TKT-T4c | 2d | handoff 模式 |
| ✅ **AST-B1c** | AST | 饮食 Agent 工具（零食建议等） | B1b | 2d | 规则库 + 免责声明 |
| ✅ **AST-B1d** | AST | 晒菜 Agent → `publish_plaza_post` | B1b | 1.5d | 广场发布闭环 |

**Wave 5 完成标志：** 试点店「小宁」可演示 5 类意图；运营有 Admin 洞察。

---

## 3. 按角色分工建议

| 角色 | Wave 1–2 | Wave 3–4 | Wave 5 |
|------|----------|----------|--------|
| **后端** | A1, P1, T1 schema+API | P2–P3, T2–T3, 工具 API | B1, 定时任务, LLM 接入 |
| **前端** | A2–A3 悬浮球/抽屉 | A4 卡片, P4c, Admin 客诉页 | A5, P5, 收银页 |
| **产品/运营** | 试点店话术、商品扩 SKU | Admin 静默改价 SOP | 验收 §16 全表 |
| **店长** | — | 核销培训、100 元规则 | 漏斗复盘 |

---

## 4. 并行矩阵

|  | AST-A1 | PRICE-P1 | TKT-T1 |
|--|:------:|:--------:|:------:|
| **可并行** | ✅ | ✅ | ✅ |

|  | AST-A2–A3 | PRICE-P2 | TKT-T2 |
|--|:---------:|:--------:|:------:|
| **可并行** | 串行 A2→A3 | ∥ P1 完成后 | ∥ T1 完成后 |

|  | PRICE-P4 | TKT-T4 |
|--|:--------:|:------:|
| **可并行** | ∥ 均依赖 **AST-A4b** | ∥ |

---

## 5. 统一 schema 迁移清单（Wave 1 一次提交建议）

| 表名 | 模块 | 备注 |
|------|------|------|
| `chat_sessions` | AST | |
| `chat_messages` | AST | |
| `chat_tool_logs` | AST | |
| `price_events` | PRICE | |
| `price_watches` | PRICE | Wave 1 可只建 events，Wave 3 建 watches |
| `price_watch_triggers` | PRICE | 可选，P2 |
| `complaint_tickets` | TKT | |
| `complaint_evidence` | TKT | |
| `complaint_redeem_codes` | TKT | |
| `complaint_ticket_events` | TKT | |
| `complaint_redemptions` | TKT | |
| `users.price_alert_enabled` | PRICE | DEFAULT 1 |

**迁移策略：** 沿用现有 `npm run seed` 不删业务数据；新增 `server/src/db/migrate*.ts` 或扩展 schema 增量 ALTER。

---

## 6. 统一 API 清单（新建）

| 前缀 | 模块 | 鉴权 |
|------|------|------|
| `/api/v1/assistant/*` | AST | Bearer + 微信 |
| `/api/v1/price-watches/*` | PRICE | Bearer + 微信 |
| `/api/v1/complaints/*` | TKT | Bearer + 微信 |
| `/api/v1/admin/price-events` | PRICE | X-Admin-Token |
| `/api/v1/admin/price-watches/stats` | PRICE | Admin |
| `/api/v1/admin/complaints/*` | TKT | Admin |
| `/api/v1/pos/complaints/*` | TKT | X-Pos-Token |

---

## 7. 统一验收矩阵

| ID | 验收项 | 验证方式 |
|:--:|--------|----------|
| V1 | 匿名点悬浮球 → 仅登录门控 | 手动 |
| V2 | 微信用户对话全量入库可回看 | 刷新页面 |
| V3 | Admin 改价（非 silent）→ watch 触发通知 | P018 鸡蛋场景 |
| V4 | CSV 导入 silent 不触发 | Admin 导入 |
| V5 | 客诉 &lt;100 自动 HH 码；=100 待审批 | 两条用例 |
| V6 | POS 核销换货码 → redeemed | Mock 收银 |
| V7 | 小宁对话创建 watch + 客诉 | Wave 4 |
| V8 | 食安关键词 → pending_human | 提交含「过敏」 |
| V9 | 通知点击 → 小宁带 ticket/watch context | 点通知 |
| V10 | 完整 tool_log + ticket_events 可审计 | Admin |

---

## 8. 环境与配置（汇总）

| 变量 | 模块 | 默认 |
|------|------|------|
| `ASSISTANT_ENABLED` | AST | true |
| `ASSISTANT_SESSION_IDLE_HOURS` | AST | 24 |
| `ASSISTANT_LLM_PROVIDER` | AST | mock |
| `POS_PILOT_STORE_ID` | PRICE/TKT | STORE-PILOT-001 |
| `POS_CASHIER_TOKEN` | TKT | houning-pos-dev |
| `ADMIN_TOKEN` | 全部 Admin | houning-admin-dev |

---

## 9. 里程碑（建议日历）

| 里程碑 | 包含任务 | 建议工期（1 全栈） |
|--------|----------|-------------------|
| **M1 基础就绪** | Wave 1 全部 | 5–6 人日 |
| **M2 小宁能聊** | Wave 2 全部 | +4–5 人日 |
| **M3 业务闭环** | Wave 3 全部 | +6–8 人日 |
| **M4 Agent 演示** | Wave 4 全部 | +5–6 人日 |
| **M5 试点上线** | Wave 5 核心（B1a/b, A5, P5, T5） | +6–8 人日 |

**合计粗估：** 26–33 人日（不含真实 LLM 调优与 POS Live 对接）。

---

## 10. 进度跟踪（复制勾选）

### Wave 1
- [x] AST-A1a · AST-A1b · AST-A1c
- [x] PRICE-P1a · P1b · P1c · P1d
- [x] TKT-T1a · T1b · T1c

### Wave 2
- [x] AST-A2a · A2b · A2c · A2d
- [x] AST-A3a · A3b · A3c · A3d

### Wave 3
- [x] PRICE-P2a–P2d · P3a · P3b · P5a
- [x] TKT-T2a–T2c · T3a · T3b · T5a · T5b

### Wave 4
- [x] AST-A4a–A4e
- [x] PRICE-P4a–P4c
- [x] TKT-T4a · T4b

### Wave 5
- [ ] AST-B1a–B1d · B2a · A5 · ADM-C1
- [ ] PRICE-P5b · P2e

---

## 11. 与现有 MVP 关系

**已完成、本表不重复开发：**

- 微信登录 / Session / 匿名合并  
- POS 会员绑定 / mock 消费  
- 通知中心 / mock 微信模板  
- 广场 / 采购篮 / 清单 / 菜谱 / Admin 商品菜谱  
- 行为埋点  

**本表增量：** 小宁壳层 + 三类新业务表 + Admin/ POS 扩展。

---

**维护：** 任务完成后更新 ☐→✅ 并注明 PR 或 commit；PRD 变更时同步修订对应 Wave。
