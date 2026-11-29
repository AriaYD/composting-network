// 全网共用口径：容器折算、黑名单、联系方式校验、徽章目录、肥力价目
const CONTAINERS = [
  { key: 'small',  name: '小盆',   factor: 0.5 },
  { key: 'bucket', name: '家用桶', factor: 1 },
  { key: 'basket', name: '大筐',   factor: 2 }
];
const BLACKLIST = ['塑料','玻璃','金属','油污过重','化学清洁剂残留','病死畜禽','医疗废物'];
const FERTILITY_RATES = { delivery: 1, labor_normal: 3, labor_big: 6, knowledge: 10 };
const BADGES = [
  { id:'b_first',  name:'初投',     desc:'完成第一次投递', target:1,  metric:'deliveries' },
  { id:'b_10',     name:'十投',     desc:'累计投递 10 次', target:10, metric:'deliveries' },
  { id:'b_50',     name:'五十投',   desc:'累计投递 50 次', target:50, metric:'deliveries' },
  { id:'b_weeks',  name:'连投四周', desc:'连续 4 周都有投递', target:4, metric:'weeks' },
  { id:'b_labor',  name:'劳作五次', desc:'公告任务被确认 5 次', target:5, metric:'labors' },
  { id:'b_expert', name:'专家认可', desc:'回答获得专家认可', target:1, metric:'endorsed' },
  { id:'b_term',   name:'节气限定', desc:'节气当天参与（下一节气：小雪 11月22日）', target:1, metric:'termDays' },
  { id:'b_harvest',name:'同轮收获', desc:'所在轮次完成收获时在名单中', target:1, metric:'harvestRounds' },
  { id:'b_host',   name:'主理人',   desc:'担任堆肥站主理人', target:1, metric:'isHost' },
  { id:'b_tester', name:'检测员',   desc:'完成一次轮次检测', target:1, metric:'tests' }
];
function validateContact(channel, value) {
  const v = (value || '').trim();
  if (channel === 'phone') {
    const d = v.replace(/[\s-]/g, '');
    return /^\d{11}$/.test(d) ? '' : '手机号要填 11 位数字';
  }
  if (channel === 'email') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : '邮箱格式不对，要带 @ 和域名';
  }
  if (channel === 'wechat') {
    return v ? '' : '微信号不能为空';
  }
  return '请选择联系方式';
}
const CHANNEL_WORD = { phone: '手机号', wechat: '微信', email: '邮箱' };
const SEG_TEXT = { fill: '只进 · 填入中', sealed: '封存发酵', harvest: '可取用' };
module.exports = { CONTAINERS, BLACKLIST, FERTILITY_RATES, BADGES, validateContact, CHANNEL_WORD, SEG_TEXT };
