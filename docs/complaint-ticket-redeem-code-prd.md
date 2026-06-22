# 客诉工单 + 换货码状态机 PRD

> **版本：** v0.1（方案定稿，待开发）  
> **适用范围：** 厚宁超市会员 App · 小宁客服 Agent · 试点店 `STORE-PILOT-001`  
> **关联决策：** 微信登录可用 Agent；客诉金额 **&lt;100 元** 自助换货码；**≥100 元（含 100）** 店长审批；完整聊天记录入库  

---

## 1. 文档目的

定义会员通过 **小宁** 提交商品客诉（破损、变质、错发等）时：

1. 工单从创建到结案的全生命周期；
2. 换货码的生成、核销、过期规则；
3. 与现有 **POS 会员消费**、**Admin**、**收银核销** 的对接方式。

本文档 **不包含 LLM 实现细节**，仅定义业务状态机、数据模型与 API 契约。

---

## 2. 范围与非范围

### 2.1 本期范围（MVP）

| 包含 | 说明 |
|------|------|
| 客诉类型 | 破损、变质、过期、错发、缺斤少两、包装污染 |
| 处理结果 | **换货**（凭码到店）；≥100 元经店长批准后出码 |
| 金额认定 | 优先 POS 行项；无法匹配则走店长审批 |
| 凭证 | 用户上传照片（1–3 张） |
| 核销 | Admin 核销 + 收银台 POS API（复用 `X-Pos-Token` 模式） |
| 通知 | 应用内通知（扩展 `notifications` event_type） |
| 审计 | 工单状态变更日志；关联 `chat_session_id` |

### 2.2 本期不包含

| 不包含 | 说明 |
|--------|------|
| 线上退款 / 原路退回 | V2 与支付通道对接 |
| 跨店换货 | 仅试点店 |
| 非微信用户提交客诉 | 须微信登录 + 建议绑定 POS 会员 |
| Agent 自动判定食安等级 | 仅规则 + 关键词升级人工 |

---

## 3. 业务规则（硬约束）

### 3.1 金额分界

```
claimed_amount_yuan = 客诉涉及商品的实付金额（元，保留 2 位小数）

若 claimed_amount_yuan < 100.00  → 路径 S（自助换货）
若 claimed_amount_yuan >= 100.00 → 路径 M（店长审批）
```

**边界：** 100.00 元整走 **路径 M**。

### 3.2 金额如何计算

| 优先级 | 来源 | 计算方式 |
|--------|------|---------|
| 1 | POS 消费记录 `pos_purchases` | 匹配 `product_id` 后，按 **整单分摊** 或 **单品标价**（见 3.3） |
| 2 | 用户申报 + 无 POS 匹配 | `amount_verified = false`，**强制路径 M** |
| 3 | 多 SKU 同一工单 | `claimed_amount_yuan = SUM(各 SKU 金额)`，合计决定路径 |

**MVP 简化（推荐）：**  
Mock POS 仅有 `product_ids[]` 与 `total_amount`，无行项单价。按下列规则估算：

```
若 purchase 中仅 1 个 product_id → 用 products.price × 1
若多个 product_id → 用 products.price 占比分摊 total_amount
无法解析 → amount_verified=false → 路径 M
```

Live POS 对接后改为 **行项 `line_amount`** 为准。

### 3.3 强制升级（无视金额）

以下情况 **不得** 走自助出码，直接进入 **路径 M 或 H（人工/食安）**：

| 条件 | 处理 |
|------|------|
| 用户描述含：过敏、送医、中毒、小孩食用 | `severity = food_safety`，状态 → `pending_human` |
| 未开封变质且批次投诉（同 SKU 多人） | Admin 标记 `batch_incident` |
| 30 天内自助换货码已用 ≥3 次 | 本次强制 `pending_manager` |
| 用户未绑定 POS 且无法核实购买 | `amount_verified = false` → `pending_manager` |

### 3.4 换货码规则

