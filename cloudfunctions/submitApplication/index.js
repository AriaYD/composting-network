const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

function validate(channel, value) {
  const v = (value || '').trim();
  if (channel === 'phone') return /^\d{11}$/.test(v.replace(/[\s-]/g, '')) ? '' : '手机号要填 11 位数字';
  if (channel === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : '邮箱格式不对，要带 @ 和域名';
  if (channel === 'wechat') return v ? '' : '微信号不能为空';
  return '请选择联系方式';
}
exports.main = async (event) => {
  const err = validate(event.contactChannel, event.contact);
  if (err) return deny(err);
  if (!event.nickname || !event.area || !event.identity) return deny('称呼、区域和身份都要填');
  const add = await db.collection('join_applications').add({ data: { identity: event.identity, nickname: event.nickname, area: event.area, contact_channel: event.contactChannel, contact: String(event.contact).trim(), note: event.note || '', status: 'pending', createdAt: db.serverDate() } });
  return { ok: true, id: add._id, channel: event.contactChannel };
};
