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
  if (!event.title || !event.title.trim()) return deny('问题不能为空');
  const add = await db.collection('questions').add({ data: { title: event.title.trim(), askerId: me._id, asker: me.nickname, isPublic: event.isPublic !== false, createdAt: db.serverDate() } });
  return { ok: true, id: add._id };
};
