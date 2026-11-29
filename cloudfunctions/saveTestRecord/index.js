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
  if (!me || (me.role !== 'expert' && me.role !== 'host' && me.role !== 'admin')) return deny('只有专家或主理人可以记录检测');
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const add = await db.collection('test_records').add({ data: { roundId: event.roundId, byId: me._id, by: me.nickname, date: today, temperature: event.temperature || '', moisture: event.moisture || '', ph: event.ph || '', result: event.result || '', pass: !!event.pass, createdAt: db.serverDate() } });
  if (event.roundId) await db.collection('rounds').doc(event.roundId).update({ data: { pendingTest: false } });
  await db.collection('members').doc(me._id).update({ data: { tests: _.inc(1) } });
  return { ok: true, id: add._id };
};
