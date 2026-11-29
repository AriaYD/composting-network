const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

exports.main = async () => {
  const rounds = await db.collection('rounds').where({ status: 'harvesting' }).limit(1).get();
  const round = rounds.data[0] || null;
  let events = [], tests = [];
  if (round) {
    events = (await db.collection('round_events').where({ roundId: round._id }).orderBy('date', 'asc').get()).data;
    tests = (await db.collection('test_records').where({ roundId: round._id }).get()).data;
  }
  const ms = await db.collection('members').where({ role: _.in(['member', 'host', 'expert']) }).orderBy('total', 'desc').limit(50).get();
  const persons = ms.data.map(m => ({ name: m.nickname, total: m.total || 0 }));
  const pt = await db.collection('partners').get();
  const partners = pt.data.map(p => ({ name: p.name, deliveries: p.deliveries || 0, stdBuckets: p.stdBuckets || 0 }));
  const comments = (await db.collection('comments').where({ status: 'approved' }).orderBy('createdAt', 'desc').limit(20).get()).data;
  return { ok: true, round, events, tests, honors: { persons, partners }, comments };
};
