# 厚宁生活超市 · 会员服务 MVP

[![CI](https://github.com/ancleking-ai/houning-app-mvp/actions/workflows/ci.yml/badge.svg)](https://github.com/ancleking-ai/houning-app-mvp/actions/workflows/ci.yml)

社区连锁超市会员 Web 应用 MVP：今日推荐菜谱、购物清单（按货架分区）、家庭人数份量换算、快手菜专区。

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React 18 + Vite + Tailwind CSS + React Router |
| 后端 | Node.js + Express |
| 数据库 | SQLite（better-sqlite3 + 手写 SQL） |

## 项目结构

```
houning-app-mvp/
├── seed_data/                 # CSV 种子数据
│   ├── recipes.csv            # 25 条菜谱
│   ├── products.csv           # 60 条商品
│   └── recipe_ingredients.csv # 104 条关联
├── client/                    # React 前端（端口 5173）
│   └── src/
│       ├── api/               # API 封装
│       ├── components/        # 通用组件
│       ├── context/           # 用户 Context
│       ├── hooks/             # 购物清单 session 状态
│       └── pages/             # 5 个页面
├── server/                    # Express 后端（端口 3001）
│   └── src/
│       ├── db/                # schema、seed、连接
│       ├── routes/            # REST 路由
│       └── services/          # 业务逻辑
└── package.json               # monorepo 根脚本
```

## 本地启动

### 环境要求

- **Node.js 20–22 LTS**（推荐 **22**，见项目根目录 `.nvmrc`）
- npm 9+

> **Windows 用户：** Node **24** 往往没有 `better-sqlite3` 预编译包，需安装 Visual Studio Build Tools 才能本地编译。  
> 若 `npm run fix:native` 失败，请改用 **Node 22 LTS** 后重试（最简单可靠）。

### 1. 安装依赖

```bash
cd houning-app-mvp
npm install
```

### 2. 初始化数据库（首次或 CSV 更新后）

```bash
npm run seed
```

成功输出应包含：`recipes: 25`、`products: 60`、`recipe_ingredients: 104`、`Verification passed.`

数据库文件：`server/data/houning.db`

### 3. 启动（开发模式）

**推荐（一条命令，先启后端再启前端，避免 API 500）：**

```bash
npm run dev
```

等价于 `npm run dev:all`。脚本会等待 `http://127.0.0.1:3001/health` 就绪后再启动 Vite。

**分开启动（两个终端）：**

```bash
# 终端 1 — 后端（必须先有，端口 3001）
npm run dev:server

# 终端 2 — 前端（端口 5173）
npm run dev:client
```

> 若只开了 `dev:client` 而没有 `dev:server`，页面会显示「加载失败」，控制台出现 `/api/v1/*` 500 或 proxy error。

> 若只开了 `dev:server` 而访问 **http://localhost:5173**，浏览器会 **ERR_CONNECTION_REFUSED**。  
> 请再开一个终端运行 `npm run dev:client`，或改用 **`npm run dev`** 一条命令启动前后端。

API 地址：http://localhost:3001  
健康检查：http://localhost:3001/health

### 提交前检查（CI 同款）

```bash
npm run check
```

包含：server/client TypeScript 编译检查 + 推荐引擎 fixture 验收（8 条，内存数据库，无需 `houning.db`）。

## 稳定交付（试点演示）

**推荐流程：** 不依赖 Vite 5173，单端口对外演示，适合内网或门店 iPad。

```bash
npm install
npm run seed          # 首次必做
npm run release       # check + build，与 CI 同款门禁
npm run demo          # 构建 + 生产启动 + 冒烟检查
```

`npm run demo` 成功后访问 **http://localhost:3001**（会员端与 API 同端口）。

另开终端可再次验证：

```bash
npm run smoke
```

| 入口 | 地址 | 说明 |
|------|------|------|
| 会员端 | http://localhost:3001 | 生产模式，无需 5173 |
| 店长后台 | http://localhost:3001/admin/login | 默认口令见 `.env` 中 `ADMIN_TOKEN`（开发默认 `houning-admin-dev`） |
| 推荐调试 | http://localhost:3001/admin/recommend-debug | 对照 fixture 场景 |
| 健康检查 | http://localhost:3001/health | `db: true` 且 `products > 0` |

**试点环境变量（复制 `.env.example` → `.env`）：**

| 变量 | 建议 |
|------|------|
| `ADMIN_TOKEN` | 演示前改为强口令 |
| `POS_PILOT_STORE_ID` | 试点门店 ID |
| `POS_CASHIER_TOKEN` | 收银台核销口令 |

**常见模式对照：**

| 场景 | 命令 | 访问 |
|------|------|------|
| 日常开发 | `npm run dev` | http://localhost:5173 |
| 试点演示 / 内网部署 | `npm run demo` 或 `npm run release && npm run start` | http://localhost:3001 |
| 提交 / 发版前 | `npm run release` | — |

### 4. 浏览器访问

> 开发环境下，Vite 将 `/api` 代理到后端。默认 `http://localhost:3001`。  
> 若后端用了其他端口（如 3002），在 [`client/.env.development`](client/.env.development) 设置：  
> `VITE_DEV_API_TARGET=http://localhost:3002`  
> **修改后需重启 `npm run dev:client`。**

### 5. 生产模式（单端口部署）

适合演示或内网部署，前后端共用 **3001** 端口：

```bash
npm run build    # 构建前端到 client/dist
npm run seed     # 若尚未初始化数据库
npm run start    # 启动生产服务
```

浏览器访问：**http://localhost:3001**

环境变量（可选，见 `.env.example`）：

| 变量 | 说明 | 默认 |
|------|------|------|
| `PORT` | 服务端口 | `3001` |
| `NODE_ENV` | `production` 时托管前端静态资源 | start 脚本自动设置 |
| `SERVE_STATIC` | 开发时强制托管 `client/dist` | 未设置 |
| `POS_PILOT_STORE_ID` | 试点门店 ID | `STORE-PILOT-001` |
| `WECHAT_APP_ID` / `WECHAT_APP_SECRET` | 微信小程序登录 | 未设置（mock） |
| `POS_API_BASE_URL` / `POS_API_KEY` | 真实 POS 会员 API | 未设置（mock） |

### 开发 vs 生产

| 模式 | 命令 | 前端 | 后端 |
|------|------|------|------|
| 开发 | `dev:server` + `dev:client` | :5173（Vite 热更新） | :3001 |
| 生产 | `build` + `start` | :3001（Express 托管） | :3001 |

## 核心用户路径

### 购后路径（超市服务后置 · 主推）

1. **首页 / 分类** → 挑选商品加入 **购物车**
2. **购物车** →「完成采购 · 看拿手菜」→ 结算成功动画
3. **购后推荐** → 按已购商品 API 匹配菜谱；**小宁**自动推送首推菜 + 页内「问小宁」入口
4. **菜谱详情（购后）** → 已购食材高亮、跟做步骤 → 可选 **晒图到广场**

### 购前路径（计划性采购）

1. **菜谱**（首页快捷入口）→ 选菜 → **做菜清单** → 按货架汇总
2. **按清单去选购** → 预填购物车 → 在售/分类对照采购 → 完成采购 → 购后推荐

### 底部导航（家庭版 · 4 Tab）

| Tab | 路由 | 说明 |
|-----|------|------|
| 首页 | `/` | 拼多多风 feed、秒杀、快捷入口 |
| 分类 | `/categories` | 左侧货架 + 右侧商品 |
| 购物车 | `/cart` | 结算后跳转购后推荐 |
| 我的 | `/settings` | 会员、健康偏好、家庭关怀 |

老年版为 3 Tab：首页 / 清单 / 我的。

## 已实现功能

- **拼多多风 UI**：主色 `#e02e24`、双列商品 feed、底部购物车条、红色渐变按钮（C 端）；店长 Admin 仍为绿色主题便于区分
- **超市在售首页**：搜索、限时秒杀、猜你喜欢双列 feed、快捷入口（含购后推荐）
- **商品分类页**：`/categories` 左侧货架导航 + 右侧商品列表
- **购物车与购后链路**：完成采购 → 匹配拿手菜 → 小宁推送 / 晒图引导；采购完成后首页底栏变为「看拿手菜」
- **小宁助手**：微信式输入（语音/相册）、购后自动推荐首推菜谱、购后页常驻「问小宁」入口
- **做菜清单**：按货架汇总食材用量，显示单价、小计与参考合计
- **菜谱详情**：分步做法、加入购物清单
- **购物清单**：按超市货架分区展示，支持多菜谱合并、家庭人数换算
- **快手菜专区**：筛选含「快手菜」或「预制菜」标签的菜谱
- **家庭设置**：1–8 人步进器，同步后端用户表
- **匿名用户**：localStorage 持久化 `user_id`，无需登录
- **特价标识**：清单中特价商品红色「特价」角标
- **移动端适配**：375px 宽度优化、底部导航安全区、大字号 UI
- **家庭关怀**：创建/加入家庭组（6 位邀请码）、关怀账号远程调整成员用餐人数、查看成员购物清单
- **购物清单持久化**：已选菜谱同步到服务端（跨设备可见；关怀账号可查看）
- **模拟库存/特价同步**：服务端定时刷新 `is_on_sale`（模拟 POS），首页展示特价商品与更新时间
- **老年版 UI**：设置中切换家庭版/老年版，更大字号、高对比度、底部简化为 3 个入口
- **健康偏好标签**：设置页多选低盐/低糖/控脂/清淡，购后菜谱推荐按偏好加权排序；推荐页可「仅看符合偏好」筛选，详情页高亮匹配标签
- **商品搜索**：在售页按名称/分类模糊搜索，支持拼音（如 `zhu` → 猪），高亮匹配词，快速定位到货架
- **菜谱封面图**：25 道菜谱 SVG 封面，列表/详情页展示，无图时自动降级
- **清单推送通知**：家庭成员更新做菜清单、完成采购时推送给关怀账号；关怀账号调整用餐人数时通知成员；应用内通知中心 + 浏览器通知 + 模拟微信模板消息（服务端日志）
- **微信小程序风格 UI（内页组件）**：#f4f4f4 页面底、白底圆角 cell 分组、顶部红色标题栏 + 底部 TabBar
- **微信登录（Mock/真实）**：设置页一键登录；自动合并当前匿名用户的清单与家庭组；Bearer Session 鉴权
- **POS 会员打通（试点店 Mock）**：绑定手机号/会员卡号 → 同步会员等级、积分与近 3 笔门店消费记录
- **购前路径**：`/recipes` 选菜谱 → 做菜清单 →「按清单去选购」预填采购篮 → 在售对照采购
- **一周饮食计划**：`/meal-plan` 省时 / 健康 / 孩子爱吃三种模式，生成 7 天菜谱并一键写入清单
- **广场（Phase A/B/C/D）**：发布、Feed、点赞、收藏、评论；Admin 下架、购后引导、我的晒菜；称号榜单、App 券码；同款清单、分享 H5、广场埋点、晒菜互动通知；POS 券码核销与积分同步
- **广场（Phase E）**：跟做 Tab（按菜谱聚合晒菜）、跟做详情页；Admin 广场转化漏斗、跟做热门菜洞察
- **广场（Phase F）**：冷启动示范晒菜（`npm run seed` 或 Admin 一键导入）；Feed / 跟做 Tab 开箱即有内容
- **行为埋点**：页面浏览、加购、清单生成、清单转采购、完成采购；**我的** 可查看近 7 日转化漏斗
- **店长 Admin（极简）**：`/admin` 商品特价/改价、菜谱编辑、转化概览、手动 POS 特价同步

## 店长 Admin

访问：**http://localhost:5173/admin/login**

| 功能 | 说明 |
|------|------|
| 概览 | 近 7/14/30 日漏斗、转化率、每日事件图 + 手动触发特价同步 |
| 商品 | 改价、原价、特价开关、名称、货架、**新增/删除**、**上传图片** |
| 菜谱 | 编辑名称、标签、健康标签、做法；**新增/删除**；**编辑食材关联**、**上传封面** |
| 导入 | **CSV 批量导入**商品 / 菜谱 / 食材关联 |
| 数据 | **搜索无结果词**、热门菜谱、**目录健康检查** |
| 会员 | 注册用户 / 微信 / POS 绑定统计，**门店消费记录** |

**口令：** 服务端 `.env` 中 `ADMIN_TOKEN`（开发默认 `houning-admin-dev`，见 `.env.example`）

API：`/api/v1/admin/*`，请求头 `X-Admin-Token: <口令>`

## 暂未实现（V2 方向）

- 批量导入 Excel / 图片 ZIP
- 真实微信订阅消息（模板消息接口已预留，mock 登录后 touser 使用 openid）
- 真实 POS 交易回写（当前 mock 会员 + 模拟消费；配置 `POS_API_*` 后可对接）
- 节气菜 / 个性化推荐算法

## API 概览

Base URL: `/api/v1`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/recipes/recommendations` | 今日推荐（浏览用） |
| POST | `/recipes/recommendations/by-products` | **购后推荐**（body: `product_ids`, `limit?`, `health_preferences?`） |
| POST | `/shopping-list/cart/complete` | 完成采购并返回匹配菜谱（body: `user_id`, `limit?`） |
| GET | `/shopping-list/cart?user_id=` | 购物车商品与 `purchase_completed_at` |
| PUT | `/shopping-list/cart` | 保存购物车商品 ID |
| POST | `/shopping-list/cart/reset` | 开始新一轮采购 |
| POST | `/meal-plans/generate` | 生成一周饮食计划（body: `mode`, `days?`, `health_preferences?`） |
| GET | `/recipes?tag=快手菜` | 菜谱列表 / 筛选 |
| GET | `/recipes/:id` | 菜谱详情 |
| POST | `/shopping-list/generate` | 生成购物清单 |
| GET | `/shopping-list/saved?user_id=` | 读取已选菜谱（关怀账号加 `actor_user_id`） |
| PUT | `/shopping-list/saved` | 保存已选菜谱 |
| GET | `/products` | 全部商品（按货架分组）；`?q=` 模糊搜索 |
| GET | `/products/on-sale` | 特价商品 |
| POST | `/households` | 创建家庭组 |
| POST | `/households/join` | 加入家庭组 |
| GET | `/households/mine?user_id=` | 查询我的家庭组 |
| POST | `/households/leave` | 退出家庭组 |
| PATCH | `/households/members/:id/family-size` | 关怀账号代设用餐人数 |
| GET | `/inventory/status` | 特价同步状态与当前特价商品 |
| POST | `/inventory/sync` | 手动触发模拟 POS 同步 |
| POST | `/users` | 创建匿名用户 |
| GET | `/users/health-tags` | 可选健康标签列表 |
| GET | `/users/:id` | 查询用户（含 `health_preferences`） |
| PATCH | `/users/:id` | 更新家庭人数 / 界面版本 / 健康偏好 / 清单推送开关 |
| GET | `/notifications?user_id=` | 通知列表（含未读数） |
| POST | `/notifications/:id/read` | 标记单条已读 |
| POST | `/notifications/read-all` | 全部已读 |
| GET | `/auth/status` | 微信登录模式（mock / live） |
| POST | `/auth/wechat/login` | 微信登录（body: `code`, 可选 `merge_user_id`） |
| GET | `/auth/me` | 当前登录用户（需 Bearer） |
| POST | `/auth/logout` | 退出登录（需 Bearer） |
| GET | `/members/pos/status` | POS 对接模式与试点店 ID |
| GET | `/members/pos/demo-members` | Mock 演示会员列表（开发） |
| POST | `/members/pos/bind` | 绑定超市会员（需 Bearer；`phone` 或 `member_card_no`） |
| GET | `/members/pos/purchases` | 门店消费记录（需 Bearer） |
| POST | `/analytics/events` | 上报埋点（单条或 `{ events: [] }` 批量） |
| GET | `/analytics/summary?days=7` | 近 N 日漏斗汇总 |
| GET | `/admin/status` | Admin 是否已配置口令 |
| POST | `/admin/verify` | 验证口令（body: `{ token }`） |
| GET | `/admin/dashboard?days=7` | 概览（需 X-Admin-Token） |
| GET | `/admin/insights?days=7` | 搜索报表 + 目录健康 |
| GET | `/admin/members` | 会员列表与统计 |
| GET | `/admin/members/:userId/purchases` | 会员 POS 消费记录 |
| GET/PATCH | `/admin/products`, `/admin/products/:id` | 商品列表 / 更新 |
| POST/DELETE | `/admin/products`, `/admin/products/:id` | 新增 / 删除商品 |
| GET/PATCH | `/admin/recipes`, `/admin/recipes/:id` | 菜谱列表 / 更新 |
| POST/DELETE | `/admin/recipes`, `/admin/recipes/:id` | 新增 / 删除菜谱 |
| PUT | `/admin/recipes/:id/ingredients` | 替换菜谱食材关联 |
| POST | `/admin/products/:id/image` | 上传商品图（body: `{ image_base64, content_type }`） |
| POST | `/admin/recipes/:id/image` | 上传菜谱封面 |
| POST | `/admin/import/products` | CSV 导入商品（body: `{ csv, upsert? }`） |
| POST | `/admin/import/recipes` | CSV 导入菜谱 |
| POST | `/admin/import/recipe-ingredients` | CSV 导入食材（body: `{ csv, mode?: upsert|replace }`） |
| GET | `/admin/meta` | 货架分区、下一个 ID、CSV 模板 |
| POST | `/admin/inventory/sync` | 手动特价同步 |

## 核心走查路径

### 购后路径（主推 · 含小宁）

1. **首页**或**分类** → 加购若干商品 → 底部条「去结算」
2. **购物车** →「完成采购 · 看拿手菜」→ 观看结算成功动画 → 进入 **购后推荐**
3. 已微信登录：约 1.4 秒后 **小宁** 自动打开并推送首推菜谱；页内也可随时点 **问小宁**
4. 点「先看推荐：XXX」→ 详情页查看 **已买到** 食材标注 → 跟做 →「去晒图」
5. **开始新一轮采购** 可清空状态；首页「购后推荐」快捷入口在采购完成后显示红点

### 购前路径

1. **首页快捷入口「菜谱」** → `/recipes` 浏览推荐 → 详情 → **加入做菜清单**
2. **做菜清单** → 货架分区用量 → **按清单去选购**（预填购物车）
3. **首页 / 分类** 对照选购 → **购物车** → **完成采购** → **购后推荐**

### 微信登录 + POS 会员走查

1. **我的** → **会员账号** → 点击「登录」（开发环境为 mock 微信）
2. 页面底部应显示微信昵称；再填入演示会员手机号 `13800001234` 或卡号 `HN20240001`
3. 点击「绑定超市会员」→ 应显示金卡、积分与最近门店消费
4. 服务端控制台 mock 微信消息的 `touser` 应为 `oMock_...` 而非内部 user_id

### 家庭关怀走查（需两个浏览器/无痕窗口模拟两人）

1. **窗口 A（父母）**：设置 → 创建家庭组 → 记下 6 位邀请码 → 称呼填「妈妈」
2. **窗口 B（子女）**：设置 → 输入邀请码 → 选「我是子女（关怀）」→ 称呼填「儿子」
3. **窗口 A**：首页加菜谱到清单
4. **窗口 B**：设置 → 成员列表 →「查看 TA 的购物清单」→ 应看到相同菜谱
5. **窗口 B**：为「妈妈」调整用餐人数 → 清单份量随之变化；**妈妈** 应收到通知

### 清单推送走查

1. **窗口 A（父母）** 与 **窗口 B（子女/关怀）** 加入同一家庭组
2. **窗口 B**：**我的** → 开启「清单推送」→ 可选「开启浏览器通知」
3. **窗口 A**：加入菜谱到 **做菜清单**，或 **完成采购**
4. **窗口 B**：「我的」Tab 出现红点 → **通知中心** 可见新消息；服务端控制台可见 `[Mock WeChat] 模板消息已发送`
5. 点击通知 → 跳转到父母的清单页

## 数据说明

种子数据来自 `seed_data/` 三个 CSV，字段名与数据库表一一对应。

**特价说明：** `npm run seed` 会写入 CSV 中的初始 `is_on_sale`；**服务启动后会立即执行一次模拟 POS 同步**，并按 `INVENTORY_SYNC_INTERVAL_MS`（默认 1 小时）定时刷新。首页「今日特价」与「今日推荐」均读取数据库中的最新特价状态。

## 商品真实图片（本地静态文件）

将照片放入 **`client/public/products/`**，文件名与商品 ID 一致：

| 文件名示例 | 商品 |
|-----------|------|
| `P001.jpg` | 大白菜 |
| `P003.webp` | 西红柿 |
| `P022.png` | 牛肉 |

支持扩展名：`.jpg` / `.jpeg` / `.webp` / `.png`（建议 400×300 左右）。

**批量下载演示图（可选）：**

```bash
npm run download:product-photos   # 从 Picsum 下载 60 张演示摄影图
npm run sync:product-images       # 写入数据库 image_url
```

**生效步骤：**

1. 复制图片到 `client/public/products/`
2. 重启后端（自动扫描并写入 `image_url`），或执行：
   ```bash
   npm run sync:product-images
   ```
3. 刷新首页

未放置照片的 SKU 仍显示 SVG 插画。完整 ID 列表见 `seed_data/products.csv`。

## 故障排除

### 首页 / API 返回 500 或「加载失败」

**最常见原因：** 只启动了前端，或 3001 上跑着**旧版本后端**（`/health` 无 `db: true`）。

```powershell
npm run stop:dev
npm run fix:native
npm run dev
```

### 我的页 / 用户 API 返回 500（后端已启动）

通常是 **后端未重启** 或 **数据库未迁移**（新增了微信登录、埋点等表/字段），而浏览器仍带着旧的登录 token。

**推荐修复步骤（按顺序）：**

```powershell
# 1. 停止占用 3001 端口的旧 node 进程
netstat -ano | findstr :3001
taskkill /PID <pid> /F

# 2. 迁移数据库（不会清空菜谱/商品）
cd d:\an\houning-app-mvp
npm run seed

# 3. 重启后端 + 前端
npm run dev:server
npm run dev:client
```

浏览器 **硬刷新**（Ctrl+Shift+R）。若仍失败：开发者工具 → Application → Local Storage → 删除 `session_token` 和 `user_id`，再刷新。

### `better-sqlite3` 与 Node.js 版本不匹配 / rebuild 报 EBUSY、EPERM

**现象：** 启动报 `better-sqlite3 与当前 Node 版本不匹配`，或 `rebuild:native` 报 `EBUSY` / `EPERM`（文件被占用）。

**原因：** 切换 Node 版本后原生模块未重编；或 3001/5173 上仍有旧 node 进程（含 Vite、tsx）锁住 `.node` 文件。

**一条命令修复（推荐）：**

```powershell
cd d:\an\houning-app-mvp
npm run fix:native
npm run seed
npm run dev
```

`fix:native` 会自动：结束占用 **3001 / 5173** 的进程 → 重建 `better-sqlite3` → 验证能否加载。

若仍失败，先关掉 Cursor 里所有终端和 `npm run dev`，再执行 `npm run fix:native`。

**仅停止开发服务（不重建）：**

```powershell
npm run stop:dev
```

### 端口 3001 已被占用（`EADDRINUSE`）

通常是之前启动的 `dev:server` 或 `start` 没有关闭。

```powershell
# 查看占用 3001 的进程 PID
netstat -ano | findstr :3001

# 结束该进程（将 <pid> 替换为上一步最后一列数字）
taskkill /PID <pid> /F

# 然后重新启动
npm run start
```

或临时换端口：

```powershell
$env:PORT=3002; npm run start
# 访问 http://localhost:3002
```
