const cloud = require('../../utils/cloud');
Page({
  data: { filter: 'all', stations: [], partners: [], markers: [], center: { latitude: 25.76, longitude: 100.15 }, card: null, isLocal: cloud.isLocal },
  onLoad() { this.load(); },
  onShow() { const tb = this.getTabBar && this.getTabBar(); if (tb) tb.setData({ selected: 0 }); },
  load() {
    cloud.call('getMapData').then(d => {
      const all = (d.stations || []).concat(d.partners || []);
      this.setData({ stations: d.stations || [], partners: d.partners || [], all });
      this.render();
    });
  },
  setFilter(e) { this.setData({ filter: e.currentTarget.dataset.f }); this.render(); },
  render() {
    const f = this.data.filter;
    const list = (this.data.all || []).filter(x => f === 'all' || x.type === (f === 'station' ? 'station' : 'partner'));
    const markers = list.map((x, i) => ({
      // 地图 marker 的 id 必须是数字：用列表序号，另存一份序号→站点的对照表供点按时查回
      id: i, latitude: x.lat, longitude: x.lng, width: 30, height: 30,
      label: { content: x.status === 'preparing' ? '筹' : (x.type === 'partner' ? '店' : '站'), color: '#23231F', fontSize: 11, bgColor: x.status === 'preparing' ? '#D9A441' : (x.type === 'partner' ? '#B4653A' : '#2E4B34'), borderRadius: 10, padding: 3, textAlign: 'center' }
    }));
    this._markerItems = list;
    this.setData({ list, markers });
  },
  onMarker(e) {
    const item = (this._markerItems || [])[e.markerId];
    if (item) this.setData({ card: item });
  },
  tapCard(e) {
    const item = (this.data.all || []).filter(x => x._id === e.currentTarget.dataset.id)[0];
    if (item) this.setData({ card: item });
  },
  openCard() {
    const c = this.data.card; if (!c) return;
    if (c.type === 'partner') wx.navigateTo({ url: '/pages/partner/partner?id=' + c._id });
    else wx.navigateTo({ url: '/pages/station/station?id=' + c._id });
  },
  goApply() { wx.navigateTo({ url: '/pages/apply/apply' }); }
});
