/* 供应商名录（小程序端）
 *
 * 与网页共用一份数据与一套判定：
 *   读：GET  /api/state 的 sups → 覆盖本地镜像（本地只做离线展示缓存）
 *   写：POST /api/supplier/op
 *       add  新增（需主管 / 设计 / 采购）
 *       edit 修改（含启停，需同上 + 本人登录密码）
 *       del  删除（需同上 + 本人登录密码，默认名录与自建一视同仁）
 *   仓库：改 / 删 / 新增成功后服务端自动提交 GitHub，结果在页面顶部状态条回显
 *
 * 权限按钮的显隐只是体验，真正的拦截在服务端 —— 改本文件绕不过去。
 */

const store = require('../../utils/store.js');
const api = require('../../utils/api.js');

var EMPTY_FORM = { name: '', contact: '', phone: '', email: '', addr: '', lead: '7' };

Page({
  data: {
    groups: [],
    total: 0,
    off: 0,
    cats: [],
    catNames: [],
    filter: 'all',

    online: false,
    loading: false,

    me: null,
    meTxt: '',
    editor: false,

    notice: '',
    syncTxt: '',
    syncBad: false,
    canRetry: false,

    rowVer: 0,
    busy: false,

    adding: false,
    form: EMPTY_FORM,
    catIdx: 0,

    edit: { show: false, id: '', name: '', contact: '', phone: '', email: '', addr: '', lead: '0', catIdx: 0, on: true, pwd: '', err: '' },
    del: { show: false, id: '', name: '', pwd: '', err: '' }
  },

  onLoad: function () {
    this.setData({
      cats: store.cats,
      catNames: store.cats.map(function (c) { return c.name; })
    });
  },

  onShow: function () {
    this.fillIdentity();
    this.refresh();
    if (api.logged()) {
      this.pull();
      this.loadSync();
    } else {
      this.setData({
        online: false,
        notice: '未登录：以下为本机缓存的名录，只能查看。登录后可按下述权限维护。',
        syncTxt: '',
        canRetry: false
      });
    }
  },

  onPullDownRefresh: function () {
    var that = this;
    var p = api.logged() ? that.pull() : Promise.resolve();
    p.then(function () {
      that.loadSync();
      wx.stopPullDownRefresh();
    }, function () {
      wx.stopPullDownRefresh();
    });
  },

  fillIdentity: function () {
    var m = api.me();
    this.setData({
      me: m,
      meTxt: m ? m.name + ' · ' + api.groupText(m.grp) : '',
      editor: api.isSupEditor()
    });
  },

  refresh: function () {
    var r = store.suppliers(this.data.filter);
    this.setData({ groups: r.groups, total: r.total, off: r.off });
  },

  /* ---------------- 云端读取 ---------------- */

  pull: function () {
    var that = this;
    that.setData({ loading: true });
    return api.state().then(function (r) {
      var d = r.data || {};
      if (Array.isArray(d.sups)) store.applyCloudSups(d.sups);
      that.setData({
        loading: false,
        online: true,
        rowVer: r.rowVer,
        notice: '',
        editor: api.isSupEditor()
      });
      that.refresh();
      return true;
    }, function (e) {
      var still = api.logged();
      that.setData({
        loading: false,
        online: false,
        editor: still ? api.isSupEditor() : false,
        notice: (still ? '云端读取失败：' + e.message : '登录已过期，请重新登录') + '（下面显示的是本机缓存）'
      });
      return false;
    });
  },

  loadSync: function () {
    var that = this;
    if (!api.logged() || !api.isSupEditor()) {
      that.setData({ syncTxt: '', canRetry: false });
      return;
    }
    api.supSync().then(function (r) {
      if (!r.ok) {
        that.setData({ syncTxt: '仓库同步状态读取失败', syncBad: true, canRetry: true });
        return;
      }
      var d = r.data || {};
      var last = (d.last || [])[0];
      if (!d.configured) {
        that.setData({ syncTxt: '仓库同步未配置（数据已存云端）', syncBad: true, canRetry: false });
        return;
      }
      if (!last) {
        that.setData({ syncTxt: '尚无仓库提交记录', syncBad: false, canRetry: false });
        return;
      }
      var ok = last.status === 'ok';
      that.setData({
        syncTxt: (ok ? '已同步到仓库 · ' : '仓库同步失败 · ') +
          String(last.at || '').replace('T', ' ').slice(0, 16) +
          (ok ? '' : ' · ' + (last.message || '') + '，可点右侧重试'),
        syncBad: !ok,
        canRetry: !ok
      });
    }, function (e) {
      that.setData({ syncTxt: '仓库同步状态读取失败：' + e.message, syncBad: true, canRetry: true });
    });
  },

  onRetrySync: function () {
    var that = this;
    if (that.data.busy) return;
    that.setData({ busy: true });
    api.supSyncRetry().then(function (r) {
      that.setData({ busy: false });
      if (!r.ok) {
        wx.showToast({ title: (r.data && r.data.error) || '重试失败', icon: 'none' });
        return;
      }
      var s = (r.data && r.data.sync) || {};
      wx.showToast({ title: s.msg || '已重试', icon: 'none' });
      that.loadSync();
    }, function (e) {
      that.setData({ busy: false });
      wx.showToast({ title: e.message, icon: 'none' });
    });
  },

  /* ---------------- 登录 / 权限 ---------------- */

  goLogin: function () {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  onNoticeTap: function () {
    if (!api.logged()) wx.navigateTo({ url: '/pages/login/login' });
  },

  needLogin: function () {
    wx.showModal({
      title: '需要登录',
      content: '供应商维护要确认操作人身份，请先用本人在网页端开通的账号登录。',
      confirmText: '去登录',
      success: function (res) {
        if (res.confirm) wx.navigateTo({ url: '/pages/login/login' });
      }
    });
  },

  noPerm: function () {
    var m = api.me();
    wx.showModal({
      title: '无维护权限',
      content: '当前岗位是' + api.groupText(m && m.grp) + '，供应商的新增 / 修改 / 删除仅对主管、设计、采购开放。需要处理请找这三类同事。',
      showCancel: false
    });
  },

  /* ---------------- 筛选与新增 ---------------- */

  onFilter: function (e) {
    this.setData({ filter: e.currentTarget.dataset.k }, this.refresh);
  },

  onToggleAdd: function () {
    if (!api.logged()) { this.needLogin(); return; }
    if (!api.isSupEditor()) { this.noPerm(); return; }
    this.setData({ adding: !this.data.adding });
  },

  onInput: function (e) {
    var patch = {};
    patch['form.' + e.currentTarget.dataset.f] = e.detail.value;
    this.setData(patch);
  },

  onPickCat: function (e) {
    this.setData({ catIdx: Number(e.detail.value) });
  },

  onAdd: function () {
    var that = this;
    if (that.data.busy) return;
    var f = that.data.form;
    var cat = that.data.cats[that.data.catIdx] || that.data.cats[0];

    if (!String(f.name || '').trim()) { wx.showToast({ title: '请填写供应商名称', icon: 'none' }); return; }
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) { wx.showToast({ title: '邮件格式不对', icon: 'none' }); return; }
    var lead = Number(f.lead);
    if (!isFinite(lead) || Math.floor(lead) !== lead || lead < 0 || lead > 999) {
      wx.showToast({ title: '交期需为 0-999 的整数', icon: 'none' }); return;
    }

    that.setData({ busy: true });
    api.supOp('add', {
      row_ver: that.data.rowVer,
      patch: {
        name: f.name, cat: cat.code, catName: cat.name,
        contact: f.contact, phone: f.phone, email: f.email, addr: f.addr, lead: lead
      }
    }).then(function (r) {
      that.setData({ busy: false });
      if (that.afterOp(r, '已添加 ' + f.name)) {
        that.setData({ adding: false, form: EMPTY_FORM });
      }
    }, function (e) {
      that.setData({ busy: false });
      wx.showToast({ title: e.message, icon: 'none' });
    });
  },

  /* ---------------- 编辑（含启停） ---------------- */

  onEdit: function (e) {
    if (!api.logged()) { this.needLogin(); return; }
    if (!api.isSupEditor()) { this.noPerm(); return; }

    var id = e.currentTarget.dataset.id;
    var s = store.supById(id);
    if (!s) { wx.showToast({ title: '该供应商已不存在', icon: 'none' }); return; }

    var catIdx = 0;
    this.data.cats.forEach(function (c, i) { if (c.code === s.cat) catIdx = i; });

    this.setData({
      edit: {
        show: true, id: s.id, name: s.name, contact: s.contact || '', phone: s.phone || '',
        email: s.email || '', addr: s.addr || '', lead: String(s.lead || 0),
        catIdx: catIdx, on: s.on !== false, pwd: '', err: ''
      }
    });
  },

  onEditInput: function (e) {
    var patch = {};
    patch['edit.' + e.currentTarget.dataset.f] = e.detail.value;
    patch['edit.err'] = '';
    this.setData(patch);
  },

  onEditPickCat: function (e) {
    this.setData({ 'edit.catIdx': Number(e.detail.value), 'edit.err': '' });
  },

  onEditToggleOn: function () {
    this.setData({ 'edit.on': !this.data.edit.on, 'edit.err': '' });
  },

  onEditClose: function () {
    this.setData({ 'edit.show': false });
  },

  onEditSubmit: function () {
    var that = this;
    if (that.data.busy) return;
    var ed = that.data.edit;
    var cat = that.data.cats[ed.catIdx] || that.data.cats[0];

    if (!String(ed.name || '').trim()) { that.setErr('edit', '请填写供应商名称'); return; }
    if (ed.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ed.email)) { that.setErr('edit', '邮件格式不对'); return; }
    var lead = Number(ed.lead);
    if (!isFinite(lead) || Math.floor(lead) !== lead || lead < 0 || lead > 999) {
      that.setErr('edit', '交期需为 0-999 的整数'); return;
    }
    if (!ed.pwd) { that.setErr('edit', '请输入你本人的登录密码'); return; }

    that.setData({ busy: true });
    api.supOp('edit', {
      id: ed.id,
      row_ver: that.data.rowVer,
      pwd: ed.pwd,
      patch: {
        name: ed.name, cat: cat.code, catName: cat.name,
        contact: ed.contact, phone: ed.phone, email: ed.email, addr: ed.addr,
        lead: lead, on: ed.on
      }
    }).then(function (r) {
      that.setData({ busy: false });
      if (r.ok) {
        that.afterOp(r, '已保存 ' + ed.name);
        that.setData({ 'edit.show': false });
        return;
      }
      if (r.status === 401) { that.setErr('edit', '登录已过期，请重新登录'); return; }
      if (r.data && r.data.conflict) {
        that.applyConflict(r.data.current);
        that.setErr('edit', (r.data && r.data.error) || '名录已被他人更新，请重试');
        return;
      }
      that.setErr('edit', (r.data && r.data.error) || '保存失败');
    }, function (e) {
      that.setData({ busy: false });
      that.setErr('edit', e.message || '网络异常');
    });
  },

  /* ---------------- 删除 ---------------- */

  onDel: function (e) {
    if (!api.logged()) { this.needLogin(); return; }
    if (!api.isSupEditor()) { this.noPerm(); return; }

    var id = e.currentTarget.dataset.id;
    var s = store.supById(id);
    if (!s) { wx.showToast({ title: '该供应商已不存在', icon: 'none' }); return; }
    this.setData({ del: { show: true, id: s.id, name: s.name, pwd: '', err: '' } });
  },

  onDelInput: function (e) {
    this.setData({ 'del.pwd': e.detail.value, 'del.err': '' });
  },

  onDelClose: function () {
    this.setData({ 'del.show': false });
  },

  onDelSubmit: function () {
    var that = this;
    if (that.data.busy) return;
    var d = that.data.del;
    if (!d.pwd) { that.setErr('del', '请输入你本人的登录密码'); return; }

    that.setData({ busy: true });
    api.supOp('del', { id: d.id, row_ver: that.data.rowVer, pwd: d.pwd }).then(function (r) {
      that.setData({ busy: false });
      if (r.ok) {
        that.afterOp(r, '已删除 ' + d.name);
        that.setData({ 'del.show': false });
        return;
      }
      if (r.status === 401) { that.setErr('del', '登录已过期，请重新登录'); return; }
      if (r.data && r.data.conflict) {
        that.applyConflict(r.data.current);
        that.setErr('del', (r.data && r.data.error) || '名录已被他人更新，请重试');
        return;
      }
      that.setErr('del', (r.data && r.data.error) || '删除失败');
    }, function (e) {
      that.setData({ busy: false });
      that.setErr('del', e.message || '网络异常');
    });
  },

  /* ---------------- 公共处理 ---------------- */

  setErr: function (which, msg) {
    var patch = {};
    patch[which + '.err'] = msg;
    this.setData(patch);
  },

  /* 服务端返回冲突时把最新名录铺回本地，让用户看到真实数据再重试 */
  applyConflict: function (cur) {
    if (!cur) return;
    var d = cur.data || {};
    if (Array.isArray(d.sups)) store.applyCloudSups(d.sups);
    if (typeof cur.row_ver === 'number') this.setData({ rowVer: cur.row_ver });
    this.refresh();
  },

  /* 成功后的统一收尾：铺回云端名录、刷新、回显仓库同步结果 */
  afterOp: function (r, okText) {
    if (!r.ok) {
      var msg = (r.data && r.data.error) || '操作失败';
      if (r.status === 401) { msg = '登录已过期，请重新登录'; this.fillIdentity(); }
      wx.showToast({ title: msg, icon: 'none' });
      if (r.data && r.data.conflict) this.applyConflict(r.data.current);
      return false;
    }
    var d = r.data || {};
    if (Array.isArray(d.sups)) store.applyCloudSups(d.sups);
    if (typeof d.row_ver === 'number') this.setData({ rowVer: d.row_ver });
    this.refresh();

    var sync = d.sync || {};
    if (sync.status === 'ok') {
      this.setData({ syncTxt: '已同步到仓库 · ' + String(sync.at || '').replace('T', ' ').slice(0, 16), syncBad: false, canRetry: false });
    } else if (sync.status === 'failed') {
      this.setData({ syncTxt: '已存云端，但仓库同步失败 · ' + (sync.error || '') + '，可点右侧重试', syncBad: true, canRetry: true });
    } else if (sync.status === 'unconfigured') {
      this.setData({ syncTxt: '已存云端 · 仓库同步未配置', syncBad: true, canRetry: false });
    }

    wx.showToast({ title: okText || d.msg || '已完成', icon: 'none' });
    return true;
  }
});
