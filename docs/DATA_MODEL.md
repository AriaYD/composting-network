# 孢子堆肥网络 · 数据模型

数据库：SQLite（Drizzle ORM）。表结构的唯一来源是 `server/src/db/schema.ts`，本文档是它的说明。

约定：主键 `id` 为文本（种子数据沿用旧 `_id`，新数据用随机 ID）；时间字段为毫秒时间戳整数；日期字段为北京时间 `YYYY-MM-DD` 文本；布尔为 0/1；JSON 字段存文本。

## 1. 账号与会话

### users

| 字段 | 类型 | 说明 |
|---|---|---|
| id | text PK | |
| semi_issuer, semi_sub | text | Semi 身份；`(semi_issuer, semi_sub)` 唯一。种子用户为空，演示登录时绑定 |
| handle | text | Semi handle |
| nickname | text | 显示名；首次登录取 handle，否则「邻居」+ 随机 4 位 |
| phone | text | 取自 Semi 已验证手机号，或申请加入时补填 |
| role | text | `member` / `host` / `expert` / `admin` |
| title | text | 额外头衔，如「堆肥医生」 |
| visibility | text | `public` / `station` / `anonymous` |
| station_id | text → stations | 常驻站；首次投递时设置 |
| nfc_bound | int | 是否绑定 NFC 成员卡 |
| rice_user_id, rice_handle | text | 最近一次授权的稻米账号 |
| created_at | int | |

### sessions

`id`（令牌的 SHA-256）、`user_id`、`expires_at`、`created_at`、`rice_token`、`rice_token_expires_at`（管理员的稻米 access token，只存在会话里，900 秒）。

### oauth_states

`state` PK、`provider`（`semi` / `rice`）、`verifier`、`next`、`user_id`（稻米授权时为当前管理员）、`expires_at`、`used`。一次性，10 分钟有效。

## 2. 站点

### stations（堆肥站与伙伴商户）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | text PK | |
| type | text | `station` / `partner` |
| name, area | text | |
| status | text | `running` / `preparing` / `paused`（paused 不上地图） |
| lat, lng | real | |
| host_id | text → users | 主理人 |
| category | text | 商户类别：咖啡馆 / 餐馆 / 民宿 / 手作 |
| consign_slots | int | 商户寄卖位数量 |
| benefits | json | 商户「为社区做的事」条目 |
| linked_station_id | text → stations | 商户对接的站点 |
| plots | json | 「当季种植」的田垄：`[{row, col, rowSpan, colSpan, crop}]`，正好铺满 4×4；为空表示没编辑过 |
| created_at | int | |

### station_profiles（资料卡，每站一条）

`station_id` PK、`status`（`draft` / `pending` / `published`）、`name`、`area`（草稿里的站名和区域，通过审核后才同步到 `stations`）、`one_line`、`intro`、`tags`（json，八个固定选项的子集）、`address`、`show_address`、`contact`、`show_contact`、`guide`（json，步骤数组）、`warning`、`open_hours`、`extra_reject`、`review_comment`、`published`（json，上一次通过审核的快照，前台只读这个）、`updated_by`、`updated_at`、`submitted_at`、`reviewed_at`。

完整度 = 必填六项（站名、区域、一句话介绍、封面、到达指引、开放时间）已填的比例，实时计算，不落库。

### station_images

`id`、`station_id`、`url`、`caption`、`is_cover`、`sort`。

### rounds / round_events

- `rounds`：`id`、`station_id`、`no`、`title`、`status`（`filling` / `fermenting` / `harvesting` / `done`）、`created_at`。
- `round_events`：`id`、`round_id`、`type`（开轮 / 翻堆 / 检测 / 去向 / 近况）、`date`、`text`、`photo_url`、`pass`（检测是否达标）。只追加。

### test_requests

`id`、`round_id`、`station_id`、`requested_by`、`status`（`pending` / `done`）、`temperature`、`moisture`、`maturity`、`pass`、`tested_by`、`created_at`、`done_at`。专家录入后同时写一条「检测」事件。

## 3. 记录与肥力

### records

| 字段 | 类型 | 说明 |
|---|---|---|
| id | text PK | |
| user_id | text → users | |
| station_id | text → stations | |
| partner_id | text → stations | 以商户名义的投递（单列统计）；本期只有种子数据 |
| kind | text | `delivery` |
| container_key | text | `small` / `bucket` / `basket` |
| count | int | ≥ 1 |
| std_buckets | real | 系数 × 个数 |
| photos | json | ≤ 3 个 URL |
| date | text | 北京时间日期 |
| confirmed_by, confirmed_at | | 主理人确认（不影响计分） |
| created_at | int | |

**唯一索引** `(user_id, station_id, date)`（仅 `partner_id IS NULL` 的个人投递）：同人同站同日只计一次。

### fertility_ledger（肥力流水，所有肥力变动）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | text PK | |
| user_id | text → users | |
| amount | int | 可为 0（如「回答获专家认可」这类记事） |
| source | text | `delivery` / `task` / `exchange`（稻米换入）/ `redeem`（换出稻米，金额为负）/ `honor` |
| ref_id | text | 对应的记录、领取、订单 ID |
| station_id | text | 发生的站点（可空） |
| text | text | 流水文字，如「投递 家用桶×1」 |
| date | text | |
| created_at | int | |

**唯一索引** `(source, ref_id)`：同一来源只入账一次。

统计口径：

- 个人肥力（主页大数字）= 全部流水之和。
- 排行肥力 = 排除 `exchange` 和 `redeem` 之和，用于荣誉榜、站点肥力、热力图。
- 徽章只看行为次数（投递、任务确认等），不看兑换。

