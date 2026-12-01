const store = require('../../utils/store.js');
const guard = require('../../utils/guard.js');
const api = require('../../utils/api.js');

Page({
  data: {
    user: {},
    idx: 0,
    peopleNames: [],
    stat: { total: 0, done: 0, todo: 0, over: 0, week: 0, ontime: 0, stages: [] },
    nodes: [],
    molds: [],
    perm: { groupName: '', role: '', scope: '', scopeTxt: '', can: [], cannot: [] },
    quota: { used: 0, max: 8, left: 0 },
    members: 0,
    onlyTodo: true,
    online: { logged: false, name: '', grpTxt: '', editor: false }
  },

  onLoad: function () {
    this.refresh();
  },

  onShow: function () {
    this.refresh();
  },

  onPullDownRefresh: function () {
    this.refresh();
    setTimeout(function () { wx.stopPullDownRefresh(); }, 500);
  },

  refresh: function () {
    var me = store.getUser();
    var list = store.members();
    var idx = 0;
    list.forEach(function (p, i) {
      if (p.id === me.id) idx = i;
    });

    var stat = store.myStat(me.id);
    var nodes = store.myNodes(me.id, this.data.onlyTodo).slice(0, 30).map(function (n, i) {
      return {
        k: i,
        no: n.no,
        name: n.name,
        stageName: n.stageName,
        planTxt: n.planTxt,
        stText: n.stText,
        stCls: n.stCls,
        dotCls: n.dotCls,
        modeText: n.modeText,
        isOut: n.mode === 'out',
        over: n.over,
        flagTxt: n.over ? '逾期' : (n.due ? '本周' : n.planTxt),
        flagCls: n.over ? 'st-blk' : (n.due ? 'st-run' : 'st-wait')
      };
    });

    var mine = {};
    store.myNodes(me.id, false).forEach(function (n) {
      mine[n.no] = 1;
    });
    var molds = store.listMolds().filter(function (m) {
      return mine[m.no];
    }).map(function (m) {
      return { no: m.no, part: m.part, pct: m.pct, barCls: m.barCls, curStage: m.curStage };
    });

    this.setData({
      user: { id: me.id, name: me.name, role: me.role, color: me.color, initial: me.name.slice(0, 1) },
      idx: idx,
      peopleNames: list.map(function (p) { return p.name + ' · ' + p.role; }),
      stat: stat,
      nodes: nodes,
      molds: molds,
      perm: store.myPerm(),
      quota: store.quota(),
      members: list.length,
      online: this.onlineInfo()
    });
  },

  /* 云端登录态（供应商维护用）；只读展示，改动都走登录页 */
  onlineInfo: function () {
    var m = api.me();
    if (!api.logged() || !m) return { logged: false, name: '', grpTxt: '', editor: false };
    return {
      logged: true,
      name: m.name,
      grpTxt: api.groupText(m.grp),
      editor: api.isSupEditor()
    };
  },

  goLogin: function () {
    wx.navigateTo({ url: '/pages/login/login' });
  },

  onLogout: function () {
    var that = this;
    wx.showModal({
      title: '退出协同账号',
      content: '退出后供应商维护需要重新登录。本机进度数据不受影响。',
      success: function (res) {
        if (!res.confirm) return;
        api.logout().then(function () {
          that.refresh();
          wx.showToast({ title: '已退出', icon: 'none' });
        });
      }
    });
  },

  /* 切换身份：与网页端一致，跳登录页验证本人密码后才生效 */
  onPick: function (e) {
    var i = Number(e.detail.value);
    var p = store.members()[i];
    if (!p) return;
    if (p.id === this.data.user.id) return;
    wx.showModal({
      title: '切换身份',
      content: '切换到「' + p.name + '」需要输入本人的登录密码，与网页端规则一致。',
      confirmText: '去验证',
      cancelText: '取消',
      success: function (res) {
        if (!res.confirm) return;
        wx.navigateTo({ url: '/pages/login/login?uid=' + encodeURIComponent(p.id) });
      }
    });
  },

  toggle: function () {
    this.setData({ onlyTodo: !this.data.onlyTodo }, this.refresh);
  },

  goDetail: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?no=' + e.currentTarget.dataset.no });
  },

  goTeam: function () {
    wx.navigateTo({ url: '/pages/team/team' });
  },

  goNew: function () {
    guard.guard('create', function () {
      wx.navigateTo({ url: '/pages/moldform/moldform' });
    });
  },

  goSuppliers: function () {
    wx.navigateTo({ url: '/pages/suppliers/suppliers' });
  },

  reset: function () {
    var that = this;
    wx.showModal({
      title: '重置演示数据',
      content: '会把所有工序状态恢复为基线，已产生的流水清空。',
      success: function (res) {
        if (!res.confirm) return;
        var out = store.reset();
        that.refresh();
        wx.showToast({
          title: out && out.ok === false ? out.msg : '已重置',
          icon: out && out.ok === false ? 'none' : 'success',
          duration: 2400
        });
      }
    });
  }
});
