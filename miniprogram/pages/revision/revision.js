const store = require('../../utils/store.js');
const guard = require('../../utils/guard.js');
const seed = require('../../utils/seed.js');
const u = require('../../utils/util.js');

var REASONS = ['客户设变', '试模整改', '尺寸超差', '外观缺陷', '装配干涉'];

Page({
  data: {
    moldNames: [],
    idx: 0,
    no: 'SP26128',
    rev: 0,
    reasons: REASONS,
    reason: '',
    t0: '',
    t0Txt: '未设定',
    group: ''
  },

  onLoad: function (options) {
    var idx = 0;
    var no = options.no || 'SP26128';
    seed.MOLDS.forEach(function (m, i) {
      if (m.no === no) idx = i;
    });
    this.setData({
      moldNames: seed.MOLDS.map(function (m) {
        return m.no + ' · ' + m.part;
      })
    });
    this.pick(idx);
  },

  pick: function (i) {
    var m = seed.MOLDS[i];
    this.setData({
      idx: i,
      no: m.no,
      rev: store.revOf(m.no),
      group: m.prod + ' · ' + m.mat + ' · ' + m.cav + ' · ' + seed.TPL_NAME[m.tpl]
    });
  },

  onPickMold: function (e) {
    this.pick(Number(e.detail.value));
  },

  onReason: function (e) {
    this.setData({ reason: e.currentTarget.dataset.v });
  },

  onInput: function (e) {
    this.setData({ reason: e.detail.value });
  },

  onT0: function (e) {
    this.setData({ t0: e.detail.value, t0Txt: u.md(e.detail.value) });
  },

  submit: function () {
    var r = (this.data.reason || '').trim();
    if (!r) {
      wx.showToast({ title: '请填写修模原因', icon: 'none' });
      return;
    }
    var that = this;
    guard.guard('editInfo', function () {
      wx.showModal({
        title: '确认新增 R' + (that.data.rev + 1),
        content: '模号 ' + that.data.no + '\n原因：' + r +
          '\n\n修模不改模号，历史 R0~R' + that.data.rev + ' 的节点与工时全部保留。',
        confirmText: '确认录入',
        success: function (res) {
          if (!res.confirm) return;
          var out = store.addRevision(that.data.no, r, that.data.t0);
          if (!out.ok) {
            wx.showToast({ title: out.msg || '录入失败', icon: 'none' });
            return;
          }
          wx.showToast({ title: '已录入 R' + out.rev, icon: 'success' });
          that.setData({ reason: '', rev: out.rev, t0: '', t0Txt: '未设定' });
        }
      });
    });
  },

  back: function () {
    wx.navigateBack({
      fail: function () {
        wx.switchTab({ url: '/pages/molds/molds' });
      }
    });
  }
});