## 4. 动态与社区

| 表 | 字段 |
|---|---|
| feed_activities | `id`、`title`、`place`、`date`、`time_text`、`description`、`created_by`、`created_at` |
| activity_signups | `activity_id`、`user_id`（联合主键）、`created_at` |
| news_posts | `id`、`title`、`summary`、`tag`、`cover_url`、`cover_caption`、`cover_tone`（0–4，对应五种渐变）、`body`（json：`{type:'p',text}` / `{type:'img',url,caption}`）、`author_id`、`views`、`likes_base`、`created_at` |
| news_likes | `post_id`、`user_id`（联合主键） |
| community_events | `id`、`title`、`city`、`district`、`lat`、`lng`、`date`、`time_text`、`description`、`organizer_id`、`organizer_type`（`person` / `partner`）、`partner_id`、`status`（`pending` / `approved` / `rejected`）、`created_at` |
| tasks | `id`、`title`、`type`、`place`、`station_id`、`time_text`、`need`、`reward`（`f1` / `f3` / `perk` / `free`）、`reward_text`、`reward_fertility`（确认完成后入账的肥力）、`description`、`publisher_id`、`publisher_type`、`partner_id`、`contact_after_claim`、`status`（`pending` / `approved` / `rejected` / `closed`）、`review_comment`、`created_at` |
| task_claims | `id`、`task_id`、`user_id`、`status`（`claimed` / `confirmed`）、`confirmed_by`、`created_at`；唯一 `(task_id, user_id)` |
| questions | `id`、`title`、`asker_id`、`created_at` |
| answers | `id`、`question_id`、`user_id`、`role_label`（`host` / `expert` / `member`）、`text`、`endorsed`、`endorsed_by`、`created_at` |
| knowledge_cards | `id`、`category`（`hot` / `worm` / `bsf` / `enzyme`）、`title`、`meta`、`signed_by`、`sort` |
| comments | `id`、`station_id`、`user_id`、`text`、`status`（`pending` / `approved` / `rejected`）、`created_at` |
| join_applications | `id`、`user_id`、`identity`（`station` / `partner` / `member`）、`nickname`、`area`、`phone`、`note`、`status`（`pending` / `handled`）、`handled_by`、`created_at` |

## 5. 稻米与设置

| 表 | 字段 |
|---|---|
| rice_exchange_orders | `id`（同时作为稻米的 `external_order_id`）、`user_id`、`rice_amount`、`rate`、`fertility`、`status`（`pending` / `succeeded` / `expired` / `canceled`）、`rice_intent_id`、`transaction_id`、`expires_at`、`created_at`、`settled_at` |
| rice_publications | `id`、`target_type`（`activity` / `task` / `news`）、`target_id`、`status`（`pending` / `published`）、`idempotency_key`（发送前落库，同样的正文重试时沿用）、`rice_user_id`、`text`、`post_url`、`uri`、`cid`、`published_by`、`created_at`；唯一 `(target_type, target_id)` |
| rice_redemptions | 肥力兑换稻米。`id`、`user_id`（唯一）、`rice_user_id`（唯一）、`rice_amount`、`rate`、`fertility`、`status`（`pending` / `succeeded`）、`transaction_id`、`created_at`、`settled_at`。明确失败时整行删除并退回肥力 |
| settings | `key`、`value`。目前只有 `rice_rate`（1 稻米兑换多少肥力，默认 50） |

## 6. 徽章（实时计算，不落库）

| 徽章 | 规则 |
|---|---|
| 初投 / 十投 / 五十投 | 投递次数 ≥ 1 / 10 / 50 |
| 连投四周 | 最近连续有投递的周数 ≥ 4 |
| 劳作五次 | 任务被确认次数 ≥ 5 |
| 专家认可 | 回答被专家认可 ≥ 1 |
| 节气限定 | 在节气当天有投递 ≥ 1 |
| 同轮收获 | 常驻站有一轮进入可取用，且本人在该站有投递 |
| 主理人 | 角色为主理人或管理员 |
| 检测员 | 完成检测录入 ≥ 1 |

## 7. 与旧数据的迁移对照

种子导入脚本 `server/src/db/seed.ts` 读取 `seed/*.json`：

| 旧集合 | 新表 | 处理 |
|---|---|---|
| members | users | `_id` 保留；`total/round/d90` 等冗余计数丢弃，改由流水计算；`openid` 丢弃 |
| stations、partners | stations | 合并，`type` 区分 |
| pits、segments | — | 丢弃（已取消坑和段） |
| rounds、round_events | rounds、round_events | `pitId` 换成所属站点 |
| test_records | round_events（检测） | |
| records | records + fertility_ledger | 丢弃 `pitId/segmentId`；同人同站同日重复的合并；劳作记录转成 `source='task'` 流水 |
| tasks、task_signups | tasks、task_claims | `level` 换成回报类型 |
| questions、question_replies | questions、answers | |
| comments、join_applications | 同名表 | `contact_channel/contact` 换成 `phone` |
| knowledge_cards | knowledge_cards | 旧卡没有子类，改用设计稿四个子类的卡片 |
| station_profiles、station_profile_images | station_profiles、station_images | 每站只留一条（`st_yinqiao` 的两条取待审那条） |
| member_badges | — | 丢弃，实时计算 |

设计稿里有、旧种子没有的内容（动态活动、近况、各地活动、商户排行里的商户）按设计稿 `renderVals()` 的示例数据补齐。
