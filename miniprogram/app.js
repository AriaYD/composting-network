const { ENV_ID } = require('./config');
App({
  onLaunch() {
    if (ENV_ID && wx.cloud) {
      wx.cloud.init({ env: ENV_ID, traceUser: true });
    }
    // 演示身份（角色口径以云端 members.role 为准；本地仅用于预览切换）
    if (!wx.getStorageSync('demoRole')) wx.setStorageSync('demoRole', 'member');
    if (!wx.getStorageSync('demoNickname')) wx.setStorageSync('demoNickname', '示例·老周');
  },
  globalData: { envId: ENV_ID }
});
