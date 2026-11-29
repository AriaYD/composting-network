# 孢子生态社区 · 大理在地堆肥网络（微信小程序 + 云开发 · 体验版 MVP）

黑客松（2026-11-27–30）体验版工程。蓝本：《小程序开发规格-体验版》v1.4 与 Muse 交互原型。前端为原生小程序，后端为云开发（云数据库 + 云函数 + 云存储）。

## 先看这里
- **AppID 占位符**：`project.config.json` 的 `"appid": "touristappid"` —— 导入开发者工具后替换为你注册到的 AppID。
- **云环境 ID**：`miniprogram/config.js` 的 `ENV_ID` 常量，默认空字符串。留空时所有页面走 `miniprogram/utils/seed.js` 本地种子数据，**不开云开发也能预览全部页面**；按 SETUP.md 开通云开发后填入环境 ID，自动切换云函数。
- 开通步骤看同目录 **SETUP.md**；数据库字段看 **docs/数据库集合清单.md**。

## 目录结构
```
project.config.json        工程配置（appid 占位符在此替换）
miniprogram/
  app.js / app.json / app.wxss   入口、4 tab 配置（custom tabBar）、主题
  config.js                ENV_ID 云环境常量
  custom-tab-bar/          自定义 tabBar：地图 / 故事 / [中央凸起 记一笔] / 技术支持 / 我的
  utils/  cloud.js（云/本地统一调用口） mock.js（本地兜底） seed.js（本地种子） format.js（折算/黑名单/校验/徽章目录）
  pages/  map station pit story record support mine apply partner profile-edit workbench-review
cloudfunctions/            21 个云函数（见下），每个含 index.js + package.json(wx-server-sdk)
seed/                      19 个集合的种子 JSON（控制台导入用）
docs/数据库集合清单.md
SETUP.md                   给使用者的开通清单
```

## 页面
地图（原生 map + 筛选 + 列表 + 申请入口）/ 站详情（介绍与指引）/ 坑公开页（一坑一码）/ 故事（一桶厨余的旅程 + 荣誉榜）/ 记一笔（站→坑→段级联，封存/取用段锁定，容器折算）/ 技术支持（科普·方式·问答·检测）/ 我的（肥力三口径、徽章架、工作台、后续开放）/ 申请加入（两步流，联系渠道三选一带校验）/ 伙伴页 / 站点资料编辑 / 管理员审核台。

## 云函数（21）
login、getMapData、getStationDetail、getPitDetail、getStoryData、submitRecord、submitApplication、getMineData、getWorkbench、handleApplication、saveStationProfile、submitStationProfile、reviewStationProfile、postQuestion、replyQuestion、endorseReply、postComment、moderateComment、signupTask、confirmTaskSignup、saveTestRecord。
权限（管理员/主理人/专家）在云函数端按 members.role 校验，不只靠前端隐藏。

## 业务规则（已落进云函数/页面）
- 记事件不称重；容器折算 小盆×0.5 / 家用桶×1 / 大筐×2，只统计、不进入任何分配。
- 肥力价目：投递 1/次、劳作 普通 3 / 大活 6、知识约 10、主理人运营按轮固定；确认与定价分离（主理人只有确认权，价目全网固定）。
- 同人同站同坑同日投递只计一次（NFC 防重复口径相同）；公告任务报名不计肥力，主理人确认到场完成才计。
- 辅助轮：居民侧首期只开放 扫码看坑 / 记一笔 / NFC；种子、论坛、伙伴自助后台在「我的 · 后续开放」中可见但未开放并写明条件；全网排行永久关闭（荣誉只做站内展示）。
- 种子本期不发行，只记账（肥力）；记录只增不改，更正以追加事件处理。
- 个人主体类目限制：不做论坛；交流只叫「问答区 / 留言」，留言先审后发（postComment 落库即 pending；正式环境请再接 msgSecCheck）。
- 可见性三档：公开 / 仅本节点 / 匿名（显示「一位邻居」），坑页贡献者名单按此渲染。

## 种子口径
名称全带「示例」；主站 3 坑整坑轮换（1号坑取用 / 2号坑封存 / 3号坑填入）；示例·老周肥力总账 15；伙伴示例·山丘咖啡 6 次、家用桶×2 共 12 标准桶；全网展示口径 7 人 · 肥力 56 · 42 次 · 36 标准桶。**已知近似**：seed/records.json 的明细（42 条投递 + 3 条劳作）按肥力合计 54，与成员总账口径 56 差 2——差额来自大刘「专家认可」、娜娜「节气参与」两笔荣誉类历史记录，未逐条落 records；荣誉榜与成员总账以 members 表口径为准。

## 已实现 / 留桩
已实现：全部页面与本地预览闭环；云函数真实读写逻辑（段锁定与折算服务端复核、申请渠道校验落库、徽章进度计算、工作台待办聚合、资料卡完整度与审核流、任务确认计肥力、检测落库清待办）。
留桩（代码内有注释）：NFC 读卡（wx.getNFCAdapter 仅 Android，页面已做能力判断与口头补记兜底）；资料卡图片上传的 chooseMedia→云存储全链路（编辑页已留添加/封面/删除与占位条目，云环境开通后在 profile-edit 接 uploadFile）；留言内容安全 msgSecCheck；图标为占位字符（年轮/孢子意象），正式版替换手绘线条 SVG；地图图钉用 label 色块占位，可换自定义图标。

## 视觉
冷米白 #FAF9F6 / 墨 #23231F / 深苔绿 #2E4B34 / 鼠尾草 #8FA08A / 陶土 #B4653A（点缀）/ 芥末 #D9A441（仅筹备中状态）/ 发丝线 #E6E3DA；标题衬线、正文无衬线大字、大点按区。
