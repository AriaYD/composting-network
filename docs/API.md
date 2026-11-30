# 孢子堆肥网络 · 接口文档

## 通用约定

- 基础路径：`/api`。OAuth 跳转类路由在 `/auth` 和 `/exchange` 下（浏览器直接访问，返回重定向）。
- 鉴权：HttpOnly cookie `sid`。「鉴权」一栏：公开 = 不需要登录；登录 = 任意已登录用户；其余为所需角色。
- 请求体和响应体都是 JSON（上传除外）。时间为毫秒时间戳，日期为北京时间 `YYYY-MM-DD`。
- 修改类请求（POST / PUT / PATCH / DELETE）校验 `Origin` 必须与站点同源。
- 成功：HTTP 200，直接返回数据对象。失败：对应状态码 + `{ "error": "<错误码>", "message": "<中文提示>" }`。

| 状态码 | 错误码 | 含义 |
|---|---|---|
| 400 | `bad_request` | 参数不合法，`message` 说明原因 |
| 401 | `unauthorized` | 未登录或会话过期 |
| 403 | `forbidden` | 角色或站点范围不允许 |
| 404 | `not_found` | 资源不存在，或因可见性不可查看 |
| 409 | `conflict` | 重复操作或状态冲突（各接口有更具体的错误码） |
| 502 | `upstream_error` | Semi 或稻米接口失败 |

- 分页：列表默认全量返回（数据量小）。流水类接口用 `?limit=`（默认 50，最大 200）和 `?before=<created_at>` 向前翻页，响应带 `nextBefore`（没有更多时为 `null`）。

### 公共类型

```ts
type UserRef = {            // 界面上出现的任何用户
  id: string | null         // null 表示不可点开（匿名，或仅本站可见而你不是本站成员）
  name: string              // 不可见时为「一位邻居」
  avatar: string            // 头像字
  color: string             // 头像底色
}
type Role = 'member' | 'host' | 'expert' | 'admin'
type Visibility = 'public' | 'station' | 'anonymous'
```

## 1. 登录与账号

### GET /auth/semi/start?next=<站内路径>

公开。303 跳转到 Semi 同意页。`next` 只接受以 `/` 开头的站内路径，默认 `/`。

### GET /auth/semi/callback

Semi 回调。成功后建立会话并 302 到 `next`；失败 302 到 `/login?error=<denied|state|exchange|userinfo>`。

### POST /api/auth/logout

登录。清除会话。返回 `{ ok: true }`。

### GET /api/me

公开。未登录返回 `{ user: null, config }`。

```json
{
  "user": {
    "id": "m_zhou", "nickname": "示例·老周", "avatar": "周", "color": "#2E4B34",
    "role": "host", "title": "", "visibility": "public",
    "phone": "138 **** 6721", "hasPhone": true,
    "stationId": "st_xizhou", "stationName": "示例·喜洲主站",
    "hostStationIds": ["st_xizhou", "st_caicun"], "partnerIds": [],
    "nfcBound": true, "joined": "2026-08"
  },
  "config": { "demoMode": true, "riceRate": 50, "riceEnabled": true, "mapTileUrl": "" }
}
```

### PATCH /api/me

登录。请求体可含 `nickname`（1–20 字）、`visibility`、`phone`（11 位数字）、`nfcBound`。返回同 `GET /api/me`。

### POST /api/demo/role

登录，且 `DEMO_MODE=1`。`{ "role": "admin" }`。把当前用户的角色改成指定值（演示用）。未开启演示模式返回 403。

## 2. 地图与站点

### GET /api/map

公开。

```json
{
  "items": [
    { "id": "st_xizhou", "type": "station", "name": "示例·喜洲主站", "area": "喜洲镇",
      "status": "running", "lat": 25.85, "lng": 100.13, "fertility": 33, "category": "" }
  ]
}
```

`fertility` 只有堆肥站有意义（常驻该站成员的排行肥力之和）。前端自行按类型筛选和搜索。

### GET /api/rank

公开。

