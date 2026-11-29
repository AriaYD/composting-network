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
  if (!event.text || !event.text.trim()) return deny('回答不能为空');
  const label = me.role === 'expert' ? 'expert' : (me.role === 'host' ? 'host' : 'member');
  const add = await db.collection('question_replies').add({ data: { questionId: event.questionId, byId: me._id, by: me.nickname, role: label, text: event.text.trim(), endorsed: false, createdAt: db.serverDate() } });
  return { ok: true, id: add._id, role: label };
};
