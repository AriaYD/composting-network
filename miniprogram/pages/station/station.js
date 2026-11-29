const cloud = require('../../utils/cloud');
Page({
  data: { station: null, pits: [], profile: null },
  onLoad(q) {
    cloud.call('getStationDetail', { id: q.id }).then(d => this.setData(d));
  },
  goPit(e) { wx.navigateTo({ url: '/pages/pit/pit?id=' + e.currentTarget.dataset.id }); },
  goPartner() { wx.navigateTo({ url: '/pages/partner/partner?id=' + this.data.station._id }); }
});
