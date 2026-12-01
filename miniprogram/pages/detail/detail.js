const store = require('../../utils/store.js');
const seed = require('../../utils/seed.js');
const guard = require('../../utils/guard.js');

Page({
  data: {
    no: '',
    d: null,
    stat: {},
    stages: [],
    design: null,
    base: null,
    hr: null,
    parts: [],
    asm: null,
    assignRows: [],
    logs: [],
    rev: 0,
    user: {},
    perm: { role: '', group: '', scope: '', canStep: false, canMode: false, canFlow: false, hintStep: '', hintMode: '' },
    ph: { edit: '', design: '', assign: '', track: '' }
  },

  onLoad: function (opt) {
    this.setData({ no: opt.no || 'SP26131' });
  },

  onShow: function () {
    this.refresh();
  },

  refresh: function () {
    var d = store.getMold(this.data.no);
    if (!d) {
      wx.showToast({ title: '模号不存在', icon: 'none' });
      return;
    }
    var me = store.getUser();

    var parts = d.parts.map(function (p) {
      return {
        name: p.name,
        mode: p.mode,
        modeText: p.modeText,
        keyPart: p.keyPart,
        manual: p.manual,
        sup: p.sup,
        supOut: p.supOut,
        pct: p.pct,
        done: p.done,
        total: p.procs.length,
        blk: p.blk,
        backDone: p.backDone,
        asmDone: p.asmDone,
        curName: p.cur ? p.cur.name : '已完工',
        procs: p.procs,
        barCls: p.blk ? 'bar-fill bar-blk' : (p.pct >= 100 ? 'bar-fill bar-ok' : 'bar-fill')
      };
    });

    // 分派摘要只保留三类 + 零件，按"谁做"一行一个，避免和详情重复
    var assignRows = d.assign ? d.assign.items.map(function (it) {
      return {
        target: it.target,
        name: it.name,
        sup: it.supTxt || it.sup,
        mode: it.mode,
        modeText: it.modeText,
        stText: it.stText,
        stCls: it.stCls,
        isBase: it.kind === 'base',
        isHr: it.kind === 'hr'
      };
    }) : [];

    this.setData({
      d: d,
      stat: d.stat,
      stages: d.stat.stages,
      design: store.designOf(this.data.no),
      base: d.base,
      hr: d.hr,
      parts: parts,
      asm: d.asm,
      assignRows: assignRows,
      logs: d.logs.map(function (l, i) {
        return { k: i, name: l.name, from: l.from, to: l.to, by: l.by, at: l.at };
      }),
      rev: d.rev,
      user: { name: me.name, role: me.role, color: me.color, initial: me.name.slice(0, 1) },
      perm: {
        role: me.role,
        group: me.groupName,
        scope: me.scope,
        canStep: store.canDo('step').ok,
        canMode: store.canDo('mode').ok,
        canFlow: store.canDo('flow').ok,
        hintStep: guard.hint('step'),
        hintMode: guard.hint('mode')
      },
      ph: {
        edit: guard.hint('editInfo'),
        design: guard.hint('design'),
        assign: guard.hint('assign'),
        track: guard.hint('flow')
      }
    });
  },

  /* 跳转 */
  goEdit: function () {
    wx.navigateTo({ url: '/pages/moldform/moldform?no=' + this.data.no });
  },

  goAssign: function () {
    wx.navigateTo({ url: '/pages/assign/assign?no=' + this.data.no });
  },

  goSuppliers: function () {
    wx.navigateTo({ url: '/pages/suppliers/suppliers' });
  },

  goRev: function () {
    wx.navigateTo({ url: '/pages/revision/revision?no=' + this.data.no });
  },

  /* 设计人员：整套设计是否完成 */
  onDesignDone: function () {
    var that = this;
    var cur = this.data.design.done;
    guard.guard('design', function () {
      wx.showModal({
        title: cur ? '撤回整套设计完成' : '确认整套设计完成',
        content: cur
          ? '撤回后 4 个设计节点会回到未开始，加工段进度会同步下降。确认撤回？'
          : '确认后 D1-D4 四个节点一并置为已完成，可作为设计下发依据。',
        success: function (res) {
          if (!res.confirm) return;
          var r = store.setDesign(that.data.no, { done: !cur });
          if (r.ok) {
            wx.showToast({ title: cur ? '已撤回' : '整套设计已完成', icon: 'success' });
            that.refresh();
          }
        }
      });
    });
  },

  /* 设计人员：是否外发设计 */
  onDesignOut: function () {
    var that = this;
    var cur = this.data.design.out;
    guard.guard('design', function () {
      if (cur) {
        var r = store.setDesign(that.data.no, { out: false });
        if (r.ok) {
          wx.showToast({ title: '已改为本厂设计', icon: 'none' });
          that.refresh();
        }
        return;
      }
      var opts = store.supOptions(['design'], false);
      wx.showActionSheet({
        itemList: opts.names,
        success: function (res) {
          var id = opts.ids[res.tapIndex];
          var out = store.setDesign(that.data.no, { out: true, sup: id });
          if (out.ok) {
            wx.showToast({ title: '设计外发 · ' + opts.names[res.tapIndex], icon: 'none' });
            that.refresh();
          }
        }
      });
    });
  },

  /* 点节点改状态：工序、设计、模胚、热流道、试模统一走这里
   * 零件工序：主管 / 设计 / 钳工都能推；承接方式与状态：主管 / 设计
   * 流转标记：钳工组长
   */
  onStep: function (e) {
    var ds = e.currentTarget.dataset;
    var key = ds.key;
    var that = this;
    var info = store.taskInfo(key);
    var isProc = key.indexOf('|P:') >= 0;
    var canMode = store.canDo('mode').ok;

    var items = ['报完工', '设为进行中', '设为未开始', '标记阻塞'];
    if (isProc && canMode) items.push('改为外发', '改为本厂');
    if (info.st === 'done') {
      items.push(info.flow ? '撤销流转标记' : '标记已流转下一道');
    }

    wx.showActionSheet({
      itemList: items,
      success: function (res) {
        var label = items[res.tapIndex];

        if (label === '标记已流转下一道' || label === '撤销流转标记') {
          guard.guard('flow', function () {
            var r = store.markFlow(key, label === '标记已流转下一道');
            if (r.ok) {
              wx.showToast({ title: '流转状态已更新', icon: 'success' });
              that.refresh();
            } else {
              wx.showToast({ title: r.msg, icon: 'none' });
            }
          });
          return;
        }

        // 承接方是"工序归谁做"的标注，和状态分开授权
        if (label === '改为外发') {
          guard.guard('mode', function () {
            var code = key.split(':')[2];
            var opts = store.supOptions(seed.PROC_SUP_CAT[code] || ['cnc', 'other'], false);
            wx.showActionSheet({
              itemList: opts.names,
              success: function (r2) {
                var out = store.setProcMode(key, 'out', opts.ids[r2.tapIndex]);
                if (out.ok) {
                  wx.showToast({ title: '外发 · ' + opts.names[r2.tapIndex], icon: 'none' });
                  that.refresh();
                } else {
                  wx.showToast({ title: out.msg || '保存失败', icon: 'none' });
                }
              }
            });
          });
          return;
        }

        if (label === '改为本厂') {
          guard.guard('mode', function () {
            var out = store.setProcMode(key, 'own');
            if (out.ok) {
              wx.showToast({ title: '已改为本厂自加工', icon: 'none' });
              that.refresh();
            } else {
              wx.showToast({ title: out.msg || '保存失败', icon: 'none' });
            }
          });
          return;
        }

        var out = null;
        var next = label === '报完工' ? 'done'
          : label === '设为进行中' ? 'doing'
            : label === '设为未开始' ? 'todo' : 'blk';

        guard.guard(isProc ? 'step' : 'progress', function () {
          var r = store.updateTask(key, next);
          if (r && r.ok) {
            wx.showToast({ title: '已更新', icon: 'success' });
            that.refresh();
          } else if (r && r.conflict) {
            wx.showModal({
              title: '这条刚被改过',
              content: r.conflict.by + ' 于 ' + r.conflict.at + ' 已改为「' + r.conflict.to + '」，请查看最新再操作。',
              showCancel: false
            });
            that.refresh();
          } else {
            wx.showToast({ title: (r && r.msg) || '操作失败', icon: 'none' });
          }
        });
      }
    });
  },

  /* 阶段节点：S1 确认开工、S3 确认报价 */
  onStage: function (e) {
    var code = e.currentTarget.dataset.code;
    var that = this;
    var no = this.data.no;
    var key = no + '|G1';
    if (code === 'S3') key = no + '|G3';
    else if (code !== 'S1') {
      wx.showToast({ title: '请到下方具体工序操作', icon: 'none' });
      return;
    }

    var label = code === 'S1' ? '确认开工' : '确认报价与外发工序';
    guard.guard('progress', function () {
      wx.showModal({
        title: label,
        content: code === 'S1'
          ? '确认后进入设计图纸阶段，T0 交付日锁定。'
          : '确认采购报价、并确认哪些工序走外发。',
        success: function (res) {
          if (!res.confirm) return;
          var out = store.updateTask(key, 'done');
          if (out.ok) {
            wx.showToast({ title: '已确认', icon: 'success' });
            that.refresh();
          }
        }
      });
    });
  },

  goSupply: function () {
    wx.switchTab({ url: '/pages/supply/supply' });
  }
});
