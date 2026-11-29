const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
async function getMember(openid) {
  const r = await db.collection('members').where({ openid }).limit(1).get();
  return r.data[0] || null;
}
function deny(msg) { return { ok: false, msg: msg || '无权限' }; }

exports.main = async (event) => {
  const id = event.id;
  let station = (await db.collection('stations').doc(id).get().catch(() => null));
  station = station ? station.data : (await db.collection('partners').doc(id).get().catch(() => ({ data: null }))).data;
  if (!station) return deny('站点不存在');
  const pits = await db.collection('pits').where({ stationId: id }).get();
  const prof = await db.collection('station_profiles').where({ stationId: id, status: 'published' }).limit(1).get();
  let profile = prof.data[0] || null;
  if (profile) {
    const imgs = await db.collection('station_profile_images').where({ profileId: profile._id }).orderBy('sort', 'asc').get();
    profile.images = imgs.data;
    if (!profile.showAddress) profile.address = '';
    if (!profile.showContact) profile.contactPublic = '';
  }
  return { ok: true, station, pits: pits.data, profile };
};