```json
{
  "person": [ { "user": UserRef, "sub": "喜洲主站 · 主理人", "fertility": 15 } ],
  "partner": [ { "id": "pt_hill", "name": "示例·山丘咖啡", "sub": "大理古城 · 咖啡馆", "fertility": 12 } ]
}
```

个人榜不含管理员和匿名用户，取前 50。商户肥力 = 该商户名下投递的标准桶之和。

### GET /api/stations/:id

公开。堆肥站和伙伴商户共用。`?preview=1` 时返回草稿内容（仅该站主理人或管理员）。

```json
{
  "id": "st_xizhou", "type": "station", "name": "示例·喜洲主站", "area": "喜洲镇",
  "status": "running", "lat": 25.85, "lng": 100.13, "fertility": 33, "joined": "2026-08",
  "profile": {
    "oneLine": "…", "intro": "…", "tags": ["有菜地", "可参观"],
    "address": "", "contact": "",
    "guide": ["…", "…"], "warning": "…", "openHours": "…", "extraReject": "…",
    "cover": { "url": "", "caption": "封面：主站院门" },
    "images": [ { "id": "…", "url": "", "caption": "…" } ]
  },
  "blacklist": ["塑料", "玻璃", "金属", "油污过重", "化学清洁剂残留", "病死畜禽", "医疗废物"],
  "round": {
    "id": "r_xz_1", "title": "第1轮 · 土豆轮", "statusText": "可取用",
    "events": [ { "type": "开轮", "date": "2026-09-06", "text": "…", "photoUrl": "", "pass": null } ]
  },
  "contributors": [ UserRef ],
  "partner": null
}
```

`profile` 没有已发布版本时为 `null`。`address` / `contact` 只有在资料卡里打开了公开开关才有值。伙伴商户的 `partner` 字段：

```json
{ "category": "咖啡馆", "deliveries": 6, "stdBuckets": 12, "consignSlots": 1,
  "benefits": ["…"], "linkedStation": { "id": "st_gucheng", "name": "示例·古城南门站" } }
```

响应里还有 `plots`（「当季种植」的田垄格子，没编辑过时是 16 个空格子）和 `canEditPlots`（当前用户是否是本站主理人；管理员不算）。

### PUT /api/stations/:id/plots

只有该站主理人（`stations.host_id`，即加入申请通过后接手这个站的人）。管理员也不能代改，返回 403。保存「当季种植」的 4×4 田垄。

```json
{ "plots": [ { "row": 0, "col": 0, "rowSpan": 2, "colSpan": 2, "crop": "土豆" }, { "row": 0, "col": 2, "rowSpan": 1, "colSpan": 2, "crop": "" } ] }
```

- `row` / `col` 从 0 开始，每块是一个矩形；合并就是一块占多格，拆分就是换成多个 1×1。
- 所有格子必须正好铺满 4×4，不能重叠、留空或越界，否则返回 400。
- `crop` 最多 12 个字，空字符串表示空地。
- 商户没有田垄，返回 404。

## 3. 记一笔

### GET /api/records/options?lat=&lng=

公开。返回可投递的站（`status` 为 running 或 preparing 的堆肥站）。带坐标时按距离升序并给出 `km`，否则 `km` 为 `null`、按名称排序。

```json
{ "stations": [ { "id": "st_gucheng", "name": "示例·古城南门站", "status": "running", "km": 0.6 } ],
  "containers": [ { "key": "small", "name": "小盆", "factor": 0.5 },
                  { "key": "bucket", "name": "家用桶", "factor": 1 },
                  { "key": "basket", "name": "大筐", "factor": 2 } ] }
```

### POST /api/uploads

登录。`multipart/form-data`，字段 `file`。只接受 JPEG / PNG / WebP，≤ 5 MB。返回 `{ "url": "/uploads/ab12….jpg" }`。

### POST /api/records

登录。

```json
{ "stationId": "st_gucheng", "containerKey": "bucket", "count": 1, "photos": ["/uploads/…jpg"] }
```

返回 `{ "id": "…", "fertility": 1, "stdBuckets": 1, "stationName": "示例·古城南门站" }`。

规则与幂等：

