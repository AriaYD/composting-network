const cloud = require('../../utils/cloud');
Page({
  data: { partner: null, profile: null },
  onLoad(q) {
    const id = q.id || 'pt_coffee';
    cloud.call('getStationDetail', { id }).then(d => this.setData({ partner: d.station, profile: d.profile }));
  },
  goApply() { wx.navigateTo({ url: '/pages/apply/apply?identity=partner' }); }
});
