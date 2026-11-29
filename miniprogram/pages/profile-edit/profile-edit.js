const cloud = require('../../utils/cloud');
const S = require('../../utils/seed');
const { BLACKLIST } = require('../../utils/format');
const REQUIRED = ['name', 'area', 'oneLine', 'cover', 'guide', 'openHours'];
Page({
  data: { targets: [], targetId: '', form: { tags: [] }, images: [], blacklist: BLACKLIST, completeness: 0, tagsAll: ['有菜地','可参观','有寄卖','亲子友好','可停车','近公交','有厕所','可带宠物'] },
  onLoad() {
    const role = wx.getStorageSync('demoRole') || 'member';
    let targets = S.stations.concat(S.partners);
    if (role === 'host') targets = targets.filter(t => t.hostId === 'm_zhou');
    this.setData({ targets });
    if (targets.length) this.loadProfile(targets[0]._id);
  },
  loadProfile(id) {
    const p = S.profiles[id] || { stationId: id, status: 'draft', oneLine: '', intro: '', tags: [], guide: [], images: [], completeness: 0 };
    const st = S.stations.concat(S.partners).filter(x => x._id === id)[0] || {};
    const form = Object.assign({}, p, { name: st.name || '', area: st.area || '', guideText: (p.guide || []).join('\n'), showAddress: true, showContact: false, openHours: p.openHours || '' });
    this.setData({ targetId: id, form, images: p.images || [] });
    this.calc();
  },
  pickTarget(e) { this.loadProfile(e.currentTarget.dataset.id); },
  setF(e) { const k = e.currentTarget.dataset.k; const f = Object.assign({}, this.data.form); f[k] = e.detail.value; this.setData({ form: f }); this.calc(); },
  setSwitch(e) { const k = e.currentTarget.dataset.k; const f = Object.assign({}, this.data.form); f[k] = e.detail.value; this.setData({ form: f }); },
  toggleTag(e) {
    const t = e.currentTarget.dataset.t; const tags = (this.data.form.tags || []).slice();
    const i = tags.indexOf(t); if (i >= 0) tags.splice(i, 1); else tags.push(t);
    const f = Object.assign({}, this.data.form, { tags }); this.setData({ form: f });
  },
  calc() {
    const f = this.data.form;
    const vals = { name: f.name, area: f.area, oneLine: f.oneLine, cover: (this.data.images.length || f.coverText) ? '1' : '', guide: f.guideText, openHours: f.openHours };
    const done = REQUIRED.filter(k => (vals[k] || '').toString().trim()).length;
    this.setData({ completeness: Math.round(done / REQUIRED.length * 100) });
  },
  addImage() {
    // 云环境可用时走 chooseMedia + 云存储上传；本地预览用占位图条目。
    const imgs = this.data.images.concat([{ text: '新图片（占位）', type: '环境', caption: '' }]);
    this.setData({ images: imgs }); this.calc();
  },
  setCover(e) { wx.showToast({ title: '已设为封面（演示）', icon: 'none' }); },
  delImage(e) { const imgs = this.data.images.slice(); imgs.splice(e.currentTarget.dataset.i, 1); this.setData({ images: imgs }); this.calc(); },
  payload() {
    const f = this.data.form;
    return { stationId: this.data.targetId, oneLine: f.oneLine, intro: f.intro, tags: f.tags, guide: (f.guideText || '').split('\n').filter(x => x.trim()), warning: f.warning || '', openHours: f.openHours, extraReject: f.extraReject || '', showAddress: !!f.showAddress, showContact: !!f.showContact, images: this.data.images };
  },
  save() { cloud.call('saveStationProfile', this.payload()).then(() => wx.showToast({ title: '草稿已保存', icon: 'none' })); },
  preview() { wx.navigateTo({ url: '/pages/station/station?id=' + this.data.targetId }); },
  submit() { cloud.call('submitStationProfile', this.payload()).then(() => wx.showToast({ title: '已提交审核，等管理员发布', icon: 'none' })); }
});
