const api = require('../../utils/api.js');
const store = require('../../utils/store.js');

Page({
  data: {
    members: [],
    names: [],
    idx: 0,
    uid: '',
    pwd: '',
    busy: false,
    err: '',
    me: null,
    meTxt: ''
  },

  onLoad: function (options) {
    // 从「切换身份」跳过来时带 uid，自动选中该成员，只需输密码
    this.wantUid = (options && options.uid) || '';
    this.fillMe();
    this.loadRoster();
  },

  fillMe: function () {
    var m = api.me();
    this.setData({
      me: m,
      meTxt: m ? m.name + ' · ' + api.groupText(m.grp) : ''
    });
  },

  loadRoster: function () {
    var that = this;
    api.roster().then(function (list) {
      list = list || [];
      var names = list.map(function (x) {
        return x.name + '（' + api.groupText(x.grp) + '）';
      });
      var idx = 0;
      if (that.wantUid) {
        list.forEach(function (x, i) { if (x.id === that.wantUid) idx = i; });
      }
      that.setData({
        members: list,
        names: names,
        idx: idx,
        uid: list.length ? list[idx].id : '',
        err: list.length ? '' : '没有可用账号，请先让主管在网页端添加成员'
      });
    }, function (e) {
      that.setData({ err: '人员列表加载失败：' + e.message });
    });
  },

  onPick: function (e) {
    var i = Number(e.detail.value) || 0;
    var m = this.data.members[i];
    this.setData({ idx: i, uid: m ? m.id : '', err: '' });
  },

  onPwd: function (e) {
    this.setData({ pwd: e.detail.value, err: '' });
  },

  onLogin: function () {
    var that = this;
    if (that.data.busy) return;
    if (!that.data.uid) { that.setData({ err: '请选择你的身份' }); return; }
    if (!that.data.pwd) { that.setData({ err: '请输入登录密码' }); return; }

    that.setData({ busy: true, err: '' });
    api.login(that.data.uid, that.data.pwd).then(function (who) {
      // 登录成功即把「正在看的人」切成登录人：两端都是"登录谁就是谁"，
      // 避免出现"登录了 B、页面还显示 A 的待办"这种错位
      store.setUser(who.uid);
      that.setData({ busy: false });
      wx.showToast({ title: '已登录：' + who.name, icon: 'none' });
      var pages = getCurrentPages();
      setTimeout(function () {
        if (pages.length > 1) wx.navigateBack();
        else wx.switchTab({ url: '/pages/workbench/workbench' });
      }, 500);
    }, function (e) {
      that.setData({ busy: false, err: e.message || '登录失败' });
    });
  },

  onLogout: function () {
    var that = this;
    wx.showModal({
      title: '退出登录',
      content: '退出后小程序只能查看本机缓存，供应商维护需要重新登录。',
      success: function (res) {
        if (!res.confirm) return;
        api.logout().then(function () {
          that.fillMe();
          wx.showToast({ title: '已退出', icon: 'none' });
        });
      }
    });
  }
});
