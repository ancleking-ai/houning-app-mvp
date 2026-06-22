# 小宁悬浮球 + 会话存储 PRD

> **版本：** v0.1（方案定稿，待开发）  
> **适用范围：** 厚宁超市会员 App · 统一助手「小宁」  
> **关联文档：**  
> - [`complaint-ticket-redeem-code-prd.md`](./complaint-ticket-redeem-code-prd.md)  
> - [`price-watch-admin-events-prd.md`](./price-watch-admin-events-prd.md)  
> **关联决策：** 全局悬浮球入口；统一角色「小宁」；**须微信登录**才可用 Agent；**完整聊天记录**入库  

---

## 1. 文档目的

定义会员与 **小宁** 交互的 **壳层能力**（不含具体 LLM 供应商实现）：

1. **全局悬浮球** 的展示、隐藏、登录门控与页面上下文带入；  
2. **聊天 UI**（半屏抽屉 / 全屏）与消息类型；  
3. **会话与消息存储** 的数据模型、API、留存与删除；  
4. 与客诉工单、价格 Watch、引导/客服等 **专职 Agent 工具** 的衔接方式。

本文档是 Agent 体系的 **基础设施 PRD**；业务状态机见关联文档。

---

## 2. 范围与非范围

### 2.1 本期范围（Phase A 壳层）

| 包含 | 说明 |
|------|------|
| 悬浮球组件 | 消费者端全局入口（非 Admin） |
| 登录门控 | 未微信登录 → 引导登录，不可发消息 |
| 聊天抽屉 | 半屏为主，可展开全屏 |
| 会话 CRUD | 创建、列表、续聊、归档 |
| 消息持久化 | 用户/助手/系统/卡片/工具日志 **全量入库** |
| 页面上下文 | 路由 + 业务快照注入首条 system context |
| 深链回跳 | 通知、卡片按钮打开小宁并定位会话 |
| 老年版适配 | 更大点击区、更短文案区 |

### 2.2 本期不包含

| 不包含 | 说明 |
|--------|------|
| 真实 LLM 选型与 Prompt 终稿 | Phase A 可用 **规则 + Mock 小宁** 验证壳层 |
| 语音输入 / 图片多模态 | Phase B |
| 流式 SSE 打字机 | Phase B（API 预留 `stream: true`） |
| Admin 查看任意会员对话 | Phase C（需单独权限与审计，见 §12） |
| 微信小程序原生组件 | 当前 MVP 为 Web；接口与 ID 设计兼容未来迁移 |

---

## 3. 产品原则

| 原则 | 说明 |
|------|------|
| **一个面孔** | 对外只有「小宁」；内部 Router 对用户不可见 |
| **工具优先** | 涉及价格、工单、清单等 **必须调 API**，禁止纯文本编造 |
| **先确认再写入** | 改档案、创建 watch、提交客诉等需用户点确认卡片 |
| **会话不断档** | 同一用户默认续用「进行中的会话」；可手动「新对话」 |
| **完整留痕** | 每条消息、每次 tool 调用均入库，供纠纷与迭代使用 |

---

## 4. 悬浮球 UX 规范

### 4.1 组件层级

```
ConsumerLayout
├── Routes（各业务页）
├── BottomNav（TabBar）
└── AssistantFab（悬浮球，fixed，z-index 高于内容低于模态）
    └── AssistantDrawer（半屏/全屏聊天层）
```

**挂载点：** `client/src/App.tsx` → `ConsumerLayout` 内，与 `BottomNav` 同级。

### 4.2 视觉规格

| 项 | 家庭版 | 老年版（`layout_preference=elder`） |
|----|--------|-------------------------------------|
| 直径 | 48px | 56px |
| 位置 | 距右 16px，距底 TabBar 上沿 16px + safe-area | 同左，距底 +8px 更易够到 |
| 背景 | 微信绿 `#07c160`，白字「宁」或 SVG 头像 | 同左，加 2px 白边提高对比 |
| 阴影 | `0 2px 8px rgba(0,0,0,.15)` | 略加强 |
| 未读角标 | 小宁相关未读（工单回复、价格触发）红点 | 数字 ≤9 |

