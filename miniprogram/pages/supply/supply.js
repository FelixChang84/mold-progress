const store = require('../../utils/store.js');

Page({
  data: {
    tab: 'base',
    filter: 'all',
    sum: {},
    base: [],
    hr: [],
    parts: [],
    partView: []
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    var sup = store.supply();
    var base = sup.base.slice().sort(function (a, b) {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      return a.pct - b.pct;
    });
    var hr = sup.hr.slice().sort(function (a, b) {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      return a.pct - b.pct;
    });
    this.setData({
      sum: sup.sum,
      base: base,
      hr: hr,
      parts: sup.parts
    });
    this.buildParts();
  },

  buildParts: function () {
    var f = this.data.filter;
    var all = this.data.parts;
    var arr = all.filter(function (p) {
      if (f === 'all') return true;
      if (f === 'own') return p.mode === 'own' || p.mode === 'mix';
      return p.mode === f;
    });
    this.setData({ partView: arr, filter: f });
  },

  onTab: function (e) {
    this.setData({ tab: e.currentTarget.dataset.k });
  },

  onFilter: function (e) {
    this.setData({ filter: e.currentTarget.dataset.k }, this.buildParts);
  },

  goDetail: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?no=' + e.currentTarget.dataset.no });
  }
});
