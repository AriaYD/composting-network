const cloud = require('../../utils/cloud');
const S = require('../../utils/seed');
Page({
  data: { applications: S.pendingApplications, profiles: [], rejectText: '' },
  onLoad() {
    // 本地预览：用一张待审示例卡演示审核流；云端走 getWorkbench + reviewStationProfile。
    this.setData({ profiles: [{ stationId: 'st_yinqiao', name: '示例·银桥站', status: 'pending', completeness: 83 }] });
  },
  handleApp(e) {
    const id = e.currentTarget.dataset.id;
    cloud.call('handleApplication', { id }).then(() => {
      this.setData({ applications: this.data.applications.filter(a => a._id !== id) });
      wx.showToast({ title: '已标记处理', icon: 'none' });
    });
  },
  approve(e) {
    const id = e.currentTarget.dataset.id;
    cloud.call('reviewStationProfile', { stationId: id, action: 'approve' }).then(() => {
      this.setData({ profiles: this.data.profiles.filter(p => p.stationId !== id) });
      wx.showToast({ title: '已通过并发布', icon: 'none' });
    });
  },
  reject(e) {
    const id = e.currentTarget.dataset.id;
    cloud.call('reviewStationProfile', { stationId: id, action: 'reject', comment: this.data.rejectText }).then(() => {
      this.setData({ profiles: this.data.profiles.filter(p => p.stationId !== id) });
      wx.showToast({ title: '已退回，主理人能看到意见', icon: 'none' });
    });
  },
  onRejectText(e) { this.setData({ rejectText: e.detail.value }); }
});
