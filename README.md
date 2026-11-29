# 孢子堆肥网络

社区堆肥协作网络的 Web App，电脑端和手机端共用一套响应式页面。

- 地图上找堆肥站和伙伴商户，看站点肥力和全网荣誉榜
- 「记一笔」记录每次投递，累积肥力
- 动态（活动、近况）、社区（科普、各地活动、任务、问答）
- 主理人、专家、管理员工作台，站点资料卡审核
- Semi 账号登录
- 接入稻米社区：管理员把活动、任务、近况发布到稻米社区；稻米积分兑换肥力

## 本机运行

需要 Node.js 22。

```bash
npm install
cp .env.example .env     # 默认配置使用模拟的 Semi / 稻米服务，不需要任何凭据
npm run dev
```

打开 <http://localhost:5173>。第一次启动会自动导入示例数据。

没有填 Semi 凭据时，登录会进入模拟的 Semi 登录页，可以直接选一个示例用户：

| 示例用户 | 角色 |
|---|---|
| 示例·阿木 | 管理员 |
| 示例·老周 | 主理人（喜洲主站、才村站、山丘咖啡） |
| 示例·陈姐 | 专家 |
| 示例·小满 等 | 成员 |

在 `.env` 里填了 `SEMI_CLIENT_ID` 和 `SEMI_CLIENT_SECRET` 之后，登录走真实的 Semi（Semi 应用的回调地址要登记为 `http://localhost:5173/auth/semi/callback`），示例用户就不能直接登录了。这时 `DEMO_MODE=1` 下可以在「我的」页用身份切换体验主理人、专家、管理员；稻米没填凭据的部分仍然用模拟。

常用命令：

| 命令 | 作用 |
|---|---|
| `npm run dev` | 同时启动后端（8787）和前端（5173） |
| `npm test` | 运行后端自动化测试 |
| `npm run seed` | 清空数据库并重新导入示例数据 |
| `npm run build` | 构建前端到 `web/dist` |
| `npm start` | 启动后端；`web/dist` 存在时同时托管前端 |

## 目录

```
web/          前端：Vite + React + TypeScript
server/       后端：Node + Hono + SQLite（Drizzle ORM）
design/       Claude Design 设计稿，界面的唯一标准
docs/         文档
seed/         示例数据来源（旧小程序的种子数据）
miniprogram/  旧微信小程序前端，没有接入新后端，仅保留备查
```

## 文档

| 文档 | 内容 |
|---|---|
| [docs/PRD.md](docs/PRD.md) | 产品需求：角色、功能清单、业务规则、权限矩阵 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构：技术选型、鉴权、稻米接入、部署 |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | 数据模型与旧数据迁移对照 |
| [docs/API.md](docs/API.md) | 接口文档 |
| [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md) | 需要你提供的凭据、稻米接入的限制、待确认的规则 |
| [docs/TASKS.md](docs/TASKS.md) / [docs/PROGRESS.md](docs/PROGRESS.md) | 任务清单与进度 |
| [SETUP.md](SETUP.md) | 上线清单：申请凭据、配置、部署 |
| [web/CONVENTIONS.md](web/CONVENTIONS.md) | 前端还原设计稿的约定 |

## 上线

见 [SETUP.md](SETUP.md)。要点：

1. 准备一个 HTTPS 域名。
2. 申请 Semi 应用、稻米 OAuth 客户端、稻米积分支付应用三组凭据，填进 `.env`。
3. 把 `MOCK_PROVIDERS` 和 `DEMO_MODE` 设为 `0`，用 `ADMIN_SEMI_SUBS` 指定第一个管理员。
4. `docker build -t composting .`，运行时挂载 `/app/data` 卷。

## 核心规则

- 积分只有「肥力」一种。每次投递 +1，同一人、同一站、同一天只计一次。
- 站点肥力是常驻该站成员的肥力之和；伙伴商户单列统计。
- 稻米兑换得到的肥力计入个人肥力和流水，不计入荣誉榜、站点肥力、徽章、热力图。默认 1 稻米 = 50 肥力，管理员可改。
- 任务回报只能是肥力或伙伴权益；任务、本地活动、站点资料卡、留言都是先审后发。
- 所有权限在服务端校验。