- `count` 为 1–99 的整数；`photos` 最多 3 个，必须是本站 `/uploads/` 下的地址。
- 同一用户、同一站、同一北京日期只能成功一次。重复提交返回 `409 { "error": "already_recorded", "message": "今天这一站已经记过了" }`，不会重复加分。由数据库唯一索引保证，并发提交也只有一条成功。
- 站点为 `paused` 或类型不是堆肥站返回 400。
- 用户还没有常驻站时，把这一站设为常驻站。

### POST /api/records/:id/confirm

该站主理人或管理员。标记记录已确认。返回 `{ ok: true }`。

## 4. 我的与个人主页

### GET /api/me/overview

登录。

```json
{
  "stats": { "fertility": 15, "deliveries": 6, "labors": 2, "answers": 3 },
  "tier": "扎根",
  "heatmap": [ { "date": "2026-11-28", "value": 1 } ],
  "badges": [ { "id": "b_first", "name": "初投", "icon": "eco", "rule": "完成第一次投递",
                "current": 6, "target": 1, "earned": true } ],
  "records": [ { "id": "…", "date": "2026-11-28", "text": "投递 家用桶×1", "station": "喜洲主站",
                 "amount": 1, "source": "delivery" } ],
  "nextBefore": null
}
```

`heatmap` 只含有肥力的日期（近 371 天），不含兑换。`records` 是肥力流水，支持 `?limit=&before=`。

### GET /api/users/:id

公开。返回 `{ user: { ...UserRef, role, title, stationName, joined }, stats, tier, heatmap, badges, records }`，结构同上。对方匿名，或设为仅本站可见而访问者不是同站成员时，返回 404。

## 5. 动态

### GET /api/feed/activities

公开。按日期升序，已过期的排在后面。

```json
{ "items": [ { "id": "…", "title": "冬季翻堆日", "place": "喜洲主站", "date": "2026-12-06",
               "timeText": "周六 09:00", "description": "…", "signups": 8, "signed": false,
               "rice": { "postUrl": "https://xjdao.net/posts/…" } } ] }
```

`rice` 在未发布到稻米社区时为 `null`。

### GET /api/feed/activities/:id

公开。单条，结构同上。

### POST /api/feed/activities

管理员。`{ title, place, date, timeText, description }`，`title`、`date` 必填。返回新建的活动。

### POST /api/feed/activities/:id/signup · DELETE 同路径

登录。报名 / 取消报名，重复调用结果不变。返回 `{ signed: true|false, signups: 9 }`。

### GET /api/news

公开。按时间倒序。`{ items: [ { id, title, summary, tag, coverUrl, coverCaption, coverTone, author: UserRef, date, views } ] }`。

### GET /api/news/:id

公开。返回上面的字段，加上 `body`（`[{type:'p',text}|{type:'img',url,caption}]`）、`likes`、`liked`、`rice`。每次调用阅读数加 1。

### POST /api/news

管理员。`{ title, summary, tag, coverUrl, coverCaption, body }`。`tag` 为 月度近况 / 站点进展 / 图文记录 / 新伙伴。

### POST /api/news/:id/like

登录。切换点赞。返回 `{ liked, likes }`。

## 6. 社区

### GET /api/knowledge

公开。

```json
{ "categories": [ { "key": "hot", "name": "高温好氧堆肥", "intro": "…",
                    "cards": [ { "id": "…", "title": "…", "meta": "原理" } ] } ] }
```

### POST /api/knowledge

专家或管理员。`{ category, title, meta }`。签发一张科普卡。

### GET /api/events?lat=&lng=

公开。返回全部已通过的各地活动；带坐标时每条有 `km`。地区筛选和「附近」（< 50 km）由前端处理。

```json
{ "items": [ { "id": "…", "title": "…", "city": "杭州", "district": "西湖区", "km": 3.2,
               "date": "2026-12-07", "timeText": "…", "description": "…",
               "organizer": UserRef, "organizerType": "person", "organizerName": "…", "isNew": true } ],
  "cities": ["杭州", "上海", "成都", "广州", "北京"] }
```