**拖拽（V1 可选）：** 默认固定右下；V1.1 可支持垂直拖动并记忆位置。

### 4.3 显示 / 隐藏规则

| 场景 | 悬浮球 |
|------|--------|
| 普通消费者页（有 TabBar） | ✅ 显示 |
| `/admin/*` | ❌ 隐藏 |
| `/share/plaza/*` 分享 H5 | ❌ 隐藏 |
| 聊天抽屉已打开 | ✅ 保持（可变为「关闭」态或隐藏球仅留抽屉） |
| 用户初始化 loading | ⏳ 隐藏或半透明不可点 |

**与现有 `hideNav` 对齐：** 隐藏 TabBar 的页面仍 **可显示悬浮球**（如菜谱详情、广场发帖），除非属于 Admin / 外部分享。

### 4.4 点击行为

```mermaid
flowchart TD
  Tap[点击悬浮球] --> Loading{用户 loading?}
  Loading -->|是| Wait[忽略]
  Loading -->|否| Auth{微信已登录?}
  Auth -->|否| Gate[登录门控弹层]
  Gate --> Login[跳转设置页登录 / 内嵌登录]
  Login --> Merge[merge 匿名数据]
  Merge --> Open[打开聊天抽屉]
  Auth -->|是| Open
  Open --> Session[获取/创建 chat_session]
  Session --> Drawer[展示历史消息 + 输入框]
```

### 4.5 登录门控弹层

| 元素 | 文案 |
|------|------|
| 标题 | 登录后可使用小宁 |
| 说明 | 小宁可以帮您规划清单、价格提醒和处理售后。请先微信登录。 |
| 主按钮 | 去登录（打开 `/settings` 登录区或内嵌 mock 登录） |
| 次按钮 | 暂不 |

**登录成功回调：** 关闭门控 → 自动打开聊天 → 若存在 `pending_message`（用户在门控前输入的）则发送。

**判定：** `user.auth_provider === 'wechat'` 且有效 Bearer Session（与 `UserContext.isWechatLoggedIn` 一致）。

### 4.6 聊天抽屉布局

**默认：半屏（Bottom Sheet）**

| 区域 | 高度/行为 |
|------|-----------|
| 遮罩 | 半透明，点击关闭（有未发送输入时二次确认） |
| 头部 | 左：小宁名；中：副标题「厚宁超市助手」；右：「全屏 ↑」「关闭 ×」 |
| 消息列表 | 可滚动，距顶固定头、距底固定输入 |
| 输入区 | 文本框 + 发送；Phase B 加「+」图片 |
| 快捷条（可选） | 「今晚吃什么」「查订单」「价格提醒」「找店长」 |

**全屏：** 头部「收起 ↓」回到 75vh 半屏。

**老年版：**

- 消息字号 +2px，按钮高度 ≥44px；  
- 快捷条最多 **3 个**；  
- 默认 **全屏** 打开（可配置 `users.assistant_fullscreen_elder` 默认 1）。

### 4.7 场景深链与上下文

打开小宁时携带 **entry_context**（JSON，写入 session）：

| 来源 | entry_page | entry_context 示例 |
|------|------------|-------------------|
| 在售首页 | `/` | `{ product_ids: [], on_sale_ids: [] }` |
| 商品卡片旁「问小宁」 | `/` | `{ product_id: "P018", product_name: "鲜鸡蛋", price: 5.8 }` |
| 采购篮 | `/cart` | `{ product_ids: ["P001","P018"], total_yuan: 23.5 }` |
| 购后推荐 | `/recommendations` | `{ purchased_product_ids: [...] }` |
| 清单 | `/shopping-list` | `{ recipe_ids: ["R001"], family_size: 3 }` |
| 通知点击 | `link_path` | `{ notification_id, watch_id?, ticket_id? }` |
| 仅点悬浮球 | 当前 `location.pathname` | 自动采集上表最小集 |

**首条 system 消息（不入 UI 列表，仅服务端）：** 序列化 `entry_context` 供 Router/Agent 使用。

---

## 5. 会话与消息存储

### 5.1 ID 规范

