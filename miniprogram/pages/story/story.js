const cloud = require('../../utils/cloud');
Page({
  data: { round: null, events: [], tests: [], honors: null, comments: [], tasks: [], commentText: '' },
  onLoad() { cloud.call('getStoryData').then(d => this.setData(d)); },
  onShow() { const tb = this.getTabBar && this.getTabBar(); if (tb) tb.setData({ selected: 1 }); },
  onComment(e) { this.setData({ commentText: e.detail.value }); },
  sendComment() {
    if (!this.data.commentText.trim()) { wx.showToast({ title: '先写一句留言', icon: 'none' }); return; }
    cloud.call('postComment', { text: this.data.commentText, target: 'story' }).then(() => {
      wx.showToast({ title: '已提交，审核后公开', icon: 'none' }); this.setData({ commentText: '' });
    });
  },
  goRecord() { wx.navigateTo({ url: '/pages/record/record' }); }
});
