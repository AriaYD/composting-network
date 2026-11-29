const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

exports.main = async () => {
  const st = await db.collection('stations').where({ status: _.neq('paused') }).get();
  const pt = await db.collection('partners').where({ status: _.neq('paused') }).get();
  return { ok: true, stations: st.data, partners: pt.data };
};
