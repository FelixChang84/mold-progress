/* 松宝工模部 · 模号进度协同 —— 网页工作台前端逻辑
 * 依赖 window.store（bundle.js 暴露），负责数据渲染与交互。
 */
(function () {
  var store = window.store;
  if (!store) { console.error('store 未加载'); return; }
  store.bootstrap();

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---- toast ---- */
  var toastTimer = null;
  function toast(msg, type) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'toast show' + (type === 'err' ? ' toast-err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  }
  window.addEventListener('app-toast', function (e) {
    toast((e.detail && e.detail.title) || '已同步');
  });

  /* ---- 渲染：六段流程 ---- */
  function renderStages(stages) {
    var rail = $('rail'), rl = $('rlabels');
    rail.innerHTML = ''; rl.innerHTML = '';
    stages.forEach(function (s, i) {
      var seg = document.createElement('div'); seg.className = 'rseg';
      if (i > 0) { var l = document.createElement('div'); l.className = 'rl-line rl-l'; seg.appendChild(l); }
      if (i < stages.length - 1) { var r = document.createElement('div'); r.className = 'rl-line rl-r'; seg.appendChild(r); }
      var dot = document.createElement('div');
      dot.className = 'rdot ' + (s.pct >= 100 ? 'rdot-done' : (s.count > 0 ? 'rdot-doing' : ''));
      seg.appendChild(dot);
      rail.appendChild(seg);
      var lb = document.createElement('div'); lb.className = 'rl';
      lb.innerHTML = '<div class="rl-nm">' + esc(s.name) + '</div><div class="rl-ct num">' + s.count + '</div>';
      rl.appendChild(lb);
    });
  }

  /* ---- 渲染：角色卡 ---- */
  function renderRoles(roles, curId) {
    var el = $('roles');
    el.innerHTML = '';
    roles.forEach(function (r) {
      var c = document.createElement('div');
      c.className = 'role' + (r.id === curId ? ' role-on' : '');
      c.innerHTML =
        '<div class="role-hd">' +
          '<div class="role-av" style="background:' + r.color + '">' + r.initial + '</div>' +
          '<div class="grow" style="margin-left:7px">' +
            '<div class="role-nm">' + esc(r.role) + '</div><div class="role-n2">' + esc(r.name) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="role-ft">' +
          '<div class="role-ct num">' + r.todo + '</div><div class="role-cl">待办</div>' +
          (r.over > 0 ? '<div class="role-ov num">' + r.over + ' 逾期</div>' : '') +
        '</div>' +
        '<div class="role-sc">' + esc(r.scope) + '</div>';
      c.onclick = function () { switchRole(r.id); };
      el.appendChild(c);
    });
  }

  /* ---- 渲染：供应 ---- */
  function renderSupply(sum) {
    var el = $('supply');
    el.innerHTML = '';
    var items = [
      { ic: '胚', cls: 'ic-base', name: '模胚', main: (sum.baseN || 0) + ' 套', sub: '整体外发', pct: sum.basePct || 0 },
      { ic: '热', cls: 'ic-hr', name: '热流道', main: (sum.hrN || 0) + ' 套', sub: '整体外发', pct: sum.hrPct || 0 },
      { ic: '件', cls: 'ic-part', name: '零件', main: (sum.partN || 0) + ' 件', sub: (sum.outN || 0) + ' 件外发', pct: sum.partPct || 0 }
    ];
    items.forEach(function (s) {
      var c = document.createElement('div'); c.className = 'supi';
      c.innerHTML =
        '<div class="sup-ic ' + s.cls + '">' + s.ic + '</div>' +
        '<div class="sup-nm">' + s.name + '</div>' +
        '<div class="sup-vl num">' + s.main + '</div>' +
        '<div class="sup-sb">' + s.sub + '</div>' +
        '<div class="bar bar-sm"><div class="bar-fill" style="width:' + s.pct + '%"></div></div>' +
        '<div class="sup-pc num">' + s.pct + '%</div>';
      el.appendChild(c);
    });
  }

  /* ---- 渲染：七道工序 ---- */
  function renderProcs(procs) {
    var el = $('procs');
    el.innerHTML = '';
    procs.forEach(function (p) {
      var c = document.createElement('div'); c.className = 'pr';
      c.innerHTML =
        '<div class="pr-pct num">' + p.pct + '</div>' +
        '<div class="pr-bar"><div class="pr-fill ' + (p.blk ? 'pstep-blk' : '') + '" style="height:' + p.pct + '%"></div></div>' +
        '<div class="pr-nm">' + esc(p.short) + '</div>' +
        '<div class="pr-n num">' + p.done + '/' + p.total + '</div>';
      el.appendChild(c);
    });
  }

  /* ---- 渲染：在制模具 ---- */
  function renderMolds(molds) {
    var el = $('molds');
    el.innerHTML = '';
    if (!molds.length) {
      el.innerHTML = '<div class="empty">还没有模号，点上方「新建模号」开始</div>';
      return;
    }
    molds.forEach(function (m) {
      var c = document.createElement('div'); c.className = 'mcard';
      c.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between">' +
          '<div><span class="mc-no mono">' + esc(m.no) + '</span><span class="mc-part">' + esc(m.part || '') + '</span></div>' +
          '<div class="tag ' + m.stCls + '">' + esc(m.stText) + '</div>' +
        '</div>' +
        '<div class="mc-meta"><span>' + esc(m.curStage || '') + '</span><span>' + esc(m.startTxt || '') + (m.t0Txt ? ' → ' + esc(m.t0Txt) : '') + '</span></div>' +
        '<div class="bar" style="margin-top:7px"><div class="' + (m.barCls || 'bar-fill') + '" style="width:' + m.pct + '%"></div></div>' +
        '<div style="display:flex;justify-content:space-between;margin-top:4px"><span class="tiny" style="font-size:10px;color:#9AA0A8">' + (m.blk ? '阻塞：' + esc(m.blkAt || '') : (m.over ? '有逾期' : '')) + '</span><span class="mc-pct num">' + m.pct + '%</span></div>';
      el.appendChild(c);
    });
  }

  /* ---- 渲染：告警 ---- */
  function renderAlerts(molds) {
    var el = $('alerts');
    el.innerHTML = '';
    var items = [];
    molds.forEach(function (m) {
      if (m.blk) items.push({ color: '#D64545', t: m.no + ' 存在阻塞工序', v: m.blkAt || '后续工序挂起' });
      else if (m.over) items.push({ color: '#E9A23B', t: m.no + ' 存在逾期节点', v: '请及时跟进' });
    });
    if (!items.length) {
      el.innerHTML = '<div class="empty">当前没有需要特别盯的事项</div>';
      return;
    }
    items.slice(0, 6).forEach(function (a) {
      var c = document.createElement('div'); c.className = 'al';
      c.innerHTML = '<div class="al-d" style="background:' + a.color + '"></div><div class="al-t">' + esc(a.t) + '</div><div class="al-v">' + esc(a.v) + '</div>';
      el.appendChild(c);
    });
  }

  /* ---- 主渲染 ---- */
  function render() {
    var user = store.getUser();
    var ov = store.overview();
    var my = store.myStat(user.id);
    var ci = store.cloudInfo();
    var nodes = store.myNodes(user.id, true);
    var molds = store.listMolds();

    $('brandTag').textContent = store.scopeOf(user.id).short || '全部模号';

    var dot = $('clDot');
    dot.style.background = ci.status === 'on' ? 'var(--ok)' : (ci.status === 'error' ? 'var(--er)' : '#D8DCE2');
    $('clT').textContent = ci.status === 'on' ? ('已同步云端' + (ci.at ? ' · ' + ci.at : '')) : ci.statusText;
    $('clGo').textContent = ci.status === 'on' ? '云端' : '本地';

    var d = new Date();
    var wd = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    $('todayTxt').textContent = (d.getMonth() + 1) + '月' + d.getDate() + '日 · 星期' + wd;

    $('idpAv').textContent = (user.name || '?').slice(0, 1);
    $('idpAv').style.background = user.color || '#1B5FBE';
    $('idpN').textContent = user.name;
    $('idpR').textContent = user.groupName || user.role || '';

    $('avgV').innerHTML = ov.avg + '<text class="hk-u">%</text>';
    $('runV').textContent = ov.running;
    $('blkV').textContent = ov.blkCount;

    $('myTitle').textContent = '我的本职 · ' + (user.groupName || user.role || '');
    $('mySub').textContent = '待办 ' + my.todo + ' 项 · 逾期 ' + my.over + ' 项';
    $('mkTodo').textContent = my.todo;
    $('mkOver').textContent = my.over;
    $('mkDone').textContent = my.done;
    $('mkRate').textContent = my.ontime + '%';

    var tEl = $('myTodos');
    tEl.innerHTML = '';
    if (!nodes.length) {
      tEl.innerHTML = '<div class="empty">当前身份没有待办事项</div>';
    } else {
      nodes.slice(0, 6).forEach(function (n) {
        var div = document.createElement('div');
        div.className = 'todo';
        div.style.cursor = 'pointer';
        div.innerHTML =
          '<div class="dot ' + n.dotCls + '"></div>' +
          '<div class="grow" style="margin-left:7px">' +
            '<div><span class="mono td-no">' + esc(n.no) + '</span> <span class="td-nm">' + esc(n.name) + '</span></div>' +
          '</div>' +
          '<div class="td-r"><div class="tiny">' + esc(n.planTxt) + '</div>' +
            '<div class="tag ' + n.stCls + '">' + esc(n.stText) + (n.over ? '·逾期' : '') + '</div></div>';
        div.onclick = function () { tapNode(n.key); };
        tEl.appendChild(div);
      });
    }

    renderStages(ov.stages);
    renderRoles(ov.roles, user.id);
    renderSupply(ov.supply.sum);
    renderProcs(ov.procs);
    renderMolds(molds);
    renderAlerts(molds);

    $('foot').textContent = '云端协同 · ' + store.members().length + ' 人 · ' + molds.length + ' 套模';
  }

  /* ---- 交互：推进待办 ---- */
  function tapNode(key) {
    var r = store.updateTask(key);
    if (r && r.ok) { render(); }
    else { toast((r && r.msg) || '操作失败', 'err'); render(); }
  }

  /* ---- 交互：角色切换 ---- */
  function switchRole(id) {
    store.setUser(id);
    render();
  }

  /* ---- 交互：建号 ---- */
  function openCreate() {
    $('fStart').value = (function () {
      var d = new Date(); var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    })();
    $('modal').classList.add('show');
    $('modalMask').classList.add('show');
  }
  function closeCreate() {
    $('modal').classList.remove('show');
    $('modalMask').classList.remove('show');
  }
  function submitCreate() {
    var def = {
      no: $('fNo').value.trim(),
      part: $('fPart').value.trim(),
      prod: $('fProd').value.trim(),
      tpl: 'A',
      start: $('fStart').value.trim() || undefined
    };
    var r = store.createMold(def);
    if (r && r.ok) { closeCreate(); toast('已建号 ' + def.no); render(); }
    else { toast((r && r.msg) || '建号失败', 'err'); }
  }

  /* ---- 绑定事件 + 初始化（等 DOM 就绪，避免元素顺序问题） ---- */
  function boot() {
    $('qkCreate').onclick = openCreate;
    $('modalClose').onclick = closeCreate;
    $('modalOk').onclick = submitCreate;
    $('modalMask').onclick = closeCreate;

    render();
    store.hydrate().then(function () { render(); });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