| 实体 | 前缀 | 示例 |
|------|------|------|
| 聊天会话 | `CS` | `CS240618A1B2C3` |
| 消息 | `CM` | `CM240618X9Y8` |
| 工具调用 | `CTL` | `CTL240618T1` |

### 5.2 表：`chat_sessions`

| 字段 | 类型 | 说明 |
|------|------|------|
| `session_id` | TEXT PK | |
| `user_id` | TEXT FK | 仅 `auth_provider=wechat` 用户 |
| `status` | TEXT | `active` \| `archived` |
| `title` | TEXT NULL | 首条用户话摘要或「新对话 6/18」 |
| `entry_page` | TEXT | 创建时路由 |
| `entry_context` | TEXT JSON | 见 §4.7 |
| `last_message_at` | TEXT | |
| `last_message_preview` | TEXT | 列表展示 |
| `message_count` | INTEGER | 冗余计数 |
| `created_at` | TEXT | |
| `archived_at` | TEXT NULL | |

**索引：** `(user_id, status, last_message_at DESC)`

**会话策略：**

- 用户 24 小时内最后一次 `active` 会话 → **默认续聊**；  
- 用户点「新对话」→ 旧 session `archived`，新建 `active`；  
- 单用户 `active` 会话 **≤ 1**（并发由服务端保证）。

### 5.3 表：`chat_messages`

| 字段 | 类型 | 说明 |
|------|------|------|
| `message_id` | TEXT PK | |
| `session_id` | TEXT FK | |
| `user_id` | TEXT FK | 冗余，便于按用户导出 |
| `role` | TEXT | `user` \| `assistant` \| `system` \| `tool` |
| `content_type` | TEXT | 见 §5.4 |
| `content` | TEXT | 文本或 JSON 字符串 |
| `metadata` | TEXT JSON | 卡片 payload、intent、error 等 |
| `client_message_id` | TEXT NULL | 客户端幂等 UUID |
| `created_at` | TEXT | |

**索引：** `(session_id, created_at ASC)`、`(user_id, created_at DESC)`  
**唯一：** `(session_id, client_message_id)` 当 client_message_id 非空

### 5.4 消息 content_type

| content_type | role | 展示 |
|--------------|------|------|
| `text` | user / assistant | 气泡 |
| `markdown` | assistant | 简易渲染（bold、列表） |
| `card` | assistant | 业务卡片（见 §6） |
| `quick_replies` | assistant | 按钮组，点击发 user text 或调 action |
| `system_event` | system | 一般不展示（如 context 注入） |
| `tool_call` | tool | 默认折叠「小宁正在查询…」；Debug 可展开 |
| `tool_result` | tool | 同上 |

### 5.5 表：`chat_tool_logs`

| 字段 | 类型 | 说明 |
|------|------|------|
| `tool_log_id` | TEXT PK | |
| `session_id` | TEXT FK | |
| `message_id` | TEXT FK NULL | 关联助手回复 |
| `tool_name` | TEXT | 如 `price_create_watch` |
| `request_json` | TEXT | 入参（脱敏后） |
| `response_json` | TEXT | 出参摘要 |
| `status` | TEXT | `ok` \| `error` \| `pending_confirm` |
| `duration_ms` | INTEGER NULL | |
| `created_at` | TEXT | |

**与业务关联：** `metadata.ticket_id` / `metadata.watch_id` 写入 message 与 tool_log。

### 5.6 留存与删除

| 类型 | 留存 | 说明 |
|------|------|------|
| 普通对话 | **2 年** | 到期可归档冷存储 |
| 含客诉/食安工单 | **3–5 年** | 见客诉 PRD |
| 用户删除账号 | 软删 + 法定保留例外 | |
| 用户「删除我的对话」 | 按 session 软删 | `chat_sessions.status=deleted`，消息保留但不可见（或 anonymize） |

**导出：** 设置页「导出与小宁的对话」→ JSON/ZIP（Phase B）。

---

## 6. 卡片与快捷操作

### 6.1 卡片类型（assistant `content_type=card`）

