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
  if (!event.text || !event.text.trim()) return deny('留言不能为空');
  // 留言先审后发；正式环境请同时接入 msgSecCheck 内容安全接口。
  const add = await db.collection('comments').add({ data: { target: event.target || 'story', targetId: event.targetId || '', memberId: me._id, nickname: me.nickname, text: event.text.trim(), status: 'pending', createdAt: db.serverDate() } });
  return { ok: true, id: add._id, status: 'pending' };
};
