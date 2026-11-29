# 孢子堆肥网络 · 架构文档

## 1. 总览

```
浏览器（React SPA，响应式）
   │  同源 /api/*、/auth/*、/uploads/*（HttpOnly 会话 cookie）
   ▼
Node 服务（Hono）
   ├─ 路由层：鉴权中间件、角色校验、参数校验（zod）
   ├─ 业务层：计分、状态机、可见性、兑换、稻米发布
   ├─ SQLite（Drizzle ORM）   data/app.db
   ├─ 文件存储               data/uploads/
   └─ 外部服务
        ├─ Semi OAuth        www.semi.im / api.semi.im
        └─ 稻米（xjdao）      xjdao.net：OAuth、/v1/posts、/v1/payment-intents
```

仓库结构：

```
composting-network/
├─ web/            前端（Vite + React + TypeScript）
├─ server/         后端（Node 22 + Hono + SQLite）
│  ├─ src/routes/      接口
│  ├─ src/services/    业务规则
│  ├─ src/integrations/ Semi、稻米客户端
│  ├─ src/mock/        模拟 Semi / 稻米服务（仅 MOCK_PROVIDERS=1）
│  ├─ src/db/          表结构、迁移、种子导入
│  └─ test/            自动化测试
├─ design/         设计稿（界面标准）
├─ docs/           文档
├─ seed/           旧种子数据（导入来源）
└─ miniprogram/    旧微信小程序前端（未接入新后端，保留备查）
```

## 2. 技术选型

### 后端：独立后端，不复用微信云开发

| 方案 | 优点 | 问题 | 结论 |
|---|---|---|---|
| 复用微信云开发（云函数 + 云数据库） | 已有 21 个云函数 | 身份只认微信 openid，承载不了 Semi 登录；从未接通云环境；数据模型有坑、段，和设计稿不符 | 不采用，已删除 |
| **Node + Hono + SQLite（自托管）** | 本机一条命令能跑；单容器部署；SQL 关系模型适合排行和统计；Drizzle 可换 PostgreSQL | 单机，需自己备份数据文件 | **采用** |
| Cloudflare Workers + D1 | 免运维 | 国内访问不稳定；需要账号授权 | 备选 |

将来小程序若要恢复，可以直接调用同一套 HTTP 接口，再增加一种登录方式（账号表按 `(issuer, sub)` 标识用户，可并存多种身份来源）。

### 前端

- Vite + React 18 + TypeScript + React Router + TanStack Query。
- 样式：直接沿用设计稿的 CSS。21 个 Web 页面共用的外壳样式抽成 `web/src/styles/shell.css`，各页面自己的样式按页放在同名 CSS 文件里，类名保持与设计稿一致，方便逐页对照。
- 字体：Noto Serif SC（标题）、Material Symbols Outlined（图标）。
- 地图：Leaflet，瓦片地址由环境变量 `VITE_MAP_TILE_URL` 配置。

## 3. 鉴权

### Semi 登录

Authorization Code + PKCE S256 + 服务端 client secret（`client_secret_post`）。端点手工配置，不用 OIDC discovery（Semi 的 discovery 里 authorize 地址不是浏览器同意页，token 响应也没有 `id_token`）。

1. `GET /auth/semi/start?next=/record`：生成 `state` 和 PKCE verifier，存入 `oauth_states` 表（10 分钟有效、一次性），同时把 state 写进 HttpOnly cookie 绑定浏览器；303 跳到 `{SEMI_FRONTEND_URL}/oauth/authorize`，scope 为 `openid profile`。
2. `GET /auth/semi/callback`：
   - 拒绝重复参数；校验 state 与 cookie 一致、未过期、未用过，然后立刻标记已用。
   - 用户拒绝授权（`error=access_denied`）时回登录页。
   - `POST {SEMI_ISSUER}/oauth/token` 换码（表单，8 秒超时，不跟随重定向）。
   - `GET {SEMI_ISSUER}/oauth/userinfo` 取 `sub`（字符串或整数，统一成字符串）、`handle`、`phone`、`phone_verified`。
   - 以 `(issuer, sub)` 查找或创建用户，建立会话，跳回 `next`（只允许站内相对路径）。

### 会话

- `sessions` 表保存会话令牌的 SHA-256 摘要；cookie `sid` 为 HttpOnly、SameSite=Lax、生产环境 Secure。
- 有效期 90 天，剩余不足 60 天时访问即续期（滑动），实现「只登录一次」。
- 修改类请求校验 `Origin` 与站点一致，防 CSRF。

