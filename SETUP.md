# 上线清单

本机运行见 [README.md](README.md)。这里是把 Web App 部署到正式环境要做的事。

## 1. 准备域名

需要一个 HTTPS 域名，下文记作 `https://你的域名`。Semi 和稻米的回调地址都要求 HTTPS，并且必须和登记时填写的完全一致（包括末尾斜杠）。

## 2. 申请三组凭据

### Semi 登录

1. 登录 Semi，打开 `https://www.semi.im/oauth/apps`，创建应用。
2. 回调地址填 `https://你的域名/auth/semi/callback`，scope 选 `openid` 和 `profile`。
3. 保存返回的 `client_id` 和 `client_secret`，填入 `SEMI_CLIENT_ID`、`SEMI_CLIENT_SECRET`。

### 稻米社区发布

1. 用稻米账号登录，打开 <https://xjdao.net/developer/oauth>。
2. 回调地址填 `https://你的域名/auth/rice/callback`，勾选「识别账号」「读取公开资料」「发布公开帖子」。
3. 保存 `client_id` 和只显示一次的 `client_secret`，填入 `RICE_CLIENT_ID`、`RICE_CLIENT_SECRET`。

### 稻米兑换肥力

1. 用收款的稻米账号登录，打开 <https://xjdao.net/developer/payments>。这个账号要先持有稻米积分资产。
2. 新建支付应用，选择稻米积分，返回地址填 `https://你的域名/exchange/return`。
3. 复制密钥填入 `RICE_PAYMENT_KEY`，卡片上的「积分 ID」填入 `RICE_POINT_ID`。

稻米接入文档把 `https://xjdao.net` 标为测试环境。正式环境地址如果不同，向稻米方确认后修改 `RICE_URL`、`RICE_API_URL`、`RICE_CHECKOUT_ORIGIN`。

## 3. 配置 .env

复制 `.env.example` 为 `.env`，除了上面的凭据，还要改：

| 变量 | 值 |
|---|---|
| `PUBLIC_BASE_URL` | `https://你的域名` |
| `MOCK_PROVIDERS` | `0` |
| `DEMO_MODE` | `0` |
| `ADMIN_SEMI_SUBS` | 第一个管理员的 Semi 账号标识（见下） |
| `MAP_TILE_URL` | 可选。国内访问建议换成国内地图服务的瓦片地址 |

**第一个管理员**：先让这个人用 Semi 登录一次，然后在数据库 `users` 表里查到他的 `semi_sub`，填进 `ADMIN_SEMI_SUBS` 后重启；他再次登录时会成为管理员。也可以直接把 `users.role` 改成 `admin`。主理人、专家的角色目前同样在数据库里指定（`users.role`，主理人还要设置 `stations.host_id`）。

## 4. 部署

```bash
docker build -t composting .
docker run -d --name composting \
  --env-file .env \
  -p 8787:8787 \
  -v composting-data:/app/data \
  composting
```

- 容器监听 8787 端口，前面放一个带 HTTPS 证书的反向代理（Nginx、Caddy 等），把域名转到这个端口。
- 数据库（SQLite）和上传的图片都在 `/app/data` 卷里，备份这个卷即可。
- 新库第一次启动会导入「示例·」开头的示例数据。正式运营前清掉示例数据，或者在导入前把 `server/src/db/seed.ts` 换成真实的站点数据。

不用 Docker 也可以：`npm ci && npm run build && npm start`。

## 5. 上线后验证

1. 打开首页，地图和站点列表能显示。
2. 点「记一笔」→ 跳到 Semi 授权 → 回到记一笔 → 提交成功，肥力 +1。
3. 管理员登录 → 我的 → 管理员工作台 → 稻米社区 →「稻米账号授权」→ 选一条活动发布 → 「查看帖子」能打开稻米社区的帖子。
4. 我的 → 稻米兑换 → 输入 1 → 跳到稻米收银台付款 → 点「返回应用」→ 肥力增加，记录里出现「稻米兑换」。

第 3、4 步在本项目里只用模拟服务验证过，没有连过真实的稻米环境，上线时请重点检查。

## 微信小程序

原来的微信云函数后端已经删除，登录方式统一为 Semi。`miniprogram/` 里的小程序前端没有接入新后端，只保留代码备查。
