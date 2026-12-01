/* 松宝模具部 · 模号进度协同 —— 网页工作台（全屏 SPA）
 * 依赖 window.store（bundle.js 暴露），实现 4 个主视图 + 详情 + 全部操作。
 */
(function () {
  'use strict';
  var store = window.store;
  if (!store) { console.error('store 未加载'); return; }

  /* ================= 常量 ================= */
  var CAV = ['1×2', '1×4', '1×8'];
  var BASE = ['2530', '3035', '3540', '4045'];
  var MAT = ['ABS', 'PP', 'PE', 'POM', 'PC', 'PA', 'PMMA'];
  var TPL = [{ v: 'A', n: '新开模' }, { v: 'B', n: '外发开模' }, { v: 'C', n: '共用改制' }];
  var PROC_SUP_CAT = { Z1: ['cnc', 'other'], Z2: ['cnc', 'other'], Z3: ['cnc'], Z4: ['cnc'], Z5: ['wire'], Z6: ['wire'], Z7: ['other'] };
  var IDENT_KEY = 'wb_ident_v1';   // 只记上次选的身份 id，不代表已登录
  /* 服务端下发的成员名单（公开端点，仅 id/姓名/岗位组），未登录时供首页下拉使用 */
  var ROSTER = [];
  var GROUP_NAME = {
    manager: '模具主管', design: '设计人员', clerk: '文员',
    buyer: '采购', cnc: 'CNC 编程', fitter: '钳工组长', guest: '未分配岗位'
  };

  /* ================= 工具 ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDate(d) {
    var wd = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 · 星期' + wd;
  }
  function readIdent() { try { return localStorage.getItem(IDENT_KEY); } catch (e) { return null; } }
  function writeIdent(id) { try { localStorage.setItem(IDENT_KEY, id); } catch (e) {} }
  function clearIdent() { try { localStorage.removeItem(IDENT_KEY); } catch (e) {} }
  /* 登录态由服务端会话 cookie 决定；本地只记"上次选的身份"用于预选下拉，
   * 不含任何凭证，清掉它不影响登录状态 */
  function clearAuth() { clearIdent(); }

  /* ================= toast ================= */
  var toastTimer = null;
  function toast(msg, type) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show' + (type === 'err' ? ' toast-err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  }
  window.addEventListener('app-toast', function (e) {
    toast((e.detail && e.detail.title) || '已同步');
  });

  /* ================= 弹层：sheet（动作面板/选择） ================= */
  function openSheet(title, items) {
    var mask = document.createElement('div');
    mask.className = 'sheet-mask';
    var sheet = document.createElement('div');
    sheet.className = 'sheet';
    var html = title ? '<div class="sheet-hd">' + esc(title) + '</div>' : '';
    items.forEach(function (it) {
      if (it === 'CANCEL') {
        html += '<button class="sheet-it sheet-cancel" data-cancel>取消</button>';
      } else {
        html += '<button class="sheet-it' + (it.danger ? ' danger' : '') + '" data-i="' + items.indexOf(it) + '">' + esc(it.label) + '</button>';
      }
    });
    sheet.innerHTML = html;
    document.body.appendChild(mask);
    document.body.appendChild(sheet);
    lockScroll();
    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      mask.classList.remove('show'); sheet.classList.remove('show');
      setTimeout(function () { mask.remove(); sheet.remove(); unlockScroll(); }, 220);
    }
    mask.onclick = close;
    sheet.querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = close; });
    sheet.querySelectorAll('[data-i]').forEach(function (b) {
      b.onclick = function () {
        var it = items[Number(b.getAttribute('data-i'))];
        close();
        if (it && it.onClick) it.onClick();
      };
    });
    requestAnimationFrame(function () { mask.classList.add('show'); sheet.classList.add('show'); });
  }
  function pickSheet(title, options) {
    // options: [{label, onClick}] 简写
    openSheet(title, options);
  }

  /* ================= 滚动锁：弹层打开时不带动背景（移动端回弹/抖动的主要来源） ================= */
  var lockN = 0, lockY = 0;
  function lockScroll() {
    if (lockN++ > 0) return;                 // 多层弹层叠加时只锁一次
    lockY = window.pageYOffset || document.documentElement.scrollTop || 0;
    document.body.style.top = (-lockY) + 'px';
    document.body.classList.add('noscroll');
  }
  function unlockScroll() {
    if (lockN === 0) return;
    if (--lockN > 0) return;
    document.body.classList.remove('noscroll');
    document.body.style.top = '';
    window.scrollTo(0, lockY);
  }

  /* ================= 弹层：modal（表单） ================= */
  function openModal(opt) {
    var mask = document.createElement('div');
    mask.className = 'mask';
    var modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML =
      '<div class="modal-hd"><span>' + esc(opt.title || '') + '</span><span class="modal-x" data-x>×</span></div>' +
      '<div class="modal-bd">' + (opt.body || '') + '</div>' +
      (opt.actions !== false
        ? '<div class="modal-ft"><button class="btn btn-line" data-cancel>' + esc(opt.cancelText || '取消') + '</button>' +
          '<button class="btn btn-pri" data-ok>' + esc(opt.okText || '确定') + '</button></div>'
        : '');
    document.body.appendChild(mask);
    document.body.appendChild(modal);
    lockScroll();
    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      mask.classList.remove('show'); modal.classList.remove('show');
      setTimeout(function () { mask.remove(); modal.remove(); unlockScroll(); }, 200);
    }
    mask.onclick = function () { if (opt.maskClose !== false) close(); };
    var x = modal.querySelector('[data-x]'); if (x) x.onclick = close;
    var c = modal.querySelector('[data-cancel]'); if (c) c.onclick = close;
    var ok = modal.querySelector('[data-ok]');
    if (ok) ok.onclick = function () {
      if (opt.onOk) { var r = opt.onOk(modal); if (r === false) return; }
      close();
    };
    modal._close = close;   // 异步 onOk（如后端校验）成功后自行关闭用
    requestAnimationFrame(function () { mask.classList.add('show'); modal.classList.add('show'); });
    return modal;
  }

  /* ================= 路由 ================= */
  var cur = { view: 'workbench', no: '' };
  function go(view, no) {
    cur.view = view; cur.no = no || '';
    render();
    window.scrollTo(0, 0);
    try {
      if (view === 'detail') location.hash = 'detail/' + encodeURIComponent(no);
      else location.hash = view;
    } catch (e) {}
  }
  function parseHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    if (h.indexOf('detail/') === 0) { cur.view = 'detail'; cur.no = decodeURIComponent(h.slice(7)); }
    else if (['workbench', 'molds', 'supply', 'mine'].indexOf(h) >= 0) cur.view = h;
  }

  /* ================= 身份选择首页（进入工作台前的闸门） ================= */
  function isGate() { var g = $('gate'); return !!(g && !g.hidden); }
  function showGate() {
    $('gate').hidden = false;
    $('topbar').style.display = 'none';
    $('view').style.display = 'none';
    $('foot').style.display = 'none';
    if ($('tabbar')) $('tabbar').hidden = true;
    renderGate();
    // 从工作台点品牌进来的，给一条"返回"的退路，不必重输密码
    var back = $('gateBack');
    if (back) back.hidden = !store.getAuthUser();
    window.scrollTo(0, 0);
    try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }
  function showApp() {
    $('gate').hidden = true;
    $('topbar').style.display = '';
    $('view').style.display = '';
    $('foot').style.display = '';
    if ($('tabbar')) $('tabbar').hidden = false;
    render();
    window.scrollTo(0, 0);
  }
  function renderGate() {
    var local = store.members();
    var list;
    if (ROSTER.length) {
      // 名单以服务端为准（新设备、本地无缓存时也能选身份），本地只用来补颜色与待办数
      list = ROSTER.map(function (r) {
        var l = null;
        local.forEach(function (x) { if (x.id === r.id) l = x; });
        return {
          id: r.id,
          name: (l && l.name) || r.name,
          groupName: GROUP_NAME[r.grp] || (l && l.groupName) || '',
          duty: (l && l.duty) || '',
          color: (l && l.color) || '#1B5FBE',
          todo: l ? store.myStat(r.id).todo : 0
        };
      });
    } else {
      list = local;
    }
    var h = '';
    list.forEach(function (m) {
      var todo = m.todo || 0;
      h += '<button type="button" class="who-opt" data-gate-id="' + esc(m.id) + '">' +
        '<span class="av" style="background:' + esc(m.color || '#1B5FBE') + '">' + esc((m.name || '?').slice(0, 1)) + '</span>' +
        '<span class="grow" style="display:flex;flex-direction:column">' +
          '<span class="who-opt-nm">' + esc(m.name) + '</span>' +
          '<span class="who-opt-role">' + esc(m.groupName || m.role || '') + (m.duty ? ' · ' + esc(m.duty) : '') + '</span>' +
        '</span>' +
        (todo ? '<span class="who-opt-todo num">' + todo + ' 待办</span>' : '<span class="who-opt-lock" aria-hidden="true">🔒</span>') +
        '</button>';
    });
    $('whoSelectMenu').innerHTML = h;
    initAddrMap();
  }
  /* 选择身份后必须输入该成员的进入密码，由服务端校验，通过才签发 token 并进工作台 */
  function pickIdent(id) {
    var m = null;
    store.members().forEach(function (x) { if (x.id === id) m = x; });
    if (!m) ROSTER.forEach(function (x) { if (x.id === id) m = { id: x.id, name: x.name, groupName: GROUP_NAME[x.grp] }; });
    var nm = (m && m.name) || '';
    closeWhoMenu();
    var modal = openModal({
      title: '进入工作台 · ' + nm,
      body:
        '<div class="field"><label>' + esc(nm) + ' 的进入密码</label>' +
        '<input id="fPwd" type="password" autocomplete="current-password" placeholder="请输入密码" /></div>' +
        '<div class="tiny mut" style="margin-top:10px">密码由服务器校验并记录错误次数，连续输错 5 次会锁定 15 分钟。忘记密码请联系主管重置。</div>',
      okText: '进入',
      onOk: function (md) {
        var pwd = md.querySelector('#fPwd').value;
        if (!pwd) { toast('请输入密码', 'err'); return false; }
        var btn = md.querySelector('[data-ok]');
        if (btn) { btn.disabled = true; btn.textContent = '验证中…'; }
        var done = function () { if (btn) { btn.disabled = false; btn.textContent = '进入'; } };

        store.login(id, pwd).then(function (r) {
          done();
          if (!r || !r.ok) { toast((r && r.error) || '密码不正确', 'err'); return; }
          writeIdent(id);
          store.setUser(id);
          if (modal._close) modal._close();
          parseHash();
          toast('已进入 · ' + (r.name || nm));
          var gate = $('gate');
          gate.classList.add('gate-leave');
          setTimeout(function () {
            gate.classList.remove('gate-leave');
            showApp();
            // 登录后必须拉一次云端数据并建立同步基线，否则本地改动不会上云
            store.hydrate().then(function () { render(); });
          }, 180);
        });
        return false;   // 等异步结果，不立刻关闭
      }
    });
    var inp = modal.querySelector('#fPwd');
    if (inp) {
      setTimeout(function () { try { inp.focus(); } catch (e) {} }, 60);
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var okBtn = modal.querySelector('[data-ok]');
          if (okBtn) okBtn.click();
        }
      });
    }
  }

  /* ================= 公司地址地图（高德地图 JS API 2.0） ================= */
  var ADDR = { name: '松宝模具部', line: '广东省东莞市茶山镇京山第三工业区四路五号1栋', lat: 23.084562, lng: 113.840864 };
  var ADDR_NAV = 'https://uri.amap.com/navigation?to=113.840864,23.084562,松宝模具部&mode=car&coordinate=gaode';
  var amapLoaded = false;
  var amapPromise = null;
  function isAmapPlaceholder(k) { return !k || /占位|替换|申请|YOUR_|PLACEHOLDER/i.test(String(k)); }
  function addrFallback(el) {
    el.innerHTML =
      '<div class="addr-map-fallback">' +
        '<svg width="34" height="42" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 0C7.6 0 0 7.6 0 17c0 12.6 17 27 17 27s17-14.4 17-27C34 7.6 26.4 0 17 0z" fill="#1B5FBE"/><circle cx="17" cy="17" r="6.5" fill="#fff"/></svg>' +
        '<div style="font-weight:600;color:var(--txt)">' + ADDR.name + '</div>' +
        '<div style="color:var(--mut);font-size:12px">' + ADDR.line + '</div>' +
        '<a class="btn btn-line btn-sm" href="' + ADDR_NAV + '" target="_blank" rel="noopener">导航到这里 ›</a>' +
      '</div>';
  }
  function loadAMap(cfg) {
    if (amapLoaded) return Promise.resolve();
    if (amapPromise) return amapPromise;
    amapPromise = new Promise(function (resolve, reject) {
      window._AMapSecurityConfig = { securityJsCode: cfg.securityJsCode };
      var s = document.createElement('script');
      s.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(cfg.key);
      s.async = true;
      s.onload = function () { amapLoaded = true; resolve(); };
      s.onerror = function () { amapPromise = null; reject(new Error('AMap 加载失败')); };
      document.head.appendChild(s);
    });
    return amapPromise;
  }
  function renderAddrMap(el) {
    var map = new AMap.Map(el, { zoom: 16, center: [ADDR.lng, ADDR.lat], resizeEnable: true });
    // 图片标记：AMap.Icon（本地自定义图钉 PNG，品牌蓝）
    var marker = new AMap.Marker({
      position: [ADDR.lng, ADDR.lat],
      icon: new AMap.Icon({ image: 'assets/marker-pin.png', size: new AMap.Size(44, 52), imageSize: new AMap.Size(44, 52), anchor: 'bottom-center' }),
      offset: new AMap.Pixel(0, 0),
      zIndex: 120,
      title: ADDR.name
    });
    map.add(marker);
    // 文字标注：AMap.Text 公司名气泡
    map.add(new AMap.Text({
      text: ADDR.name,
      position: [ADDR.lng, ADDR.lat],
      anchor: 'bottom-center',
      offset: new AMap.Pixel(0, -58),
      style: {
        'background': '#fff', 'padding': '7px 14px', 'border-radius': '10px',
        'box-shadow': '0 4px 16px rgba(0,0,0,.18)', 'font-size': '13px', 'font-weight': '600',
        'color': '#171A1F', 'white-space': 'nowrap', 'border': '1px solid #EAECEF'
      }
    }));
  }
  function initAddrMap() {
    var el = $('addrMap');
    if (!el) return;
    el.innerHTML = '';
    var cfg = window.AMAP_CONFIG || {};
    if (isAmapPlaceholder(cfg.key) || isAmapPlaceholder(cfg.securityJsCode)) { addrFallback(el); return; }
    loadAMap(cfg).then(function () {
      try { renderAddrMap(el); }
      catch (e) { addrFallback(el); }
    }).catch(function () { addrFallback(el); });
  }

  /* ================= 权限 ================= */
  function can(act) {
    var r = store.canDo(act);
    if (r.ok) return true;
    toast('「' + (r.label || act) + '」由' + r.text + '负责，当前身份无权限', 'err');
    return false;
  }
  function canSee(act) { return store.canDo(act).ok; }

  /* ================= 主渲染 ================= */
  function render() {
    renderTopbar();
    var view = $('view');
    if (cur.view === 'workbench') view.innerHTML = vWorkbench();
    else if (cur.view === 'molds') view.innerHTML = vMolds();
    else if (cur.view === 'supply') view.innerHTML = vSupply();
    else if (cur.view === 'mine') view.innerHTML = vMine();
    else if (cur.view === 'detail') view.innerHTML = vDetail(cur.no);
    $('foot').textContent = '云端协同 · ' + store.members().length + ' 人 · ' + store.listMolds().length + ' 套模';
    // 供应商名录开着时顺手拉一次仓库同步状态（只有有权限的人才会看到这条）
    if (cur.view === 'supply' && !isGate() && canSee('supplier')) loadSupSync();
  }

  function renderTopbar() {
    var user = store.getUser();
    var ci = store.cloudInfo();
    var av = $('whoAv'), n = $('whoN'), r = $('whoR');
    av.textContent = (user.name || '?').slice(0, 1);
    av.style.background = user.color || '#1B5FBE';
    n.textContent = user.name;
    r.textContent = user.groupName || user.role || '';
    var dot = $('cloudDot'), t = $('cloudT'), pill = $('cloudPill');
    pill.className = 'cloud-pill' + (ci.status === 'on' ? ' on' : (ci.status === 'error' ? ' error' : ''));
    t.textContent = ci.status === 'on' ? ('已同步云端' + (ci.at ? ' · ' + ci.at : '')) : (ci.statusText || '本机存档');
    $('cntMolds').textContent = store.listMolds().length;
    document.querySelectorAll('.tab').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-view') === (cur.view === 'detail' ? 'molds' : cur.view));
    });
    // 底部标签栏与顶栏共用同一状态，详情页归属「模具」
    var tbView = (cur.view === 'detail' ? 'molds' : cur.view);
    document.querySelectorAll('#tabbar .tb').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-view') === tbView);
    });
    var tc = $('tbCnt');
    if (tc) tc.textContent = store.listMolds().length;
  }

  /* ================= 视图：工作台 ================= */
  function vWorkbench() {
    var user = store.getUser();
    var ov = store.overview();
    var my = store.myStat(user.id);
    var nodes = store.myNodes(user.id, true);
    var ci = store.cloudInfo();
    var h = '';

    // 云端状态条（手机端可见，替代顶栏 pill，与小程序工作台首条一致）
    var cbOn = ci.status === 'on', cbErr = ci.status === 'error';
    h += '<div class="cloudbar' + (cbOn ? ' on' : (cbErr ? ' err' : '')) + '" data-action="cloud">' +
      '<span class="cloud-dot"></span>' +
      '<span class="grow">' + esc(cbOn ? ('已同步云端' + (ci.at ? ' · ' + ci.at : '')) : (ci.statusText || '本机存档')) + '</span>' +
      '<span class="cb-go">' + (cbOn ? '刷新' : '重试') + ' ›</span></div>';

    // Hero
    h += '<div class="hero">';
    h += '<div class="hero-top"><div><div class="hero-t">模号进度协同</div><div class="hero-d">' + fmtDate(new Date()) + ' · ' + esc(user.groupName || '') + '</div></div></div>';
    h += '<div class="hero-k">';
    h += '<div class="hk"><div class="hk-v num">' + ov.avg + '<span class="hk-u">%</span></div><div class="hk-l">平均进度</div></div><div class="hk-sep"></div>';
    h += '<div class="hk"><div class="hk-v num">' + ov.running + '</div><div class="hk-l">在制套数</div></div><div class="hk-sep"></div>';
    h += '<div class="hk"><div class="hk-v num">' + ov.blkCount + '</div><div class="hk-l">阻塞模具</div></div>';
    h += '</div>';
    h += '<div class="quick">';
    h += '<div class="qk" data-action="create">＋ 新建模号</div>';
    h += '<div class="qk" data-action="go" data-view="molds">模具列表</div>';
    h += '<div class="qk" data-action="go" data-view="supply">供应明细</div>';
    h += '<div class="qk" data-action="go" data-view="mine">协作成员</div>';
    h += '</div></div>';

    // 我的本职
    h += '<div class="card" style="margin-top:16px"><div class="card-hd"><div class="card-ttl">我的本职 · ' + esc(user.groupName || user.role || '') + '</div><div class="card-sub">共 ' + (my.todo + my.done) + ' 个节点</div></div><div class="card-bd">';
    h += '<div class="my-k">' +
      '<div class="mk"><div class="mk-v num c-pri">' + my.todo + '</div><div class="mk-l">待完成</div></div>' +
      '<div class="mk"><div class="mk-v num c-er">' + my.over + '</div><div class="mk-l">逾期</div></div>' +
      '<div class="mk"><div class="mk-v num c-ok">' + my.done + '</div><div class="mk-l">已完成</div></div>' +
      '<div class="mk"><div class="mk-v num">' + my.ontime + '%</div><div class="mk-l">完成率</div></div>' +
      '</div>';
    if (!nodes.length) {
      h += '<div class="empty">当前身份没有待办事项</div>';
    } else {
      nodes.slice(0, 6).forEach(function (n) {
        h += '<div class="todo" data-action="task" data-key="' + esc(n.key) + '">';
        h += '<span class="dot ' + n.dotCls + '"></span>';
        h += '<div class="grow"><div><span class="mono" style="font-weight:700">' + esc(n.no) + '</span> <span style="color:var(--txt3)">' + esc(n.name) + '</span></div></div>';
        h += '<div style="text-align:right"><div class="tiny mut">' + esc(n.planTxt) + '</div><span class="tag ' + n.stCls + '">' + esc(n.stText) + (n.over ? '·逾期' : '') + '</span></div>';
        h += '</div>';
      });
    }
    h += '</div></div>';

    // 六段流程
    h += '<div class="card" style="margin-top:16px"><div class="card-hd"><div class="card-ttl">全流程</div><div class="card-sub">按角色先后 · 数字为该段停留套数</div></div>';
    h += '<div class="rail">';
    ov.stages.forEach(function (s, i) {
      h += '<div class="rseg"><div class="rdot ' + (s.pct >= 100 ? 'rdot-done' : (s.count > 0 ? 'rdot-doing' : '')) + '"></div></div>';
    });
    h += '</div><div class="rlabels">';
    ov.stages.forEach(function (s) {
      h += '<div class="rl"><div class="rl-nm">' + esc(s.name) + '</div><div class="rl-ct num">' + s.count + '</div></div>';
    });
    h += '</div></div>';

    // 角色分工
    h += '<div class="sec-hd"><div class="card-ttl">角色分工</div><div class="card-sub">点卡片切换身份</div></div><div class="roles">';
    ov.roles.forEach(function (r) {
      h += '<div class="role' + (r.id === user.id ? ' on' : '') + '" data-action="pick-role" data-id="' + esc(r.id) + '">';
      h += '<div class="role-hd"><div class="role-av" style="background:' + r.color + '">' + r.initial + '</div><div class="grow" style="margin-left:7px"><div class="role-nm">' + esc(r.role) + '</div><div class="role-n2">' + esc(r.name) + '</div></div></div>';
      h += '<div class="role-ft"><div class="role-ct num">' + r.todo + '</div><div class="role-cl">待办</div>' + (r.over > 0 ? '<div class="role-ov num">' + r.over + ' 逾期</div>' : '') + '</div>';
      h += '<div class="role-sc">' + esc(r.scope) + '</div></div>';
    });
    h += '</div>';

    // 供应
    var S = ov.supply.sum;
    h += '<div class="card" style="margin-top:16px"><div class="card-hd"><div class="card-ttl">供应与加工</div><div class="card-sub" style="cursor:pointer" data-action="go" data-view="supply">明细 ›</div></div><div class="card-bd"><div class="sup">';
    h += supCard('胚', 'ic-base', '模胚', S.baseN + ' 单', '整体外发 · 在途 ' + S.baseRun, S.basePct);
    h += supCard('热', 'ic-hr', '热流道', S.hrN + ' 单', '整体外发 · 在途 ' + S.hrRun, S.hrPct);
    h += supCard('件', 'ic-part', '零件', S.partN + ' 件', '本厂 ' + S.ownN + ' · 外发 ' + S.outN, S.partPct);
    h += '</div></div></div>';

    // 七道工序
    h += '<div class="card" style="margin-top:16px"><div class="card-hd"><div class="card-ttl">零件七道工序</div><div class="card-sub">左→右 · 柱高为完成率 %</div></div><div class="card-bd"><div class="procs">';
    ov.procs.forEach(function (p) {
      h += '<div class="pr"><div class="pr-pct num">' + p.pct + '</div><div class="pr-bar"><div class="pr-fill ' + (p.blk ? 'pstep-blk' : '') + '" style="height:' + p.pct + '%"></div></div><div class="pr-nm">' + esc(p.short) + '</div><div class="pr-n num">' + p.done + '/' + p.total + '</div></div>';
    });
    h += '</div></div></div>';

    // 在制模具
    var molds = ov.molds.slice().sort(function (a, b) {
      if ((b.blk > 0) !== (a.blk > 0)) return (b.blk > 0) ? 1 : -1;
      if ((b.over > 0) !== (a.over > 0)) return (b.over > 0) ? 1 : -1;
      return b.pct - a.pct;
    });
    h += '<div class="sec-hd"><div class="card-ttl">在制模具</div><div class="card-sub">共 ' + molds.length + ' 套 ›</div></div><div class="mlist">';
    molds.slice(0, 8).forEach(function (m) {
      h += mrow(m);
    });
    h += '</div>';

    // 告警
    var alerts = [];
    ov.molds.forEach(function (m) {
      if (m.blk) alerts.push({ c: '#D64545', t: m.no + ' 存在阻塞工序', v: m.blkAt || '后续工序挂起' });
      else if (m.over) alerts.push({ c: '#E9A23B', t: m.no + ' 存在逾期节点', v: '请及时跟进' });
    });
    h += '<div class="card" style="margin-top:16px"><div class="card-hd"><div class="card-ttl">需要盯的事</div><div class="card-sub">自动巡检</div></div><div class="card-bd">';
    if (!alerts.length) h += '<div class="empty">当前没有需要特别盯的事项</div>';
    else alerts.slice(0, 6).forEach(function (a) {
      h += '<div class="al"><div class="al-d" style="background:' + a.c + '"></div><div class="al-t">' + esc(a.t) + '</div><div class="al-v">' + esc(a.v) + '</div></div>';
    });
    h += '</div></div>';

    return h;
  }
  function supCard(ic, cls, name, main, sub, pct) {
    return '<div class="supi"><div class="sup-ic ' + cls + '">' + ic + '</div><div class="sup-nm">' + esc(name) + '</div><div class="sup-vl num">' + esc(main) + '</div><div class="sup-sb">' + esc(sub) + '</div><div class="bar bar-sm"><div class="bar-fill" style="width:' + pct + '%"></div></div><div class="sup-pc num">' + pct + '%</div></div>';
  }
  function mrow(m) {
    return '<div class="mrow" data-action="open-mold" data-no="' + esc(m.no) + '">' +
      '<div class="grow"><div class="mrow-no">' + esc(m.no) + '</div><div class="mrow-part">' + esc(m.part) + ' · ' + esc(m.prod) + ' · ' + esc(m.cav) + '</div></div>' +
      '<div class="mrow-bar"><div class="bar"><div class="' + (m.barCls || 'bar-fill') + '" style="width:' + m.pct + '%"></div></div></div>' +
      '<div class="mrow-pct num">' + m.pct + '%</div>' +
      '<span class="tag ' + m.stCls + ' mrow-tag">' + esc(m.stText) + '</span></div>';
  }

  /* ================= 视图：模具列表 ================= */
  function vMolds() {
    var groups = store.groups();
    var h = '<div class="sec-hd"><div class="card-ttl">全部模具</div><button class="btn btn-pri btn-sm" data-action="create">＋ 新建模号</button></div>';
    if (!groups.length) { h += '<div class="card"><div class="empty">还没有模号，点「新建模号」开始</div></div>'; return h; }
    groups.forEach(function (g) {
      h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">' + esc(g.prod) + '</div><div class="card-sub">' + esc(g.partTxt) + ' · 平均 ' + g.pct + '%</div></div><div class="card-bd"><div class="mlist">';
      g.list.forEach(function (m) { h += mrow(m); });
      h += '</div></div></div>';
    });
    return h;
  }

  /* ================= 视图：模具详情 ================= */
  function vDetail(no) {
    var d = store.getMold(no);
    if (!d) return '<div class="card"><div class="empty">模号不存在</div></div>';
    var st = d.stat, user = store.getUser();
    var h = '';

    // 头部
    h += '<div class="dhead"><div class="dhead-l">';
    h += '<span class="back" data-action="back">‹ 返回</span>';
    h += '<div><div class="dhead-no">' + esc(st.no) + '</div><div class="dhead-part">' + esc(st.part) + ' · ' + esc(st.prod) + '</div></div>';
    h += '<span class="tag ' + st.stCls + '">' + esc(st.stText) + '</span>';
    h += '</div><div style="display:flex;gap:8px;flex-wrap:wrap">';
    if (canSee('editInfo')) h += '<button class="btn btn-line btn-sm" data-action="edit" data-no="' + esc(no) + '">编辑档案</button>';
    h += '<button class="btn btn-line btn-sm" data-action="rev" data-no="' + esc(no) + '">修模 R' + (d.rev || 0) + '</button>';
    if (canSee('delMold')) h += '<button class="btn btn-danger btn-sm" data-action="del-mold" data-no="' + esc(no) + '">删除模号</button>';
    h += '</div></div>';

    h += '<div class="meta" style="margin-bottom:16px">';
    h += '<span class="chip"><b>类型</b> ' + esc(st.tplName) + '</span>';
    h += '<span class="chip"><b>材料</b> ' + esc(st.mat) + '</span>';
    h += '<span class="chip"><b>穴数</b> ' + esc(st.cav) + '</span>';
    h += '<span class="chip"><b>模胚</b> ' + esc(st.base) + '</span>';
    h += '<span class="chip"><b>开工</b> ' + esc(st.startTxt) + '</span>';
    h += '<span class="chip"><b>T0</b> ' + esc(st.t0Txt) + '</span>';
    if (st.note) h += '<span class="chip">' + esc(st.note) + '</span>';
    h += '</div>';

    // 总进度
    h += '<div class="card" style="margin-bottom:16px"><div class="card-bd">';
    h += '<div style="display:flex;justify-content:space-between;margin-bottom:8px"><span class="card-ttl">整体进度</span><span class="num" style="font-weight:800;font-size:18px">' + st.pct + '%</span></div>';
    h += '<div class="bar" style="height:12px"><div class="' + (st.barCls || 'bar-fill') + '" style="width:' + st.pct + '%"></div></div>';
    h += '<div class="tiny mut" style="margin-top:8px">' + (st.blk ? '阻塞：' + esc(st.blkAt) : (st.curStage ? '当前阶段：' + esc(st.curStage) + ' · ' + esc(st.curRole) : '')) + '</div>';
    h += '</div></div>';

    h += '<div class="dgrid">';

    // 左列：六段流程 + 设计 + 模胚/热流道
    h += '<div>';
    h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">六段流程</div><div class="card-sub">S1/S3 可点击确认</div></div><div class="card-bd"><div class="stage-list">';
    st.stages.forEach(function (s, i) {
      var clickable = (s.code === 'S1' || s.code === 'S3');
      h += '<div class="stage' + (clickable ? '' : '') + '" ' + (clickable ? 'data-action="stage" data-code="' + s.code + '" data-no="' + esc(no) + '" style="cursor:pointer"' : '') + '>';
      h += '<div class="stage-idx ' + s.st + '">' + s.num + '</div>';
      h += '<div class="stage-nm">' + esc(s.name) + '</div>';
      h += '<div class="stage-role">' + esc(s.role) + '</div>';
      h += '<span class="tag ' + s.stCls + '">' + esc(s.stText) + '</span>';
      h += '<div class="stage-pct num">' + s.pct + '%</div>';
      h += '</div>';
    });
    h += '</div></div></div>';

    // 设计
    var ds = store.designOf(no);
    if (ds) {
      h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">设计图纸</div><div class="card-sub">' + esc(ds.outText) + (ds.sup ? ' · ' + esc(ds.sup) : '') + '</div></div><div class="card-bd">';
      ds.nodes.forEach(function (n) {
        h += '<div class="node" data-action="task" data-key="' + esc(n.key) + '">';
        h += '<span class="node-dot ' + n.dotCls + '"></span><div class="node-name">' + esc(n.name) + '</div>';
        h += '<div class="node-meta">' + esc(n.planTxt) + '</div><span class="tag ' + n.stCls + '">' + esc(n.stText) + '</span></div>';
      });
      h += '<div style="display:flex;gap:8px;margin-top:12px">';
      if (canSee('design')) {
        h += '<button class="btn ' + (ds.done ? 'btn-line' : 'btn-pri') + ' btn-sm" data-action="design-done" data-no="' + esc(no) + '">' + (ds.done ? '撤回整套完成' : '整套设计完成') + '</button>';
        h += '<button class="btn btn-line btn-sm" data-action="design-out" data-no="' + esc(no) + '">' + (ds.out ? '改本厂设计' : '设计外发') + '</button>';
      }
      h += '</div></div></div>';
    }

    // 模胚
    if (d.base) {
      h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">模胚</div><div class="card-sub">' + esc(d.base.sup) + ' · ' + esc(d.base.spec) + ' · ' + esc(d.base.stText) + '</div></div><div class="card-bd">';
      d.base.nodes.forEach(function (n) {
        h += '<div class="node" data-action="task" data-key="' + esc(n.key) + '">';
        h += '<span class="node-dot ' + n.dotCls + '"></span><div class="node-name">' + esc(n.name) + '</div>';
        h += '<div class="node-meta">' + esc(n.planTxt) + '</div><span class="tag ' + n.stCls + '">' + esc(n.stText) + '</span></div>';
      });
      h += '</div></div>';
    }
    // 热流道
    if (d.hr) {
      h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">热流道</div><div class="card-sub">' + esc(d.hr.sup) + ' · ' + esc(d.hr.stText) + '</div></div><div class="card-bd">';
      d.hr.nodes.forEach(function (n) {
        h += '<div class="node" data-action="task" data-key="' + esc(n.key) + '">';
        h += '<span class="node-dot ' + n.dotCls + '"></span><div class="node-name">' + esc(n.name) + '</div>';
        h += '<div class="node-meta">' + esc(n.planTxt) + '</div><span class="tag ' + n.stCls + '">' + esc(n.stText) + '</span></div>';
      });
      h += '</div></div>';
    }

    h += '</div>'; // 左列结束

    // 右列：零件工序
    h += '<div>';
    h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">零件与工序</div>' +
      '<button class="btn btn-line btn-sm" data-action="add-part" data-no="' + esc(no) + '">＋ 新建零件</button></div><div class="card-bd">';
    if (!d.parts.length) h += '<div class="empty">还没有零件，点右上角「＋ 新建零件」加一件</div>';
    d.parts.forEach(function (p) {
      h += '<div class="part-block">';
      h += '<div class="part-hd"><span class="part-nm">' + esc(p.name) + (p.keyPart ? ' <span class="tiny" style="color:var(--pri)">关键件</span>' : '') + '</span>';
      h += '<span class="part-ops">' +
        '<button class="btn btn-line btn-sm" data-action="edit-part" data-no="' + esc(no) + '" data-id="' + esc(p.id) + '">编辑</button>' +
        '<button class="btn btn-line btn-sm" data-action="del-part" data-no="' + esc(no) + '" data-id="' + esc(p.id) + '" data-name="' + esc(p.name) + '">删除</button>' +
        '<span class="tag ' + (p.pct >= 100 ? 'st-done' : (p.blk ? 'st-blk' : 'st-run')) + '">' + p.pct + '%</span></span></div>';
      h += '<div class="tiny mut" style="margin-bottom:8px">' + esc(p.modeText) + (p.supOut ? ' · ' + esc(p.supOut) : '') + ' · ' + p.done + '/' + p.procs.length + ' 道完成</div>';
      p.procs.forEach(function (pr) {
        h += '<div class="proc-row" data-action="task" data-key="' + esc(pr.key) + '">';
        h += '<span class="proc-code">' + esc(pr.code) + '</span>';
        h += '<span class="dot ' + pr.dotCls + '"></span>';
        h += '<span class="proc-name">' + esc(pr.name) + '</span>';
        if (pr.mode === 'out') h += '<span class="tag st-wn" style="font-size:10px">外发</span>';
        if (pr.flow) h += '<span class="tag st-done" style="font-size:10px">已流转</span>';
        h += '<span class="tag ' + pr.stCls + '">' + esc(pr.stText) + '</span>';
        h += '</div>';
      });
      h += '</div>';
    });
    h += '</div></div>';

    // 齐套 / 装配
    if (d.asm) {
      h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">齐套与装配</div><div class="card-sub">钳工组长跟踪</div></div><div class="card-bd">';
      h += '<div class="tiny mut" style="margin-bottom:8px">' + esc(d.asm.backTxt) + ' · ' + esc(d.asm.asmTxt) + '</div>';
      d.asm.rows.forEach(function (r) {
        h += '<div class="node" style="cursor:default"><div class="node-name">' + esc(r.name) + '</div>';
        h += '<span class="tag ' + (r.backDone ? 'st-done' : 'st-wait') + '">' + (r.backDone ? '已回厂' : '未回齐') + '</span>';
        h += '<span class="tag ' + (r.asmDone ? 'st-done' : 'st-wait') + '">' + (r.asmDone ? '已装配' : '待装配') + '</span></div>';
      });
      h += '</div></div>';
    }

    h += '</div>'; // 右列结束
    h += '</div>'; // dgrid 结束

    // 流水
    h += '<div class="card" style="margin-top:16px"><div class="card-hd"><div class="card-ttl">最近流水</div><div class="card-sub">最近 10 条</div></div><div class="card-bd">';
    if (!d.logs.length) h += '<div class="empty">暂无记录</div>';
    else {
      h += '<div class="stage-list">';
      d.logs.forEach(function (l) {
        h += '<div class="stage"><div class="stage-nm" style="font-weight:500;font-size:13px">' + esc(l.name) + '</div>' +
          (l.from && l.to ? '<span class="tag st-run" style="font-size:10px">' + esc(l.from) + ' → ' + esc(l.to) + '</span>' : '') +
          '<div class="stage-role">' + esc(l.by) + ' · ' + esc(l.at) + '</div></div>';
      });
      h += '</div>';
    }
    h += '</div></div>';

    return h;
  }

  /* ================= 视图：供应 ================= */
  function vSupply() {
    var sp = store.supply();
    var h = '';
    h += '<div class="sec-hd"><div class="card-ttl">供应与加工</div></div>';

    // 模胚
    h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">模胚 · 整体外发</div><div class="card-sub">' + sp.sum.baseN + ' 单 · 在途 ' + sp.sum.baseRun + ' · 超期 ' + sp.sum.baseOver + '</div></div><div class="card-bd">';
    if (!sp.base.length) h += '<div class="empty">暂无模胚记录</div>';
    else {
      h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>模号</th><th>部件</th><th>规格</th><th>供应商</th><th>状态</th><th>预计回厂</th></tr></thead><tbody>';
      sp.base.forEach(function (b) {
        h += '<tr><td data-th="模号" class="mono" style="font-weight:700">' + esc(b.no) + '</td><td data-th="部件">' + esc(b.part) + '</td><td data-th="规格">' + esc(b.spec) + '</td><td data-th="供应商">' + esc(b.sup) + '</td><td data-th="状态"><span class="tag ' + (b.st === 'done' ? 'st-done' : (b.overdue ? 'st-blk' : 'st-run')) + '">' + esc(b.stText) + '</span></td><td data-th="预计回厂">' + esc(b.etaTxt) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '</div></div>';

    // 热流道
    h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">热流道 · 整体外发</div><div class="card-sub">' + sp.sum.hrN + ' 单 · 在途 ' + sp.sum.hrRun + ' · 超期 ' + sp.sum.hrOver + '</div></div><div class="card-bd">';
    if (!sp.hr.length) h += '<div class="empty">暂无热流道记录</div>';
    else {
      h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>模号</th><th>部件</th><th>供应商</th><th>状态</th><th>预计到货</th></tr></thead><tbody>';
      sp.hr.forEach(function (x) {
        h += '<tr><td data-th="模号" class="mono" style="font-weight:700">' + esc(x.no) + '</td><td data-th="部件">' + esc(x.part) + '</td><td data-th="供应商">' + esc(x.sup) + '</td><td data-th="状态"><span class="tag ' + (x.st === 'done' ? 'st-done' : (x.overdue ? 'st-blk' : 'st-run')) + '">' + esc(x.stText) + '</span></td><td data-th="预计到货">' + esc(x.etaTxt) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '</div></div>';

    // 零件
    h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">零件 · 七道工序</div><div class="card-sub">' + sp.sum.partN + ' 件 · 本厂 ' + sp.sum.ownN + ' · 外发 ' + sp.sum.outN + '</div></div><div class="card-bd">';
    if (!sp.parts.length) h += '<div class="empty">暂无零件记录</div>';
    else {
      h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>模号</th><th>零件</th><th>承接</th><th>进度</th><th>完成</th></tr></thead><tbody>';
      sp.parts.forEach(function (p) {
        h += '<tr><td data-th="模号" class="mono" style="font-weight:700">' + esc(p.no) + '</td><td data-th="零件">' + esc(p.partName) + '</td><td data-th="承接"><span class="tag ' + (p.mode === 'out' ? 'st-wn' : 'st-run') + '">' + esc(p.modeText) + '</span></td><td data-th="进度"><div class="bar" style="width:120px"><div class="bar-fill" style="width:' + p.pct + '%"></div></div></td><td data-th="完成" class="num">' + p.pct + '%</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '</div></div>';

    // 供应商名录
    var sups = store.suppliers();
    h += '<div class="sec-hd"><div class="card-ttl">供应商名录</div>' + (canSee('supplier') ? '<button class="btn btn-line btn-sm" data-action="add-supplier">＋ 新增供应商</button>' : '') + '</div>';
    if (canSee('supplier')) h += supSyncBar();
    sups.groups.forEach(function (g) {
      h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">' + esc(g.name) + '</div><div class="card-sub">' + g.list.length + ' 家</div></div><div class="card-bd"><div class="tbl-wrap"><table class="tbl tbl-sup"><thead><tr><th>名称</th><th>联系人 / 电话</th><th>邮件</th><th>地址</th><th>交期(天)</th><th>状态</th><th></th></tr></thead><tbody>';
      g.list.forEach(function (s) {
        h += '<tr><td data-th="名称" style="font-weight:600">' + esc(s.name) + '</td>';
        h += '<td data-th="联系人" class="tiny">' + (s.contact ? esc(s.contact) : '<span class="mut">—</span>') + (s.phone ? '<div class="mono mut">' + esc(s.phone) + '</div>' : '') + '</td>';
        h += '<td data-th="邮件" class="tiny mono">' + (s.email ? '<a href="mailto:' + esc(s.email) + '">' + esc(s.email) + '</a>' : '<span class="mut">—</span>') + '</td>';
        h += '<td data-th="地址" class="tiny mut">' + (s.addr ? esc(s.addr) : '—') + '</td>';
        h += '<td data-th="交期(天)" class="num">' + s.lead + '</td><td data-th="状态"><span class="tag ' + s.stCls + '">' + esc(s.stText) + '</span></td>';
        h += '<td data-th="操作" style="text-align:right;white-space:nowrap">' + (canSee('supplier')
          ? '<button class="btn btn-line btn-sm" data-action="edit-supplier" data-id="' + esc(s.id) + '">编辑</button> ' +
            '<button class="btn btn-line btn-sm btn-del" data-action="del-supplier" data-id="' + esc(s.id) + '" data-name="' + esc(s.name) + '">删除</button>'
          : '') + '</td></tr>';
      });
      h += '</tbody></table></div></div></div>';
    });

    return h;
  }

  /* ================= 视图：我的 ================= */
  function vMine() {
    var user = store.getUser();
    var caps = store.capsOf(user.id);
    var mp = store.myPerm();
    var h = '';

    // 身份卡
    h += '<div class="card" style="margin-bottom:16px"><div class="card-bd" style="display:flex;align-items:center;gap:16px">';
    h += '<div class="av" style="width:56px;height:56px;font-size:24px;background:' + (user.color || '#1B5FBE') + '">' + esc((user.name || '?').slice(0, 1)) + '</div>';
    h += '<div class="grow"><div style="font-size:18px;font-weight:800">' + esc(user.name) + '</div><div class="tiny mut">' + esc(user.groupName || user.role || '') + ' · ' + esc(mp.scope || '') + '</div></div>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">';
    h += '<button class="btn btn-line btn-sm" data-action="change-pwd">改密码</button>';
    h += '<button class="btn btn-line btn-sm" data-action="who">切换身份</button>';
    h += '<button class="btn btn-line btn-sm" data-action="sign-out">退出登录</button>';
    h += '</div>';
    h += '</div></div>';

    // 权限
    h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">我的权限</div><div class="card-sub">能做的事</div></div><div class="card-bd"><div class="meta">';
    caps.on.forEach(function (c) { h += '<span class="chip" style="background:var(--ok-soft);border-color:transparent;color:var(--ok)">' + esc(c.label) + '</span>'; });
    h += '</div></div></div>';

    // 协作成员
    var members = store.members();
    var q = store.quota();
    h += '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div class="card-ttl">协作成员</div><div class="card-sub">已用 ' + q.used + ' / ' + q.max + ' 名额</div></div><div class="card-bd">';
    h += '<div style="display:flex;gap:8px;margin-bottom:14px">';
    h += '<button class="btn btn-pri btn-sm" data-action="add-member">＋ 添加成员</button>';
    h += '<button class="btn btn-line btn-sm" data-action="set-quota">调整名额</button>';
    h += '</div>';
    h += '<table class="tbl"><thead><tr><th>成员</th><th>岗位</th><th>职责</th><th>操作</th></tr></thead><tbody>';
    members.forEach(function (m) {
      h += '<tr><td data-th="成员"><span style="display:flex;align-items:center;gap:8px"><span class="av" style="width:26px;height:26px;font-size:12px;background:' + m.color + '">' + esc(m.name.slice(0, 1)) + '</span><span style="font-weight:600">' + esc(m.name) + '</span>' + (m.id === user.id ? '<span class="tag st-run" style="font-size:10px">当前</span>' : '') + '</span></td>';
      h += '<td data-th="岗位">' + esc(m.groupName) + '</td><td data-th="职责" class="tiny mut">' + esc(m.duty || '') + '</td>';
      var canManage = (user.group === 'manager' || user.group === 'design');   // 真正校验在服务端
      h += '<td data-th="操作" style="text-align:right;white-space:nowrap">' +
        (canManage && m.id !== user.id ? '<button class="btn btn-line btn-sm" data-action="reset-pwd" data-id="' + esc(m.id) + '" data-name="' + esc(m.name) + '">重置密码</button> ' : '') +
        (!m.builtin && m.id !== user.id ? '<button class="btn btn-danger btn-sm" data-action="rm-member" data-id="' + esc(m.id) + '">移除</button>' : '') +
        '</td></tr>';
    });
    h += '</tbody></table></div></div>';

    return h;
  }

  /* ================= 操作 ================= */

  /* 身份切换：回到首页重新选择 */
  function openWho() {
    showGate();
  }

  /* 身份选择下拉（原生软件式交互） */
  function toggleWhoMenu() {
    var menu = $('whoSelectMenu');
    var btn = $('whoSelectBtn');
    if (!menu) return;
    var show = !menu.classList.contains('show');
    menu.classList.toggle('show', show);
    if (btn) btn.classList.toggle('open', show);
  }
  function closeWhoMenu() {
    var menu = $('whoSelectMenu');
    var btn = $('whoSelectBtn');
    if (menu) menu.classList.remove('show');
    if (btn) btn.classList.remove('open');
  }

  /* 新建模号 */
  function openCreate() {
    var today = (function () { var d = new Date(); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })();
    var body =
      '<div class="field"><label>模号（4-20 位字母数字）</label><input id="fNo" placeholder="如 SP26143" maxlength="20" /></div>' +
      '<div class="field-row"><div class="field"><label>部件名称 *</label><input id="fPart" placeholder="如 前模仁" /></div><div class="field"><label>产品编号 *</label><input id="fProd" placeholder="如 DF288" /></div></div>' +
      '<div class="field-row"><div class="field"><label>材料</label><select id="fMat">' + MAT.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></div><div class="field"><label>穴数</label><select id="fCav">' + CAV.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field-row"><div class="field"><label>类型</label><select id="fTpl">' + TPL.map(function (x) { return '<option value="' + x.v + '">' + x.n + '</option>'; }).join('') + '</select></div><div class="field"><label>模胚规格</label><select id="fBase">' + BASE.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field-row"><div class="field"><label>开工日期</label><input id="fStart" type="date" value="' + today + '" /></div><div class="field"><label>配热流道</label><select id="fHr"><option value="0">否</option><option value="1">是</option></select></div></div>' +
      '<div class="field"><label>备注</label><input id="fNote" placeholder="选填" /></div>';
    openModal({
      title: '新建模号', body: body, okText: '建号',
      onOk: function (modal) {
        var def = {
          no: modal.querySelector('#fNo').value.trim(),
          part: modal.querySelector('#fPart').value.trim(),
          prod: modal.querySelector('#fProd').value.trim(),
          mat: modal.querySelector('#fMat').value,
          cav: modal.querySelector('#fCav').value,
          tpl: modal.querySelector('#fTpl').value,
          base: modal.querySelector('#fBase').value,
          start: modal.querySelector('#fStart').value,
          hr: modal.querySelector('#fHr').value === '1',
          note: modal.querySelector('#fNote').value.trim()
        };
        var r = store.createMold(def);
        if (r && r.ok) { toast('已建号 ' + def.no); go('detail', def.no); }
        else { toast((r && r.msg) || '建号失败', 'err'); return false; }
      }
    });
  }

  /* 编辑档案 */
  function openEdit(no) {
    var m = store.getMold(no);
    if (!m) return;
    var st = m.stat;
    var body =
      '<div class="field-row"><div class="field"><label>部件名称</label><input id="fPart" value="' + esc(st.part) + '" /></div><div class="field"><label>产品编号</label><input id="fProd" value="' + esc(st.prod) + '" /></div></div>' +
      '<div class="field-row"><div class="field"><label>材料</label><select id="fMat">' + MAT.map(function (x) { return '<option' + (x === st.mat ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div><div class="field"><label>穴数</label><select id="fCav">' + CAV.map(function (x) { return '<option' + (x === st.cav ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field-row"><div class="field"><label>类型</label><select id="fTpl">' + TPL.map(function (x) { return '<option value="' + x.v + '"' + (x.v === st.tpl ? ' selected' : '') + '>' + x.n + '</option>'; }).join('') + '</select></div><div class="field"><label>模胚规格</label><select id="fBase">' + BASE.map(function (x) { return '<option' + (x === st.base ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label>备注</label><textarea id="fNote">' + esc(st.note || '') + '</textarea></div>';
    openModal({
      title: '编辑档案', body: body, okText: '保存',
      onOk: function (modal) {
        var patch = {
          part: modal.querySelector('#fPart').value.trim(),
          prod: modal.querySelector('#fProd').value.trim(),
          mat: modal.querySelector('#fMat').value,
          cav: modal.querySelector('#fCav').value,
          tpl: modal.querySelector('#fTpl').value,
          base: modal.querySelector('#fBase').value,
          note: modal.querySelector('#fNote').value.trim()
        };
        var r = store.updateMold(no, patch);
        if (r && r.ok) { toast('已保存'); render(); }
        else { toast((r && r.msg) || '保存失败', 'err'); return false; }
      }
    });
  }

  /* 修模 */
  function openRev(no) {
    var body =
      '<div class="field"><label>修模原因</label><input id="fReason" placeholder="如 客户改数 / 尺寸NG" /></div>' +
      '<div class="field"><label>新 T0 交付日（选填）</label><input id="fT0" type="date" /></div>';
    openModal({
      title: '修模录入', body: body, okText: '提交',
      onOk: function (modal) {
        var reason = modal.querySelector('#fReason').value.trim();
        if (!reason) { toast('请填写修模原因', 'err'); return false; }
        var r = store.addRevision(no, reason, modal.querySelector('#fT0').value);
        if (r && r.ok) { toast('已修模 R' + r.rev); render(); }
        else { toast((r && r.msg) || '提交失败', 'err'); return false; }
      }
    });
  }

  /* 补录零件 */
  /* 新建零件：所有岗位都能建，不用密码 */
  function openAddPart(no) {
    var body =
      '<div class="field"><label>零件名称（10 字内）</label><input id="fName" maxlength="10" placeholder="如 模仁 / 型腔 / 滑块" /></div>' +
      '<div class="field"><label>承接方式</label><select id="fMode"><option value="own">本厂自加工</option><option value="out">外发加工</option></select></div>' +
      '<label class="tiny mut" style="display:flex;align-items:center;gap:6px;margin-bottom:10px"><input id="fKey" type="checkbox" style="width:auto" /> 标记为关键件</label>' +
      '<div class="tiny mut">新建不需要密码；改名和删除需要输入本人登录密码。</div>' +
      '<div class="form-err" id="fErr" style="display:none"></div>';
    openModal({
      title: '新建零件 · ' + no, body: body, okText: '新建',
      onOk: function (modal) {
        var name = modal.querySelector('#fName').value.trim();
        modalErr(modal, '');
        if (!name) { modalErr(modal, '请填写零件名称'); return false; }
        busy(modal, true, '保存中…');
        store.addPart(no, name, {
          mode: modal.querySelector('#fMode').value,
          keyPart: modal.querySelector('#fKey').checked
        }).then(function (r) {
          if (r && r.ok) { if (modal._close) modal._close(); toast('已新建 ' + name); render(); }
          else { busy(modal, false, '新建'); modalErr(modal, (r && r.msg) || '新建失败'); }
        });
        return false;
      }
    });
  }

  /* 编辑零件：改名 / 改承接方式，必须验本人登录密码 */
  function openEditPart(no, id) {
    var m = store.getMold(no);
    if (!m) return;
    var hit = null;
    (m.parts || []).forEach(function (p) { if (p.id === id) hit = p; });
    if (!hit) { toast('该零件不存在或已被他人删除', 'err'); render(); return; }
    var out = hit.mode === 'out';
    var body =
      '<div class="field"><label>零件名称（10 字内）</label><input id="fName" maxlength="10" value="' + esc(hit.name) + '" /></div>' +
      '<div class="field"><label>承接方式</label><select id="fMode">' +
        '<option value="own"' + (out ? '' : ' selected') + '>本厂自加工</option>' +
        '<option value="out"' + (out ? ' selected' : '') + '>外发加工</option>' +
      '</select></div>' +
      '<label class="tiny mut" style="display:flex;align-items:center;gap:6px;margin-bottom:10px"><input id="fKey" type="checkbox" style="width:auto"' + (hit.keyPart ? ' checked' : '') + ' /> 标记为关键件</label>' +
      pwdField();
    var md = openModal({
      title: '编辑零件 · ' + hit.name, body: body, okText: '保存修改',
      onOk: function (m2) {
        var name = m2.querySelector('#fName').value.trim();
        var inp = m2.querySelector('#fPwd2');
        var pwd = inp ? inp.value : '';
        modalErr(m2, '');
        if (!name) { modalErr(m2, '请填写零件名称'); return false; }
        if (!pwd) { modalErr(m2, '请输入你本人的登录密码'); if (inp) inp.focus(); return false; }
        busy(m2, true, '验证中…');
        store.renamePart(no, id, {
          name: name,
          mode: m2.querySelector('#fMode').value,
          keyPart: m2.querySelector('#fKey').checked
        }, pwd).then(function (r) {
          if (r && r.ok) { if (m2._close) m2._close(); toast(r.msg || '已保存'); render(); return; }
          busy(m2, false, '保存修改');
          modalErr(m2, (r && r.msg) || '保存失败，请稍后重试');
          if (inp) { inp.value = ''; inp.focus(); }
          if (r && r.conflict) setTimeout(function () { if (m2._close) m2._close(); render(); }, 1200);
        });
        return false;
      }
    });
    var ok = md.querySelector('[data-ok]');
    if (ok) ok.setAttribute('data-txt', '保存修改');
  }

  /* 删除零件：任何岗位都能删，但必须验本人登录密码 */
  function openDelPart(no, id, name) {
    var body =
      '<div class="fhint" style="font-size:13px;color:var(--txt2);line-height:1.7;margin-bottom:14px">' +
        '删除零件「<b>' + esc(name) + '</b>」会连同它的 7 道工序记录一起清除，<b style="color:var(--er)">不可恢复</b>。' +
      '</div>' + pwdField();
    var md = openModal({
      title: '删除零件 · ' + name, body: body, okText: '确认删除',
      onOk: function (m2) {
        var inp = m2.querySelector('#fPwd2');
        var pwd = inp ? inp.value : '';
        modalErr(m2, '');
        if (!pwd) { modalErr(m2, '请输入你本人的登录密码'); if (inp) inp.focus(); return false; }
        busy(m2, true, '验证中…');
        store.removePart(no, id, pwd).then(function (r) {
          if (r && r.ok) { if (m2._close) m2._close(); toast(r.msg || '已删除'); render(); return; }
          busy(m2, false, '确认删除');
          modalErr(m2, (r && r.msg) || '删除失败，请稍后重试');
          if (inp) { inp.value = ''; inp.focus(); }
          if (r && r.conflict) setTimeout(function () { if (m2._close) m2._close(); render(); }, 1200);
        });
        return false;
      }
    });
    var ok = md.querySelector('[data-ok]');
    if (ok) { ok.className = 'btn btn-danger'; ok.setAttribute('data-txt', '确认删除'); }
  }

  /* 阶段确认 S1/S3 */
  function onStage(no, code) {
    var key = no + (code === 'S1' ? '|G1' : '|G3');
    if (code !== 'S1' && code !== 'S3') return;
    var label = code === 'S1' ? '确认开工' : '确认报价与外发工序';
    var content = code === 'S1' ? '确认后进入设计图纸阶段，T0 交付日锁定。' : '确认采购报价、并确认哪些工序走外发。';
    openModal({
      title: label, body: '<div class="fhint" style="font-size:14px;color:var(--txt2)">' + content + '</div>', okText: '确认',
      onOk: function () {
        if (!can('progress')) return false;
        var r = store.updateTask(key, 'done');
        if (r && r.ok) { toast('已确认'); render(); }
        else { toast((r && r.msg) || '操作失败', 'err'); return false; }
      }
    });
  }

  /* 任务/工序操作面板 */
  function openTaskSheet(key) {
    var info = store.taskInfo(key);
    var isProc = key.indexOf('|P:') >= 0;
    var canMode = store.canDo('mode').ok;
    var items = [];
    items.push({ label: '报完工', onClick: function () { doTask(key, 'done'); } });
    items.push({ label: '设为进行中', onClick: function () { doTask(key, 'doing'); } });
    items.push({ label: '设为未开始', onClick: function () { doTask(key, 'todo'); } });
    items.push({ label: '标记阻塞', danger: true, onClick: function () { doTask(key, 'blk'); } });
    if (isProc && canMode) {
      items.push({ label: '改为外发', onClick: function () { doOut(key); } });
      items.push({ label: '改为本厂', onClick: function () { doOwn(key); } });
    }
    if (info.st === 'done') {
      items.push({ label: info.flow ? '撤销流转标记' : '标记已流转下一道', onClick: function () { doFlow(key, !info.flow); } });
    }
    openSheet(keyName(key) + ' · ' + info.stText, items.concat(['CANCEL']));
  }
  function doTask(key, next) {
    var isProc = key.indexOf('|P:') >= 0;
    if (!can(isProc ? 'step' : 'progress')) return;
    var r = store.updateTask(key, next);
    if (r && r.ok) { toast('已更新'); render(); }
    else if (r && r.conflict) toast('这条刚被 ' + r.conflict.by + ' 改为「' + r.conflict.to + '」，请刷新后重试', 'err');
    else toast((r && r.msg) || '操作失败', 'err');
  }
  function doOut(key) {
    if (!can('mode')) return;
    var code = key.split(':')[2];
    var opts = store.supOptions(PROC_SUP_CAT[code] || ['cnc', 'other'], false);
    if (!opts.names.length) { toast('没有可选的供应商', 'err'); return; }
    openSheet('外发给哪家？', opts.names.map(function (nm, i) {
      return { label: nm, onClick: function () { var r = store.setProcMode(key, 'out', opts.ids[i]); if (r && r.ok) { toast('外发 · ' + nm); render(); } else toast((r && r.msg) || '保存失败', 'err'); } };
    }).concat(['CANCEL']));
  }
  function doOwn(key) {
    if (!can('mode')) return;
    var r = store.setProcMode(key, 'own');
    if (r && r.ok) { toast('已改为本厂自加工'); render(); }
    else toast((r && r.msg) || '保存失败', 'err');
  }
  function doFlow(key, on) {
    if (!can('flow')) return;
    var r = store.markFlow(key, on);
    if (r && r.ok) { toast(on ? '已流转下一道' : '已撤销流转'); render(); }
    else toast((r && r.msg) || '操作失败', 'err');
  }
  function keyName(key) {
    var seg = key.split('|'); var no = seg[0]; var id = seg[1] || '';
    if (id === 'G1') return no + ' · 开工确认';
    if (id === 'G3') return no + ' · 报价定外发';
    if (id.indexOf('P:') === 0) { var q = id.split(':'); return no + ' · ' + q[1] + ' · ' + q[2]; }
    return no + ' · ' + id;
  }

  /* 设计完成 / 外发 */
  function onDesignDone(no) {
    if (!can('design')) return;
    var ds = store.designOf(no);
    openModal({
      title: ds.done ? '撤回整套设计完成' : '确认整套设计完成', okText: '确认',
      body: '<div class="fhint" style="font-size:14px;color:var(--txt2)">' + (ds.done ? '撤回后 D1-D4 回到未开始，加工段进度同步下降。' : '确认后 D1-D4 一并置为已完成，可作为下发依据。') + '</div>',
      onOk: function () { var r = store.setDesign(no, { done: !ds.done }); if (r && r.ok) { toast(ds.done ? '已撤回' : '整套设计已完成'); render(); } else toast((r && r.msg) || '失败', 'err'); }
    });
  }
  function onDesignOut(no) {
    if (!can('design')) return;
    var ds = store.designOf(no);
    if (ds.out) { var r = store.setDesign(no, { out: false }); if (r && r.ok) { toast('已改为本厂设计'); render(); } else toast((r && r.msg) || '失败', 'err'); return; }
    var opts = store.supOptions(['design'], false);
    if (!opts.names.length) { toast('没有可选的设计供应商', 'err'); return; }
    openSheet('设计外发给哪家？', opts.names.map(function (nm, i) {
      return { label: nm, onClick: function () { var r = store.setDesign(no, { out: true, sup: opts.ids[i] }); if (r && r.ok) { toast('设计外发 · ' + nm); render(); } else toast((r && r.msg) || '失败', 'err'); } };
    }).concat(['CANCEL']));
  }

  /* 新增成员：后端建号（密码只落服务端）后再写本地档案 */
  function openAddMember() {
    var groups = store.groupList();
    var body =
      '<div class="field"><label>姓名（2-8 字）</label><input id="fName" maxlength="8" /></div>' +
      '<div class="field"><label>岗位组</label><select id="fGroup">' + groups.map(function (g) { return '<option value="' + g.code + '">' + g.name + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>进入密码（4-32 位，该成员登录时使用）</label><input id="fPwd" type="text" placeholder="给该成员设置一个密码" /></div>' +
      '<div class="tiny mut" style="margin-top:10px">密码由服务器加盐保存，任何人（包括管理员）都看不到明文，只能重置。</div>';
    openModal({
      title: '添加成员', body: body, okText: '添加',
      onOk: function (modal) {
        var btn = modal.querySelector('[data-ok]');
        if (btn) { btn.disabled = true; btn.textContent = '创建中…'; }
        var restore = function () { if (btn) { btn.disabled = false; btn.textContent = '添加'; } };
        store.addMember({
          name: modal.querySelector('#fName').value,
          group: modal.querySelector('#fGroup').value,
          pwd: modal.querySelector('#fPwd').value
        }).then(function (r) {
          restore();
          if (r && r.ok) { if (modal._close) modal._close(); toast(r.msg); render(); }
          else { toast((r && r.msg) || '添加失败', 'err'); }
        });
        return false;
      }
    });
  }

  /* 修改自己的登录密码（服务端校验原密码） */
  function openChangePwd() {
    var user = store.getUser();
    var body =
      '<div class="field"><label>原密码</label><input id="fOldPwd" type="password" autocomplete="current-password" /></div>' +
      '<div class="field"><label>新密码（4-32 位）</label><input id="fNewPwd" type="password" autocomplete="new-password" /></div>' +
      '<div class="field"><label>确认新密码</label><input id="fNewPwd2" type="password" autocomplete="new-password" /></div>';
    openModal({
      title: '修改登录密码 · ' + user.name, body: body, okText: '保存',
      onOk: function (modal) {
        var o = modal.querySelector('#fOldPwd').value;
        var n = modal.querySelector('#fNewPwd').value;
        var n2 = modal.querySelector('#fNewPwd2').value;
        if (!o) { toast('请输入原密码', 'err'); return false; }
        if (n !== n2) { toast('两次输入的新密码不一致', 'err'); return false; }
        if (n.length < 4 || n.length > 32) { toast('新密码需 4-32 位', 'err'); return false; }

        var btn = modal.querySelector('[data-ok]');
        if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
        store.changePwd(o, n).then(function (r) {
          if (btn) { btn.disabled = false; btn.textContent = '保存'; }
          if (!r || !r.ok) { toast((r && r.msg) || '修改失败', 'err'); return; }
          if (modal._close) modal._close();
          toast('密码已修改，下次登录用新密码');
        });
        return false;
      }
    });
  }

  /* 主管/设计重置他人密码（服务端直接覆盖哈希，看不到原密码） */
  function openResetPwd(uid, name) {
    openModal({
      title: '重置密码 · ' + name,
      body: '<div class="field"><label>新密码（4-32 位）</label><input id="fNewPwd" type="text" placeholder="给该成员设置一个新密码" /></div>' +
        '<div class="tiny mut" style="margin-top:10px">重置后该成员的旧密码立即失效，需用新密码登录；你无法查看原密码。</div>',
      okText: '重置',
      onOk: function (modal) {
        var pwd = modal.querySelector('#fNewPwd').value;
        if (pwd.length < 4 || pwd.length > 32) { toast('新密码需 4-32 位', 'err'); return false; }
        var btn = modal.querySelector('[data-ok]');
        if (btn) { btn.disabled = true; btn.textContent = '重置中…'; }
        store.resetPwd(uid, pwd).then(function (r) {
          if (btn) { btn.disabled = false; btn.textContent = '重置'; }
          if (!r || !r.ok) { toast((r && r.msg) || '重置失败', 'err'); return; }
          if (modal._close) modal._close();
          toast(name + ' 的密码已重置');
        });
        return false;
      }
    });
  }

  /* 删除模号（主管 / 设计 + 本人登录密码）
   * 以前只有一句"确认删除"就删了，现在必须再输一次密码：
   * 前端把密码原样交给服务端，由服务端验角色、验密码、验版本后才真正删除。
   */
  function openDelMold(no) {
    var m = store.getMold(no);
    if (!m) return;
    var body =
      '<div class="fhint" style="font-size:13px;color:var(--txt2);line-height:1.7;margin-bottom:14px">' +
        '删除后，该模号的工序进度、档案、供应分派与修模记录将一并清除，<b style="color:var(--er)">不可恢复</b>。' +
      '</div>' + pwdField();
    var md = openModal({
      title: '删除模号 · ' + no, body: body, okText: '确认删除',
      onOk: function (m2) {
        var inp = m2.querySelector('#fPwd2');
        var pwd = inp ? inp.value : '';
        modalErr(m2, '');
        if (!pwd) { modalErr(m2, '请输入你本人的登录密码'); if (inp) inp.focus(); return false; }
        busy(m2, true, '验证中…');
        store.delMold(no, pwd).then(function (r) {
          if (r && r.ok) {
            if (m2._close) m2._close();
            toast(r.msg || ('已删除模号 ' + no));
            go('molds');
            return;
          }
          busy(m2, false, '确认删除');
          modalErr(m2, (r && r.msg) || '删除失败，请稍后重试');
          if (inp) { inp.value = ''; inp.focus(); }
          if (r && r.conflict) setTimeout(function () { if (m2._close) m2._close(); render(); }, 1200);
        });
        return false;
      }
    });
    var ok = md.querySelector('[data-ok]');
    if (ok) { ok.className = 'btn btn-danger'; ok.setAttribute('data-txt', '确认删除'); }
  }
  function openSetQuota() {
    var q = store.quota();
    var body = '<div class="field"><label>协作名额（1-50，现有人数 ' + q.used + '）</label><input id="fQuota" type="number" min="1" max="50" value="' + q.max + '" /></div>';
    openModal({
      title: '调整名额', body: body, okText: '保存',
      onOk: function (modal) {
        var r = store.setQuota(modal.querySelector('#fQuota').value);
        if (r && r.ok) { toast(r.msg); render(); }
        else { toast((r && r.msg) || '保存失败', 'err'); return false; }
      }
    });
  }
  function removeMember(id) {
    openSheet('确认移除该成员？移除后其账号立即停用，无法再用原密码登录。', [
      { label: '移除', danger: true, onClick: function () {
        store.removeMember(id).then(function (r) {
          toast((r && r.ok) ? r.msg : ((r && r.msg) || '移除失败'), r && r.ok ? '' : 'err');
          render();
        });
      } },
      'CANCEL'
    ]);
  }

  /* ================= 供应商：编辑 / 删除（角色 + 本人密码） =================
   * 前端只做三件事：拦住没权限的人、提示要输密码、把结果据实回显。
   * 角色判定、密码校验、版本冲突、仓库同步全部在服务端做（改了前端也绕不过去）。
   */
  var supSync = { data: null };

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtSyncAt(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function supSyncBar() {
    var d = supSync.data;
    var cls = 'sup-sync';
    var txt = '仓库同步 · 查询中…';
    var btn = '';
    if (d) {
      var last = (d.last && d.last[0]) || null;
      if (d.configured === false) {
        cls += ' warn';
        txt = 'Git 仓库同步未配置（数据已存云端）';
        btn = '<button class="btn btn-line btn-sm" data-action="retry-sup-sync">重试</button>';
      } else if (!last) {
        txt = 'Git 仓库同步就绪 · 尚无变更记录';
      } else if (last.status === 'ok') {
        cls += ' ok';
        txt = 'Git 仓库已同步 · ' + fmtSyncAt(last.at) + (last.target ? ' · ' + last.target : '');
      } else if (last.status === 'failed') {
        cls += ' err';
        txt = 'Git 仓库同步失败 · ' + fmtSyncAt(last.at) + ' · ' + (last.message || '未知原因');
        btn = '<button class="btn btn-line btn-sm" data-action="retry-sup-sync">重试</button>';
      } else {
        cls += ' warn';
        txt = 'Git 仓库同步未配置（数据已存云端）';
        btn = '<button class="btn btn-line btn-sm" data-action="retry-sup-sync">重试</button>';
      }
    }
    return '<div class="' + cls + '" id="supSyncBar"><span class="sup-sync-t">' + esc(txt) + '</span>' + btn + '</div>';
  }

  function loadSupSync() {
    store.supplierSync().then(function (r) {
      supSync.data = r.ok ? r : { configured: true, last: [] };
      var el = $('supSyncBar');
      if (el) el.outerHTML = supSyncBar();
    });
  }

  function findSup(id) {
    var hit = null;
    store.suppliers().groups.forEach(function (g) {
      g.list.forEach(function (x) { if (x.id === id) hit = x; });
    });
    return hit;
  }

  /* 弹窗里统一的错误位：密码错、冲突、校验不过都显示在这里，不靠一闪而过的 toast */
  function modalErr(md, msg) {
    var el = md.querySelector('#fErr');
    if (el) { el.textContent = msg || ''; el.style.display = msg ? '' : 'none'; }
  }
  function busy(md, on, text) {
    var b = md.querySelector('[data-ok]');
    if (!b) return;
    b.disabled = !!on;
    b.textContent = on ? (text || '处理中…') : (b.getAttribute('data-txt') || '保存');
  }

  function pwdField() {
    var u = store.getAuthUser();
    var who = u ? (u.name + ' · ' + (GROUP_NAME[u.grp] || '')) : '未识别';
    return '<div class="field" style="margin-top:2px"><label>你本人的登录密码 *</label>' +
      '<input id="fPwd2" type="password" autocomplete="current-password" placeholder="输入当前登录账号的密码" /></div>' +
      '<div class="tiny mut" style="margin-top:6px">操作人：' + esc(who) + ' · 密码由服务端校验，连续输错 5 次锁定 15 分钟</div>' +
      '<div class="form-err" id="fErr" style="display:none"></div>';
  }

  /* 统一提交：拿密码 → 调服务端 → 成功关窗并刷新，失败留在窗内显示原因 */
  function submitSupOp(md, op, id, patch, okText, done) {
    var inp = md.querySelector('#fPwd2');
    var pwd = inp ? inp.value : '';
    modalErr(md, '');
    if (!pwd) { modalErr(md, '请输入你本人的登录密码'); if (inp) inp.focus(); return; }
    busy(md, true, '验证中…');
    store.supplierOp(op, id, patch, pwd).then(function (r) {
      if (r && r.ok) {
        var s = r.sync || {};
        var tip = r.msg || '已保存';
        if (s.status === 'ok') tip += ' · 已同步到仓库';
        else if (s.status === 'failed') tip += ' · 仓库同步失败，可点「重试」';
        else if (s.status === 'unconfigured') tip += ' · 仓库同步未配置';
        toast(tip, s.status === 'failed' ? 'err' : '');
        if (done) done();
        if (md._close) md._close();
        render();
        loadSupSync();
      } else {
        busy(md, false, okText);
        modalErr(md, (r && r.msg) || '操作未生效，请稍后重试');
        if (inp) { inp.value = ''; inp.focus(); }
        if (r && r.conflict) setTimeout(function () { if (md._close) md._close(); render(); }, 1200);
      }
    });
  }

  function openEditSupplier(id) {
    var s = findSup(id);
    if (!s) { toast('供应商不存在或已被他人删除', 'err'); render(); return; }
    var cats = store.cats;
    var body =
      '<div class="field"><label>供应商名称 *</label><input id="fName" value="' + esc(s.name) + '" /></div>' +
      '<div class="field-row">' +
        '<div class="field"><label>类别</label><select id="fCat">' + cats.map(function (c) {
          return '<option value="' + c.code + '"' + (c.code === s.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="field"><label>交期(天)</label><input id="fLead" type="number" value="' + s.lead + '" /></div>' +
      '</div>' +
      '<div class="field-row">' +
        '<div class="field"><label>联系人</label><input id="fContact" value="' + esc(s.contact) + '" /></div>' +
        '<div class="field"><label>电话</label><input id="fPhone" value="' + esc(s.phone) + '" /></div>' +
      '</div>' +
      '<div class="field"><label>邮件</label><input id="fEmail" type="email" inputmode="email" autocomplete="off" value="' + esc(s.email) + '" placeholder="如 name@example.com" /></div>' +
      '<div class="field"><label>地址</label><input id="fAddr" value="' + esc(s.addr) + '" placeholder="选填，可填详细到门牌" /></div>' +
      '<div class="field"><label>合作状态</label><select id="fOn"><option value="1"' + (s.on ? ' selected' : '') + '>合作中</option><option value="0"' + (s.on ? '' : ' selected') + '>已停用</option></select></div>' +
      pwdField();
    var md = openModal({
      title: '编辑供应商 · ' + s.name, body, okText: '保存修改',
      onOk: function (m) {
        var name = m.querySelector('#fName').value.trim();
        if (!name) { modalErr(m, '请填写供应商名称'); return false; }
        var email = m.querySelector('#fEmail').value.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { modalErr(m, '邮件格式不正确'); return false; }
        var lead = Number(m.querySelector('#fLead').value);
        if (!isFinite(lead) || Math.floor(lead) !== lead || lead < 0 || lead > 999) { modalErr(m, '交期需为 0-999 的整数'); return false; }
        var cat = m.querySelector('#fCat').value;
        var patch = {
          name: name, cat: cat, lead: lead,
          contact: m.querySelector('#fContact').value.trim(),
          phone: m.querySelector('#fPhone').value.trim(),
          email: email,
          addr: m.querySelector('#fAddr').value.trim(),
          on: m.querySelector('#fOn').value === '1'
        };
        submitSupOp(m, 'edit', id, patch, '保存修改');
        return false;   // 等异步结果
      }
    });
    var ok = md.querySelector('[data-ok]'); if (ok) ok.setAttribute('data-txt', '保存修改');
    var inp = md.querySelector('#fPwd2');
    if (inp) {
      setTimeout(function () { try { inp.focus(); } catch (e) {} }, 60);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (ok) ok.click(); } });
    }
  }

  function openDelSupplier(id, name) {
    var s = findSup(id);
    var nm = (s && s.name) || name || '';
    var body =
      '<div class="del-warn">' +
        '<div class="del-warn-t">删除后不可恢复</div>' +
        '<div class="del-warn-d">将从名录中移除「' + esc(nm) + '」。已登记的外发记录会保留供应商名称文本，历史进度不受影响；之后新建外发时不能再选到它。</div>' +
      '</div>' + pwdField();
    var md = openModal({
      title: '删除供应商 · ' + nm, body, okText: '确认删除', danger: true,
      onOk: function (m) { submitSupOp(m, 'del', id, null, '确认删除'); return false; }
    });
    var ok = md.querySelector('[data-ok]');
    if (ok) { ok.setAttribute('data-txt', '确认删除'); ok.classList.remove('btn-pri'); ok.classList.add('btn-danger'); }
    var inp = md.querySelector('#fPwd2');
    if (inp) {
      setTimeout(function () { try { inp.focus(); } catch (e) {} }, 60);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (ok) ok.click(); } });
    }
  }

  /* 供应商 · 新增（新增不要求密码，仍受角色限制） */
  function openAddSupplier() {
    var cats = store.cats;
    var body =
      '<div class="field"><label>供应商名称 *</label><input id="fName" /></div>' +
      '<div class="field-row"><div class="field"><label>类别</label><select id="fCat">' + cats.map(function (c) { return '<option value="' + c.code + '">' + esc(c.name) + '</option>'; }).join('') + '</select></div><div class="field"><label>交期(天)</label><input id="fLead" type="number" value="5" /></div></div>' +
      '<div class="field-row"><div class="field"><label>联系人</label><input id="fContact" /></div><div class="field"><label>电话</label><input id="fPhone" /></div></div>' +
      '<div class="field"><label>邮件</label><input id="fEmail" type="email" inputmode="email" autocomplete="off" placeholder="如 name@example.com" /></div>' +
      '<div class="field"><label>地址</label><input id="fAddr" placeholder="选填，可填详细到门牌" /></div>' +
      '<div class="form-err" id="fErr" style="display:none"></div>';
    var md = openModal({
      title: '新增供应商', body, okText: '添加',
      onOk: function (m) {
        var name = m.querySelector('#fName').value.trim();
        if (!name) { modalErr(m, '请填写供应商名称'); return false; }
        var email = m.querySelector('#fEmail').value.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { modalErr(m, '邮件格式不正确'); return false; }
        modalErr(m, '');
        busy(m, true, '保存中…');
        store.addSupplier({
          name: name, cat: m.querySelector('#fCat').value, lead: m.querySelector('#fLead').value,
          contact: m.querySelector('#fContact').value, phone: m.querySelector('#fPhone').value,
          email: email, addr: m.querySelector('#fAddr').value
        }).then(function (r) {
          if (r && r.ok) {
            toast('已添加 ' + name);
            if (m._close) m._close();
            render();
            loadSupSync();
          } else {
            busy(m, false, '添加');
            modalErr(m, (r && r.msg) || '添加失败');
          }
        });
        return false;
      }
    });
    var ok = md.querySelector('[data-ok]'); if (ok) ok.setAttribute('data-txt', '添加');
  }

  /* ================= 事件委托 ================= */
  document.addEventListener('click', function (e) {
    // 身份选择首页：点成员卡片进入工作台
    var gcard = e.target.closest ? e.target.closest('[data-gate-id]') : null;
    if (gcard) { pickIdent(gcard.getAttribute('data-gate-id')); return; }
    var el = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    var act = el.getAttribute('data-action');
    var no = el.getAttribute('data-no');
    var key = el.getAttribute('data-key');
    var id = el.getAttribute('data-id');
    var code = el.getAttribute('data-code');
    var view = el.getAttribute('data-view');

    if (act === 'tab' || act === 'go') go(view);
    else if (act === 'create') { if (can('create')) openCreate(); }
    else if (act === 'who') openWho();
    else if (act === 'cloud') store.cloudRetry().then(function () { render(); });
    else if (act === 'open-mold') go('detail', no);
    else if (act === 'back') go('molds');
    else if (act === 'pick-role') showGate();
    else if (act === 'task') openTaskSheet(key);
    else if (act === 'stage') onStage(no, code);
    else if (act === 'design-done') onDesignDone(no);
    else if (act === 'design-out') onDesignOut(no);
    else if (act === 'edit') openEdit(no);
    else if (act === 'rev') openRev(no);
    else if (act === 'add-part') openAddPart(no);
    else if (act === 'edit-part') openEditPart(no, id);
    else if (act === 'del-part') openDelPart(no, id, el.getAttribute('data-name') || '');
    else if (act === 'del-mold') openDelMold(no);
    else if (act === 'change-pwd') openChangePwd();
    else if (act === 'sign-out') {
      openSheet('退出登录后需重新输入密码才能进入，确定退出？', [
        { label: '退出登录', danger: true, onClick: function () {
          store.logout().then(function () { clearAuth(); showGate(); toast('已退出登录'); });
        } },
        'CANCEL'
      ]);
    }
    else if (act === 'add-member') openAddMember();
    else if (act === 'set-quota') openSetQuota();
    else if (act === 'rm-member') removeMember(id);
    else if (act === 'reset-pwd') openResetPwd(id, el.getAttribute('data-name') || '');
    else if (act === 'add-supplier') openAddSupplier();
    else if (act === 'edit-supplier') openEditSupplier(id);
    else if (act === 'del-supplier') openDelSupplier(id, el.getAttribute('data-name') || '');
    else if (act === 'retry-sup-sync') {
      toast('正在重试仓库同步…');
      store.supplierSyncRetry().then(function (r) {
        toast((r && r.ok) ? (r.msg || '已重试') : ((r && r.msg) || '重试失败'), r && r.ok && r.sync && r.sync.status === 'ok' ? '' : 'err');
        loadSupSync();
      });
    }
  });

  /* tab 切换 */
  document.getElementById('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('.tab');
    if (b) go(b.getAttribute('data-view'));
  });
  /* 手机端底部标签栏 */
  var tabbarEl = document.getElementById('tabbar');
  if (tabbarEl) tabbarEl.addEventListener('click', function (e) {
    var b = e.target.closest('.tb');
    if (b) go(b.getAttribute('data-view'));
  });
  document.getElementById('whoBox').addEventListener('click', openWho);

  /* 品牌区点击 = 回到首页重新选身份（标题栏只留一个入口，不再挤一个"切换"按钮） */
  var brandEl = document.querySelector('.brand');
  if (brandEl) {
    brandEl.setAttribute('role', 'button');
    brandEl.setAttribute('tabindex', '0');
    brandEl.setAttribute('title', '返回首页 · 重新选择身份');
    brandEl.addEventListener('click', function () {
      if (!isGate()) showGate();
    });
    brandEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!isGate()) showGate(); }
    });
  }
  var gateBackEl = document.getElementById('gateBack');
  if (gateBackEl) gateBackEl.addEventListener('click', function () { showApp(); });
  document.getElementById('cloudPill').addEventListener('click', function () {
    store.cloudRetry().then(function () { render(); });
  });

  /* 身份选择下拉：打开/关闭 + 点击外部关闭 + Esc 关闭 */
  var whoSelectBtn = document.getElementById('whoSelectBtn');
  if (whoSelectBtn) whoSelectBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleWhoMenu();
  });
  document.addEventListener('click', function (e) {
    var menu = document.getElementById('whoSelectMenu');
    var sel = document.getElementById('whoSelect');
    if (menu && menu.classList.contains('show') && sel && !sel.contains(e.target)) closeWhoMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeWhoMenu();
  });

  /* ================= 初始化 ================= */
  store.bootstrap();
  var saved = readIdent();
  parseHash();

  /* 会话被服务端判为失效（过期 / 账号停用 / 改密 / 登出）时统一回首页重登。
   * 注意：会话本身在 HttpOnly cookie 里，前端读不到它的存在与否，
   * 只能通过 /api/whoami 问服务端。 */
  store.onUnauth(function () {
    clearAuth();
    if (!isGate()) {
      showGate();
      toast('登录已过期，请重新登录', 'err');
    }
  });

  // 先渲染首页；本地有"上次登录过的身份"时先隐藏首页，等 whoami 判定后再决定，
  // 避免每次刷新都闪一下首页又跳进工作台
  showGate();
  if (saved) $('gate').style.opacity = '0';

  // 身份下拉名单走公开端点，新设备 / 清缓存后也能选身份
  store.roster().then(function (list) {
    if (list && list.length) { ROSTER = list; renderGate(); }
  });

  // 问服务端"我是谁"：cookie 有效就直接进工作台，免重复输密码
  store.whoami({ silent: true }).then(function (w) {
    $('gate').style.opacity = '';
    if (!w) { clearAuth(); showGate(); return; }
    writeIdent(w.uid);          // 以服务端会话的账号为准，不信本地残留
    store.setUser(w.uid);
    showApp();
    store.hydrate().then(function () {
      if (isGate()) renderGate(); else render();
      toast('已连接云端 · ' + (w.name || ''));
    });
  });

  window.addEventListener('hashchange', function () { if (!isGate()) { parseHash(); render(); } });
})();