| card_type | 用途 | 关联 PRD |
|-----------|------|---------|
| `confirm_profile` | 确认改家庭人数/健康偏好 | 引导 Agent |
| `price_watch_confirm` | 确认创建价格提醒 | price-watch PRD |
| `price_alert` | 价格已触发 | price-watch PRD |
| `complaint_ticket` | 工单进度 / 换货码 | complaint PRD |
| `complaint_redeem` | 换货码卡片 | complaint PRD |
| `recipe_suggest` | 推荐菜谱 | 现有菜谱 |
| `navigate` | 跳转页面 | 通用 |

**卡片结构：**

```json
{
  "card_type": "price_watch_confirm",
  "title": "确认价格提醒",
  "fields": [
    { "label": "商品", "value": "鲜鸡蛋" },
    { "label": "条件", "value": "≤ ¥5.00" },
    { "label": "有效期", "value": "30 天" }
  ],
  "actions": [
    { "id": "confirm", "label": "确认", "style": "primary" },
    { "id": "cancel", "label": "取消", "style": "default" }
  ],
  "payload": { "product_id": "P018", "watch_type": "price_lte", "target_price": 5.0 }
}
```

**确认流：** 用户点「确认」→ 客户端 `POST .../actions` 或发送结构化 user message → 服务端调 tool → 助手回复结果卡。

### 6.2 快捷回复（quick_replies）

- 最多 5 个；老年版 3 个；  
- `action: send_text` | `invoke_tool` | `open_url` | `dismiss`。

---

## 7. 服务端 API

Base: `/api/v1/assistant`  
**全部需 `requireAuth` + 微信用户**（`auth_provider=wechat`，否则 403 `ASSISTANT_WECHAT_REQUIRED`）。

### 7.1 会话 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/assistant/status` | 是否可用、未读数、进行中的 session_id |
| GET | `/assistant/sessions` | 历史列表 `?status=active\|archived&limit=20` |
| POST | `/assistant/sessions` | 新建；body: `{ entry_page, entry_context? }` |
| GET | `/assistant/sessions/:id` | 会话元数据 |
| POST | `/assistant/sessions/:id/archive` | 归档并新建 active（等同「新对话」） |
| DELETE | `/assistant/sessions/:id` | 用户软删 |

### 7.2 消息 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/assistant/sessions/:id/messages` | 分页 `?before=&limit=50` |
| POST | `/assistant/sessions/:id/messages` | 发送用户消息（见 §7.3） |

### 7.3 发送消息 — 请求 / 响应

**请求：**

```json
{
  "client_message_id": "uuid",
  "content_type": "text",
  "content": "鸡蛋降到5块以下通知我",
  "entry_context": { "product_id": "P018" }
}
```

**同步响应（Phase A）：**

```json
{
  "user_message": { "message_id": "CM...", "created_at": "..." },
  "assistant_messages": [
    { "message_id": "CM...", "content_type": "text", "content": "..." },
    { "message_id": "CM...", "content_type": "card", "content": "{...}" }
  ],
  "session": { "session_id": "CS...", "last_message_preview": "..." }
}
```

**流式（Phase B）：** `Accept: text/event-stream`，事件 `delta` / `done` / `tool_start`。

### 7.4 卡片动作 API

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/assistant/sessions/:id/actions` | body: `{ message_id, action_id, payload? }` |

用于确认类卡片，避免用户伪造文本确认。

### 7.5 打开助手时自动 session

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/assistant/open` | body: `{ entry_page, entry_context? }` → 返回 `{ session_id, messages[], unread_count }` |

逻辑：有 24h 内 active 则续聊；否则新建。客户端悬浮球 **首选此接口**。

---

## 8. 小宁对话处理管线（服务端）

```mermaid
sequenceDiagram
  participant C as Client
  participant API as assistant API
  participant Store as chat_messages
  participant Router as Intent Router
  participant Agent as 专职 Agent
  participant Tools as App Tools

  C->>API: POST messages
  API->>Store: 存 user message
  API->>Router: 意图 + entry_context + 近期历史
  Router->>Agent: onboarding / kitchen / plaza / service / alert
  Agent->>Tools: 可选 tool calls
  Tools-->>Agent: 结构化结果
  Agent->>Store: assistant messages + tool_logs
  API-->>C: 回复列表
```