### 角色

`users.role` 为 `member / host / expert / admin`。主理人的站点范围由 `stations.host_id` 决定。所有校验在服务端中间件和业务层完成。演示用的「身份切换」只在 `DEMO_MODE=1` 时开放。

## 4. 稻米接入

稻米（xjdao）与 Semi 是两套账号。

### 发布到稻米社区（管理员）

1. 管理员点「发布」。服务端检查当前会话里是否有未过期的稻米 access token（有效期 900 秒，没有刷新令牌）。
2. 没有就走稻米 OAuth：`GET /auth/rice/start` → `{RICE_URL}/oauth/authorize`（scope `identity profile posts:write`，同样 state + PKCE）→ `GET /auth/rice/callback` → `POST {RICE_URL}/api/oauth/token` → 核对返回的 scope 含 `posts:write` → `GET /api/oauth/userinfo` 记下稻米账号。
3. `POST {RICE_URL}/v1/posts`，请求头 `Idempotency-Key: <类型>-<id>`，正文为 `{text, article:{url,title,description}}`。`article.url` 是 `{PUBLIC_BASE_URL}` 下的公开详情页。
4. 超时或 429/503 用同一个幂等键重试；成功后把 `post_url`、`uri`、`cid` 存入 `rice_publications`。同一条内容只能发布一次。

### 稻米兑换肥力

```
用户 → POST /api/exchange/orders {riceAmount}
        服务端建本地订单（pending）
        → POST {RICE_URL}/v1/payment-intents  {external_order_id, amount:"<整数字符串>"}
        ← checkout_url（校验 origin 与 /point-checkout/ 前缀）
用户 → 稻米收银台付款 → 点「返回应用」
     → GET /exchange/return?rice_order_id=…
        服务端 GET /v1/payment-intents/{id}
        核对 id、external_order_id、point_id、amount、status=succeeded、transaction_id
        事务内：订单置为 succeeded + 写入肥力流水（source=exchange）
     → 跳回 /mine
```

- 稻米没有 webhook。服务端另有后台任务，对 pending 订单按退避间隔查询，直到成功或过期（订单创建 30 分钟后过期）。
- 入账只发生一次：订单状态从 `pending` 到 `succeeded` 用条件更新，流水表对 `(source, ref_id)` 有唯一约束。
- 兑换比例存 `settings.rice_rate`，下单时把当时的比例写进订单。

### 模拟服务

`MOCK_PROVIDERS=1` 时，服务端在 `/mock/semi/*` 和 `/mock/rice/*` 挂载与文档形状一致的模拟实现（同意页可选示例用户、收银台可点付款或取消），本机开发和自动化测试都用它。正式环境不设这个变量。

## 5. 数据与文件

- SQLite 单文件 `data/app.db`，WAL 模式。表结构见 `DATA_MODEL.md`。迁移文件由 drizzle-kit 生成，服务启动时自动执行。
- 上传：`POST /api/uploads`，只接受 JPEG / PNG / WebP，单张 ≤ 5 MB，文件名用随机 ID，存 `data/uploads/`，由服务端静态托管。存储封装在 `server/src/services/storage.ts`，以后可换对象存储。

## 6. 地图与定位

- 站点和商户有经纬度。前端用浏览器 Geolocation 取当前位置；距离在服务端或前端用 Haversine 公式计算。
- 用户拒绝定位时：记一笔不自动选站，需手动选；社区活动默认显示「全部」。

## 7. 部署

- `npm run build` 产出 `web/dist`，服务端在生产模式下直接托管它，并对前端路由回退到 `index.html`。
- `Dockerfile`：`node:22-alpine`，挂载 `/app/data` 卷保存数据库和上传文件。
- 需要 HTTPS 域名（Semi 和稻米的回调地址都要求 HTTPS）。
- 环境变量见 `.env.example`。

## 8. 日志与监控

- 请求日志（方法、路径、状态码、耗时）输出到标准输出。
- 外部调用（Semi、稻米）失败时记录接口、状态码和错误码，不记录令牌和密钥。
- `GET /api/health` 返回服务与数据库状态，供探活。

## 9. 测试

- Vitest + 内存 SQLite，直接调用 Hono 应用（不占端口）。
- 外部服务用同一套模拟实现，通过注入的 `fetch` 接入。
- 覆盖范围见 `TASKS.md`。
