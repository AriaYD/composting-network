const cloud = require('../../utils/cloud');
Page({
  data: { pit: null, round: null, events: [], tests: [], contributors: [] },
  onLoad(q) { cloud.call('getPitDetail', { id: q.id }).then(d => this.setData(d)); }
});
