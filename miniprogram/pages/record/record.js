const cloud = require('../../utils/cloud');
const S = require('../../utils/seed');
const { CONTAINERS } = require('../../utils/format');
Page({
  data: { stations: S.stations, pits: [], segments: [], stationId: '', pitId: '', segmentId: '', containers: CONTAINERS, containerKey: 'bucket', count: 1, std: 1 },
  onLoad(q) {
    if (q.stationId) this.pickStation(q.stationId);
    if (q.pitId) { const pit = S.pits.filter(p => p._id === q.pitId)[0]; if (pit) { this.pickStation(pit.stationId); this.pickPit(q.pitId); } }
  },
  pickStation(id) {
    const pits = S.pits.filter(p => p.stationId === id);
    this.setData({ stationId: id, pits, pitId: '', segments: [], segmentId: '' });
    if (pits.length === 1) this.pickPit(pits[0]._id);
  },
  pickPit(id) {
    const segments = S.segments.filter(s => s.pitId === id);
    const fill = segments.filter(s => s.role === 'fill')[0];
    this.setData({ pitId: id, segments, segmentId: fill ? fill._id : '' });
  },
  tapStation(e) { this.pickStation(e.currentTarget.dataset.id); },
  tapPit(e) { this.pickPit(e.currentTarget.dataset.id); },
  tapSeg(e) {
    const seg = this.data.segments.filter(s => s._id === e.currentTarget.dataset.id)[0];
    if (!seg) return;
    if (seg.role === 'sealed') { wx.showToast({ title: '封存中，不能投', icon: 'none' }); return; }
    if (seg.role === 'harvest') { wx.showToast({ title: '取用段，不能投', icon: 'none' }); return; }
    this.setData({ segmentId: seg._id });
  },
  tapContainer(e) { this.setData({ containerKey: e.currentTarget.dataset.k }); this.calc(); },
  setCount(e) { this.setData({ count: Math.max(1, parseInt(e.detail.value) || 1) }); this.calc(); },
  calc() { const c = CONTAINERS.filter(x => x.key === this.data.containerKey)[0]; this.setData({ std: c.factor * this.data.count }); },
  nfc() {
    // NFC 读卡仅 Android 小程序可用（wx.getNFCAdapter）；不可用时走口头补记，由主理人确认。
    if (wx.getNFCAdapter) { wx.showToast({ title: '请把成员卡贴近手机背面', icon: 'none' }); }
    else wx.showToast({ title: '本机不支持 NFC，请口头报昵称补记', icon: 'none' });
  },
  submit() {
    if (!this.data.segmentId) { wx.showToast({ title: '先选站、坑和填入段', icon: 'none' }); return; }
    cloud.call('submitRecord', { stationId: this.data.stationId, pitId: this.data.pitId, segmentId: this.data.segmentId, containerKey: this.data.containerKey, count: this.data.count })
      .then(r => {
        if (r && r.ok === false) { wx.showToast({ title: r.msg || '提交失败', icon: 'none' }); return; }
        wx.showToast({ title: r.msg || '记好了：肥力 +1', icon: 'none', duration: 2200 });
      });
  }
});
