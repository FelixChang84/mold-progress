const store = require('../../utils/store.js');
const guard = require('../../utils/guard.js');

Page({
  data: {
    groups: [],
    total: 0,
    off: 0,
    cats: [],
    filter: 'all',
    adding: false,
    form: { name: '', contact: '', phone: '', email: '', addr: '', lead: '7' },
    catIdx: 0,
    catNames: [],
    permHint: ''
  },

  onLoad: function () {
    this.setData({
      cats: store.cats,
      catNames: store.cats.map(function (c) { return c.name; })
    });
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    var r = store.suppliers(this.data.filter);
    this.setData({
      groups: r.groups,
      total: r.total,
      off: r.off,
      permHint: guard.hint('supplier')
    });
  },

  onFilter: function (e) {
    this.setData({ filter: e.currentTarget.dataset.k }, this.refresh);
  },

  onToggleAdd: function () {
    this.setData({ adding: !this.data.adding });
  },

  onInput: function (e) {
    var f = e.currentTarget.dataset.f;
    var patch = {};
    patch['form.' + f] = e.detail.value;
    this.setData(patch);
  },

  onPickCat: function (e) {
    this.setData({ catIdx: Number(e.detail.value) });
  },

  onAdd: function () {
    var that = this;
    var f = this.data.form;
    guard.guard('supplier', function () {
      var r = store.addSupplier({
        name: f.name,
        cat: that.data.cats[that.data.catIdx].code,
        contact: f.contact,
        phone: f.phone,
        email: f.email,
        addr: f.addr,
        lead: f.lead
      });
      if (!r.ok) {
        wx.showToast({ title: r.msg, icon: 'none' });
        return;
      }
      that.setData({
        adding: false,
        form: { name: '', contact: '', phone: '', email: '', addr: '', lead: '7' }
      });
      that.refresh();
      wx.showToast({ title: '已添加', icon: 'success' });
    });
  },

  onToggle: function (e) {
    var that = this;
    var id = e.currentTarget.dataset.id;
    var on = e.currentTarget.dataset.on;
    guard.guard('supplier', function () {
      var r = store.toggleSupplier(id);
      if (!r.ok) {
        wx.showToast({ title: r.msg, icon: 'none' });
        return;
      }
      that.refresh();
      wx.showToast({ title: on ? '已停用' : '已启用', icon: 'none' });
    });
  }
});
