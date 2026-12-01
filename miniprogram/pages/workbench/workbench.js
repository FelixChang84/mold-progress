const store = require('../../utils/store.js');
const guard = require('../../utils/guard.js');
const seed = require('../../utils/seed.js');
const u = require('../../utils/util.js');

Page({
  data: {
    user: {},
    peopleNames: [],
    userIdx: 0,
    todayTxt: '',
    ov: {
      avg: 0,
      running: 0,
      blkCount: 0,
      stages: [
        { count: 0 }, { count: 0 }, { count: 0 },
        { count: 0 }, { count: 0 }, { count: 0 }
      ],
      roles: [],
      procs: [{ own: 0, out: 0, pct: 0, done: 0, total: 0 }],
      supply: { sum: {} }
    },
    supplyCards: [],
    sum: {},
    my: { todo: 0, over: 0, ontime: 0, done: 0, total: 0 },
    myTop: [],
    topMolds: [],
    alerts: [],
    perm: { scopeTxt: '', scopeAll: true, groupName: '' },
    cloud: { status: 'idle', statusText: '未连接', member: null },
    tab: 'stage'
  },

  onLoad: function () {
    this.setData({
      peopleNames: seed.PEOPLE.map(function (p) {
        return p.name + ' · ' + p.role;
      })
    });
  },

  onShow: function () {
    this.refresh();
    this.syncCloud(false);
  },

  onPullDownRefresh: function () {
    var that = this;
    this.syncCloud(true);
    setTimeout(function () {
      that.refresh();
      wx.stopPullDownRefresh();
    }, 900);
  },

  refresh: function () {
    var me = store.getUser();
    var idx = 0;
    seed.PEOPLE.forEach(function (p, i) {
      if (p.id === me.id) idx = i;
    });

    var ov = store.overview();
    var my = store.myStat(me.id);
    var mp = store.myPerm();
    var S = ov.supply.sum;

    var supplyCards = [
      {
        key: 'base',
        ic: '胚',
        cls: 'ic-base',
        name: '模胚',
        main: S.baseN + ' 单',
        sub: '整体外发 · 在途 ' + S.baseRun,
        pct: S.basePct,
        barCls: 'bar-fill'
      },
      {
        key: 'hr',
        ic: '热',
        cls: 'ic-hr',
        name: '热流道',
        main: S.hrN + ' 单',
        sub: '整体外发 · 在途 ' + S.hrRun,
        pct: S.hrPct,
        barCls: 'bar-fill'
      },
      {
        key: 'part',
        ic: '件',
        cls: 'ic-part',
        name: '零件',
        main: S.partN + ' 件',
        sub: '7 道工序 · 本厂 + 外发',
        pct: S.partPct,
        barCls: 'bar-fill'
      }
    ];

    // 待办：最紧的 3 条
    var myTop = store.myNodes(me.id, true).slice(0, 3).map(function (n) {
      return {
        key: n.key,
        no: n.no,
        name: n.name,
        stageName: n.stageName,
        planTxt: n.planTxt,
        over: n.over,
        due: n.due,
        modeText: n.modeText,
        isOut: n.mode === 'out',
        flagTxt: n.over ? '逾期' : (n.due ? '本周' : '待办'),
        flagCls: n.over ? 'st-blk' : (n.due ? 'st-run' : 'st-wait')
      };
    });

    // 在制模具：阻塞优先，其次逾期，再按进度
    var molds = ov.molds.slice();
    molds.sort(function (a, b) {
      if ((b.blk > 0) !== (a.blk > 0)) return (b.blk > 0) ? 1 : -1;
      if ((b.over > 0) !== (a.over > 0)) return (b.over > 0) ? 1 : -1;
      return b.pct - a.pct;
    });
    var topMolds = molds.slice(0, 4).map(function (m) {
      return {
        no: m.no,
        part: m.part,
        prod: m.prod,
        cav: m.cav,
        pct: m.pct,
        curStage: m.blk > 0 ? '已挂起' : m.curStage,
        curRole: m.curRole,
        blkAt: m.blkAt || '',
        stText: m.stText,
        stCls: m.stCls,
        barCls: m.barCls,
        blk: m.blk,
        over: m.over,
        partsTxt: '本厂 ' + m.partsOwn + ' · 外发 ' + m.partsOut
      };
    });

    var alerts = [];
    var overNodes = ov.over;
    var baseOver = ov.supply.base.filter(function (b) { return b.overdue; });
    var hrOver = ov.supply.hr.filter(function (h) { return h.overdue; });
    var blkMolds = ov.molds.filter(function (m) { return m.blk > 0; });
    var waitQuote = ov.molds.filter(function (m) { return m.curStageCode === 'S3'; });

    if (blkMolds.length) {
      alerts.push({
        t: '工序阻塞，已挂起',
        v: blkMolds.map(function (m) { return m.no; }).join(' / '),
        color: '#D64545'
      });
    }
    if (baseOver.length) {
      alerts.push({
        t: '模胚超期未回厂',
        v: baseOver.length + ' 单',
        color: '#D64545'
      });
    }
    if (hrOver.length) {
      alerts.push({
        t: '热流道超期未到货',
        v: hrOver.length + ' 单',
        color: '#D89A34'
      });
    }
    if (overNodes > 0) {
      alerts.push({ t: '逾期节点', v: overNodes + ' 个', color: '#D89A34' });
    }
    if (waitQuote.length) {
      alerts.push({
        t: '待文员报价定外发',
        v: waitQuote.length + ' 套',
        color: '#1B5FBE'
      });
    }
    if (!alerts.length) {
      alerts.push({ t: '暂无异常', v: '—', color: '#12966B' });
    }

    this.setData({
      user: { id: me.id, name: me.name, role: me.role, color: me.color, initial: me.name.slice(0, 1) },
      userIdx: idx,
      todayTxt: u.today().replace(/-/g, '.') + ' · 周一',
      ov: ov,
      supplyCards: supplyCards,
      sum: S,
      my: my,
      myTop: myTop,
      topMolds: topMolds,
      alerts: alerts,
      perm: mp
    });
  },

  /* 切换身份：与网页端同一套规则——必须重新输入该账号的登录密码，
   * 不再本地直接改身份，避免"看不出是谁在操作"和误用他人权限。 */
  askSwitch: function (id, name) {
    var cur = store.getUser();
    if (!id || (cur && id === cur.id)) return;
    wx.showModal({
      title: '切换身份',
      content: '切换到「' + (name || '该成员') + '」需要输入本人的登录密码，与网页端规则一致。',
      confirmText: '去验证',
      cancelText: '取消',
      success: function (res) {
        if (!res.confirm) return;
        wx.navigateTo({ url: '/pages/login/login?uid=' + encodeURIComponent(id) });
      }
    });
  },

  onPickUser: function (e) {
    var i = Number(e.detail.value);
    var p = seed.PEOPLE[i];
    if (!p) return;
    this.askSwitch(p.id, p.name);
  },

  onRole: function (e) {
    var id = e.currentTarget.dataset.id;
    var p = seed.PEOPLE_MAP[id] || {};
    this.askSwitch(id, p.name);
  },

  /* 云服务：进入页面时校验登录态并拉取最新进度 */
  syncCloud: function (force) {
    var that = this;
    store.hydrate(!!force).then(function (info) {
      var label = info.statusText;
      if (info.status === 'on') {
        label = '云端已同步' + (info.member ? ' · ' + info.member.name : '');
      } else if (info.status === 'guest') {
        label = '进度只存本机 · 登录后同事才看得到';
      } else if (info.status === 'unbound') {
        label = '已登录，还需选择我的岗位';
      } else if (info.status === 'error') {
        label = '同步失败 · 点此重试';
      } else if (info.status === 'off') {
        label = '本机存档 · 数据只在这台手机';
      }
      info.label = label;
      that.setData({ cloud: info });
      if (info.status === 'on') that.refresh();
    });
  },

  goCloud: function () {
    wx.switchTab({ url: '/pages/me/me' });
  },

  goDetail: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?no=' + e.currentTarget.dataset.no });
  },

  goMolds: function () {
    wx.switchTab({ url: '/pages/molds/molds' });
  },

  goSupply: function () {
    wx.switchTab({ url: '/pages/supply/supply' });
  },

  goMine: function () {
    wx.switchTab({ url: '/pages/me/me' });
  },

  goTeam: function () {
    wx.navigateTo({ url: '/pages/team/team' });
  },

  goRev: function () {
    wx.navigateTo({ url: '/pages/revision/revision' });
  },

  goNew: function () {
    guard.guard('create', function () {
      wx.navigateTo({ url: '/pages/moldform/moldform' });
    });
  },

  quickDone: function (e) {
    var that = this;
    var key = e.currentTarget.dataset.key;
    var isProc = key.indexOf('|P:') >= 0;
    guard.guard(isProc ? 'step' : 'progress', function () {
      var res = store.updateTask(key, 'done');
      if (res.ok) {
        wx.showToast({ title: '已报完工', icon: 'success' });
        that.refresh();
      } else {
        wx.showToast({ title: res.msg || '操作失败', icon: 'none' });
      }
    });
  },

  scan: function () {
    wx.scanCode({
      success: function (res) {
        var txt = res.result || '';
        var hit = null;
        seed.MOLDS.forEach(function (m) {
          if (txt.indexOf(m.no) >= 0) hit = m;
        });
        if (hit) {
          wx.navigateTo({ url: '/pages/detail/detail?no=' + hit.no });
        } else {
          wx.showToast({ title: '未识别到模号', icon: 'none' });
        }
      },
      fail: function () {
        wx.showToast({ title: '扫码已取消', icon: 'none' });
      }
    });
  }
});