`isNew` 为 7 天内发布。

### POST /api/events

登录。`{ title, city, district, lat?, lng?, date, timeText, description, asPartnerId? }`。创建后状态为待审。

### GET /api/tasks

公开。已通过审核的任务，新的在前。

```json
{ "items": [ { "id": "…", "title": "周末翻堆帮手", "type": "翻堆帮手", "place": "喜洲主站",
               "timeText": "12-06 周六 09:00", "description": "…", "rewardText": "肥力 +3",
               "publisher": UserRef, "publisherType": "person", "publisherName": "…",
               "need": 4, "got": 2, "claimed": false, "contact": null, "rice": null } ] }
```

`contact` 在「领取后才显示联系方式」打开时，只有领取人能看到发布人手机号。

### GET /api/tasks/:id

公开。单条，结构同上。

### POST /api/tasks

登录。

```json
{ "title": "…", "type": "翻堆帮手", "stationId": "st_gucheng", "place": "", "timeText": "…",
  "need": 2, "reward": "f3", "description": "…", "contactAfterClaim": true, "asPartnerId": null }
```

- `type`：翻堆帮手 / 厨余运送 / 覆盖料收集 / 活动志愿 / 其他。
- `reward`：`f1`（肥力 +1）/ `f3`（肥力 +3）/ `perk`（伙伴价/优惠）/ `free`（无偿互助）。
- `stationId` 和 `place` 二选一（自定义地址时填 `place`）。
- `asPartnerId` 只能填自己主理的商户。
- 创建后状态为待审，返回 `{ id, status: "pending" }`。

### POST /api/tasks/:id/claim

登录。领取。错误：`409 already_claimed`（已领取过）、`409 task_full`（已满员）、`400`（自己发布的任务）。返回 `{ claimed: true, got: 3 }`。

### POST /api/task-claims/:id/confirm

任务发布人、任务所在站的主理人或管理员。确认完成；回报为肥力时给领取人入账（`source='task'`，只入一次）。返回 `{ ok: true, fertility: 3 }`。

### GET /api/questions

公开。

```json
{ "items": [ { "id": "…", "title": "…", "asker": UserRef, "date": "2026-11-20",
               "answers": [ { "id": "…", "user": UserRef, "roleLabel": "host", "text": "…", "endorsed": true } ] } ] }
```

### POST /api/questions

登录。`{ title }`（1–200 字）。

### POST /api/questions/:id/answers

登录。`{ text }`。`roleLabel` 由服务端按回答者角色决定。

### POST /api/answers/:id/endorse

专家或管理员。`{ endorsed: true }`。首次认可时给回答者记一条 0 分流水「回答获专家认可」。

## 7. 申请加入

### POST /api/applications

登录。`{ identity: "member", nickname, area, note, phone? }`。联系手机取账号手机号；账号没有手机号时必须传 `phone`（同时写入账号）。返回 `{ id }`。

## 8. 工作台

### GET /api/workbench/host

主理人或管理员。`?stationId=` 指定站点（默认第一个主理的站）。

```json
{ "station": { "id": "st_xizhou", "name": "示例·喜洲主站" }, "stations": [ { "id": "…", "name": "…" } ],
  "kpi": { "fertility": 33, "monthDeliveries": 18, "pending": 2, "members": 12 },
  "records": [ { "id": "…", "user": UserRef, "text": "家用桶×1", "time": "11-28 09:12", "photos": 1 } ],
  "claims": [ { "id": "…", "user": UserRef, "taskTitle": "周末翻堆帮手", "timeText": "12-06 周六 09:00" } ],
  "profile": { "status": "published", "completeness": 100 },
  "round": { "id": "r_xz_1", "title": "第1轮 · 土豆轮", "testPending": false } }
```

### POST /api/test-requests

该站主理人或管理员。`{ roundId }`。申请腐熟检测；同一轮已有待检测时返回 409。

### GET /api/workbench/expert

专家或管理员。

