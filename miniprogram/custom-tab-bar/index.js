Component({
  data: { selected: 0 },
  methods: {
    goTab(e) {
      const path = e.currentTarget.dataset.path;
      wx.switchTab({ url: '/' + path });
    },
    goRecord() { wx.navigateTo({ url: '/pages/record/record' }); }
  }
});