| 项 | 规则 |
|----|------|
| 码格式 | `HH` + 6 位大写字母数字，排除 `0/O`、`1/I/L`（例：`HH3K9M2`） |
| 有效期 | 自签发起 **7 个自然日** |
| 使用次数 | **一码一次** |
| 适用门店 | `pilot_store_id`（默认 `STORE-PILOT-001`） |
| 换货方式 | 到店服务台 / 收银台出示码，核销后换同等或近似商品 |
| 不可转让 | 绑定 `user_id`，核销时校验会员身份（POS 绑定手机号/卡号） |

### 3.5 与广场券码的区别

| 维度 | 广场券 `member_coupons` | 客诉换货码 `complaint_redeem_codes` |
|------|------------------------|-------------------------------------|
| 前缀 | 活动生成 | `HH` 固定 |
| 用途 | 满减 / 折扣 | 换货凭证 |
| 关联 | 营销活动 | `complaint_ticket_id` |
| 核销 API | `/pos/coupons/redeem` | **`/pos/complaints/redeem`**（新建） |

---

## 4. 实体与数据模型

### 4.1 ER 关系

```
users ──< complaint_tickets ──< complaint_ticket_events
              │
              ├──< complaint_evidence (photos)
              │
              └──1 complaint_redeem_codes (0..1 活跃码)
                        │
                        └──1 complaint_redemptions (核销记录)
```

### 4.2 表：`complaint_tickets`

| 字段 | 类型 | 说明 |
|------|------|------|
| `ticket_id` | TEXT PK | `CT` + 时间戳短码 + 随机，如 `CT240617A3F2` |
| `user_id` | TEXT FK | 微信登录用户 |
| `chat_session_id` | TEXT NULL | 小宁会话 ID（完整聊天记录关联） |
| `store_id` | TEXT | 试点店 ID |
| `complaint_type` | TEXT | `damaged` \| `spoiled` \| `expired` \| `wrong_item` \| `short_weight` \| `other` |
| `severity` | TEXT | `normal` \| `food_safety` |
| `description` | TEXT | 用户描述 |
| `product_id` | TEXT NULL | 关联商品目录 |
| `product_name` | TEXT | 展示名 |
| `purchase_id` | TEXT NULL | 关联 `pos_purchases.purchase_id` |
| `claimed_amount_yuan` | REAL | 申报/核算金额 |
| `amount_verified` | INTEGER | 0/1，是否 POS 核实 |
| `resolution_path` | TEXT | `self_service` \| `manager` \| `human` |
| `status` | TEXT | 见 §5 状态机 |
| `redeem_code_id` | TEXT NULL | 当前有效换货码 |
| `manager_note` | TEXT NULL | 店长审批备注 |
| `approved_by` | TEXT NULL | Admin 操作者 |
| `approved_at` | TEXT NULL | ISO8601 |
| `rejected_reason` | TEXT NULL | 驳回原因 |
| `satisfaction_score` | INTEGER NULL | 1–5，结案后可选 |
| `created_at` | TEXT | |
| `updated_at` | TEXT | |
| `closed_at` | TEXT NULL | |

**索引：** `(user_id, created_at DESC)`、`(status, store_id)`、`(redeem_code_id)`

### 4.3 表：`complaint_evidence`

| 字段 | 类型 | 说明 |
|------|------|------|
| `evidence_id` | TEXT PK | |
| `ticket_id` | TEXT FK | |
| `image_url` | TEXT | 对象存储或 `/uploads/complaints/` |
| `uploaded_at` | TEXT | |

### 4.4 表：`complaint_redeem_codes`

| 字段 | 类型 | 说明 |
|------|------|------|
| `redeem_code_id` | TEXT PK | |
| `ticket_id` | TEXT FK UNIQUE | 一工单同时仅一个 **active** 码 |
| `user_id` | TEXT FK | |
| `code` | TEXT UNIQUE | `HHxxxxxx` |
| `status` | TEXT | 见 §6 |
| `store_id` | TEXT | |
| `expires_at` | TEXT | |
| `issued_at` | TEXT | |
| `revoked_at` | TEXT NULL | 店长驳回或重发时 |
| `revoked_reason` | TEXT NULL | |

### 4.5 表：`complaint_ticket_events`（审计）

