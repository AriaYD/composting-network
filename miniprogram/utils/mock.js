// 本地兜底：云环境未配置时，用 seed.js 提供与云函数同形状的返回。
const S = require('./seed');
const { BADGES } = require('./format');
function byId(arr, id) { return arr.filter(x => x._id === id)[0] || null; }
function displayName(m, stationView) {
  if (!m) return '一位邻居';
  if (m.visibility === 'anonymous') return '一位邻居';
  if (m.visibility === 'station' && !stationView) return '一位邻居';
  return m.nickname;
}
const api = {
  login() { const me = byId(S.members, 'm_zhou'); return { openid: 'local-demo', member: me }; },
  getMapData() { return { stations: S.stations, partners: S.partners }; },
  getStationDetail({ id }) {
    const st = byId(S.stations, id) || byId(S.partners, id);
    const pits = S.pits.filter(p => p.stationId === id);
    return { station: st, pits, profile: S.profiles[id] || null };
  },
  getPitDetail({ id }) {
    const pit = byId(S.pits, id);
    const round = S.rounds.filter(r => r.pitId === id)[0];
    const events = round ? S.roundEvents.filter(e => e.roundId === round._id) : [];
    const tests = round ? S.testRecords.filter(t => t.roundId === round._id) : [];
    const contributors = S.members.filter(m => m.role === 'member' || m.role === 'host').map(m => displayName(m, true));
    return { pit, round, events, tests, contributors };
  },
  getStoryData() {
    const round = byId(S.rounds, 'r_xz_1');
    const persons = S.members.filter(m => m.role !== 'admin')
      .map(m => ({ name: m.nickname, total: m.total })).sort((a, b) => b.total - a.total);
    const partnerRows = S.partners.map(p => ({ name: p.name, deliveries: p.deliveries, stdBuckets: p.stdBuckets }));
    return { round, events: S.roundEvents.filter(e => e.roundId === 'r_xz_1'), tests: S.testRecords.filter(t => t.roundId === 'r_xz_1'),
             honors: { persons, partners: partnerRows }, comments: S.commentsApproved, tasks: S.tasks };
  },
  submitRecord({ segmentId, containerKey, count }) {
    const seg = byId(S.segments, segmentId);
    if (!seg) return { ok: false, msg: '没有找到这个段' };
    if (seg.role === 'sealed') return { ok: false, msg: '封存中，不能投' };
    if (seg.role === 'harvest') return { ok: false, msg: '取用段，不能投' };
    const factor = { small: 0.5, bucket: 1, basket: 2 }[containerKey] || 1;
    return { ok: true, local: true, fertility: 1, stdBuckets: factor * (count || 1), msg: '记好了：肥力 +1（本地预览，未写入云端）' };
  },
  submitApplication(data) {
    return { ok: true, local: true, id: 'local_' + Date.now(), channel: data.contactChannel };
  },
  getMineData() {
    const me = byId(S.members, 'm_zhou');
    const stats = { deliveries: me.deliveries, labors: me.labors, weeks: me.weeks, endorsed: me.endorsed, termDays: me.termDays, harvestRounds: me.harvestRounds, isHost: 1, tests: me.tests };
    const badges = BADGES.map(b => {
      const cur = Math.min(stats[b.metric] || 0, b.target);
      return Object.assign({}, b, { current: stats[b.metric] || 0, earned: (stats[b.metric] || 0) >= b.target, progress: Math.round(cur / b.target * 100) });
    });
    return { member: me, badges, records: S.myRecords, tasks: S.tasks };
  },
  getWorkbench({ role }) {
    const out = { role, counts: {}, applications: [], comments: [], questions: [], profiles: [], testTodos: [], stationTodos: [] };
    if (role === 'admin') {
      out.applications = S.pendingApplications; out.comments = S.pendingComments;
      out.questions = S.questions.filter(q => q.answers.length === 0);
      out.profiles = Object.keys(S.profiles).map(k => S.profiles[k]).filter(p => p.status === 'pending');
      out.counts = { applications: out.applications.length, comments: out.comments.length, questions: out.questions.length, profiles: out.profiles.length };
    } else if (role === 'expert') {
      out.testTodos = [{ roundTitle: '第3轮', text: '待腐熟期检测' }];
      out.questions = S.questions.filter(q => q.answers.length === 0);
      out.counts = { tests: 1, questions: out.questions.length };
    } else if (role === 'host') {
      out.stationTodos = [{ text: '本站有 1 条记录待确认' }, { text: '公告任务报名待确认' }];
      out.counts = { station: 2 };
    }
    return out;
  }
};
module.exports = api;
