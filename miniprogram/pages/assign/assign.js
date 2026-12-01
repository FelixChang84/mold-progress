const store = require('../../utils/store.js');
const guard = require('../../utils/guard.js');

Page({
  data: {
    no: '',
    d: null,
    items: [],
    parts: [],
    supCount: 0,
    permHint: '',
    canIntake: false,
    expandAll: false
  },

  onLoad: function (opt) {
    this.setData({ no: opt.no || '' });
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    var a = store.assignOf(this.data.no);
    if (!a) {
      wx.showToast({ title: '模号不存在', icon: 'none' });
      return;
    }

    var old = {};
    this.data.parts.forEach(function (p) {
      if (p.open) old[p.name] = true;
    });
    var expand = this.data.expandAll;

    var base = [];
    var parts = [];
    a.items.forEach(function (it) {
      if (it.kind === 'part') {
        it.open = expand || old[it.name] || parts.length === 0;
        parts.push(it);
      } else {
        base.push(it);
      }
    });

    var supIds = {};
    a.items.forEach(function (it) {
      if (it.supId) supIds[it.supId] = 1;
      (it.procs || []).forEach(function (p) {
        if (p.mode === 'out') supIds[p.supFull] = 1;
      });
    });

    this.setData({
      d: { no: a.no, part: a.part, prod: a.prod, outs: a.outs, owns: a.owns },
      items: base,
      parts: parts,
      supCount: Object.keys(supIds).length,
      permHint: guard.hint('assign'),
      canIntake: store.canDo('intake').ok
    });
  },

  /* 文员 / 采购：录入零件（补录件自动铺 7 道工序） */
  onAddPart: function () {
    var that = this;
    guard.guard('intake', function () {
      wx.showModal({
        title: '录入零件',
        editable: true,
        placeholderText: '零件名称，如 滑块 / 镶针',
        content: '',
        success: function (res) {
          if (!res.confirm) return;
          var name = (res.content || '').trim();
          if (!name) {
            wx.showToast({ title: '请填写零件名称', icon: 'none' });
            return;
          }
          wx.showActionSheet({
            itemList: ['本厂自加工', '外发加工'],
            success: function (r) {
              var out = store.addPart(that.data.no, name, { mode: r.tapIndex === 1 ? 'out' : 'own' });
              if (out.ok) {
                wx.showToast({ title: '已录入 · 7 道工序已铺', icon: 'success' });
                that.refresh();
              } else {
                wx.showToast({ title: out.msg || '录入失败', icon: 'none' });
              }
            }
          });
        }
      });
    });
  },

  onDelPart: function (e) {
    var that = this;
    var name = e.currentTarget.dataset.name;
    guard.guard('intake', function () {
      wx.showModal({
        title: '删除零件',
        content: '删除「' + name + '」及其 7 道工序记录？已开工的件不允许删除。',
        success: function (res) {
          if (!res.confirm) return;
          var out = store.removePart(that.data.no, name);
          if (out.ok) {
            wx.showToast({ title: '已删除', icon: 'success' });
            that.refresh();
          } else {
            wx.showToast({ title: out.msg || '删除失败', icon: 'none' });
          }
        }
      });
    });
  },

  onToggle: function (e) {
    var i = Number(e.currentTarget.dataset.i);
    var parts = this.data.parts;
    parts[i].open = !parts[i].open;
    this.setData({ parts: parts });
  },

  onExpand: function () {
    var next = !this.data.expandAll;
    var parts = this.data.parts;
    parts.forEach(function (p) {
      p.open = next;
    });
    this.setData({ expandAll: next, parts: parts });
  },

  /* 选供应商：本厂自加工 = 索引 0（带"本厂"选项的列表才有） */
  onPick: function (e) {
    var that = this;
    var target = e.currentTarget.dataset.target;
    var idx = Number(e.detail.value);
    var opts = store.assignOptions(target);
    var id = opts.ids[idx] || '';
    var mode = id ? 'out' : 'own';
    var label = opts.names[idx] || '本厂自加工';

    guard.guard('assign', function () {
      var r = store.setAssign(that.data.no, target, mode, id);
      if (!r.ok) {
        wx.showToast({ title: r.msg || '保存失败', icon: 'none' });
        return;
      }
      wx.showToast({ title: mode === 'out' ? '已交给' + label : '已改为本厂', icon: 'none' });
      that.refresh();
    });
  },

  noop: function () {},

  goSuppliers: function () {
    wx.navigateTo({ url: '/pages/suppliers/suppliers' });
  },

  goDetail: function () {
    wx.navigateBack();
  }
});