| 字段 | 类型 | 说明 |
|------|------|------|
| `event_id` | TEXT PK | |
| `ticket_id` | TEXT FK | |
| `from_status` | TEXT NULL | |
| `to_status` | TEXT | |
| `actor_type` | TEXT | `user` \| `agent` \| `admin` \| `pos` \| `system` |
| `actor_id` | TEXT NULL | user_id / admin / cashier |
| `note` | TEXT NULL | |
| `metadata` | TEXT JSON | |
| `created_at` | TEXT | |

### 4.6 表：`complaint_redemptions`（核销记录）

| 字段 | 类型 | 说明 |
|------|------|------|
| `redemption_id` | TEXT PK | |
| `redeem_code_id` | TEXT FK | |
| `ticket_id` | TEXT FK | |
| `user_id` | TEXT FK | |
| `code` | TEXT | 冗余 |
| `channel` | TEXT | `admin` \| `pos_mock` \| `pos_live` |
| `redeemed_by` | TEXT | 收银员工号或 `admin` |
| `store_id` | TEXT | |
| `note` | TEXT NULL | 换货说明 |
| `created_at` | TEXT | |

---

## 5. 工单状态机

### 5.1 状态一览

| 状态 | 含义 | 会员可见文案 |
|------|------|-------------|
| `draft` | 小宁收集中，未提交 | （对话中，无工单卡） |
| `submitted` | 已提交，系统校验中 | 「已收到，正在核实」 |
| `pending_evidence` | 缺照片/信息 | 「请补充照片」 |
| `pending_manager` | 待店长审批（≥100 或未核实） | 「已提交店长，预计 24 小时内处理」 |
| `pending_human` | 食安/人工（高优先级） | 「已转专员处理，请保持手机畅通」 |
| `approved` | 已批准，待出码或已出码 | 「已通过，请凭换货码到店」 |
| `rejected` | 驳回 | 「未通过：{原因}」 |
| `redeemed` | 已核销换货 | 「换货已完成」 |
| `expired` | 码过期未核销 | 「换货码已过期，可联系小宁」 |
| `cancelled` | 用户撤销 | 「您已撤销申请」 |
| `closed` | 结案（含满意度） | 「工单已关闭」 |

### 5.2 状态流转图

```mermaid
stateDiagram-v2
  [*] --> draft: 小宁开始收集
  draft --> submitted: 用户确认提交
  draft --> cancelled: 用户放弃

  submitted --> pending_evidence: 缺照片/必填项
  pending_evidence --> submitted: 补充完成

  submitted --> approved: 路径S且校验通过
  submitted --> pending_manager: 金额>=100或未核实
  submitted --> pending_human: 食安关键词/高风险

  pending_manager --> approved: 店长批准
  pending_manager --> rejected: 店长驳回
  pending_human --> approved: 人工批准出码
  pending_human --> rejected: 人工驳回

  approved --> redeemed: 门店核销
  approved --> expired: 7日未核销
  approved --> cancelled: 管理员作废码

  redeemed --> closed: 回访/默认关闭
  rejected --> closed
  expired --> closed: 或 reopen→pending_manager
  cancelled --> [*]
  closed --> [*]
```

### 5.3 转移规则表

| 从 | 到 | 触发者 | 条件 |
|----|-----|--------|------|
| `draft` | `submitted` | 小宁/用户 | 类型、描述、≥1 张图；微信已登录 |
| `submitted` | `approved` | system | `resolution_path=self_service` 且 `amount_verified=1` 且 `severity=normal` 且未超频 |
| `submitted` | `pending_manager` | system | 金额 ≥100 或 `amount_verified=0` 或超频 |
| `submitted` | `pending_human` | system | `severity=food_safety` |
| `submitted` | `pending_evidence` | system | 无照片 |
| `pending_manager` | `approved` | admin | 店长点击批准 |
| `pending_manager` | `rejected` | admin | 填写 `rejected_reason` |
| `pending_human` | `approved` | admin | 人工审核通过 |
| `approved` | `redeemed` | pos/admin | 核销成功 |
| `approved` | `expired` | system | `now > expires_at` 定时任务 |
| `approved` | `cancelled` | admin | 作废（错发码等） |
| `redeemed` | `closed` | system | 默认 T+1 自动关闭 |
| `*` | `cancelled` | user | 仅 `draft/submitted/pending_evidence/pending_manager` 可撤销 |

