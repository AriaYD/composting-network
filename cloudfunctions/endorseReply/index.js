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
  if (!me || (me.role !== 'expert' && me.role !== 'admin')) return deny('只有专家可以认可回答');
  await db.collection('question_replies').doc(event.replyId).update({ data: { endorsed: event.endorsed !== false, endorsedBy: me._id } });
  return { ok: true };
};
