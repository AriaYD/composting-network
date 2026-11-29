const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  const me = await getMember(OPENID);
  if (!me) return deny('请先登录');
  const role = me.role;
  const out = { ok: true, role, counts: {}, applications: [], comments: [], questions: [], profiles: [], testTodos: [], stationTodos: [] };
  if (role === 'admin') {
    out.applications = (await db.collection('join_applications').where({ status: 'pending' }).orderBy('createdAt', 'desc').limit(50).get()).data;
    out.comments = (await db.collection('comments').where({ status: 'pending' }).limit(50).get()).data;
    const qs = await db.collection('questions').limit(50).get();
    const unanswered = [];
    for (const q of qs.data) { const c = await db.collection('question_replies').where({ questionId: q._id }).count(); if (c.total === 0) unanswered.push(q); }
    out.questions = unanswered;
    out.profiles = (await db.collection('station_profiles').where({ status: 'pending' }).limit(50).get()).data;
    out.counts = { applications: out.applications.length, comments: out.comments.length, questions: out.questions.length, profiles: out.profiles.length };
  } else if (role === 'expert') {
    out.testTodos = (await db.collection('rounds').where({ pendingTest: true }).limit(20).get()).data;
    out.counts = { tests: out.testTodos.length };
  } else if (role === 'host') {
    const myStations = (await db.collection('stations').where({ hostId: me._id }).get()).data.map(s => s._id);
    out.stationTodos = (await db.collection('records').where({ stationId: _.in(myStations), status: 'pending' }).limit(50).get()).data;
    out.counts = { station: out.stationTodos.length };
  }
  return out;
};
