// 本地种子数据（云环境未配置时预览用）。口径与 seed/ 目录 JSON 一致：名称带「示例」。
const stations = [
  { _id:'st_xizhou',  name:'示例·喜洲主站',   type:'station', status:'running',   area:'喜洲镇',   lat:25.854, lng:100.128, hostId:'m_zhou' },
  { _id:'st_gucheng', name:'示例·古城南门站', type:'station', status:'running',   area:'大理古城', lat:25.687, lng:100.157, hostId:'m_chen' },
  { _id:'st_yinqiao', name:'示例·银桥站',     type:'station', status:'running',   area:'银桥镇',   lat:25.763, lng:100.128, hostId:'m_chen' },
  { _id:'st_caicun',  name:'示例·才村站',     type:'station', status:'preparing', area:'才村',     lat:25.717, lng:100.197, hostId:'m_zhou' }
];
const partners = [
  { _id:'pt_coffee',    name:'示例·山丘咖啡', type:'partner', status:'running',   area:'大理古城', lat:25.695, lng:100.162, deliveries:6, stdBuckets:12, note:'咖啡渣按家用桶×2 折算，单列统计；店内设寄卖位' },
  { _id:'pt_carpenter', name:'示例·阿杨木工房', type:'partner', status:'preparing', area:'喜洲镇', lat:25.849, lng:100.141, deliveries:0, stdBuckets:0, note:'覆盖料（原木木屑）供应伙伴，筹备中' }
];
const pits = [
  { _id:'pit_xz_1', stationId:'st_xizhou', name:'1号坑', role:'harvest', code:'PIT-XZ-1' },
  { _id:'pit_xz_2', stationId:'st_xizhou', name:'2号坑', role:'sealed',  code:'PIT-XZ-2' },
  { _id:'pit_xz_3', stationId:'st_xizhou', name:'3号坑', role:'fill',    code:'PIT-XZ-3' },
  { _id:'pit_gc_1', stationId:'st_gucheng', name:'1号坑', role:'fill',   code:'PIT-GC-1' }
];
const segments = [
  { _id:'seg_xz_1', pitId:'pit_xz_1', name:'整坑', role:'harvest' },
  { _id:'seg_xz_2', pitId:'pit_xz_2', name:'整坑', role:'sealed' },
  { _id:'seg_xz_3', pitId:'pit_xz_3', name:'整坑', role:'fill' },
  { _id:'seg_gc_e', pitId:'pit_gc_1', name:'东段', role:'fill' },
  { _id:'seg_gc_m', pitId:'pit_gc_1', name:'中段', role:'sealed' },
  { _id:'seg_gc_w', pitId:'pit_gc_1', name:'西段', role:'harvest' }
];
const rounds = [
  { _id:'r_xz_1', pitId:'pit_xz_1', segmentId:'seg_xz_1', title:'第1轮 · 土豆轮', status:'harvesting', story:'这一轮的肥去了主站旁的菜地，种出的土豆在收获日分给了贡献者试吃。' },
  { _id:'r_xz_2', pitId:'pit_xz_2', segmentId:'seg_xz_2', title:'第2轮', status:'fermenting', story:'' },
  { _id:'r_xz_3', pitId:'pit_xz_3', segmentId:'seg_xz_3', title:'第3轮', status:'filling', story:'' },
  { _id:'r_gc_1', pitId:'pit_gc_1', segmentId:'seg_gc_e', title:'第1轮', status:'filling', story:'' }
];
const roundEvents = [
  { _id:'e1', roundId:'r_xz_1', type:'开轮', date:'2026-09-06', text:'开轮，整坑作取用段', photo:false },
  { _id:'e2', roundId:'r_xz_1', type:'翻堆', date:'2026-10-04', text:'翻堆一次，温度回升', photo:true },
  { _id:'e3', roundId:'r_xz_1', type:'取用', date:'2026-11-02', text:'取用约 6 大筐，去主站旁菜地', photo:true },
  { _id:'e4', roundId:'r_xz_1', type:'去向', date:'2026-11-02', text:'菜地种土豆', photo:false },
  { _id:'e5', roundId:'r_xz_3', type:'开轮', date:'2026-11-11', text:'3号坑开新一轮，只进段开放', photo:true },
  { _id:'e6', roundId:'r_xz_2', type:'封段', date:'2026-10-19', text:'封段发酵，不再进料', photo:true }
];
const members = [
  { _id:'m_admin',   nickname:'示例·阿E',   role:'admin',  total:0,  round:0,  d90:0 },
  { _id:'m_zhou',    nickname:'示例·老周', role:'host',   total:15, round:10, d90:0, deliveries:6, labors:2, weeks:2, endorsed:0, termDays:0, harvestRounds:1, tests:0, visibility:'public' },
  { _id:'m_chen',    nickname:'示例·陈姐', role:'expert', total:10, round:6,  d90:4, deliveries:7, labors:1, weeks:3, endorsed:0, termDays:0, harvestRounds:1, tests:2, visibility:'public' },
  { _id:'m_xiaoman', nickname:'示例·小满', role:'member', total:12, round:12, d90:9, deliveries:12, labors:0, weeks:2, endorsed:0, termDays:0, harvestRounds:1, tests:0, visibility:'public' },
  { _id:'m_ayang',   nickname:'示例·阿杨', role:'member', total:8,  round:5,  d90:5, deliveries:8, labors:0, weeks:2, endorsed:0, termDays:0, harvestRounds:0, tests:0, visibility:'station' },
  { _id:'m_xiaolin', nickname:'示例·小林', role:'member', total:5,  round:5,  d90:5, deliveries:5, labors:0, weeks:1, endorsed:0, termDays:0, harvestRounds:0, tests:0, visibility:'public' },
  { _id:'m_daliu',   nickname:'示例·大刘', role:'member', total:4,  round:2,  d90:2, deliveries:3, labors:0, weeks:1, endorsed:1, termDays:0, harvestRounds:0, tests:0, visibility:'anonymous' },
  { _id:'m_nana',    nickname:'示例·娜娜', role:'member', total:2,  round:2,  d90:2, deliveries:1, labors:0, weeks:1, endorsed:0, termDays:1, harvestRounds:0, tests:0, visibility:'public' }
];
const myRecords = [
  { _id:'mr1', memberId:'m_zhou', kind:'delivery', fertility:1, date:'2026-11-11', text:'投递 家用桶×1 · 喜洲主站 3号坑', status:'confirmed' },
  { _id:'mr2', memberId:'m_zhou', kind:'labor', fertility:6, date:'2026-11-08', text:'大活：搬运木屑（公告任务确认）', status:'confirmed' },
  { _id:'mr3', memberId:'m_zhou', kind:'labor', fertility:3, date:'2026-11-05', text:'普通劳作：翻堆（公告任务确认）', status:'confirmed' }
];
const tasks = [
  { _id:'t1', stationId:'st_xizhou', title:'翻堆：3号坑翻一次', time:'周六 09:00', need:2, level:'normal', fertility:3, signups:['示例·小满'] },
  { _id:'t2', stationId:'st_xizhou', title:'搬运木屑到覆盖料角', time:'周日 15:00', need:2, level:'big', fertility:6, signups:['示例·阿杨'] }
];
const questions = [
  { _id:'q1', title:'厨余倒进去以后发酸发臭怎么办？', asker:'示例·小满', answers:[ { by:'示例·老周', role:'host', text:'先补干料：抓两把木屑盖满，再把最上面一层翻松。酸味多半是太湿太实。', endorsed:true } ] },
  { _id:'q2', title:'冬天堆肥还升温吗？', asker:'示例·娜娜', answers:[ { by:'示例·陈姐', role:'expert', text:'大理冬天升温慢但不会停，堆体做大一点、盖好保温，周期拉长即可。', endorsed:false } ] },
  { _id:'q3', title:'蚯蚓箱可以放柑橘皮吗？', asker:'示例·大刘', answers:[] }
];
const knowledge = [
  { _id:'k1', type:'科普', title:'堆肥原理：碳氮比与三个温度阶段', review:false },
  { _id:'k2', type:'科普', title:'接收黑名单：这些东西不能进坑', review:false },
  { _id:'k3', type:'科普', title:'覆盖料：倒料 + 盖木屑，才算投完', review:false },
  { _id:'k4', type:'科普', title:'段弄混了怎么办', review:false },
  { _id:'k5', type:'科普', title:'桶有大有小，怎么记量：标准桶折算', review:false },
  { _id:'k6', type:'科普', title:'腐熟判断土办法', review:false },
  { _id:'m1', type:'方式', title:'蚯蚓塔', review:true, note:'蚯蚓塔适合菜地原地处理少量厨余' },
  { _id:'m2', type:'方式', title:'黑水虻', review:true, note:'幼虫可作禽鱼蛋白饲料，虫粪须二次堆肥；最适 28–32°C，大理冬季基本停摆' },
  { _id:'m3', type:'方式', title:'蚯蚓箱', review:true, note:'家庭小规模，怕涝怕酸' },
  { _id:'m4', type:'方式', title:'博卡西发酵', review:true, note:'先发酵后埋土，适合公寓过渡' },
  { _id:'m5', type:'方式', title:'三段轮换法', review:true, note:'不搬物料，轮换角色：只进 / 封存 / 可取' },
  { _id:'k7', type:'科普', title:'常见问题速查', review:false }
];
const testRecords = [
  { _id:'tr1', roundId:'r_xz_1', roundTitle:'第1轮 · 土豆轮', date:'2026-10-26', by:'示例·陈姐', result:'温度 38°C · 湿度适中 · 已腐熟', pass:true },
  { _id:'tr2', roundId:'r_xz_2', roundTitle:'第2轮', date:'2026-11-03', by:'示例·陈姐', result:'升温期 55°C，正常', pass:true },
  { _id:'tr3', roundId:'r_xz_3', roundTitle:'第3轮', date:'2026-11-12', by:'示例·老周', result:'刚开轮，记录基线', pass:false }
];
const profiles = {
  st_xizhou: { stationId:'st_xizhou', status:'published', oneLine:'喜洲镇上的社区堆肥站，3 个坑整坑轮换，肥去旁边的菜地。', intro:'由主理人老周照看的院落堆肥站，服务周边居民与小商户。厨余在这里变成肥，回到菜地里去。', tags:['有菜地','可参观','可停车'], coverText:'封面占位：主站院门', images:[{text:'环境占位：院子全景'},{text:'坑位占位：1号坑木牌'}], guide:['导航搜「喜洲镇」往四方街方向','看到白族照壁后右转进巷','巷子尽头木门，门边挂「孢子生态社区 · 1号坑」木牌','进门左手边就是坑位与覆盖料角'], warning:'不要导航到后门，后门是邻居家。', openHours:'每天 08:00–19:00', extraReject:'带汤水的厨余请先沥干再带来', completeness:100 },
  pt_coffee: { stationId:'pt_coffee', status:'published', oneLine:'古城里的伙伴咖啡店，每日咖啡渣送到古城南门站。', intro:'伙伴商户示例：咖啡渣单独称桶记录，店内设有网络寄卖位。', tags:['有寄卖'], coverText:'封面占位：咖啡店门头', images:[{text:'环境占位：店内吧台'}], guide:['导航搜大理古城南门','店在南门内东侧巷口'], warning:'', openHours:'09:00–21:00', extraReject:'', completeness:100 }
};
const pendingApplications = [
  { _id:'ja_new1', identity:'member', nickname:'示例·小罗', area:'下关', contactChannel:'email', contact:'xiaoluo@example.com', note:'住在下关，想就近参加投递', status:'pending' }
];
const pendingComments = [ { _id:'c_p1', nickname:'示例·小林', text:'上次的土豆真好吃', target:'故事页', status:'pending' } ];
const commentsApproved = [
  { _id:'c_a1', nickname:'示例·小满', text:'我投的那桶也在这一轮里，看到去向很开心', status:'approved' },
  { _id:'c_a2', nickname:'一位邻居', text:'跟着指引一次就找到了坑', status:'approved' }
];
module.exports = { stations, partners, pits, segments, rounds, roundEvents, members, myRecords, tasks, questions, knowledge, testRecords, profiles, pendingApplications, pendingComments, commentsApproved };
