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
  if (!me || me.role !== 'admin') return deny('只有管理员可以审核站点资料');
  const ex = await db.collection('station_profiles').where({ stationId: event.stationId }).limit(1).get();
  if (!ex.data[0]) return deny('资料卡不存在');
  const doc = ex.data[0];
  if (event.action === 'approve') {
    await db.collection('station_profiles').doc(doc._id).update({ data: { status: 'published', reviewComment: '', reviewedAt: db.serverDate() } });
    return { ok: true, status: 'published' };
  }
  await db.collection('station_profiles').doc(doc._id).update({ data: { status: 'draft', reviewComment: event.comment || '', reviewedAt: db.serverDate() } });
  return { ok: true, status: 'draft' };
};
