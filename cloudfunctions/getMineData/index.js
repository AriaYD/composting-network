const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

const BADGES = [
  { id:'b_first', name:'初投', desc:'完成第一次投递', target:1, metric:'deliveries' },
  { id:'b_10', name:'十投', desc:'累计投递 10 次', target:10, metric:'deliveries' },
  { id:'b_50', name:'五十投', desc:'累计投递 50 次', target:50, metric:'deliveries' },
  { id:'b_weeks', name:'连投四周', desc:'连续 4 周都有投递', target:4, metric:'weeks' },
  { id:'b_labor', name:'劳作五次', desc:'公告任务被确认 5 次', target:5, metric:'labors' },
  { id:'b_expert', name:'专家认可', desc:'回答获得专家认可', target:1, metric:'endorsed' },
  { id:'b_term', name:'节气限定', desc:'节气当天参与', target:1, metric:'termDays' },
  { id:'b_harvest', name:'同轮收获', desc:'所在轮次完成收获时在名单中', target:1, metric:'harvestRounds' },
  { id:'b_host', name:'主理人', desc:'担任堆肥站主理人', target:1, metric:'isHost' },
  { id:'b_tester', name:'检测员', desc:'完成一次轮次检测', target:1, metric:'tests' }
];
exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  const member = await getMember(OPENID);
  if (!member) return deny('请先登录');
  const stats = { deliveries: member.deliveries || 0, labors: member.labors || 0, weeks: member.weeks || 0, endorsed: member.endorsed || 0, termDays: member.termDays || 0, harvestRounds: member.harvestRounds || 0, isHost: member.role === 'host' || member.role === 'admin' ? 1 : 0, tests: member.tests || 0 };
  const badges = BADGES.map(b => { const cur = stats[b.metric] || 0; return Object.assign({}, b, { current: cur, earned: cur >= b.target, progress: Math.round(Math.min(cur, b.target) / b.target * 100) }); });
  const recs = await db.collection('records').where({ memberId: member._id }).orderBy('createdAt', 'desc').limit(20).get();
  return { ok: true, member, badges, records: recs.data };
};