**进入 `approved` 时副作用：** 若尚无有效码，创建 `complaint_redeem_codes`（status=`active`），写 `ticket.redeem_code_id`，发通知。

### 5.4 路径判定伪代码

```
function resolvePath(ticket):
  if ticket.severity == 'food_safety':
    return 'human'

  if not ticket.amount_verified:
    return 'manager'

  if ticket.claimed_amount_yuan >= 100:
    return 'manager'

  if countSelfServiceRedemptions(ticket.user_id, last30days) >= 3:
    return 'manager'

  return 'self_service'
```

---

## 6. 换货码状态机

### 6.1 码状态

| 状态 | 含义 |
|------|------|
| `active` | 可核销 |
| `redeemed` | 已使用 |
| `expired` | 已过期 |
| `revoked` | 人工作废（驳回、重发前） |

### 6.2 码流转

```mermaid
stateDiagram-v2
  [*] --> active: 工单 approved 时签发
  active --> redeemed: 核销成功
  active --> expired: 超过 expires_at
  active --> revoked: 店长驳回/重发
  redeemed --> [*]
  expired --> [*]
  revoked --> [*]
```

### 6.3 重发规则

- 店长 **驳回后重审通过**：旧码 `revoked`，新码 `active`（新 `expires_at`）。
- 同一 `ticket_id` 历史上可有多条码记录，但 **同时仅一条 `active`**。

---

## 7. 端到端流程

### 7.1 路径 S：自助换货（&lt;100 元）

```
会员 → 小宁：「这盒牛奶胀袋了」
小宁 → 收集：类型、是否开封、购买大概时间
小宁 → 工具：match_pos_purchase(product, date)
     → 计算 claimed_amount_yuan = 12.50
     → resolvePath → self_service
小宁 → 工具：upload_evidence(photos[])
小宁 → 工具：create_ticket → status=submitted
system → 自动 transition → approved + issue code HH3K9M2
小宁 → 卡片：「换货码 HH3K9M2，7 日内到服务台换货」
会员 → 到店出示码
收银 → POST /pos/complaints/redeem { code, cashier }
system → redeem_code=redeemed, ticket=redeemed → closed
```

### 7.2 路径 M：店长审批（≥100 元）

```
会员 → 小宁：「买的整箱车厘子大部分坏了」
system → claimed_amount_yuan = 168 → pending_manager
小宁 → 「已提交店长，24 小时内联系您」
店长 → Admin 工单队列 → 查看照片、POS 记录
店长 → [批准] → approved + 出码
     或 [驳回] → rejected + 原因
小宁 → 通知会员结果
```

### 7.3 路径 H：食安

```
会员 → 「孩子喝了变质的酸奶去医院了」
system → severity=food_safety → pending_human
小宁 → 「已转专员，请勿再食用，请保留商品与包装」
     → 禁止自动出码
Admin → 人工联系 + 记录处理 → approved（可选出码）或 closed
```

---

## 8. 小宁 Agent 工具契约

> 须微信登录；所有写操作经用户确认卡片。

| 工具名 | 说明 | 工单状态影响 |
|--------|------|-------------|
| `complaint_match_purchase` | 按商品名/时间查 POS | 无 |
| `complaint_estimate_amount` | 返回金额与路径 S/M | 无 |
| `complaint_upload_evidence` | 上传 1–3 张图 | 写入 evidence |
| `complaint_create_ticket` | 创建并提交 | → `submitted` → 自动流转 |
| `complaint_get_ticket` | 查询进度 | 无 |
| `complaint_cancel_ticket` | 用户撤销 | → `cancelled` |
| `complaint_submit_satisfaction` | 1–5 星 | 写入后 → `closed` |

**对话卡片示例（approved）：**

