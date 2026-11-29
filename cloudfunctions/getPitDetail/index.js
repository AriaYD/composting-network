const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

exports.main = async (event) => {
  const pit = (await db.collection('pits').doc(event.id).get()).data;
  const rounds = await db.collection('rounds').where({ pitId: event.id }).orderBy('createdAt', 'desc').limit(1).get();
  const round = rounds.data[0] || null;
  let events = [], tests = [];
  if (round) {
    events = (await db.collection('round_events').where({ roundId: round._id }).orderBy('date', 'asc').get()).data;
    tests = (await db.collection('test_records').where({ roundId: round._id }).orderBy('date', 'desc').get()).data;
  }
  const recs = await db.collection('records').where({ pitId: event.id, kind: 'delivery' }).limit(200).get();
  const ids = [...new Set(recs.data.map(r => r.memberId))];
  const names = [];
  for (const mid of ids) {
    const m = (await db.collection('members').doc(mid).get().catch(() => ({ data: null }))).data;
    if (!m) continue;
    names.push(m.visibility === 'anonymous' ? '一位邻居' : m.nickname);
  }
  return { ok: true, pit, round, events, tests, contributors: names };
};
