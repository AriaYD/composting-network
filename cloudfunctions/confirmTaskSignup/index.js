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
  if (!me || (me.role !== 'host' && me.role !== 'admin')) return deny('只有主理人可以确认到场完成');
  const signup = (await db.collection('task_signups').doc(event.signupId).get()).data;
  if (!signup || signup.status === 'confirmed') return deny('已确认或报名不存在');
  const task = (await db.collection('tasks').doc(signup.taskId).get()).data;
  if (me.role === 'host' && task.stationId) {
    const st = (await db.collection('stations').doc(task.stationId).get().catch(() => ({ data: null }))).data;
    if (!st || st.hostId !== me._id) return deny('只能确认本站任务');
  }
  const fertility = task.level === 'big' ? 6 : 3;
  await db.collection('task_signups').doc(event.signupId).update({ data: { status: 'confirmed', confirmedBy: me._id, confirmedAt: db.serverDate() } });
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  await db.collection('records').add({ data: { memberId: signup.memberId, stationId: task.stationId || '', kind: 'labor', taskId: task._id, fertility, date: today, status: 'confirmed', createdAt: db.serverDate() } });
  await db.collection('members').doc(signup.memberId).update({ data: { total: _.inc(fertility), round: _.inc(fertility), d90: _.inc(fertility), labors: _.inc(1) } });
  return { ok: true, fertility };
};
