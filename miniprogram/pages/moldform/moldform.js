const store = require('../../utils/store.js');
const seed = require('../../utils/seed.js');
const guard = require('../../utils/guard.js');
const u = require('../../utils/util.js');

Page({
  data: {
    edit: false,
    f: {
      no: '', part: '', prod: '', mat: 'ABS', cav: '1×4', base: '3035',
      start: '', t0: '', hr: false, designOut: false, designSup: '', note: ''
    },
    matOpts: seed.MAT_OPTIONS,
    cavOpts: seed.CAV_OPTIONS,
    baseOpts: seed.BASE_OPTIONS,
    tplOpts: ['新开模', '外发开模', '共用改制'],
    tplKeys: ['A', 'B', 'C'],
    matIdx: 0,
    cavIdx: 1,
    baseIdx: 1,
    tplIdx: 0,
    supNames: [],
    supIds: [],
    supIdx: 0,
    permHint: '',
    today: ''
  },

  onLoad: function (opt) {
    var no = opt && opt.no;
    var today = u.today();
    var me = store.getUser();

    var sup = store.supOptions(['design'], false);
    var supIdx = 0;
    if (no) supIdx = Math.max(0, sup.ids.indexOf(store.moldDoc(no).designSup));

    if (no) {
      var d = store.getMold(no);
      if (!d) {
        wx.showToast({ title: '模号不存在', icon: 'none' });
        return;
      }
      var m = d.mold;
      this.setData({
        edit: true,
        f: {
          no: m.no,
          part: m.part,
          prod: m.prod,
          mat: m.mat,
          cav: m.cav,
          base: m.base,
          start: m.start,
          t0: d.stat.t0,
          hr: !!m.hr,
          designOut: !!d.stat.designOut,
          designSup: d.stat.designSupId || (sup.ids[0] || ''),
          note: m.note || ''
        },
        matIdx: Math.max(0, seed.MAT_OPTIONS.indexOf(m.mat)),
        cavIdx: Math.max(0, seed.CAV_OPTIONS.indexOf(m.cav)),
        baseIdx: Math.max(0, seed.BASE_OPTIONS.indexOf(m.base)),
        tplIdx: Math.max(0, ['A', 'B', 'C'].indexOf(m.tpl)),
        supNames: sup.names,
        supIds: sup.ids,
        supIdx: supIdx,
        today: today,
        permHint: guard.hint('editInfo')
      });
      this._act = 'editInfo';
      this._orig = { out: !!d.stat.designOut, sup: d.stat.designSupId || '' };
    } else {
      this.setData({
        f: {
          no: '', part: '', prod: '', mat: 'ABS', cav: '1×4', base: '3035',
          start: today, t0: u.addDays(today, 58), hr: false, designOut: false,
          designSup: sup.ids[0] || '', note: ''
        },
        supNames: sup.names,
        supIds: sup.ids,
        supIdx: 0,
        today: today,
        permHint: guard.hint('create')
      });
      this._act = 'create';
    }
  },

  onInput: function (e) {
    var f = e.currentTarget.dataset.f;
    var patch = {};
    patch['f.' + f] = e.detail.value;
    this.setData(patch);
  },

  onPick: function (e) {
    var f = e.currentTarget.dataset.f;
    var i = Number(e.detail.value);
    var patch = {};
    if (f === 'mat') {
      patch['f.mat'] = this.data.matOpts[i];
      patch.matIdx = i;
    } else if (f === 'cav') {
      patch['f.cav'] = this.data.cavOpts[i];
      patch.cavIdx = i;
    } else if (f === 'base') {
      patch['f.base'] = this.data.baseOpts[i];
      patch.baseIdx = i;
    } else if (f === 'tpl') {
      patch['f.tpl'] = this.data.tplKeys[i];
      patch.tplIdx = i;
    } else if (f === 'start') {
      patch['f.start'] = e.detail.value;
      patch['f.t0'] = u.addDays(e.detail.value, 58);
    } else if (f === 't0') {
      patch['f.t0'] = e.detail.value;
    } else if (f === 'designSup') {
      patch['f.designSup'] = this.data.supIds[i];
      patch.supIdx = i;
    }
    this.setData(patch);
  },

  onSwitch: function (e) {
    var f = e.currentTarget.dataset.f;
    var v = e.detail.value;

    // 设计外发属于设计人员的判断，文员改档案时不允许顺手改
    if (f === 'designOut' && !store.canDo('design').ok) {
      var back = {};
      back['f.designOut'] = !v;
      this.setData(back);
      wx.showToast({ title: '设计是否外发由设计人员确认', icon: 'none' });
      return;
    }

    var patch = {};
    patch['f.' + f] = v;
    this.setData(patch);
  },

  onSave: function () {
    var that = this;
    guard.guard(this._act, function () {
      that.doSave();
    });
  },

  doSave: function () {
    var f = this.data.f;
    var that = this;
    var r;

    if (this.data.edit) {
      r = store.updateMold(f.no, {
        part: f.part, prod: f.prod, mat: f.mat, cav: f.cav, base: f.base,
        start: f.start, hr: f.hr, note: f.note, tpl: f.tpl, t0: f.t0
      });
      // 设计外发没改动就不写流水，避免每次保存都刷一条"设计改为…"
      var o = this._orig || { out: false, sup: '' };
      if (r.ok && store.canDo('design').ok && (f.designOut !== o.out || (f.designOut && f.designSup !== o.sup))) {
        store.setDesign(f.no, { out: f.designOut, sup: f.designSup });
      }
    } else {
      r = store.createMold(f);
    }

    if (!r.ok) {
      wx.showToast({ title: r.msg || '保存失败', icon: 'none' });
      return;
    }

    wx.showToast({ title: this.data.edit ? '档案已更新' : '模号已建立', icon: 'success' });
    setTimeout(function () {
      if (that.data.edit) {
        wx.navigateBack();
      } else {
        wx.redirectTo({ url: '/pages/detail/detail?no=' + r.no });
      }
    }, 600);
  },

  goAssign: function () {
    wx.navigateTo({ url: '/pages/assign/assign?no=' + this.data.f.no });
  }
});