```json
{
  "type": "complaint_redeem_card",
  "ticket_id": "CT240617A3F2",
  "code": "HH3K9M2",
  "expires_at": "2025-06-24T23:59:59+08:00",
  "store_name": "厚宁试点店",
  "amount_yuan": 12.5,
  "actions": ["查看详情", "复制换货码"]
}
```

---

## 9. API 设计

Base: `/api/v1`  
会员侧需 **Bearer Session**（微信登录，复用 `requireAuth`）。

### 9.1 会员 API

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/complaints/tickets` | 创建工单（Agent 或表单兜底） |
| GET | `/complaints/tickets` | 我的工单列表 |
| GET | `/complaints/tickets/:id` | 详情含码状态、事件流 |
| POST | `/complaints/tickets/:id/evidence` | 上传图片 base64 |
| POST | `/complaints/tickets/:id/cancel` | 撤销 |
| POST | `/complaints/tickets/:id/satisfaction` | `{ score: 1-5, comment? }` |

**创建 body 示例：**

```json
{
  "complaint_type": "spoiled",
  "description": "酸奶胀袋，未开封",
  "product_id": "P041",
  "product_name": "某某酸奶",
  "purchase_id": "PUR-xxx",
  "chat_session_id": "CS-xxx",
  "evidence_image_urls": ["/uploads/complaints/e1.jpg"]
}
```

### 9.2 Admin API（`X-Admin-Token`）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/admin/complaints/tickets` | 队列；`?status=pending_manager` |
| GET | `/admin/complaints/tickets/:id` | 详情 + 会话链接 |
| POST | `/admin/complaints/tickets/:id/approve` | `{ note? }` → approved + 出码 |
| POST | `/admin/complaints/tickets/:id/reject` | `{ reason }` 必填 |
| POST | `/admin/complaints/tickets/:id/revoke-code` | 作废 active 码 |
| POST | `/admin/complaints/redeem` | 门店代核销 `{ code, note? }` |
| GET | `/admin/complaints/stats` | 近 7/30 日统计 |

### 9.3 收银 POS API（`X-Pos-Token`，对齐现有 `/pos/coupons/redeem`）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/pos/complaints/status` | 是否启用、试点店 |
| POST | `/pos/complaints/redeem` | `{ code, cashier?, note? }` |
| GET | `/pos/complaints/lookup?code=` | 查码状态（可选，防误核销） |

**核销成功响应：**

```json
{
  "ok": true,
  "ticket_id": "CT240617A3F2",
  "product_name": "某某酸奶",
  "member_name": "张阿姨",
  "redeemed_at": "2025-06-18T10:30:00+08:00"
}
```

**核销失败错误码：**

| HTTP | error | 含义 |
|------|-------|------|
| 400 | `CODE_NOT_FOUND` | 码不存在 |
| 400 | `CODE_ALREADY_USED` | 已核销 |
| 400 | `CODE_EXPIRED` | 已过期 |
| 400 | `CODE_REVOKED` | 已作废 |
| 403 | `MEMBER_MISMATCH` | 非本人码（live 模式校验） |

---

## 10. 通知事件（扩展）

在 `notifications.event_type` 新增：

| event_type | 触发时机 | link_path |
|------------|---------|-----------|
| `complaint_submitted` | 提交成功 | `/assistant?ticket=` |
| `complaint_need_evidence` | 待补图 | 同上 |
| `complaint_approved` | 出码 | `/assistant?ticket=` |
| `complaint_rejected` | 驳回 | 同上 |
| `complaint_redeemed` | 核销完成 | 同上 |
| `complaint_manager_pending` | 进入店长队列（可选，仅 Admin 钉钉/日志） | — |

---

## 11. Admin 界面要点

新增 **Admin → 客诉工单**（建议 `/admin/complaints`）：

| 区块 | 内容 |
|------|------|
| 待办 Tab | `pending_manager` + `pending_human` 数量角标 |
| 列表列 | 工单号、会员、商品、金额、类型、状态、提交时间 |
| 详情 | 照片、POS 购买、小宁会话摘要链接、事件时间线 |
| 操作 | 批准 / 驳回 / 作废码 / 代核销 |
| 统计 | 近 7 日：工单量、自助率、核销率、TOP 问题 SKU |

