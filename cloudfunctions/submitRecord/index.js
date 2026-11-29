const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

const FACTOR = { small: 0.5, bucket: 1, basket: 2 };
exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext();
  const member = await getMember(OPENID);
  if (!member) return deny('请先登录');
  const seg = (await db.collection('segments').doc(event.segmentId).get().catch(() => ({ data: null }))).data;
  if (!seg) return deny('没有找到这个段');
  // 服务端复核辅助轮锁定：封存段/取用段不可投
  if (seg.role === 'sealed') return deny('封存中，不能投');
  if (seg.role === 'harvest') return deny('取用段，不能投');
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  // 同人同站同坑同日只计一次（NFC 防重复口径）
  const dup = await db.collection('records').where({ memberId: member._id, stationId: event.stationId, pitId: event.pitId, kind: 'delivery', date: today }).count();
  if (dup.total > 0) return deny('今天这一坑已经记过了');
  const stdBuckets = (FACTOR[event.containerKey] || 1) * (event.count || 1);
  await db.collection('records').add({ data: { memberId: member._id, stationId: event.stationId, pitId: event.pitId, segmentId: event.segmentId, roundId: event.roundId || '', kind: 'delivery', containerKey: event.containerKey, count: event.count || 1, stdBuckets, fertility: 1, date: today, status: 'confirmed', createdAt: db.serverDate() } });
  await db.collection('members').doc(member._id).update({ data: { total: _.inc(1), round: _.inc(1), d90: _.inc(1), deliveries: _.inc(1) } });
  return { ok: true, fertility: 1, stdBuckets, msg: '记好了：肥力 +1' };
};
