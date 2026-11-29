const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

const REQUIRED = ['name', 'area', 'oneLine', 'cover', 'guide', 'openHours'];
function completeness(p, images) {
  const vals = { name: p.name, area: p.area, oneLine: p.oneLine, cover: (images && images.length) || p.coverFileId ? '1' : '', guide: p.guide && p.guide.length ? '1' : '', openHours: p.openHours };
  return Math.round(REQUIRED.filter(k => (vals[k] || '').toString().trim()).length / REQUIRED.length * 100);
}
async function canEdit(me, stationId) {
  if (!me) return false;
  if (me.role === 'admin') return true;
  if (me.role !== 'host') return false;
  const st = (await db.collection('stations').doc(stationId).get().catch(() => ({ data: null }))).data;
  const pt = st ? null : (await db.collection('partners').doc(stationId).get().catch(() => ({ data: null }))).data;
  const node = st || pt;
  return !!(node && node.hostId === me._id);
}

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  const me = await getMember(OPENID);
  if (!(await canEdit(me, event.stationId))) return deny('只能提交自己负责的站点资料');
  const ex = await db.collection('station_profiles').where({ stationId: event.stationId }).limit(1).get();
  if (!ex.data[0]) return deny('请先保存草稿');
  await db.collection('station_profiles').doc(ex.data[0]._id).update({ data: { status: 'pending', submittedAt: db.serverDate() } });
  return { ok: true };
};
