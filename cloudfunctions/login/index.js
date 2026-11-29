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
  let member = await getMember(OPENID);
  if (!member) {
    const nickname = '邻居' + OPENID.slice(-4);
    const add = await db.collection('members').add({ data: { openid: OPENID, nickname, role: 'member', visibility: 'public', total: 0, round: 0, d90: 0, deliveries: 0, labors: 0, weeks: 0, endorsed: 0, termDays: 0, harvestRounds: 0, tests: 0, createdAt: db.serverDate() } });
    member = { _id: add._id, openid: OPENID, nickname, role: 'member', visibility: 'public', total: 0, round: 0, d90: 0 };
  }
  return { ok: true, openid: OPENID, member };
};
