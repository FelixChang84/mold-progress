const store = require('../../utils/store.js');
const guard = require('../../utils/guard.js');

Page({
  data: {
    keyword: '',
    active: 'all',
    filters: [
      { k: 'all', t: '全部' },
      { k: 'S2', t: '设计中' },
      { k: 'S4', t: '加工中' },
      { k: 'S5', t: '装配中' },
      { k: 'blk', t: '阻塞' }
    ],
    groups: [],
    sum: { count: 0, avg: 0, over: 0, run: 0, out: 0, kit: 0 },
    subLine: '',
    scopeTxt: '',
    scopeAll: true,
    permHint: ''
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    var all = store.listMolds();
    var kw = (this.data.keyword || '').trim().toUpperCase();
    var act = this.data.active;

    var list = all.filter(function (m) {
      if (kw && m.no.toUpperCase().indexOf(kw) < 0 && m.part.toUpperCase().indexOf(kw) < 0) return false;
      if (act === 'all') return true;
      if (act === 'blk') return m.blk > 0;
      return m.curStageCode === act;
    });

    var map = {};
    var order = [];
    list.forEach(function (m) {
      if (!map[m.prod]) {
        map[m.prod] = { prod: m.prod, list: [], sum: 0, n: 0 };
        order.push(m.prod);
      }
      map[m.prod].list.push({
        no: m.no,
        part: m.part,
        cav: m.cav,
        tplName: m.tplName,
        pct: m.pct,
        st: m.st,
        stText: m.stText,
        stCls: m.stCls,
        barCls: m.barCls,
        curStage: m.curStage,
        stages: m.stages,
        partsTxt: '本厂 ' + m.partsOwn + ' · 外发 ' + m.partsOut,
        hr: m.hr,
        over: m.over,
        t0Txt: m.t0Txt,
        flags: buildFlags(m),
        designDone: m.designDone,
        allBack: m.allBack
      });
      map[m.prod].sum += m.pct;
      map[m.prod].n++;
    });

    var groups = order.map(function (p) {
      var g = map[p];
      g.pct = Math.round(g.sum / g.n);
      return g;
    });

    var sum = {
      count: list.length,
      avg: list.length ? Math.round(list.reduce(function (a, b) { return a + b.pct; }, 0) / list.length) : 0,
      over: list.reduce(function (a, b) { return a + b.over; }, 0),
      run: list.filter(function (m) { return m.st === 'run'; }).length,
      out: list.filter(function (m) { return m.designOut; }).length,
      kit: list.filter(function (m) { return m.allBack; }).length
    };

    var hint = guard.hint('create');
    var p = store.myPerm();
    this.setData({
      groups: groups,
      sum: sum,
      permHint: hint,
      subLine: sum.out + ' 套设计外发 · ' + sum.kit + ' 套零件已齐套' + (hint ? ' · 建号' + hint : ''),
      scopeTxt: p.scopeTxt,
      scopeAll: p.scopeKey === 'all'
    });
  },

  onSearch: function (e) {
    this.setData({ keyword: e.detail.value }, this.refresh);
  },

  onFilter: function (e) {
    this.setData({ active: e.currentTarget.dataset.k }, this.refresh);
  },

  goDetail: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?no=' + e.currentTarget.dataset.no });
  },

  /* 主管建新模号 */
  goNew: function () {
    guard.guard('create', function () {
      wx.navigateTo({ url: '/pages/moldform/moldform' });
    });
  }
});

/* 卡片上的小标记：设计外发 / 设计完成 / 零件齐套，一眼看出这套模走到哪 */
function buildFlags(m) {
  var f = [];
  if (m.designOut) f.push({ t: '设计外发', cls: 'tag-out' });
  if (m.designDone) f.push({ t: '设计已完成', cls: 'tag-own' });
  if (m.allBack) f.push({ t: '零件齐套', cls: 'st-done' });
  return f;
}
