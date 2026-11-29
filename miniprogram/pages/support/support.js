const S = require('../../utils/seed');
const cloud = require('../../utils/cloud');
Page({
  data: { tab: 'kepu', cards: [], methods: [], questions: S.questions, tests: S.testRecords, qText: '' },
  onLoad() {
    this.setData({ cards: S.knowledge.filter(k => k.type === '科普'), methods: S.knowledge.filter(k => k.type === '方式') });
  },
  onShow() { const tb = this.getTabBar && this.getTabBar(); if (tb) tb.setData({ selected: 2 }); },
  setTab(e) { this.setData({ tab: e.currentTarget.dataset.t }); },
  onQ(e) { this.setData({ qText: e.detail.value }); },
  ask() {
    if (!this.data.qText.trim()) { wx.showToast({ title: '先写下问题', icon: 'none' }); return; }
    cloud.call('postQuestion', { title: this.data.qText }).then(() => { wx.showToast({ title: '已提交到问答区', icon: 'none' }); this.setData({ qText: '' }); });
  }
});
