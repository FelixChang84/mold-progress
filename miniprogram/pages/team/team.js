const store = require('../../utils/store.js');
const perm = require('../../utils/perm.js');

/* 每个人能做什么由 perm.js 的能力矩阵推出来，页面不再手写一份，避免两处不一致 */
var MATRIX = [
  {
    role: '主管 / 设计人员',
    who: '唐明姚 · 张福辉 · 何家俊',
    can: '新建模号 · 编辑加工进度 · 标注工序承接方（外发哪家 / 本厂）· 设计确认与外发',
    scope: '全部模号',
    cls: 'tag-b'
  },
  {
    role: '文员 / 采购',
    who: '张玉诗 · 罗丽青',
    can: '录入零件、模胚、热流道 · 记录对应加工商 · 供应商分派与名录 · 档案登记',
    scope: '全部模号',
    cls: 'tag-b'
  },
  {
    role: '钳工组长',
    who: '周奇',
    can: '更新零件当前加工步骤 · 标记流转下一道 · 齐套与装配确认',
    scope: '仅已下料加工的模号',
    cls: 'tag-a'
  },
  {
    role: 'CNC 编程',
    who: '朱超',
    can: '查看工艺路线与程式节点（当前版本未开放编辑）',
    scope: '仅已下料加工的模号',
    cls: 'tag-a'
  }
];

Page({
  data: {
    members: [],
    matrix: MATRIX,
    groups: [],
    quota: { used: 0, max: 8, left: 0 },
    full: false,
    open: true,
    code: 'AC7K2M'
  },

  onLoad: function () {
    var open = true;
    try {
      var v = wx.getStorageSync('mp_team_open');
      if (v === '' || v === null || v === undefined) open = true;
      else open = !!v;
    } catch (e) {}
    this.setData({ open: open, groups: store.groupList() });
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    var members = store.members().map(function (p) {
      var st = store.myStat(p.id);
      var caps = perm.capsOf(p.id);
      return {
        id: p.id,
        name: p.name,
        role: p.role,
        color: p.color,
        initial: p.name.slice(0, 1),
        todo: st.todo,
        done: st.done,
        builtin: p.builtin,
        group: p.groupName,
        scope: perm.scopeOf(p.id).label,
        level: caps.off.length === 0 ? '可管理' : (caps.on.length > 0 ? '可更新' : '仅查看'),
        levelCls: caps.off.length === 0 ? 'tag-b' : (caps.on.length > 0 ? 'tag-a' : 'tag-gray'),
        can: caps.on.map(function (c) { return c.label; }).join(' · ') || '仅查看'
      };
    });
    var q = store.quota();
    this.setData({ members: members, quota: q, full: q.used >= q.max });
  },

  /* 改名额：弹出输入框，1~50 人 */
  onQuota: function () {
    var that = this;
    wx.showModal({
      title: '调整协作名额',
      editable: true,
      placeholderText: '当前 ' + this.data.quota.max + ' 人，输入新数字',
      content: String(this.data.quota.max),
      success: function (res) {
        if (!res.confirm) return;
        var out = store.setQuota(res.content);
        wx.showToast({ title: out.msg, icon: out.ok ? 'none' : 'none', duration: 2400 });
        that.refresh();
      }
    });
  },

  /* 新增成员：先选岗位组，再输姓名 */
  onAdd: function () {
    var that = this;
    var q = store.quota();
    if (q.used >= q.max) {
      wx.showModal({
        title: '名额已满',
        content: '当前 ' + q.used + '/' + q.max + ' 人。要加人请先点「调整名额」把上限改大。',
        showCancel: false
      });
      return;
    }
    var groups = store.groupList();
    wx.showActionSheet({
      itemList: groups.map(function (g) { return g.name; }),
      success: function (r) {
        var g = groups[r.tapIndex];
        wx.showModal({
          title: '添加成员 · ' + g.name,
          editable: true,
          placeholderText: '输入姓名',
          success: function (res) {
            if (!res.confirm) return;
            var out = store.addMember({ name: res.content, group: g.code });
            wx.showToast({ title: out.msg, icon: 'none', duration: 2400 });
            that.refresh();
          }
        });
      }
    });
  },

  /* 删除成员：只有自建成员可删 */
  onRemove: function (e) {
    var that = this;
    var id = e.currentTarget.dataset.id;
    var name = e.currentTarget.dataset.name;
    wx.showModal({
      title: '移除成员',
      content: '确定把「' + name + '」从协作名单里移除？他名下的工序会保留，但不再占用名额。',
      success: function (res) {
        if (!res.confirm) return;
        var out = store.removeMember(id);
        wx.showToast({ title: out.msg, icon: 'none', duration: 2400 });
        that.refresh();
      }
    });
  },

  onOpen: function (e) {
    var v = e.detail.value;
    this.setData({ open: v });
    try {
      wx.setStorageSync('mp_team_open', v);
    } catch (err) {}
    wx.showToast({
      title: v ? '已开放：同事可在其职责内录改' : '已关闭：仅本人可录改',
      icon: 'none'
    });
  },

  copyCode: function () {
    var that = this;
    wx.setClipboardData({
      data: that.data.code,
      success: function () {
        wx.showToast({ title: '邀请码已复制', icon: 'none' });
      }
    });
  }
});