### 8.1 Router 意图（内部）

| intent | 转交 | 示例 |
|--------|------|------|
| `onboarding.*` | 引导 | 第一次用、设家庭 |
| `kitchen.*` | 饮食 | 零食怎么吃 |
| `plaza.*` | 晒菜 | 想晒今晚做的菜 |
| `service.*` | 客服 | 牛奶变质 |
| `alert.*` | 提醒 | 鸡蛋降价通知 |
| `general.*` | 通用小宁 | 营业时间 |

Phase A Mock：关键词规则 + 固定模板；Phase B 接 LLM + tool calling。

### 8.2 人格与话术（统一小宁）

- 开场：「您好，我是小宁，您的厚宁超市助手。」  
- 不写「我是 AI / 机器人」。  
- 涉及健康：附加「仅供参考，不替代医嘱」。  
- 涉及价格：附加「以门店标价为准」。  

### 8.3 历史上下文窗口

- 送入 Router/LLM：**最近 20 条** 文本 + 当前 session 全部 **未过期卡片**；  
- 更早历史：仅 `title` + `entry_context` 摘要；  
- 全量仍在 DB，不因窗口丢失。

---

## 9. 客户端状态管理

### 9.1 Context：`AssistantContext`

| 状态 | 说明 |
|------|------|
| `drawerOpen` | 抽屉开关 |
| `drawerFullscreen` | 全屏 |
| `sessionId` | 当前会话 |
| `messages` | 本地列表（与服务端同步） |
| `sending` | 发送中 |
| `unreadCount` | 小宁未读（触发类消息） |

### 9.2 组件清单

| 组件 | 路径建议 |
|------|---------|
| `AssistantFab` | `client/src/components/assistant/AssistantFab.tsx` |
| `AssistantDrawer` | `AssistantDrawer.tsx` |
| `AssistantMessageList` | `AssistantMessageList.tsx` |
| `AssistantInput` | `AssistantInput.tsx` |
| `AssistantLoginGate` | `AssistantLoginGate.tsx` |
| `cards/*` | 各 card_type 渲染器 |

### 9.3 与通知联动

扩展 `notifications.event_type`：

| event_type | 行为 |
|------------|------|
| `assistant_reply` | 人工客服回复（Phase C） |
| `price_watch_triggered` | 点小宁并带 watch 上下文 |
| `complaint_*` | 点小宁并带 ticket 上下文 |

点击通知 → `POST /assistant/open` 带 `entry_context.from_notification`。

### 9.4 埋点（analytics）

| event_name | 属性 |
|------------|------|
| `assistant_fab_click` | `logged_in`, `entry_page` |
| `assistant_login_gate_show` | |
| `assistant_message_send` | `content_type`, `session_id` |
| `assistant_card_action` | `card_type`, `action_id` |
| `assistant_tool_ok` | `tool_name` |

---

## 10. 安全与权限

| 项 | 规则 |
|----|------|
| 鉴权 | Bearer Session，`requireAuth` |
| 微信门槛 | `users.auth_provider === 'wechat'`，否则 403 |
| 会话归属 | 仅可操作 `user_id` 自己的 session |
| 速率限制 | 每用户 30 条/分钟；超限 429 |
| 内容长度 | 单条 user text ≤ 2000 字 |
| XSS | 卡片 fields 纯文本；markdown 白名单渲染 |
| Admin 只读 | Phase C 单独 `X-Admin-Token` + 审计日志 |

---

## 11. 与业务 PRD 的衔接

| 业务 | session 关联字段 | 工具入口 |
|------|-----------------|---------|
| 客诉工单 | `complaint_tickets.chat_session_id` | `complaint_*` tools |
| 价格 Watch | `price_watches.chat_session_id` | `price_*` tools |
| 引导档案 | message metadata | `update_user_profile` |
| 广场晒菜 | message metadata | `publish_plaza_post` |

**创建工单/watch 时：** 服务端写入 `chat_session_id = 当前 session_id`（请求头 `X-Chat-Session-Id` 或 body）。

---