```json
{ "kpi": { "tests": 1, "unanswered": 1, "endorsed": 7, "cards": 12 },
  "tests": [ { "id": "…", "stationName": "示例·喜洲主站", "roundTitle": "第1轮" } ],
  "questions": [ { "id": "…", "title": "…", "asker": UserRef } ] }
```

### POST /api/test-requests/:id/result

专家或管理员。`{ temperature: "38°C", moisture: "适中", maturity: "已腐熟", pass: true }`。

### GET /api/workbench/admin

管理员。

```json
{ "kpi": { "applications": 1, "comments": 1, "unanswered": 1, "profiles": 1, "tasks": 0, "events": 0 },
  "comments": [ { "id": "…", "text": "…", "user": UserRef, "stationName": "喜洲主站" } ] }
```

### POST /api/comments

登录。`{ stationId, text }`。留言，待审。

### POST /api/comments/:id/moderate

管理员，或该站主理人。`{ action: "approve" | "reject" }`。

## 9. 审核台（管理员）

### GET /api/admin/review

```json
{ "applications": [ { "id": "…", "nickname": "示例·小罗", "identity": "member", "area": "下关",
                      "phone": "138 **** 6721", "note": "…", "time": "11-28 20:14" } ],
  "profiles": [ { "stationId": "st_yinqiao", "name": "示例·银桥站", "completeness": 83, "missing": ["缺封面图"] } ],
  "tasks": [ { "id": "…", "title": "…", "publisherName": "…", "rewardText": "肥力 +3", "place": "…", "timeText": "…", "description": "…" } ],
  "events": [ { "id": "…", "title": "…", "city": "…", "district": "…", "date": "…", "organizerName": "…" } ] }
```

### POST /api/admin/applications/:id/handle

标记已处理。响应 `GET /api/admin/review` 里的 `places`（`[{id, name, type}]`）是可以交出去的站和商户。

请求体可选 `{ "stationId": "st_xizhou" }`：把这个站交给申请人主理（写入 `stations.host_id`；申请人是普通成员时角色升为 `host`）。

- 只有「堆肥站」申请能接手堆肥站、「伙伴商户」申请能接手商户，否则 400。
- 申请已处理过返回 409，站不存在返回 404。

### POST /api/admin/profiles/:stationId/review

`{ action: "approve" | "reject", comment }`。通过：状态变为已发布并更新前台快照。退回：回到草稿并保存意见。资料卡不在待审状态返回 409。

### POST /api/admin/tasks/:id/review · POST /api/admin/events/:id/review

`{ action: "approve" | "reject", comment? }`。

### GET /api/admin/settings · PUT /api/admin/settings

`{ "riceRate": 50 }`。`riceRate` 为 1–100000 的整数。

## 10. 站点资料卡

### GET /api/profiles

主理人或管理员。可编辑的站点列表：`{ items: [ { stationId, name, type, completeness, status } ] }`。主理人只看到自己主理的。

### GET /api/profiles/:stationId

该站主理人或管理员。

```json
{ "stationId": "st_xizhou", "type": "station", "status": "published", "completeness": 100,
  "missing": [], "reviewComment": "",
  "name": "示例·喜洲主站", "area": "喜洲镇", "showAddress": true, "showContact": false,
  "address": "", "contact": "", "oneLine": "…", "intro": "…", "tags": ["有菜地"],
  "guide": ["…"], "warning": "…", "openHours": "…", "extraReject": "…",
  "images": [ { "id": "…", "url": "", "caption": "…", "isCover": true } ],
  "tagOptions": ["有菜地","可参观","有寄卖","亲子友好","可停车","近公交","有厕所","可带宠物"],
  "blacklist": ["塑料", "…"] }
```

### PUT /api/profiles/:stationId

该站主理人或管理员。保存草稿。只接受上面列出的可编辑字段（白名单），`tags` 必须在固定选项内。返回最新资料卡。

### POST /api/profiles/:stationId/images · DELETE /api/profiles/:stationId/images/:imageId · POST /api/profiles/:stationId/images/:imageId/cover

添加图片（`{ url, caption }`）、删除、设为封面。

### POST /api/profiles/:stationId/submit

