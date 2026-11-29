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
  if (!me || me.role !== 'admin') return deny('只有管理员可以处理申请');
  await db.collection('join_applications').doc(event.id).update({ data: { status: 'handled', handledBy: me._id, handledAt: db.serverDate() } });
  return { ok: true };
};
