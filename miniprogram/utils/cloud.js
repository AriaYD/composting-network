// 统一调用口：ENV_ID 已配置 → wx.cloud.callFunction；未配置 → utils/mock 本地种子。
const { ENV_ID } = require('../config');
const mock = require('./mock');
function call(name, data) {
  if (ENV_ID && typeof wx !== 'undefined' && wx.cloud) {
    return wx.cloud.callFunction({ name, data: data || {} }).then(r => r.result);
  }
  const fn = mock[name];
  return Promise.resolve(fn ? fn(data || {}) : { ok: true, local: true });
}
module.exports = { call, isLocal: !ENV_ID };