提交审核。必填六项不完整返回 `400 { error: "incomplete", message: "还缺：封面图" }`。

## 11. 稻米

### GET /api/exchange

登录。

```json
{ "enabled": true, "rate": 50,
  "orders": [ { "id": "…", "riceAmount": 2, "fertility": 100, "status": "succeeded", "time": "11-29 14:02" } ] }
```

### POST /api/exchange/orders

登录。`{ "riceAmount": 2 }`（1–10000 的整数）。服务端创建稻米支付订单并返回 `{ "id": "…", "checkoutUrl": "https://xjdao.net/point-checkout/…", "fertility": 100 }`，前端跳转到 `checkoutUrl`。

幂等：本地订单号即稻米的 `external_order_id`，同一订单重复创建稻米订单不会产生第二笔。

响应里还有 `redeem`，描述肥力兑换稻米的状态：

```json
{ "enabled": true, "riceAmount": 1, "fertility": 50, "balance": 115,
  "bound": true, "handle": "demo.xjdao", "status": null }
```

`status` 为 `null`（没换过）、`pending`（已预扣肥力，等稻米发放，可重试）或 `succeeded`。

### POST /api/exchange/redeem

登录。肥力兑换稻米，没有请求体：数量是应用钱包登记的固定值，扣的肥力 = 数量 × 兑换比例。

- 稻米规定每个稻米账号终身只能领一次，所以每个账号只能成功一次；再次调用返回 `409 already_redeemed`。
- 没绑定稻米账号：`400 rice_bind_required`，前端跳 `/auth/rice/start?purpose=bind&next=/mine`。
- 肥力不够：`400 insufficient_fertility`，不扣肥力。
- 稻米发放额度用完：`409 budget_exhausted`，预扣的肥力退回。
- 稻米超时或 5xx：`502`，预扣的肥力保留为待完成；再次调用会重试同一笔，不会重复扣（稻米对同一账号重复发放返回原交易）。
- 成功返回 `{ "status": "succeeded", "riceAmount": 1, "fertility": 50 }`。

### GET /exchange/return?rice_order_id=…

稻米付款页「返回应用」的落地地址（浏览器访问）。服务端查询并核对订单后入账，302 到 `/mine?exchange=<ok|pending|failed>`。

### POST /api/exchange/orders/:id/refresh

登录（订单本人）。主动查询一次订单状态并在成功时入账。返回订单。

入账规则：只有当稻米订单的 `id`、`external_order_id`、`point_id`、`amount` 与本地一致，`status` 为 `succeeded` 且带 `transaction_id` 时才入账；订单从 pending 变为 succeeded 用条件更新，肥力流水对 `(source='exchange', ref_id=订单号)` 唯一，回跳、手动刷新、后台轮询同时到达也只入账一次。

### GET /auth/rice/start?next=… · GET /auth/rice/callback

两种用途共用一个回调地址：

- 管理员发帖授权（默认）：scope `identity profile posts:write`，成功后把 access token 存入当前会话（900 秒），回到 `next?rice=ok`。
- 绑定稻米账号（`?purpose=bind`，任何登录用户）：scope `identity profile`，只记录稻米账号标识，不保存令牌，回到 `next?rice=bound`。一个稻米账号只能绑定一个本站账号，否则回到 `next?rice=taken`。

### GET /api/admin/rice

管理员。

```json
{ "enabled": true, "authorized": false, "handle": "",
  "candidates": [ { "type": "activity", "id": "…", "title": "冬季翻堆日", "sub": "12-06 · 喜洲主站", "postUrl": null } ] }
```

`candidates` 是可发布的活动、已通过的任务、近况；已发布的带 `postUrl`。

### POST /api/admin/rice/publish

管理员。`{ "type": "activity", "id": "…", "text": "…" }`，`text` 最多 300 字。

- 没有有效的稻米授权：`401 { error: "rice_auth_required" }`，前端跳 `/auth/rice/start`。
- 已发布过：`409 { error: "already_published" }`。
- 稻米内容审核不通过：`400 { error: "content_blocked" }`。
- 成功返回 `{ postUrl }`。
