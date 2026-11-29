const cloud = require('../../utils/cloud');
const { validateContact, CHANNEL_WORD } = require('../../utils/format');
Page({
  data: { step: 1, identity: '', nickname: '', area: '', channel: 'phone', contact: '', note: '', done: false, err: '' },
  onLoad(q) { if (q.identity) this.setData({ identity: q.identity }); },
  pick(e) { this.setData({ identity: e.currentTarget.dataset.id }); },
  next() { if (!this.data.identity) { wx.showToast({ title: '先选一个身份', icon: 'none' }); return; } this.setData({ step: 2 }); },
  setF(e) { const k = e.currentTarget.dataset.k; const obj = {}; obj[k] = e.detail.value; this.setData(obj); },
  setChannel(e) { this.setData({ channel: e.currentTarget.dataset.c, err: '' }); },
  submit() {
    const d = this.data;
    if (!d.nickname.trim() || !d.area.trim()) { this.setData({ err: '称呼和所在区域要填' }); return; }
    const err = validateContact(d.channel, d.contact);
    if (err) { this.setData({ err }); return; }
    cloud.call('submitApplication', { identity: d.identity, nickname: d.nickname, area: d.area, contactChannel: d.channel, contact: d.contact.trim(), note: d.note })
      .then(r => {
        if (r && r.ok === false) { this.setData({ err: r.msg || '提交失败' }); return; }
        this.setData({ done: true });
      });
  }
});
