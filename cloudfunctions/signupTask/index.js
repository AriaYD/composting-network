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
  const task = (await db.collection('tasks').doc(event.taskId).get()).data;
  const cnt = await db.collection('task_signups').where({ taskId: event.taskId, status: _.in(['signed', 'confirmed']) }).count();
  if (cnt.total >= (task.need || 0)) return deny('已经报满了');
  const dup = await db.collection('task_signups').where({ taskId: event.taskId, memberId: me._id }).count();
  if (dup.total > 0) return deny('你已经报过名了');
  const add = await db.collection('task_signups').add({ data: { taskId: event.taskId, memberId: me._id, nickname: me.nickname, status: 'signed', createdAt: db.serverDate() } });
  return { ok: true, id: add._id, note: '报名不计肥力，到场并完成、经主理人确认后才计' };
};
