const cloud = require('../../utils/cloud');
Page({
  data: { member: null, badges: [], records: [], role: 'member', wb: null, vis: 'public' },
  onLoad() { this.load(); },
  onShow() { const tb = this.getTabBar && this.getTabBar(); if (tb) tb.setData({ selected: 3 }); this.loadWb(); },
  load() {
    cloud.call('getMineData').then(d => this.setData({ member: d.member, badges: d.badges, records: d.records, vis: d.member.visibility || 'public' }));
    this.setData({ role: wx.getStorageSync('demoRole') || 'member' });
  },
  loadWb() {
    const role = wx.getStorageSync('demoRole') || 'member';
    if (role === 'member') { this.setData({ wb: null }); return; }
    cloud.call('getWorkbench', { role }).then(wb => this.setData({ wb }));
  },
  setRole(e) {
    const role = e.currentTarget.dataset.r;
    wx.setStorageSync('demoRole', role);
    this.setData({ role }); this.loadWb();
    wx.showToast({ title: '演示身份已切换（正式权限以云端角色为准）', icon: 'none' });
  },
  setVis(e) {
    const v = e.currentTarget.dataset.v;
    this.setData({ vis: v });
    wx.showToast({ title: '可见性已保存', icon: 'none' });
  },
  bindCard() { wx.showToast({ title: '演示：成员卡已绑定（卡号与昵称的对应表由主理人保管）', icon: 'none' }); },
  goEdit() { wx.navigateTo({ url: '/pages/profile-edit/profile-edit' }); },
  goReview() { wx.navigateTo({ url: '/pages/workbench-review/workbench-review' }); },
  locked(e) { wx.showModal({ title: '未开放', content: e.currentTarget.dataset.msg, showCancel: false }); }
});