## 12. Admin 与人工客服（Phase C 预留）

| 能力 | 说明 |
|------|------|
| 工单详情 → 查看关联会话 | 只读，脱敏手机号 |
| 人工插入回复 | `role=assistant`，`metadata.human_agent=true` |
| 会话锁定 | 人工处理中 Agent 暂停自动回复 |

表扩展：`chat_sessions.assigned_admin` / `handoff_status`。

---

## 13. 错误与弱网

| 场景 | 客户端 | 服务端 |
|------|--------|--------|
| 401 | 清 token，显示登录门控 | |
| 403 非微信 | 引导登录 | |
| 429 | Toast「稍后再试」 | |
| 5xx | 消息旁「发送失败，点击重试」 | 保留 user message 为 failed |
| 离线 | 输入禁用，提示网络 | |

**幂等：** `client_message_id` 重复提交返回同一 assistant 回复，不重复入库。

---

## 14. 环境变量（规划）

| 变量 | 说明 | 默认 |
|------|------|------|
| `ASSISTANT_ENABLED` | 总开关 | `true` |
| `ASSISTANT_SESSION_IDLE_HOURS` | 续聊窗口 | `24` |
| `ASSISTANT_RATE_LIMIT_PER_MIN` | | `30` |
| `ASSISTANT_LLM_PROVIDER` | mock / openai / … | `mock` |
| `ASSISTANT_LLM_API_KEY` | | 空 |

---

## 15. 开发分期

| 阶段 | 交付 | 依赖 |
|------|------|------|
| **A1** | DB 三表 + `/assistant/open` + GET messages | schema |
| **A2** | 悬浮球 + 抽屉 + 登录门控 | A1, 微信登录 |
| **A3** | POST message + Mock 小宁（规则回复） | A2 |
| **A4** | 卡片渲染 + `/actions` 确认流 | A3 |
| **A5** | 设置页「与小宁的对话」历史列表 | A1 |
| **B1** | LLM Router + tool calling | A4, 各业务 tool |
| **B2** | SSE 流式 + 埋点 | B1 |
| **C1** | Admin 只读会话 + 人工回复 | 客诉 PRD |

**建议顺序：** A1 → A2 → A3 → A4，再并行接入 price-watch P4 / complaint C4。

---

## 16. 验收标准

1. 任意消费者页可见悬浮球（Admin/分享页除外）。  
2. 匿名用户点击 → 登录门控，**无法**发送消息。  
3. 微信登录后点击 → 半屏抽屉，**24h 内续聊**同一会话。  
4. 发送「你好」→ 用户消息与 assistant 回复 **均入库**，刷新后历史仍在。  
5. 从在售页带 `product_id` 打开 → 小宁首句能提到该商品（Mock 或 LLM 读 context）。  
6. 老年版：悬浮球 56px，快捷按钮 ≤3。  
7. 点「新对话」→ 旧 session archived，新 session active，互不影响。  
8. 价格/客诉通知点击 → 打开小宁并带上 `watch_id` / `ticket_id` context。  
9. 重复 `client_message_id` 不 duplicate 消息。  
10. 设置页可查看会话列表并进入历史（A5）。

---

## 17. 待确认项

| # | 问题 | 本文档采用 |
|---|------|-----------|
| 1 | 抽屉默认半屏高度 | **75vh** |
| 2 | 续聊窗口 | **24 小时** |
| 3 | 单 active 会话 | **是** |
| 4 | system 上下文消息是否展示 | **不展示** |
| 5 | 老年版默认全屏 | **是** |

---

## 18. 与现有代码复用

| 现有模块 | 复用 |
|---------|------|
| `requireAuth` / `auth_sessions` | 助手 API 鉴权 |
| `UserContext.isWechatLoggedIn` | 门控 |
| `notifications` + `link_path` | 深链打开小宁 |
| `analytics_events` | 助手埋点 |
| 微信 UI `#07c160` / `mp-*` 组件 | 抽屉样式 |
| `ConsumerLayout` + `hideNav` | 悬浮球挂载 |

---

**文档维护：** 实现 LLM 或小程序壳时，更新 §7.3 流式协议与 §9 组件路径。