**与现有 Admin 对齐：** 鉴权 `X-Admin-Token`；列表风格参考 `AdminMembersPage`。

---

## 12. 防滥用与限额

| 规则 | 值 |
|------|-----|
| 每用户进行中工单 | ≤ 3 |
| 30 天内自助出码 | ≤ 3（超出转 `pending_manager`） |
| 同一 `purchase_id` + `product_id` | 7 天内仅 1 张有效工单 |
| 图片 | 单张 ≤ 2MB，最多 3 张 |
| 码 brute force | lookup/redeem 限流 10 次/分钟/IP |

---

## 13. 聊天记录关联

每条工单保存 `chat_session_id`：

- `chat_messages` 中 `metadata.ticket_id` 反向索引（Agent 模块实现时写入）；
- Admin 详情页「查看与小宁的对话」跳转 `/admin/complaints/tickets/:id/chat` 或嵌入只读会话；
- 含食安/纠纷工单：**完整对话** 保留 3–5 年（与隐私政策一致）。

---

## 14. 定时任务

| 任务 | 频率 | 行为 |
|------|------|------|
| `expire_complaint_codes` | 每小时 | `active` 且过期 → `expired`；工单 `approved` → `expired` |
| `auto_close_redeemed` | 每日 | `redeemed` 且 T+1 → `closed` |
| `manager_sla_reminder` | 每 4 小时 | `pending_manager` 超 24h → Admin 日志/通知 |

---

## 15. 开发分期

| 阶段 | 交付 | 依赖 |
|------|------|------|
| **C1** | DB 表 + 状态机服务 + 会员 CRUD API | schema 迁移 |
| **C2** | Admin 审批 + 出码 + 列表 | C1 |
| **C3** | POS 核销 API + Mock 收银台页面 | C2；复用 `posAuth` |
| **C4** | 小宁工具接入 + 对话卡片 | Agent Phase C；微信登录 |
| **C5** | 通知 + 定时过期 | notifications 扩展 |

**建议实现顺序：** C1 → C2 → C3（可先门店试点人工核销）→ C4 → C5。

---

## 16. 验收标准（试点店）

1. **&lt;100 元 + POS 可核实**：提交后 **60 秒内** 自动出码，会员收到通知。  
2. **=100 元**：进入 `pending_manager`，不出码直至店长批准。  
3. **核销**：收银 `POST /pos/complaints/redeem` 成功后，会员 App 工单变 `redeemed`。  
4. **食安关键词**：不自动出码，Admin 可见 `pending_human`。  
5. **完整审计**：任意工单可还原状态变更链与对话 session。  

---

## 17. 待确认项（开发前 1 次对齐）

| # | 问题 | 建议默认 |
|---|------|---------|
| 1 | Mock POS 无行项单价时，是否允许用户手填金额 &lt;100 走自助？ | **否**，未核实一律店长 |
| 2 | 换货是否必须「同 SKU」？ | 默认同 SKU；缺货可店长备注换同等价位 |
| 3 | `pending_human` 是否短信通知店长？ | V1 仅 Admin；V2 短信 |
| 4 | 核销是否扣减积分/记 POS 负向流水？ | V1 仅记录；V2 对接 POS 退货单 |

---

## 18. 与现有代码复用点

| 现有模块 | 复用方式 |
|---------|---------|
| `server/src/middleware/posAuth.ts` | 换货核销鉴权 |
| `server/src/middleware/adminAuth.ts` | Admin 客诉 API |
| `server/src/middleware/auth.ts` | 会员 API 微信 Session |
| `server/src/services/posCouponRedeem.ts` | 参考码生成、事务、核销日志模式 |
| `server/src/services/posMember.ts` | `pos_purchases` 匹配购买 |
| `server/src/services/notifications.ts` | 扩展 event_type |
| `client/src/pages/admin/AdminPlazaPage.tsx` | 参考券码核销 UI |

---

**文档维护：** 实现阶段若字段或 API 有变更，请同步更新本文档版本号与 §16 验收用例。
