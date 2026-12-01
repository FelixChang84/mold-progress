/* 数据层：本地存储 + 进度自动汇总 + 乐观锁 + 幂等键 + 变更流水
 *
 * 任务统一用一条扁平表存：key = 模号|节点编码
 *   节点编码：G1 开工确认 / D1..D4 设计 / G3 报价定外发
 *             B1..B4 模胚交付 / H1..H4 热流道交付
 *             P:型腔:Z1 .. 零件工序 / T1..T2 试模
 * 换成云开发时，只需把 load/save 与 updateTask 的落库部分替换为云调用，其余逻辑不变。
 */

var seed = require('./seed.js');
var u = require('./util.js');
var perm = require('./perm.js');

var KEY = 'mold_mp_state_v1';
var VER = 5; // 结构升级标记：v5 起日志带 id、状态接入云同步

var ST_TEXT = { todo: '未开始', doing: '进行中', done: '已完成', blk: '阻塞' };
var ST_CLASS = { todo: 'st-wait', doing: 'st-run', done: 'st-done', blk: 'st-blk' };
var DOT_CLASS = { todo: 'dot', doing: 'dot dot-doing', done: 'dot dot-done', blk: 'dot dot-blk' };
var NEXT = { todo: 'doing', doing: 'done', done: 'blk', blk: 'todo' };

/* 角色权限：权限矩阵集中在 perm.js
 * 主管/设计 → 建号与编辑加工进度、标注工序承接方
 * 文员/采购 → 录入零件与加工商、供应商分派
 * 钳工组长 → 更新零件当前加工步骤、标记流转
 */
var PERM = perm.CAPS;

var cache = null;

/* ---------------- 云端同步（Cloudflare Worker + D1） ----------------
 * 单行 state + row_ver 乐观锁：整个工作台状态作为一个 JSON 存云端，
 * 提交带 row_ver，冲突时以云端为准回填本地。
 */

/* 接口走同源相对路径 /api/*，由 Cloudflare Pages Functions 反代到 Worker。
 * 同源是这套 Cookie 鉴权成立的前提 —— 跨站要带 cookie 就得 SameSite=None，
 * 而 Safari / Firefox / 微信内置浏览器都会直接丢弃第三方 cookie。
 * 本地联调时可以在页面脚本之前设 window.WB_API_BASE 指向 wrangler dev。 */
var API_BASE = (typeof window !== 'undefined' && window.WB_API_BASE) || '';
var baseline = { row_ver: 0, has: false };

/* ---------------- 登录凭证（HttpOnly Cookie 会话 + CSRF） ----------------
 * 会话凭据只存在于 HttpOnly cookie 里：JS 读不到、localStorage 里没有，
 * 即使页面被注入脚本也偷不走凭证。
 *
 * 前端唯一保管的是 CSRF token —— 服务端随会话下发、写进一个 JS 可读的 cookie，
 * 写请求时回填到 X-CSRF-Token 头。跨站攻击者能让浏览器自动带上 cookie，
 * 但他读不到这个值（跨源读不到 document.cookie），于是写请求会被服务端拒掉。
 */
var CSRF_RE = /(?:^|;\s*)(?:__Host-)?wb_csrf=([^;]*)/;
var csrfTok = '';
var unauthHandler = null;   // 401 时的统一回调，由页面注册
var authUser = null;        // 当前会话对应的账号 { uid, name, grp }，以服务端为准

function readCsrfCookie() {
  try {
    var m = CSRF_RE.exec(document.cookie || '');
    return m ? decodeURIComponent(m[1]) : '';
  } catch (e) { return ''; }
}

function setCsrf(v) { csrfTok = v || ''; }
function getCsrf() { return csrfTok || readCsrfCookie(); }
function onUnauth(fn) { unauthHandler = fn; }

function api(method, path, body, opts) {
  opts = opts || {};
  var opt = {
    method: method,
    // 同源默认就带 cookie；显式 include 是为了本地跨端口的联调也能带上
    credentials: 'include',
    headers: {}
  };
  if (method !== 'GET' && method !== 'HEAD') {
    var t = getCsrf();
    if (t) opt.headers['X-CSRF-Token'] = t;
  }
  if (body !== undefined) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  return fetch(API_BASE + path, opt).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (r.status === 401 && !opts.noAuth) {
        // 会话过期 / 账号被停用 / 密码在别处被改
        if (!opts.silent && unauthHandler) { try { unauthHandler(); } catch (e) {} }
        var err = new Error((j && j.error) || '登录已过期，请重新登录');
        err.unauth = true;
        err.data = j;
        throw err;
      }
      return j;
    });
  });
}

/* 登录：服务端校验密码并建立会话（cookie 由响应头下发，前端拿不到也不存）
 * 失败返回 { ok:false, error } */
function login(uid, pwd) {
  return api('POST', '/api/login', { uid: uid, pwd: pwd }, { noAuth: true }).then(function (r) {
    if (r && r.ok) {
      setCsrf(r.csrf);
      setAuthUser(r.uid, r.name, r.grp);
      return { ok: true, uid: r.uid, name: r.name, grp: r.grp, exp: r.exp };
    }
    return { ok: false, error: (r && r.error) || '登录失败' };
  }).catch(function (e) {
    return { ok: false, error: (e && e.message) || '网络异常，无法连接后端' };
  });
}

/* 当前登录身份以服务端会话为准：姓名与岗位组都来自服务端会话表，
 * 前端本地档案只负责展示细节（颜色、职责），改不了权限。 */
function setAuthUser(uid, name, grp) {
  authUser = uid ? { uid: uid, name: name || uid, grp: grp || 'guest' } : null;
  if (authUser) {
    perm.registerGroup(uid, authUser.grp);
    // 同步当前身份，让 myNodes / myStat 等按 token 的人算
    var s = state();
    if (s.user !== uid) s.user = uid;
  }
  return authUser;
}

function getAuthUser() { return authUser; }

/* 退出登录：让服务端吊销会话、清 cookie，不只是前端假装退出 */
function logout() {
  return api('POST', '/api/logout').then(function () {
    authUser = null; csrfTok = '';
    return { ok: true };
  }).catch(function () {
    authUser = null; csrfTok = '';
    return { ok: true };
  });
}

/* 校验当前会话是否仍有效，并拿回最新姓名/岗位与 CSRF
 * silent=true 用于页面启动时静默探测，没登录时不弹"登录已过期" */
function whoami(opts) {
  opts = opts || {};
  return api('GET', '/api/whoami', undefined, { silent: !!opts.silent }).then(function (r) {
    if (r && r.ok) {
      setCsrf(r.csrf);
      setAuthUser(r.uid, r.name, r.grp);
      return r;
    }
    return null;
  }).catch(function () { return null; });
}

/* 首页身份下拉的名单：公开端点，只有 id / 姓名 / 岗位，无任何业务数据 */
function roster() {
  return fetch(API_BASE + '/api/roster', { credentials: 'include' })
    .then(function (r) { return r.json(); }).then(function (r) {
      return (r && r.ok && r.members) ? r.members : [];
    }).catch(function () { return []; });
}

/* 改自己的密码 */
function changePwd(oldPwd, nextPwd) {
  return api('POST', '/api/pwd', { old: oldPwd, next: nextPwd }).then(function (r) {
    return (r && r.ok) ? { ok: true, msg: r.msg || '密码已更新' } : { ok: false, msg: (r && r.error) || '修改失败' };
  }).catch(function (e) {
    return { ok: false, msg: e && e.message ? e.message : '网络异常' };
  });
}

/* 新建成员账号（服务端建号 + 本地补业务档案） */
function createAccount(o) {
  o = o || {};
  return api('POST', '/api/accounts', { uid: o.uid, name: o.name, grp: o.grp, pwd: o.pwd }).then(function (r) {
    return (r && r.ok) ? { ok: true } : { ok: false, msg: (r && r.error) || '建号失败' };
  }).catch(function (e) {
    return { ok: false, msg: e && e.message ? e.message : '网络异常' };
  });
}

/* 主管重置他人密码 */
function resetPwd(uid, pwd) {
  return api('POST', '/api/accounts/pwd', { uid: uid, pwd: pwd }).then(function (r) {
    return (r && r.ok) ? { ok: true, msg: r.msg || '密码已重置' } : { ok: false, msg: (r && r.error) || '重置失败' };
  }).catch(function (e) {
    return { ok: false, msg: e && e.message ? e.message : '网络异常' };
  });
}

/* 把云端数据就地覆盖到本地 state 对象 s */
function mergeInto(s, remote) {
  if (!remote) return;
  var k;
  for (k in s) { if (Object.prototype.hasOwnProperty.call(s, k)) delete s[k]; }
  for (k in remote) { if (Object.prototype.hasOwnProperty.call(remote, k)) s[k] = remote[k]; }
}

function sync() {
  return {
    ready: function () { return { ok: true }; },
    session: function () {
      return api('GET', '/api/health').then(function (r) {
        if (r && r.ok) return { session: { user: { name: '团队成员' } }, error: null };
        return { session: null, error: (r && r.error) || '后端不可达' };
      }).catch(function () {
        return { session: null, error: '后端不可达' };
      });
    },
    membership: function () {
      var s = state();
      // 已登录时身份以 token 为准；只有未登录的本地预览才回落到 seed 名单
      if (authUser && authUser.uid) {
        return Promise.resolve({
          person_id: authUser.uid,
          name: authUser.name,
          role_group: authUser.grp
        });
      }
      var p = seed.PEOPLE_MAP[s.user] || seed.PEOPLE[0];
      return Promise.resolve({ person_id: p.id, name: p.name, role_group: perm.groupOf(p.id) });
    },
    hasBaseline: function () { return baseline.has; },
    flush: function (s) {
      return api('POST', '/api/commit', { row_ver: baseline.row_ver, data: s }).then(function (r) {
        if (r && r.ok) {
          baseline.row_ver = r.row_ver; baseline.has = true;
          return { ok: true, changed: 1, conflict: 0 };
        }
        if (r && r.conflict) {
          baseline.row_ver = r.current.row_ver; baseline.has = true;
          mergeInto(s, r.current.data);
          return { ok: true, changed: 0, conflict: 1 };
        }
        return { ok: false, error: (r && r.error) || '提交失败' };
      });
    },
    pullAll: function () {
      return api('GET', '/api/state').then(function (r) {
        if (r && r.ok && r.data) {
          baseline.row_ver = r.row_ver; baseline.has = true;
          return [{ data: r.data, row_ver: r.row_ver }];
        }
        return [];
      });
    },
    applyAll: function (s, rows) {
      var row = rows && rows[0];
      if (row && row.data) mergeInto(s, row.data);
      return { app_state: row ? row.row_ver : 0 };
    },
    setBaseline: function (s, vmap) {
      baseline.row_ver = (vmap && vmap.app_state) || baseline.row_ver;
      baseline.has = true;
    },
    seedAll: function (s) {
      return api('POST', '/api/commit', { row_ver: 0, data: s }).then(function (r) {
        if (r && r.ok) { baseline.row_ver = r.row_ver; baseline.has = true; return { ok: true, seeded: 1 }; }
        if (r && r.conflict) {
          baseline.row_ver = r.current.row_ver; baseline.has = true;
          mergeInto(s, r.current.data);
          return { ok: true, seeded: 0, conflict: true };
        }
        return { ok: false, error: (r && r.error) || '初始化失败' };
      });
    },
    bind: function (personId, name, g) {
      return Promise.resolve({ person_id: personId, name: name, role_group: g });
    },
    signIn: function () { return Promise.reject(new Error('网页版无需登录')); },
    signOut: function () { return Promise.resolve(); },
    touch: function () { return Promise.resolve(); }
  };
}

/* 供页面读取的云端状态；页面只读，不直接改 */
var cloudState = {
  status: 'idle',   // 本地模式下固定落到 off
  text: '本地模式',
  user: null,       // { name, avatarUrl }
  member: null,     // { person_id, name, role_group }
  at: '',
  error: '',
  changed: 0,
  conflict: 0
};

var flushTimer = null;
var flushPending = false;
var hydrating = null;
var member = null;

function cloudInfo() {
  var out = {};
  Object.keys(cloudState).forEach(function (k) {
    out[k] = cloudState[k];
  });
  out.statusText = {
    idle: '未连接',
    off: '本机存档',
    guest: '未登录',
    unbound: '未绑定岗位',
    on: '已同步',
    error: '同步失败',
    busy: '同步中'
  }[cloudState.status] || '未连接';
  return out;
}

function setCloud(patch) {
  Object.keys(patch).forEach(function (k) {
    cloudState[k] = patch[k];
  });
}

/* 每次写入本地后排队推送云端；500ms 内的连续操作合成一次 */
function scheduleFlush(s) {
  if (!cloudState.status || cloudState.status === 'off' || cloudState.status === 'idle') return;
  if (cloudState.status === 'guest' || cloudState.status === 'unbound') return;
  if (!sync().hasBaseline()) return;

  flushPending = true;
  if (flushTimer) return;
  flushTimer = setTimeout(function () {
    flushTimer = null;
    flushPending = false;
    runFlush(state());
  }, 500);
}

function runFlush(s) {
  setCloud({ status: 'busy' });
  return sync().flush(s, s.user).then(function (r) {
    if (!r.ok) {
      setCloud({ status: 'error', error: r.error || '同步失败' });
      return r;
    }
    setCloud({
      status: 'on',
      error: '',
      at: u.now(),
      changed: r.changed || 0,
      conflict: r.conflict || 0
    });
    if (r.conflict) {
      cache = s;
      write(s);
      wx.showToast({ title: r.conflict + ' 条被同事改过，已取云端最新', icon: 'none', duration: 2600 });
    }
    return r;
  }, function (e) {
    setCloud({ status: 'error', error: (e && e.message) || '同步失败' });
    return { ok: false };
  });
}

/* 启动/下拉刷新：登录 → 绑定 → 拉云端 → 回写本地
 * 第二次起先 flush 本地未同步的改动，再整批拉取，避免离线期间的数据被覆盖
 */
function hydrate(force) {
  var s = state();
  var sm = sync();
  var st = sm.ready();
  if (!st.ok) {
    setCloud({ status: 'off', text: '本地模式（数据存本机）', error: '' });
    return Promise.resolve(cloudInfo());
  }
  if (hydrating && !force) return hydrating;

  // 从 WorkBuddy 授权页返回时，App.onShow 里的回调还在交换 code，
  // 直接读 session 会读到"没登录"，所以先等它
  var gate = Promise.resolve();
  try {
    var app = getApp();
    if (app && app.authReady && typeof app.authReady.then === 'function') gate = app.authReady;
  } catch (e) {}

  hydrating = gate.then(function () {
    return sm.session();
  }).then(function (r) {
    if (r.error || !r.session) {
      setCloud({ status: 'guest', text: '未登录云服务', user: null, member: null, error: '' });
      return cloudInfo();
    }
    setCloud({ status: 'busy', text: '正在校验身份', user: r.session.user || null, error: '' });

    return sm.membership().then(function (m) {
      if (!m) {
        setCloud({ status: 'unbound', text: '登录成功，请绑定岗位' });
        return cloudInfo();
      }

      // 身份以云端为准：绑定的岗位就是当前人的 person_id，权限矩阵直接生效
      s.user = m.person_id;
      member = m;
      setCloud({ member: m });

      var pre = sm.hasBaseline() ? sm.flush(s, s.user) : Promise.resolve({ ok: true });

      return pre.then(function () {
        return sm.pullAll();
      }).then(function (rows) {
        if (!rows || !rows.length) {
          return sm.seedAll(s, s.user).then(function (r) {
            cache = s;
            write(s);
            setCloud({ status: 'on', text: '已把本地基线写入云端', at: u.now(), changed: r.seeded || 0 });
            return cloudInfo();
          });
        }
        var vmap = sm.applyAll(s, rows);
        // 云端 state.user 是"最后操作的人"，不能覆盖当前登录身份，否则权限就变了
        if (authUser && authUser.uid) s.user = authUser.uid;
        // 云端存的还是老供应商名录时，在这里一并升级，并推回云端
        var supChanged = s.supVer !== SUP_VER;
        if (supChanged) migrateSups(s);
        // 零件清单同理：云端还是"推导"出来的老结构时，铺成可维护清单再推回
        var partsChanged = s.partsVer !== PARTS_VER;
        if (partsChanged) migrateParts(s);
        cache = s;
        write(s);
        sm.setBaseline(s, vmap);
        if (supChanged || partsChanged) scheduleFlush(s);
        setCloud({ status: 'on', text: '已与云端同步', at: u.now(), changed: 0 });
        return cloudInfo();
      });
    });
  }).then(function (info) {
    hydrating = null;
    return info;
  }, function (e) {
    hydrating = null;
    setCloud({ status: 'error', error: (e && e.message) || '云服务连接失败' });
    return cloudInfo();
  });

  return hydrating;
}

/* 绑定岗位：登录后选"我是谁"，一次绑定长期有效 */
function bindMember(personId) {
  var p = seed.PEOPLE_MAP[personId];
  if (!p) return Promise.reject(new Error('未知岗位'));
  var g = perm.groupOf(personId);
  return sync().bind(personId, p.name, g).then(function (row) {
    member = row || { person_id: personId, name: p.name, role_group: g };
    var s = state();
    s.user = personId;
    commit(s);
    setCloud({ status: 'on', member: member, text: '岗位已绑定' });
    return hydrate(true);
  });
}

function cloudSignIn(redirectPath) {
  return sync().signIn(redirectPath || 'pages/workbench/workbench');
}

function cloudSignOut() {
  return sync().signOut().then(function () {
    member = null;
    setCloud({ status: 'guest', member: null, user: null, text: '已退出云服务' });
    return cloudInfo();
  });
}

function cloudRetry() {
  return hydrate(true);
}


/* ---------------- 基础 ---------------- */


/* 写操作的数据层兜底：页面上的按钮可以藏、可以提示，但真正的判定放在这里
 * 返回 null 表示放行，否则返回可直接展示给用户的失败信息
 */
function deny(act) {
  var r = canDo(act);
  if (r.ok) return null;
  return { ok: false, msg: '「' + (PERM[act] ? PERM[act].label : act) + '」由' + r.text + '负责，当前身份无权限' };
}

function k(no, id) {
  return no + '|' + id;
}

function coef(st) {
  return st === 'done' ? 1 : (st === 'doing' ? 0.5 : 0);
}

function bootstrap() {
  var s = read();
  if (!s) {
    s = initState();
    write(s);
  }
  cache = s;
  // 老数据里的供应商是演示名单，升级到当前默认名录（只换种子项，保留用户自建）
  if (s.supVer !== SUP_VER) { migrateSups(s); write(s); }
  // 零件清单从"穴数推导"升级成"可维护清单"，按原推导结果铺一份，进度不动
  if (s.partsVer !== PARTS_VER) { migrateParts(s); write(s); }
  // 自建成员的岗位组存在本地，启动时重新注册进权限矩阵，否则重启后掉成"未分配"
  registerExtras(s);
  return s;
}

/* 把 state.extra 里的自建成员注册到 perm，恢复其岗位组权限 */
function registerExtras(s) {
  s = s || state();
  (s.extra || []).forEach(function (p) {
    if (p && p.id) perm.registerGroup(p.id, p.group || 'fitter');
  });
}

function read() {
  try {
    var s = wx.getStorageSync(KEY);
    if (s && s.v === VER && s.t) return s;
  } catch (e) {}
  return null;
}

function write(s) {
  try {
    wx.setStorageSync(KEY, s);
  } catch (e) {}
}

function put(t, key, st, extra) {
  t[key] = {
    st: st,
    v: 0,
    by: 'system',
    at: '',
    mode: extra && extra.mode ? extra.mode : 'own',
    sup: extra && extra.sup ? extra.sup : '',
    // 基线里已完成的节点带上"计划完成日"，否则齐套卡会全是「未记录」
    doneAt: st === 'done' && extra && extra.doneAt ? extra.doneAt : '',
    flow: false,
    flowAt: ''
  };
}

/* 为某套模展开全部任务：设计 4 / 模胚 4 / 热流道 4 / 零件 7 道 / 试模 2
 * fresh=true 时全部置未开始（新建模号用），否则按开工日推导基线
 */
function initTasks(t, m, fresh) {
  var today = u.today();
  var isB = m.tpl === 'B';
  var shift = isB ? 4 : 0;

  function pick(plan) {
    if (fresh) return 'todo';
    return plan < today ? 'done' : (plan === today ? 'doing' : 'todo');
  }

  put(t, k(m.no, 'G1'), fresh ? 'todo' : (m.start <= today ? 'done' : 'todo'));

  seed.DESIGN.forEach(function (n) {
    var plan = u.addDays(m.start, n.off);
    put(t, k(m.no, n.code), pick(plan), { doneAt: plan });
  });

  // S3 报价定外发：设计下发后才轮到文员
  put(t, k(m.no, 'G3'), pick(u.addDays(m.start, 13)));

  seed.BASE_NODES.forEach(function (n) {
    var plan = u.addDays(m.start, n.off + shift);
    put(t, k(m.no, n.code), pick(plan), { mode: 'out', sup: seed.SUPPLIERS.base.name, doneAt: plan });
  });
  if (m.hr) {
    seed.HR_NODES.forEach(function (n) {
      var plan = u.addDays(m.start, n.off + shift);
      put(t, k(m.no, n.code), pick(plan), { mode: 'out', sup: seed.SUPPLIERS.hr.name, doneAt: plan });
    });
  }

  seed.partsOf(m).forEach(function (p) {
    seed.PROC.forEach(function (pr) {
      var plan = u.addDays(m.start, 13 + p.off + pr.off + shift);
      var mode, sup;
      if (p.mode === 'out') {
        mode = 'out';
        sup = p.sup.name;
      } else if (pr.kind === 'out') {
        mode = 'out';
        sup = seed.SUPPLIERS.wire.name;
      } else {
        mode = 'own';
        sup = '';
      }
      put(t, k(m.no, 'P:' + p.name + ':' + pr.code), pick(plan), { mode: mode, sup: sup, doneAt: plan });
    });
  });

  seed.TRIAL_NODES.forEach(function (n) {
    var plan = u.addDays(m.start, n.off);
    put(t, k(m.no, n.code), pick(plan), { doneAt: plan });
  });
}

/* 补建缺失任务：改穴数会增减零件、开热流道会新增 4 个节点，不能只改档案 */
function ensureTasks(t, m) {
  var need = {};
  put(need, k(m.no, 'G1'), 'todo');
  seed.DESIGN.forEach(function (n) {
    put(need, k(m.no, n.code), 'todo');
  });
  put(need, k(m.no, 'G3'), 'todo');
  seed.BASE_NODES.forEach(function (n) {
    put(need, k(m.no, n.code), 'todo', { mode: 'out', sup: seed.SUPPLIERS.base.name });
  });
  if (m.hr) {
    seed.HR_NODES.forEach(function (n) {
      put(need, k(m.no, n.code), 'todo', { mode: 'out', sup: seed.SUPPLIERS.hr.name });
    });
  }
  moldPartsFor(m).forEach(function (p) {
    seed.PROC.forEach(function (pr) {
      put(need, k(m.no, 'P:' + p.name + ':' + pr.code), 'todo', {
        mode: p.mode === 'out' || pr.kind === 'out' ? 'out' : 'own',
        sup: p.mode === 'out' ? p.sup.name : (pr.kind === 'out' ? seed.SUPPLIERS.wire.name : '')
      });
    });
  });
  seed.TRIAL_NODES.forEach(function (n) {
    put(need, k(m.no, n.code), 'todo');
  });

  Object.keys(need).forEach(function (key) {
    if (!t[key]) t[key] = need[key];
  });
}

function initSuppliers() {
  return seed.SUPPLIER_LIST.map(function (s) {
    return {
      id: s.id, name: s.name, short: s.short, cat: s.cat,
      catName: seed.CAT_NAME[s.cat] || '其他外协',
      contact: s.contact, phone: s.phone,
      email: s.email || '', addr: s.addr || '',
      lead: s.lead, on: s.on !== false
    };
  });
}

/* 供应商默认名录版本：升级时只替换种子项，用户自己加的一律保留 */
var SUP_VER = 2;
var SUP_SEED_IDS = {
  'sp-base': 1, 'sp-base2': 1, 'sp-hr': 1, 'sp-hr2': 1,
  'sp-ds': 1, 'sp-ds2': 1, 'sp-wire': 1, 'sp-wire2': 1, 'sp-wire3': 1,
  'sp-cnc': 1, 'sp-cnc2': 1, 'sp-cnc3': 1,
  'sp-mold': 1, 'sp-mold2': 1, 'sp-mold3': 1,
  'sp-steel': 1, 'sp-steel2': 1, 'sp-std': 1, 'sp-heat': 1,
  'sp-drill': 1, 'sp-etch': 1
};

/* 旧版本地/云端数据里的供应商名录是老的演示名单，
 * 这里按版本号一次性换成新的默认名录；用户自建的（id 不在种子表里）原样保留。
 * 幂等：supVer 已经是当前版本就直接返回，不会反复重置用户的停用/启用状态。
 */
function migrateSups(s) {
  if (!s) return s;
  if (s.supVer === SUP_VER) return s;
  var keep = (s.sups || []).filter(function (x) {
    return x && !SUP_SEED_IDS[x.id];
  });
  s.sups = initSuppliers().concat(keep);
  s.supVer = SUP_VER;
  return s;
}

/* 零件清单版本：v1 起每套模有一份可维护的清单（moldParts），
 * 不再按穴数自动推导。老数据升级时按原推导结果铺一份，名称与进度都不动。
 */
var PARTS_VER = 1;

/* 零件 id 只在单套模内唯一即可 */
function pid(no, i) { return 'pt-' + no + '-' + i; }

/* 老口径的零件清单：穴数推导的基线件 + 文员手工补录的件 */
function legacyParts(m, s) {
  s = s || state();
  var extra = (s.parts && s.parts[m.no]) || [];
  var seen = {};
  var out = [];
  seed.partsOf(m).forEach(function (p) {
    seen[p.name] = 1;
    out.push({ name: p.name, mode: p.mode === 'out' ? 'out' : 'own', keyPart: !!p.keyPart });
  });
  extra.forEach(function (p) {
    if (!p || !p.name || seen[p.name]) return;
    seen[p.name] = 1;
    out.push({ name: p.name, mode: p.mode === 'out' ? 'out' : 'own', keyPart: !!p.keyPart });
  });
  return out;
}

/* 一次性把"推导出来的零件"落成"可维护的清单"。
 * 幂等：partsVer 已是当前版本就直接返回，不会覆盖用户后来的增删改。
 */
function migrateParts(s) {
  if (!s) return s;
  if (s.partsVer === PARTS_VER) return s;
  if (!s.moldParts || typeof s.moldParts !== 'object') s.moldParts = {};
  var del = s.moldDel || {};
  var all = seed.MOLDS.concat(s.molds || []);
  var self = s;
  all.forEach(function (m) {
    if (!m || !m.no || del[m.no]) return;
    if (Array.isArray(self.moldParts[m.no])) return;
    var list = legacyParts(m, self).map(function (p, i) {
      return { id: pid(m.no, i), name: p.name, mode: p.mode, keyPart: !!p.keyPart };
    });
    if (!list.length) list.push({ id: pid(m.no, 0), name: '模仁', mode: 'own', keyPart: true });
    self.moldParts[m.no] = list;
  });
  s.partsVer = PARTS_VER;
  return s;
}

/* 每套模的外发分派：base / hr 两类整体外发件的供应商 */
function initAssign(list) {
  var ag = {};
  list.forEach(function (m) {
    ag[m.no] = {
      base: { mode: 'out', sup: m.tpl === 'B' ? 'sp-mold' : 'sp-base' },
      hr: m.hr ? { mode: 'out', sup: 'sp-hr' } : null
    };
  });
  return ag;
}

function initState() {
  var t = {};

  seed.MOLDS.forEach(function (m) {
    initTasks(t, m, false);
  });

  // 演示用阻塞：阻塞节点之后的同链条节点必须一起挂起，否则会出现"前端阻塞、后端已完成"的矛盾
  function blockChain(no, ids, blockIdx) {
    ids.forEach(function (id, i) {
      var key = k(no, id);
      if (!t[key]) return;
      if (i === blockIdx) t[key].st = 'blk';
      else if (i > blockIdx) t[key].st = 'todo';
    });
  }

  // SP26135：热流道点位未确认 → 整条热流道链挂起
  blockChain('SP26135', ['H1', 'H2', 'H3', 'H4'], 0);
  // SP26130：行位慢走丝外发件未回厂 → 该件后续两道工序挂起
  blockChain('SP26130', ['P:行位:Z5', 'P:行位:Z6', 'P:行位:Z7'], 0);

  // 演示基线：设计完成标记挂在已经走到加工的模上，其余保持未确认
  var docs = {};
  seed.MOLDS.forEach(function (m) {
    var out = m.tpl === 'B';
    docs[m.no] = {
      designDone: false,
      designOut: out,
      designSup: out ? 'sp-mold' : '',
      designBy: out ? '张福辉' : '',
      designAt: '',
      createdBy: '唐明姚',
      createdAt: u.md(m.start),
      extra: 0
    };
  });
  ['SP26131', 'SP26132', 'SP26133', 'SP26134', 'SP26128', 'SP26130'].forEach(function (no) {
    if (!docs[no]) return;
    docs[no].designDone = true;
    docs[no].designBy = '张福辉';
    docs[no].designAt = u.md(u.addDays(findStart(no), 13)) + ' 09:40';
  });

  return {
    v: VER,
    t: t,
    molds: [],      // 主管新建的模号（seed 里的是基线）
    docs: docs,     // 每套模的设计整体标记与建档人
    ag: initAssign(seed.MOLDS), // 模胚 / 热流道供应商分派
    parts: {},      // 已废弃：老版本的手工补录零件，迁移后并入 moldParts
    moldParts: {},  // 每套模的零件清单（可维护），新模号默认一件「模仁」
    partsVer: 0,    // 0 = 还没迁移，bootstrap 时按老口径铺一份
    sups: initSuppliers(),      // 供应商名录（可增改）
    supVer: SUP_VER,            // 默认供应商名录版本，升级时用来判断是否需要替换
    rev: {},
    revs: [],
    logs: [],
    reqs: [],
    extra: [],                    // 自建成员（内置 7 人之外）
    quota: seed.QUOTA || 8,       // 协作名额上限，可在「协作成员」页改
    pwds: {},                     // 已废弃：密码改由服务端 accounts 表托管，此处仅为兼容旧数据
    moldDel: {},                  // 已删除模号（seed 基线无法物理删除，用标记隐藏）
    user: 'zhang'
  };
}

function findStart(no) {
  var hit = null;
  seed.MOLDS.forEach(function (m) {
    if (m.no === no) hit = m.start;
  });
  return hit || u.today();
}

function state() {
  if (!cache) cache = bootstrap();
  return cache;
}

function commit(s) {
  cache = s;
  write(s);
  scheduleFlush(s);
}

function taskOf(key) {
  return state().t[key] || { st: 'todo', v: 0, by: '', at: '', mode: 'own', sup: '', doneAt: '', flow: false };
}

/* ---------------- 通用聚合 ---------------- */

function agg(items, keyOf, planOf, wOf) {
  var done = 0, doing = 0, blk = 0, over = 0, cur = null;
  var sum = 0, wsum = 0;
  items.forEach(function (it) {
    var s = taskOf(keyOf(it)).st;
    var w = wOf ? wOf(it) : 1;
    wsum += w;
    sum += w * coef(s);
    if (s === 'done') {
      done++;
    } else {
      if (!cur) cur = it;
      if (s === 'doing') doing++;
      if (s === 'blk') blk++;
      if (planOf && planOf(it) < u.today()) over++;
    }
  });
  return {
    total: items.length,
    done: done,
    doing: doing,
    blk: blk,
    over: over,
    cur: cur,
    pct: wsum ? Math.round((sum / wsum) * 100) : 0
  };
}

/* ---------------- 单套模 ---------------- */

function moldStat(mold) {
  var no = mold.no;
  var isB = mold.tpl === 'B';
  var shift = isB ? 4 : 0;

  var design = agg(seed.DESIGN, function (n) {
    return k(no, n.code);
  }, function (n) {
    return u.addDays(mold.start, n.off);
  });

  var base = agg(seed.BASE_NODES, function (n) {
    return k(no, n.code);
  }, function (n) {
    return u.addDays(mold.start, n.off + shift);
  });

  var hr = null;
  if (mold.hr) {
    hr = agg(seed.HR_NODES, function (n) {
      return k(no, n.code);
    }, function (n) {
      return u.addDays(mold.start, n.off + shift);
    });
  }

  // 零件：Z1..Z6 计入加工，Z7 单独作为钳工装配阶段
  var parts = moldPartsFor(mold);
  var procItems = [];
  parts.forEach(function (p) {
    seed.PROC.forEach(function (pr) {
      if (pr.code === 'Z7') return;
      procItems.push({ p: p, pr: pr });
    });
  });
  var partsAgg = agg(procItems, function (it) {
    return k(no, 'P:' + it.p.name + ':' + it.pr.code);
  }, function (it) {
    return u.addDays(mold.start, 13 + it.p.off + it.pr.off + shift);
  }, function (it) {
    return it.pr.w;
  });

  var asmItems = parts.map(function (p) {
    return { p: p, pr: seed.PROC_MAP.Z7 };
  });
  var asm = agg(asmItems, function (it) {
    return k(no, 'P:' + it.p.name + ':Z7');
  }, function (it) {
    return u.addDays(mold.start, 13 + it.p.off + it.pr.off + shift);
  });

  var trial = agg(seed.TRIAL_NODES, function (n) {
    return k(no, n.code);
  }, function (n) {
    return u.addDays(mold.start, n.off);
  });

  var g1 = taskOf(k(no, 'G1')).st;
  var g3 = taskOf(k(no, 'G3')).st;

  // 六段阶段：完成度 + 状态
  var raw = [
    { pct: g1 === 'done' ? 100 : 0, blk: g1 === 'blk' ? 1 : 0, over: 0, cur: null },
    design,
    { pct: g3 === 'done' ? 100 : 0, blk: g3 === 'blk' ? 1 : 0, over: 0, cur: null },
    partsAgg,
    asm,
    trial
  ];

  var stages = seed.STAGES.map(function (s, i) {
    var r = raw[i];
    var st = r.blk ? 'blk' : (r.pct >= 100 ? 'done' : (r.pct > 0 ? 'doing' : 'todo'));
    return {
      code: s.code,
      name: s.name,
      role: s.role,
      hint: s.hint,
      pct: r.pct,
      st: st,
      stText: st === 'done' ? '已完成' : st === 'doing' ? '进行中' : st === 'blk' ? '阻塞' : '未开始',
      stCls: ST_CLASS[st],
      num: i + 1
    };
  });

  var curStage = null;
  for (var i = 0; i < stages.length; i++) {
    if (stages[i].st !== 'done') {
      curStage = stages[i];
      break;
    }
  }

  // 加权总进度：无热流道时按剩余权重归一
  var comps = [
    { w: 18, p: design.pct, on: true },
    { w: 12, p: base.pct, on: true },
    { w: 10, p: hr ? hr.pct : 0, on: !!hr },
    { w: 45, p: partsAgg.pct, on: true },
    { w: 8, p: asm.pct, on: true },
    { w: 7, p: trial.pct, on: true }
  ];
  var num = 0, den = 0;
  comps.forEach(function (c) {
    if (!c.on) return;
    num += c.w * c.p;
    den += c.w;
  });
  var pct = den ? Math.round(num / den) : 0;

  // 模胚、热流道是并行供应线，不进六段阶段，但阻塞同样要算进整模状态
  var blkAll = stages.filter(function (s) {
    return s.st === 'blk';
  }).length + base.blk + (hr ? hr.blk : 0);
  var overAll = design.over + base.over + (hr ? hr.over : 0) + partsAgg.over + asm.over + trial.over;

  var ours = 0, outs = 0;
  parts.forEach(function (p) {
    var allOut = true, allOwn = true;
    seed.PROC.forEach(function (pr) {
      var md = taskOf(k(no, 'P:' + p.name + ':' + pr.code)).mode;
      if (md === 'out') allOwn = false;
      else allOut = false;
    });
    if (allOut) outs++;
    else if (allOwn) ours++;
    else ours++; // 混合承接也算本厂主导，外发工序在供应页单列
  });

  var st = blkAll ? 'blk' : (pct >= 100 ? 'done' : (pct > 0 ? 'run' : 'wait'));

  // 阻塞点：按链条先后找第一个被挂起的节点，界面直接显示"卡在哪"
  var blkAt = '';
  if (blkAll) {
    var T = state().t;
    var rank = { G1: 0, D1: 1, D2: 2, D3: 3, D4: 4, G3: 5, B1: 6, B2: 7, B3: 8, B4: 9, H1: 10, H2: 11, H3: 12, H4: 13, T1: 90, T2: 91 };
    var best = null;
    var bestRank = 999;
    Object.keys(T).forEach(function (key) {
      if (key.indexOf(no + '|') !== 0) return;
      if (T[key].st !== 'blk') return;
      var id = key.slice(no.length + 1);
      var r = rank[id];
      if (r === undefined) r = 40; // 零件工序排在模胚/热流道之后
      if (r < bestRank) {
        bestRank = r;
        best = key;
      }
    });
    blkAt = best ? keyName(best) : '';
  }

  // 设计人员标的整模设计标记 + 钳工要的齐套/装配计数，都在这一层算好，页面不再自己数
  var doc = (state().docs || {})[no] || {};
  var backCnt = 0, asmCnt = 0;
  parts.forEach(function (p) {
    var allBack = true;
    for (var j = 0; j < seed.PROC.length - 1; j++) {
      if (taskOf(k(no, 'P:' + p.name + ':' + seed.PROC[j].code)).st !== 'done') {
        allBack = false;
        break;
      }
    }
    if (allBack) backCnt++;
    if (taskOf(k(no, 'P:' + p.name + ':Z7')).st === 'done') asmCnt++;
  });

  var t0 = doc.t0 || u.addDays(mold.start, 58);

  return {
    no: mold.no,
    part: mold.part,
    prod: mold.prod,
    mat: mold.mat,
    cav: mold.cav,
    tpl: mold.tpl,
    tplName: isB ? '外发开模' : (mold.tpl === 'C' ? '共用改制' : '新开模'),
    base: mold.base,
    note: mold.note,
    hr: !!mold.hr,
    start: mold.start,
    startTxt: u.md(mold.start),
    t0: t0,
    t0Txt: u.md(t0),
    pct: pct,
    st: st,
    stText: st === 'run' ? '在制' : st === 'done' ? '已交付' : st === 'blk' ? '阻塞' : '待开工',
    stCls: st === 'run' ? 'st-run' : st === 'done' ? 'st-done' : st === 'blk' ? 'st-blk' : 'st-wait',
    stages: stages,
    curStage: curStage ? curStage.name : '已交付',
    curStageCode: curStage ? curStage.code : 'S6',
    curRole: curStage ? curStage.role : '—',
    design: design,
    baseAgg: base,
    hrAgg: hr,
    partsAgg: partsAgg,
    asmAgg: asm,
    trialAgg: trial,
    blk: blkAll,
    blkAt: blkAt,
    over: overAll,
    partsTotal: parts.length,
    partsOwn: ours,
    partsOut: outs,
    // 设计确认（设计人员标记）
    designDone: !!doc.designDone,
    designOut: !!doc.designOut,
    designSupId: doc.designSup || '',
    designSupName: doc.designSup ? supName(doc.designSup) : '',
    designBy: doc.designBy || '',
    designAt: doc.designAt || '',
    designTxt: doc.designOut ? '设计外发' : '本厂设计',
    // 齐套与装配（钳工组长跟踪）
    backCount: backCnt,
    asmCount: asmCnt,
    allBack: parts.length > 0 && backCnt === parts.length,
    allAsm: parts.length > 0 && asmCnt === parts.length,
    isNew: (state().molds || []).some(function (x) { return x.no === mold.no; }),
    barCls: blkAll ? 'bar-fill bar-blk' : (overAll ? 'bar-fill bar-wn' : (pct >= 100 ? 'bar-fill bar-ok' : 'bar-fill'))
  };
}

function allMolds() {
  var s = state();
  var ov = s.moldOv || {};
  var del = s.moldDel || {};
  var base = seed.MOLDS.map(function (m) {
    return ov[m.no] ? merge(merge({}, m), ov[m.no]) : m;
  });
  return base.concat(s.molds || []).filter(function (m) { return !del[m.no]; });
}

function allStats() {
  return allMolds().map(moldStat);
}

/* 数据范围：钳工/编程只看已进入加工的模号，其余角色看全部
 * 列表、看板、供应明细统一走这里，保证"看得见的"和"算出来的"是同一批
 */
function visibleMolds() {
  var uid = state().user;
  return allMolds().filter(function (m) {
    return perm.moldInScope(uid, moldStat(m));
  });
}

function visibleStats() {
  return visibleMolds().map(moldStat);
}

function listMolds() {
  return visibleStats();
}

function groups() {
  var map = {};
  var order = [];
  visibleStats().forEach(function (s) {
    if (!map[s.prod]) {
      map[s.prod] = { prod: s.prod, parts: [], list: [], sum: 0, count: 0 };
      order.push(s.prod);
    }
    map[s.prod].parts.push(s.part);
    map[s.prod].list.push(s);
    map[s.prod].sum += s.pct;
    map[s.prod].count++;
  });
  return order.map(function (p) {
    var g = map[p];
    g.pct = Math.round(g.sum / g.count);
    g.partTxt = g.parts.join(' · ');
    return g;
  });
}

function findByNo(no) {
  var hit = null;
  allMolds().forEach(function (m) {
    if (m.no === no) hit = m;
  });
  return hit;
}

/* ---------------- 供应商名录 ---------------- */

function supList() {
  return state().sups || [];
}

function supById(id) {
  var hit = null;
  supList().forEach(function (s) {
    if (s.id === id) hit = s;
  });
  return hit;
}

function supName(id) {
  var s = supById(id);
  return s ? s.name : '';
}

/* cats 为空表示全部类别；withOwn 时把「本厂自加工」放在第一项 */
function supOptions(cats, withOwn) {
  var names = [];
  var ids = [];
  if (withOwn) {
    names.push('本厂自加工');
    ids.push('');
  }
  supList().forEach(function (s) {
    if (!s.on) return;
    if (cats && cats.length && cats.indexOf(s.cat) < 0) return;
    names.push(s.name);
    ids.push(s.id);
  });
  return { names: names, ids: ids };
}

function suppliers(cat) {
  var byCat = {};
  supList().forEach(function (s) {
    if (!byCat[s.cat]) byCat[s.cat] = [];
    byCat[s.cat].push({
      id: s.id, name: s.name, short: s.short, cat: s.cat, catName: s.catName,
      contact: s.contact, phone: s.phone,
      email: s.email || '', addr: s.addr || '', lead: s.lead,
      on: s.on, stText: s.on ? '合作中' : '已停用',
      stCls: s.on ? 'st-done' : 'st-wait'
    });
  });
  var groups = [];
  seed.CATS.forEach(function (c) {
    if (cat && cat !== 'all' && c.code !== cat) return;
    var list = byCat[c.code] || [];
    if (list.length) groups.push({ code: c.code, name: c.name, list: list });
  });
  var total = 0, off = 0;
  supList().forEach(function (s) {
    total++;
    if (!s.on) off++;
  });
  return { groups: groups, total: total, off: off, cats: seed.CATS };
}

/* ================= 供应商名录：改 / 删 / 新增 =================
 * 与其它业务不同，这里不再"本地改完整包上云"，而是逐次调后端：
 *   后端判角色（主管 / 设计 / 采购）→ 判本人登录密码 → 版本校验 → 写库 → 同步 Git 仓库
 * 前端只做预检和展示，真正的判定在服务端；本地拿到的 sups 以服务端返回为准。
 */
var SUP_ERR_NOBODY = '未识别到操作人，请返回首页重新选择身份并登录';
var SUP_ERR_NOPERM = '当前岗位无供应商维护权限（仅主管 / 设计 / 采购 可操作）';

function supGuard(op, pwd) {
  if (!authUser || !authUser.uid) return SUP_ERR_NOBODY;
  if (!perm.allows(authUser.uid, 'supplier')) return SUP_ERR_NOPERM;
  if (op !== 'add' && !pwd) return '请输入你本人的登录密码';
  return null;
}

/* op: 'edit' | 'del' | 'add'；edit/del 必须带本人登录密码 */
function supplierOp(op, id, patch, pwd) {
  var bad = supGuard(op, pwd);
  if (bad) return Promise.resolve({ ok: false, msg: bad });

  var body = { op: op, row_ver: baseline.row_ver };
  if (id) body.id = id;
  if (patch) body.patch = patch;
  if (pwd) body.pwd = pwd;

  return api('POST', '/api/supplier/op', body).then(function (r) {
    if (r && r.ok) {
      baseline.row_ver = r.row_ver; baseline.has = true;
      var s = state();
      if (Array.isArray(r.sups)) s.sups = r.sups;
      if (Array.isArray(r.logs)) s.logs = r.logs;
      s.supVer = SUP_VER;
      cache = s;
      write(s);
      return { ok: true, msg: r.msg || '已保存', sync: r.sync || { status: 'unknown' } };
    }
    if (r && r.conflict && r.current) {
      baseline.row_ver = r.current.row_ver; baseline.has = true;
      if (r.current.data) {
        var cur = state();
        mergeInto(cur, r.current.data);
        if (authUser && authUser.uid) cur.user = authUser.uid;
        cache = cur;
        write(cur);
      }
      return { ok: false, conflict: true, msg: (r && r.error) || '名录已被他人更新，请重试' };
    }
    return { ok: false, msg: (r && r.error) || '操作未生效，请稍后重试' };
  }, function (e) {
    return { ok: false, msg: (e && e.unauth) ? '登录已过期，请重新登录' : '网络异常，操作未生效' };
  });
}

/* 仓库同步状态：最后一次成功/失败的时间与原因 */
function supplierSync() {
  return api('GET', '/api/supplier/sync').then(function (r) {
    if (!r || !r.ok) return { ok: false, msg: (r && r.error) || '查询失败' };
    return { ok: true, configured: !!r.configured, repo: r.repo, path: r.path, last: r.last || [] };
  }, function () {
    return { ok: false, msg: '网络异常，无法查询仓库同步状态' };
  });
}

function supplierSyncRetry() {
  return api('POST', '/api/supplier/sync/retry', {}).then(function (r) {
    if (r && r.ok) return { ok: true, msg: (r.sync && r.sync.msg) || '已重试', sync: r.sync };
    return { ok: false, msg: (r && r.error) || '重试失败' };
  }, function () {
    return { ok: false, msg: '网络异常，重试失败' };
  });
}

function addSupplier(o) {
  var name = (o.name || '').trim();
  if (!name) return Promise.resolve({ ok: false, msg: '请填写供应商名称' });
  return supplierOp('add', '', {
    name: name,
    short: (o.short || name).slice(0, 4),
    cat: o.cat || 'other',
    catName: seed.CAT_NAME[o.cat || 'other'] || '其他外协',
    contact: o.contact || '',
    phone: o.phone || '',
    email: (o.email || '').trim(),
    addr: (o.addr || '').trim(),
    lead: Number(o.lead) || 0,
    on: true
  });
}

/* 启停属于"编辑"：同样要验本人密码，避免出现一条不要密码的暗门 */
function toggleSupplier(id, pwd) {
  var hit = null;
  state().sups.forEach(function (x) { if (x.id === id) hit = x; });
  if (!hit) return Promise.resolve({ ok: false, msg: '供应商不存在或已被他人删除' });
  return supplierOp('edit', id, { on: !hit.on }, pwd);
}

/* ---------------- 外发分派（采购登记：模胚 / 热流道 / 零件 / 工序） ---------------- */

function agOf(no) {
  var s = state();
  if (!s.ag) s.ag = {};
  if (!s.ag[no]) s.ag[no] = {};
  return s.ag[no];
}

function agValue(no, target) {
  var a = agOf(no)[target];
  return a && a.mode === 'out' ? a.sup : '';
}

/* target: 'base' | 'hr' | 'part:型腔' | 'proc:型腔:Z5'
 * mode: 'out' | 'own'，supId 为空表示本厂
 */
function setAssign(no, target, mode, supId) {
  var no1 = deny('assign');
  if (no1) return no1;
  var s = state();
  var m = findByNo(no);
  if (!m) return { ok: false, msg: '模号不存在' };

  var keys = [];
  var label = '';
  if (target === 'base') {
    keys = seed.BASE_NODES.map(function (n) { return k(no, n.code); });
    label = '模胚';
  } else if (target === 'hr') {
    keys = seed.HR_NODES.map(function (n) { return k(no, n.code); });
    label = '热流道';
  } else if (target.indexOf('part:') === 0) {
    var pn = target.slice(5);
    keys = seed.PROC.map(function (pr) { return k(no, 'P:' + pn + ':' + pr.code); });
    label = pn;
  } else if (target.indexOf('proc:') === 0) {
    var q = target.slice(5).split(':');
    keys = [k(no, 'P:' + q[0] + ':' + q[1])];
    label = q[0] + ' · ' + (seed.PROC_MAP[q[1]] ? seed.PROC_MAP[q[1]].name : q[1]);
  }

  // 模胚、热流道是整体外发件，只换供应商，不改承接方式
  if (target === 'base' || target === 'hr') mode = 'out';

  var sup = mode === 'out' ? supById(supId) : null;
  if (mode === 'out' && !sup) return { ok: false, msg: '请选择供应商' };

  keys.forEach(function (key) {
    var t = s.t[key];
    if (!t) return;
    t.mode = mode;
    t.sup = mode === 'out' ? sup.name : '';
    t.v = t.v + 1;
    t.by = s.user;
    t.at = u.now();
  });

  agOf(no)[target] = { mode: mode, sup: mode === 'out' ? supId : '' };
  pushLog(s, label + ' 承接方改为' + (mode === 'out' ? '外发 · ' + sup.name : '本厂自加工'));
  commit(s);
  return { ok: true, mode: mode, sup: mode === 'out' ? sup.name : '' };
}

/* 详情页/分派页共用的一份分派视图 */
function assignOf(no) {
  var mold = findByNo(no);
  if (!mold) return null;
  var base = baseOf(mold);
  var hr = hrOf(mold);
  var items = [];

  var bo = supOptions(['base'], false);
  items.push({
    target: 'base',
    kind: 'base',
    name: '模胚',
    sub: mold.base + ' · 整体外发',
    mode: 'out',
    modeText: '整体外发',
    supId: base.supId,
    sup: base.sup,
    optNames: bo.names,
    optIds: bo.ids,
    pickIdx: Math.max(0, bo.ids.indexOf(base.supId)),
    pickTxt: base.sup,
    supTxt: base.sup,
    pct: base.pct,
    stText: base.stText,
    stCls: base.stText === '已验收' ? 'st-done' : (base.stText === '在途' ? 'st-run' : 'st-wait'),
    cats: ['base']
  });

  if (hr) {
    var ho = supOptions(['hr'], false);
    items.push({
      target: 'hr',
      kind: 'hr',
      name: '热流道',
      sub: hr.spec + ' · 整体外发',
      mode: 'out',
      modeText: '整体外发',
      supId: hr.supId,
      sup: hr.sup,
      optNames: ho.names,
      optIds: ho.ids,
      pickIdx: Math.max(0, ho.ids.indexOf(hr.supId)),
      pickTxt: hr.sup,
      supTxt: hr.sup,
      pct: hr.pct,
      stText: hr.stText,
      stCls: hr.stText === '已验收' ? 'st-done' : (hr.stText === '在途' ? 'st-run' : 'st-wait'),
      cats: ['hr']
    });
  }

  partsOf(mold).forEach(function (p) {
    var procs = p.procs.map(function (x) {
      var opts = supOptions(seed.PROC_SUP_CAT[x.code] || ['cnc', 'other'], true);
      var idx = 0;
      if (x.mode === 'out') {
        var hit = opts.ids.indexOf(supIdByName(x.supFull));
        idx = hit >= 0 ? hit : 0;
      }
      return {
        code: x.code,
        name: x.name,
        key: x.key,
        mode: x.mode,
        modeText: x.modeText,
        supFull: x.supFull,
        stText: x.stText,
        stCls: x.stCls,
        optNames: opts.names,
        optIds: opts.ids,
        pickIdx: idx,
        pickTxt: x.mode === 'out' ? (x.supFull || opts.names[idx] || '') : '本厂'
      };
    });

    var partOpts = supOptions(['cnc', 'mold', 'wire', 'heat', 'etch', 'other'], true);
    var partIdx = 0;
    if (p.mode === 'out') {
      var ph = partOpts.ids.indexOf(supIdByName(p.supOut || p.sup));
      partIdx = ph >= 0 ? ph : 0;
    }

    items.push({
      target: 'part:' + p.name,
      kind: 'part',
      manual: !!p.manual,
      name: p.name,
      sub: p.keyPart ? '关键件 · ' + p.procs.length + ' 道工序' : p.procs.length + ' 道工序',
      mode: p.mode,
      modeText: p.modeText,
      sup: p.mode === 'out' ? (p.supOut || p.sup) : (p.mode === 'mix' ? '本厂 + 外发' : '本厂自加工'),
      supTxt: p.mode === 'out' ? (p.supOut || p.sup) : (p.mode === 'mix' ? '本厂 + 外发' : '本厂自加工'),
      supId: p.mode === 'out' ? supIdByName(p.supOut || p.sup) : '',
      pct: p.pct,
      stText: p.pct >= 100 ? '已完工' : (p.blk ? '阻塞' : '在制'),
      stCls: p.blk ? 'st-blk' : (p.pct >= 100 ? 'st-done' : 'st-run'),
      cats: ['cnc', 'mold', 'wire', 'heat', 'etch', 'other'],
      optNames: partOpts.names,
      optIds: partOpts.ids,
      pickIdx: partIdx,
      pickTxt: p.mode === 'out' ? (p.supOut || p.sup) : (p.mode === 'mix' ? '逐道指定 ›' : '本厂自加工'),
      procs: procs
    });
  });

  var outs = 0, owns = 0;
  items.forEach(function (it) {
    if (it.mode === 'out') outs++;
    else owns++;
  });

  return {
    no: no,
    part: mold.part,
    prod: mold.prod,
    items: items,
    outs: outs,
    owns: owns,
    base: base,
    hr: hr
  };
}

/* 某个分派目标该给哪些供应商选项（页面只传 target，不自己判断类别） */
function assignOptions(target) {
  if (target === 'base') return supOptions(['base'], false);
  if (target === 'hr') return supOptions(['hr'], false);
  if (target.indexOf('part:') === 0) {
    return supOptions(['cnc', 'mold', 'wire', 'heat', 'etch', 'other'], true);
  }
  var code = target.split(':')[2];
  return supOptions(seed.PROC_SUP_CAT[code] || ['cnc', 'other'], true);
}

/* 单个任务的现状（动作面板用来决定给哪些操作） */
function taskInfo(key) {
  var t = taskOf(key);
  return { st: t.st, stText: ST_TEXT[t.st], flow: !!t.flow, doneAt: t.doneAt || '' };
}

function supIdByName(name) {
  if (!name) return '';
  var hit = '';
  supList().forEach(function (s) {
    if (s.name === name) hit = s.id;
  });
  return hit;
}

/* ---------------- 模号建档与档案登记 ---------------- */

function createMold(def) {
  var no1 = deny('create');
  if (no1) return no1;
  var s = state();
  var no = String(def.no || '').trim().toUpperCase();
  if (!/^[A-Z0-9\-]{4,20}$/.test(no)) return { ok: false, msg: '模号需 4-20 位字母数字，如 SP26143' };
  if (findByNo(no)) return { ok: false, msg: '模号 ' + no + ' 已存在' };

  var part = (def.part || '').trim();
  var prod = (def.prod || '').trim();
  if (!part) return { ok: false, msg: '请填写部件名称' };
  if (!prod) return { ok: false, msg: '请填写产品编号' };

  var mold = {
    no: no,
    part: part,
    prod: prod,
    mat: def.mat || 'ABS',
    cav: def.cav || '1×4',
    tpl: def.tpl || 'A',
    start: def.start || u.today(),
    base: def.base || '3035',
    hr: !!def.hr,
    note: def.note || '',
    designOut: !!def.designOut
  };

  if (!s.molds) s.molds = [];
  s.molds.push(mold);

  // 新模号默认只有一件「模仁」，需要分件时在「零件与工序」里加，名称随时可改
  if (!s.moldParts) s.moldParts = {};
  s.moldParts[no] = [{ id: pid(no, 0), name: '模仁', mode: 'own', keyPart: true }];

  initTasks(s.t, mold, true);

  if (!s.docs) s.docs = {};
  s.docs[no] = {
    designDone: false,
    designOut: !!def.designOut,
    designSup: def.designOut ? (def.designSup || 'sp-mold') : '',
    designBy: '',
    designAt: '',
    t0: def.t0 || '',
    createdBy: personName(s.user),
    createdAt: u.now()
  };

  agOf(no).base = { mode: 'out', sup: mold.tpl === 'B' ? 'sp-mold' : 'sp-base' };
  if (mold.hr) agOf(no).hr = { mode: 'out', sup: 'sp-hr' };

  pushLog(s, '新建模号 ' + no + ' · ' + part + '（' + prod + ' · ' + mold.cav + '）', no, '');
  commit(s);
  return { ok: true, no: no };
}

/* 文员整体信息登记 / 主管改档案
 * 修改写进 moldOv 覆盖层，保证基线数据不被就地改写、重开也能读到
 */
function updateMold(no, patch) {
  var no1 = deny('editInfo');
  if (no1) return no1;
  var s = state();
  var cur = findByNo(no);
  if (!cur) return { ok: false, msg: '模号不存在' };

  var allow = ['part', 'prod', 'mat', 'cav', 'base', 'start', 'hr', 'note', 'tpl'];
  var clean = {};
  allow.forEach(function (f) {
    if (patch[f] !== undefined) clean[f] = patch[f];
  });

  var isSeed = false;
  seed.MOLDS.forEach(function (x) {
    if (x.no === no) isSeed = true;
  });

  if (isSeed) {
    if (!s.moldOv) s.moldOv = {};
    s.moldOv[no] = merge(s.moldOv[no] || {}, clean);
  } else {
    s.molds.forEach(function (x) {
      if (x.no === no) merge(x, clean);
    });
  }

  var next = findByNo(no);
  ensureTasks(s.t, next);
  if (clean.hr === false && !next.hr) {
    // 关掉热流道后旧节点留着会继续算进度，直接删掉
    seed.HR_NODES.forEach(function (n) {
      delete s.t[k(no, n.code)];
    });
    if (s.ag[no]) s.ag[no].hr = null;
  }

  if (s.docs[no] && patch.t0 !== undefined) s.docs[no].t0 = patch.t0;

  pushLog(s, '更新档案 · ' + Object.keys(clean).length + ' 个字段', no, '');
  commit(s);
  return { ok: true };
}

/* ---------------- 删除模号：角色 + 本人登录密码（服务端判定） ----------------
 * 前端只做两件事：拦住没权限的人、把密码送到服务端。
 * 真正的删除在 Worker 里完成 —— 先验角色，再验"操作人本人"的登录密码，
 * 验过才删除，并给删除结果签一个 HMAC 签名（moldStamp）。
 * 这样即使有人跳过界面直接改整包数据提交，也会被 /api/commit 的角色守卫挡回来。
 */
function moldGuard(no, pwd) {
  if (!authUser || !authUser.uid) return '未识别到操作人，请返回首页重新选择身份并登录';
  if (!perm.allows(authUser.uid, 'delMold')) return '当前岗位无权删除模号（仅主管 / 设计人员 可操作）';
  if (!String(no || '').trim()) return '缺少模号';
  if (!pwd) return '请输入你本人的登录密码';
  return null;
}

function delMold(no, pwd) {
  no = String(no || '').trim().toUpperCase();
  var bad = moldGuard(no, pwd);
  if (bad) return Promise.resolve({ ok: false, msg: bad });

  return api('POST', '/api/mold/del', { no: no, pwd: pwd, row_ver: baseline.row_ver }).then(function (r) {
    if (r && r.ok) {
      baseline.row_ver = r.row_ver; baseline.has = true;
      var s = state();
      if (r.moldDel) s.moldDel = r.moldDel;
      if (Array.isArray(r.molds)) s.molds = r.molds;
      if (r.moldParts) s.moldParts = r.moldParts;
      if (Array.isArray(r.logs)) s.logs = r.logs;
      cache = s;
      write(s);
      return { ok: true, msg: r.msg || ('已删除模号 ' + no) };
    }
    if (r && r.conflict && r.current) {
      baseline.row_ver = r.current.row_ver; baseline.has = true;
      if (r.current.data) {
        var cur = state();
        mergeInto(cur, r.current.data);
        if (authUser && authUser.uid) cur.user = authUser.uid;
        cache = cur;
        write(cur);
      }
      return { ok: false, conflict: true, msg: (r && r.error) || '数据已被他人更新，请重试' };
    }
    return { ok: false, msg: (r && r.error) || '删除失败，请稍后重试' };
  }, function (e) {
    return { ok: false, msg: (e && e.unauth) ? '登录已过期，请重新登录' : '网络异常，删除未生效' };
  });
}

function merge(a, b) {
  Object.keys(b).forEach(function (key) {
    a[key] = b[key];
  });
  return a;
}

function moldDoc(no) {
  var d = (state().docs || {})[no];
  return d || { designDone: false, designOut: false, designSup: '', designBy: '', designAt: '', t0: '' };
}

/* 设计人员标记：整套设计是否完成 / 是否外发
 * 完成标记会级联 D1-D4，避免「标记未完成但四个节点全绿」这种自相矛盾
 */
function setDesign(no, opt) {
  var no1 = deny('design');
  if (no1) return no1;
  var s = state();
  var m = findByNo(no);
  if (!m) return { ok: false, msg: '模号不存在' };
  if (!s.docs) s.docs = {};
  if (!s.docs[no]) s.docs[no] = { designDone: false, designOut: false, designSup: '' };

  var d = s.docs[no];
  var who = personName(s.user);

  if (opt.done !== undefined) {
    d.designDone = !!opt.done;
    seed.DESIGN.forEach(function (n) {
      var t = s.t[k(no, n.code)];
      if (!t) return;
      t.st = opt.done ? 'done' : 'todo';
      t.v = t.v + 1;
      t.by = s.user;
      t.at = u.now();
      t.doneAt = opt.done ? u.now() : '';
      if (!opt.done) t.flow = false;
    });
    pushLog(s, opt.done ? '整套设计标记完成' : '整套设计撤回为未完成', no, '');
  }

  if (opt.out !== undefined) {
    d.designOut = !!opt.out;
    d.designSup = opt.out ? (opt.sup || d.designSup || 'sp-mold') : '';
    pushLog(s, opt.out ? '设计改为外发 · ' + supName(d.designSup) : '设计改为本厂自制', no, '');
  }

  d.designBy = who;
  d.designAt = u.now();
  commit(s);
  return { ok: true, doc: d };
}

/* 设计段的完整视图：4 个节点 + 设计人员的整体标记 */
function designOf(no) {
  var mold = findByNo(no);
  if (!mold) return null;
  var doc = moldDoc(no);
  var stat = moldStat(mold);
  return {
    no: no,
    nodes: nodeList(no, seed.DESIGN, 0),
    pct: stat.design.pct,
    done: !!doc.designDone,
    out: !!doc.designOut,
    supId: doc.designSup || '',
    sup: doc.designSup ? supName(doc.designSup) : '',
    by: doc.designBy || '',
    at: doc.designAt || '',
    doneText: doc.designDone ? '整套设计已确认完成' : '尚未确认整套设计完成',
    outText: doc.designOut ? '外发设计' : '本厂设计'
  };
}

/* ---------------- 钳工组长：齐套与装配 ---------------- */

function assemblyOf(no) {
  var mold = findByNo(no);
  if (!mold) return null;
  var parts = partsOf(mold);
  var total = parts.length;
  var back = 0, asm = 0, flowN = 0;

  var rows = parts.map(function (p) {
    if (p.backDone) back++;
    if (p.asmDone) asm++;
    flowN += p.flowN;
    return {
      name: p.name,
      keyPart: p.keyPart,
      pct: p.pct,
      backDone: p.backDone,
      asmDone: p.asmDone,
      backTxt: p.backDone ? '已回厂' : '未回齐',
      backCls: p.backDone ? 'st-done' : 'st-wait',
      asmTxt: p.asmDone ? '已装配' : '待装配',
      asmCls: p.asmDone ? 'st-done' : 'st-wait',
      lastTxt: p.lastTxt === '—' ? '未记录' : p.lastTxt,
      curName: p.cur ? p.cur.name : '已完工',
      flowN: p.flowN,
      outTxt: p.supOut || (p.mode === 'out' ? p.sup : '本厂'),
      procs: p.procs.map(function (x) {
        return {
          code: x.code,
          name: x.name,
          stText: x.stText,
          stCls: x.stCls,
          dotCls: x.dotCls,
          modeText: x.modeText,
          supFull: x.supFull,
          doneTxt: x.doneTxt,
          flow: x.flow
        };
      })
    };
  });

  return {
    no: no,
    part: mold.part,
    rows: rows,
    total: total,
    back: back,
    asm: asm,
    flowN: flowN,
    allBack: total > 0 && back === total,
    allAsm: total > 0 && asm === total,
    backPct: total ? Math.round((back / total) * 100) : 0,
    asmPct: total ? Math.round((asm / total) * 100) : 0,
    backTxt: total > 0 && back === total ? '零件已全部回厂' : '回厂 ' + back + '/' + total,
    asmTxt: total > 0 && asm === total ? '已全部装配完成' : '装配 ' + asm + '/' + total
  };
}

/* 钳工组长记录：这道工序的活是否已流转到下一道 */
function markFlow(key, on) {
  var no1 = deny('flow');
  if (no1) return no1;
  var s = state();
  var t = s.t[key];
  if (!t) return { ok: false, msg: '工序不存在' };
  if (t.st !== 'done') return { ok: false, msg: '先报完工，再标流转' };
  t.flow = on !== false;
  t.flowAt = t.flow ? u.now() : '';
  t.v = t.v + 1;
  t.by = s.user;
  t.at = u.now();
  pushLog(s, keyName(key) + (t.flow ? ' 已流转下一道工序' : ' 撤销流转标记'), key.split('|')[0], '');
  commit(s);
  return { ok: true, flow: t.flow };
}

/* ---------------- 角色权限 ---------------- */

function canDo(act) {
  var p = PERM[act];
  if (!p) return { ok: true };
  var uid = state().user;
  // 先按 person_id 白名单，再按岗位组兜底：新建成员只注册岗位组即可继承权限
  if (perm.allows(uid, act)) return { ok: true };
  return { ok: false, text: p.text, ids: p.ids, label: p.label };
}

/* 当前身份的权限画像：角色组、可做/不可做清单、数据范围 */
function myPerm() {
  var uid = state().user;
  var g = perm.groupOf(uid);
  var caps = perm.capsOf(uid);
  var sc = perm.scopeOf(uid);
  var all = allMolds().length;
  var seen = visibleStats().length;
  return {
    group: g,
    groupName: perm.groupName(g),
    role: meName(uid),
    can: caps.on,
    cannot: caps.off,
    scope: sc.label,
    scopeKey: sc.molds,
    total: all,
    seen: seen,
    scopeTxt: sc.molds === 'all' ? '全部 ' + all + ' 套' : seen + ' / ' + all + ' 套'
  };
}

function meName(id) {
  return seed.PEOPLE_MAP[id] ? seed.PEOPLE_MAP[id].name : '';
}

function personName(id) {
  return seed.PEOPLE_MAP[id] ? seed.PEOPLE_MAP[id].name : '系统';
}

function dt(s) {
  if (!s) return '';
  var day = u.md(s.slice(0, 10));
  var hm = s.slice(11);
  return hm ? day + ' ' + hm : day;
}

/* 只写一条自由文本流水（建档、分派、供应商维护用） */
function pushLog(s, text, no, fromTo) {
  s.logs.unshift({
    id: logId(),
    no: no || '',
    name: text,
    from: '',
    to: fromTo || '',
    by: personName(s.user),
    byId: s.user,
    at: u.now()
  });
  if (s.logs.length > 300) s.logs = s.logs.slice(0, 300);
}

/* ---------------- 供应三类 ---------------- */

function nodeList(no, defs, shift, ownerName) {
  return defs.map(function (n) {
    var key = k(no, n.code);
    var t = taskOf(key);
    var plan = u.addDays(findByNo(no).start, n.off + shift);
    return {
      code: n.code,
      key: key,
      name: n.name,
      short: n.short || n.name,
      st: t.st,
      v: t.v,
      stText: ST_TEXT[t.st],
      stCls: ST_CLASS[t.st],
      dotCls: DOT_CLASS[t.st],
      planTxt: u.md(plan),
      over: t.st !== 'done' && plan < u.today(),
      owner: ownerName || (seed.PEOPLE_MAP[n.owner] ? seed.PEOPLE_MAP[n.owner].name : '')
    };
  });
}

function baseOf(mold) {
  var stat = moldStat(mold);
  var shift = mold.tpl === 'B' ? 4 : 0;
  var nodes = nodeList(mold.no, seed.BASE_NODES, shift);
  var eta = u.addDays(mold.start, 26 + shift);
  var arrived = taskOf(k(mold.no, 'B3')).st === 'done';
  var supId = agValue(mold.no, 'base') || (mold.tpl === 'B' ? 'sp-mold' : 'sp-base');
  var sup = supById(supId) || seed.SUPPLIERS.base;
  return {
    no: mold.no,
    part: mold.part,
    cav: mold.cav,
    spec: mold.base,
    supId: supId,
    sup: sup.name,
    supShort: sup.short,
    contact: sup.contact || '',
    nodes: nodes,
    pct: stat.baseAgg.pct,
    st: stat.baseAgg.pct >= 100 ? 'done' : (stat.baseAgg.pct > 0 ? 'run' : 'wait'),
    stText: stat.baseAgg.pct >= 100 ? '已验收' : (stat.baseAgg.pct > 0 ? '在途' : '待下单'),
    eta: eta,
    etaTxt: u.md(eta),
    overdue: !arrived && eta < u.today(),
    mode: '整体外发',
    insp: arrived ? '合格' : '未验收'
  };
}

function hrOf(mold) {
  if (!mold.hr) return null;
  var stat = moldStat(mold);
  var shift = mold.tpl === 'B' ? 4 : 0;
  var nodes = nodeList(mold.no, seed.HR_NODES, shift);
  var eta = u.addDays(mold.start, 26 + shift);
  var arrived = taskOf(k(mold.no, 'H3')).st === 'done';
  var supId = agValue(mold.no, 'hr') || 'sp-hr';
  var sup = supById(supId) || seed.SUPPLIERS.hr;
  return {
    no: mold.no,
    part: mold.part,
    cav: mold.cav,
    spec: '针阀 8 点',
    supId: supId,
    sup: sup.name,
    supShort: sup.short,
    contact: sup.contact || '',
    nodes: nodes,
    pct: stat.hrAgg.pct,
    st: stat.hrAgg.pct >= 100 ? 'done' : (stat.hrAgg.pct > 0 ? 'run' : 'wait'),
    stText: stat.hrAgg.pct >= 100 ? '已验收' : (stat.hrAgg.pct > 0 ? '在途' : '待下单'),
    eta: eta,
    etaTxt: u.md(eta),
    overdue: !arrived && eta < u.today(),
    mode: '整体外发',
    insp: arrived ? '合格' : '未验收'
  };
}

function partDetail(mold, p) {
  var shift = mold.tpl === 'B' ? 4 : 0;
  var procs = seed.PROC.map(function (pr) {
    var key = k(mold.no, 'P:' + p.name + ':' + pr.code);
    var t = taskOf(key);
    var plan = u.addDays(mold.start, 13 + p.off + pr.off + shift);
    return {
      code: pr.code,
      name: pr.name,
      short: pr.short,
      key: key,
      st: t.st,
      v: t.v,
      stText: ST_TEXT[t.st],
      stCls: ST_CLASS[t.st],
      dotCls: DOT_CLASS[t.st],
      mode: t.mode,
      modeText: t.mode === 'out' ? '外发' : '本厂',
      sup: t.sup && t.sup !== (p.sup ? p.sup.name : '') ? t.sup : '',
      supFull: t.sup || '',
      planTxt: u.md(plan),
      // 钳工组长要的两件事：什么时候做完的、有没有流转到下一道
      doneAt: t.doneAt || '',
      doneTxt: dt(t.doneAt),
      doneDay: t.doneAt ? u.md(t.doneAt.slice(0, 10)) : '',
      flow: !!t.flow,
      flowTxt: t.flow ? '已流转' : '',
      over: t.st !== 'done' && plan < u.today()
    };
  });

  var sum = 0, wsum = 0, done = 0, doing = 0, blk = 0, outN = 0, flowN = 0;
  var lastAt = '';
  procs.forEach(function (r) {
    var w = seed.PROC_MAP[r.code].w;
    wsum += w;
    sum += w * coef(r.st);
    if (r.st === 'done') done++;
    if (r.st === 'doing') doing++;
    if (r.st === 'blk') blk++;
    if (r.mode === 'out') outN++;
    if (r.flow) flowN++;
    if (r.doneAt && (!lastAt || r.doneAt > lastAt)) lastAt = r.doneAt;
  });

  var z7 = procs[procs.length - 1];
  var backDone = procs.slice(0, procs.length - 1).every(function (r) { return r.st === 'done'; });
  var supId = p.sup ? p.sup.id : '';
  var firstOut = procs.filter(function (r) { return r.mode === 'out' && r.supFull; })[0];

  var mode = outN === procs.length ? 'out' : (outN === 0 ? 'own' : 'mix');

  return {
    id: p.id || '',
    name: p.name,
    key: p.key,
    manual: !!p.manual,
    mode: mode,
    modeText: mode === 'out' ? '外发加工' : (mode === 'own' ? '本厂自加工' : '本厂 + 外发'),
    keyPart: p.keyPart,
    sup: p.sup ? p.sup.name : '',
    procs: procs,
    pct: wsum ? Math.round((sum / wsum) * 100) : 0,
    done: done,
    doing: doing,
    blk: blk,
    cur: procs.filter(function (r) { return r.st !== 'done'; })[0] || null,
    outN: outN,
    ownN: procs.length - outN,
    // 回厂 = 前 6 道全完；装配完成 = 第 7 道完
    backDone: backDone,
    asmDone: z7.st === 'done',
    lastAt: lastAt,
    lastTxt: dt(lastAt) || '—',
    flowN: flowN,
    supId: supId,
    supOut: firstOut ? firstOut.supFull : ''
  };
}

/* 零件清单：每套模一份可维护的列表（state.moldParts[模号]）。
 * 默认只有一件「模仁」，用户可自己加件、改名、删件（改名 / 删除要验本人密码）。
 * 兜底：万一某套模还没迁移（换了设备、云端还没拉全），按老口径推导一份，只读不写库。
 */
function moldPartsFor(m) {
  var s = state();
  var stored = s.moldParts && s.moldParts[m.no];
  var list = Array.isArray(stored) ? stored : legacyParts(m, s);

  return list.map(function (p, i) {
    var out = p.mode === 'out';
    return {
      id: p.id || pid(m.no, i),
      name: p.name,
      key: m.no + '|' + p.name,
      idx: i,
      off: i * 2,
      mode: p.mode || 'own',
      modeText: out ? '外发加工' : '本厂自加工',
      sup: out ? seed.SUPPLIERS.cnc : null,
      keyPart: !!p.keyPart,
      manual: true
    };
  });
}

function partsOf(mold) {
  return moldPartsFor(mold).map(function (p) {
    return partDetail(mold, p);
  });
}

function supply() {
  var bases = [];
  var hrs = [];
  var parts = [];

  visibleMolds().forEach(function (m) {
    bases.push(baseOf(m));
    var h = hrOf(m);
    if (h) hrs.push(h);
    partsOf(m).forEach(function (p) {
      parts.push({
        no: m.no,
        partName: p.name,
        prod: m.prod,
        mode: p.mode,
        modeText: p.modeText,
        keyPart: p.keyPart,
        sup: p.sup,
        pct: p.pct,
        done: p.done,
        total: p.procs.length,
        blk: p.blk,
        curName: p.cur ? p.cur.name : '—',
        procs: p.procs,
        barCls: p.blk ? 'bar-fill bar-blk' : (p.pct >= 100 ? 'bar-fill bar-ok' : 'bar-fill')
      });
    });
  });

  var own = parts.filter(function (p) { return p.mode === 'own'; });
  var out = parts.filter(function (p) { return p.mode === 'out'; });

  function roll(arr) {
    if (!arr.length) return 0;
    return Math.round(arr.reduce(function (a, b) { return a + b.pct; }, 0) / arr.length);
  }

  return {
    base: bases,
    hr: hrs,
    parts: parts,
    own: own,
    out: out,
    sum: {
      baseN: bases.length,
      baseRun: bases.filter(function (b) { return b.st !== 'done'; }).length,
      baseOver: bases.filter(function (b) { return b.overdue; }).length,
      basePct: roll(bases),
      hrN: hrs.length,
      hrRun: hrs.filter(function (b) { return b.st !== 'done'; }).length,
      hrOver: hrs.filter(function (b) { return b.overdue; }).length,
      hrPct: roll(hrs),
      partN: parts.length,
      ownN: own.length,
      outN: out.length,
      partPct: roll(parts),
      ownPct: roll(own),
      outPct: roll(out)
    }
  };
}

/* ---------------- 7 道工序总览 ---------------- */

function procOverview() {
  var rows = seed.PROC.map(function (pr) {
    return { code: pr.code, name: pr.name, short: pr.short, w: pr.w, total: 0, done: 0, doing: 0, blk: 0, own: 0, out: 0, sum: 0 };
  });
  var idx = {};
  rows.forEach(function (r) { idx[r.code] = r; });

  visibleMolds().forEach(function (m) {
    moldPartsFor(m).forEach(function (p) {
      seed.PROC.forEach(function (pr) {
        var t = taskOf(k(m.no, 'P:' + p.name + ':' + pr.code));
        var r = idx[pr.code];
        r.total++;
        r.sum += coef(t.st);
        if (t.st === 'done') r.done++;
        if (t.st === 'doing') r.doing++;
        if (t.st === 'blk') r.blk++;
        if (t.mode === 'out') r.out++;
        else r.own++;
      });
    });
  });

  return rows.map(function (r) {
    return {
      code: r.code,
      name: r.name,
      short: r.short,
      total: r.total,
      done: r.done,
      doing: r.doing,
      blk: r.blk,
      own: r.own,
      out: r.out,
      pct: r.total ? Math.round((r.sum / r.total) * 100) : 0,
      cls: r.blk ? 'pstep pstep-blk' : (r.done === r.total ? 'pstep pstep-done' : (r.done + r.doing > 0 ? 'pstep pstep-run' : 'pstep')),
      barPct: r.total ? Math.round((r.done / r.total) * 100) : 0
    };
  });
}

/* ---------------- 工作台总览 ---------------- */

function overview() {
  var molds = visibleStats();
  var sup = supply();
  var procs = procOverview();

  var stageRows = seed.STAGES.map(function (s, i) {
    var cnt = molds.filter(function (m) {
      return m.curStageCode === s.code;
    }).length;
    var doneCnt = molds.filter(function (m) {
      return m.stages[i].pct >= 100;
    }).length;
    return {
      code: s.code,
      name: s.name,
      role: s.role,
      hint: s.hint,
      num: i + 1,
      count: cnt,
      pct: molds.length ? Math.round((doneCnt / molds.length) * 100) : 0
    };
  });

  var roleDefs = [
    { id: 'tang', name: '唐明姚', role: '模具主管', scope: '建号 · 加工进度 · 标注承接方', color: '#1B5FBE', initial: '唐' },
    { id: 'zhang', name: '张福辉', role: '设计组长', scope: '设计确认 · 加工进度 · 承接方', color: '#6E56CF', initial: '张' },
    { id: 'zhangys', name: '张玉诗', role: '文员', scope: '录入零件 · 记录加工商 · 档案', color: '#2C7F9E', initial: '张' },
    { id: 'zhou', name: '周奇', role: '钳工组长', scope: '零件加工步骤 · 流转 · 齐套', color: '#C0562A', initial: '周' }
  ];
  var roles = roleDefs.map(function (r) {
    var nodes = myNodes(r.id, true);
    return {
      id: r.id,
      name: r.name,
      role: r.role,
      scope: r.scope,
      color: r.color,
      initial: r.initial,
      todo: nodes.length,
      over: nodes.filter(function (n) { return n.over; }).length,
      first: nodes[0] || null
    };
  });

  return {
    molds: molds,
    running: molds.filter(function (m) { return m.st === 'run'; }).length,
    doneCount: molds.filter(function (m) { return m.st === 'done'; }).length,
    blkCount: molds.filter(function (m) { return m.blk > 0; }).length,
    over: molds.reduce(function (a, b) { return a + b.over; }, 0),
    avg: molds.length ? Math.round(molds.reduce(function (a, b) { return a + b.pct; }, 0) / molds.length) : 0,
    stages: stageRows,
    roles: roles,
    supply: sup,
    procs: procs
  };
}

/* ---------------- 详情 ---------------- */

function getMold(no) {
  var mold = findByNo(no);
  if (!mold) return null;
  var stat = moldStat(mold);
  var s = state();
  return {
    mold: mold,
    stat: stat,
    doc: moldDoc(no),
    base: baseOf(mold),
    hr: hrOf(mold),
    parts: partsOf(mold),
    asm: assemblyOf(no),
    assign: assignOf(no),
    rev: s.rev[no] || 0,
    revs: s.revs.filter(function (r) { return r.no === no; }),
    logs: logs(no, 10)
  };
}

/* ---------------- 更新（乐观锁 + 幂等） ---------------- */

function updateTask(key, next, opts) {
  var no1 = deny(key.indexOf('|P:') >= 0 ? 'step' : 'progress');
  if (no1) return no1;
  opts = opts || {};
  var s = state();
  var clientId = opts.clientId || ('c' + Date.now() + Math.floor(Math.random() * 1000));

  if (s.reqs.indexOf(clientId) >= 0) {
    return { ok: true, dup: true, clientId: clientId };
  }

  var cur = s.t[key] || { st: 'todo', v: 0, by: '', at: '', mode: 'own', sup: '' };

  if (typeof opts.version === 'number' && opts.version !== cur.v) {
    return {
      ok: false,
      conflict: {
        by: seed.PEOPLE_MAP[cur.by] ? seed.PEOPLE_MAP[cur.by].name : '他人',
        at: cur.at || '刚刚',
        to: ST_TEXT[cur.st]
      }
    };
  }

  var st = next || NEXT[cur.st] || 'doing';
  s.t[key] = {
    st: st,
    v: cur.v + 1,
    by: s.user,
    at: u.now(),
    mode: cur.mode,
    sup: cur.sup,
    // 完工时间单独记，钳工组长要回答"这件什么时候做完的"
    doneAt: st === 'done' ? u.now() : '',
    flow: st === 'done' ? !!cur.flow : false,
    flowAt: st === 'done' ? (cur.flowAt || '') : ''
  };
  addLog(s, key, cur.st, st);
  s.reqs.push(clientId);
  if (s.reqs.length > 200) s.reqs = s.reqs.slice(-200);
  commit(s);
  return { ok: true, st: st, clientId: clientId };
}

/* ---------------- 零件与工序：全员可维护（改名 / 删除验本人密码） ----------------
 * 和删除模号一样，判定与落库都在服务端（/api/part/op）：
 *   新建零件不用密码，改名和删除必须输入一次本人的登录密码。
 * 前端只负责把密码送上去、把服务端的结果铺回本地。
 */
function partGuard(op, pwd) {
  if (!authUser || !authUser.uid) return '未识别到操作人，请返回首页重新选择身份并登录';
  if (op !== 'add' && !pwd) return '请输入你本人的登录密码';
  return null;
}

function partOp(op, no, id, patch, pwd) {
  no = String(no || '').trim().toUpperCase();
  var bad = partGuard(op, pwd);
  if (bad) return Promise.resolve({ ok: false, msg: bad });

  var body = { op: op, no: no, row_ver: baseline.row_ver };
  if (id) body.id = id;
  if (patch) {
    if (patch.name !== undefined) body.name = patch.name;
    if (patch.mode !== undefined) body.mode = patch.mode;
    if (patch.keyPart !== undefined) body.keyPart = !!patch.keyPart;
  }
  if (pwd) body.pwd = pwd;

  return api('POST', '/api/part/op', body).then(function (r) {
    if (r && r.ok) {
      baseline.row_ver = r.row_ver; baseline.has = true;
      var s = state();
      var before = null;
      if (op !== 'add') {
        var old = (s.moldParts && s.moldParts[no]) || [];
        old.forEach(function (p) { if (p.id === id) before = p; });
      }
      if (r.moldParts) s.moldParts = r.moldParts;
      if (Array.isArray(r.logs)) s.logs = r.logs;

      // 工序任务键跟着零件名走，否则改名 / 删件会把进度变成孤儿
      if (op === 'ren' && before && before.name !== body.name) {
        migratePartKeys(s, no, before.name, body.name);
      } else if (op === 'del' && before) {
        dropPartKeys(s, no, before.name);
      }

      var m = findByNo(no);
      if (m) ensureTasks(s.t, m);   // 新件把 7 道工序铺好，缺的旧件补回来

      cache = s;
      write(s);
      return { ok: true, msg: r.msg || '已保存' };
    }
    if (r && r.conflict && r.current) {
      baseline.row_ver = r.current.row_ver; baseline.has = true;
      if (r.current.data) {
        var cur = state();
        mergeInto(cur, r.current.data);
        if (authUser && authUser.uid) cur.user = authUser.uid;
        cache = cur;
        write(cur);
      }
      return { ok: false, conflict: true, msg: (r && r.error) || '零件清单已被他人更新，请重试' };
    }
    return { ok: false, msg: (r && r.error) || '操作未生效，请稍后重试' };
  }, function (e) {
    return { ok: false, msg: (e && e.unauth) ? '登录已过期，请重新登录' : '网络异常，操作未生效' };
  });
}

/* 改名：把 "模号|P:旧名:Z1" 整批搬到新名下 */
function migratePartKeys(s, no, oldName, newName) {
  if (!s.t || !oldName || !newName || oldName === newName) return;
  var from = no + '|P:' + oldName + ':';
  var to = no + '|P:' + newName + ':';
  Object.keys(s.t).forEach(function (key) {
    if (key.indexOf(from) !== 0) return;
    s.t[to + key.slice(from.length)] = s.t[key];
    delete s.t[key];
  });
}

function dropPartKeys(s, no, name) {
  if (!s.t || !name) return;
  var from = no + '|P:' + name + ':';
  Object.keys(s.t).forEach(function (key) {
    if (key.indexOf(from) === 0) delete s.t[key];
  });
}

/* 新建零件：所有岗位都能建，不用密码 */
function addPart(no, name, opt) {
  opt = opt || {};
  var nm = String(name || '').trim();
  if (!nm) return Promise.resolve({ ok: false, msg: '请填写零件名称' });
  if (nm.length > 10) return Promise.resolve({ ok: false, msg: '零件名称请控制在 10 个字内' });
  return partOp('add', no, '', { name: nm, mode: opt.mode === 'out' ? 'out' : 'own', keyPart: !!opt.keyPart }, '');
}

/* 改名 / 改承接方式：需要本人登录密码 */
function renamePart(no, id, patch, pwd) {
  var nm = String((patch && patch.name) || '').trim();
  if (!nm) return Promise.resolve({ ok: false, msg: '请填写零件名称' });
  if (nm.length > 10) return Promise.resolve({ ok: false, msg: '零件名称请控制在 10 个字内' });
  var p = { name: nm };
  if (patch && patch.mode !== undefined) p.mode = patch.mode;
  if (patch && patch.keyPart !== undefined) p.keyPart = patch.keyPart;
  return partOp('ren', no, id, p, pwd);
}

/* 删除零件：需要本人登录密码，任何岗位都可删 */
function removePart(no, id, pwd) {
  return partOp('del', no, id, null, pwd);
}

/* 文员确认某道工序改外发 / 改本厂 */
function setProcMode(key, mode, sup) {
  var no1 = deny('mode');
  if (no1) return no1;
  var s = state();
  var cur = s.t[key];
  if (!cur) return { ok: false, msg: '工序不存在' };

  var supName = '';
  if (mode === 'out') {
    var hit = sup && sup.indexOf('sp-') === 0 ? supById(sup) : null;
    supName = hit ? hit.name : (sup || seed.SUPPLIERS.cnc.name);
  }

  cur.mode = mode;
  cur.sup = supName;
  cur.v = cur.v + 1;
  cur.by = s.user;
  cur.at = u.now();
  addLogRaw(s, key, keyName(key) + ' 承接方改为' + (mode === 'out' ? '外发 · ' + supName : '本厂'));
  commit(s);
  return { ok: true, mode: mode, sup: cur.sup };
}

function keyName(key) {
  var seg = key.split('|');
  var no = seg[0];
  var id = seg[1] || '';
  var i;

  if (id === 'G1') return '开工确认';
  if (id === 'G3') return '报价定外发';
  for (i = 0; i < seed.DESIGN.length; i++) if (seed.DESIGN[i].code === id) return seed.DESIGN[i].name;
  for (i = 0; i < seed.BASE_NODES.length; i++) if (seed.BASE_NODES[i].code === id) return '模胚 · ' + seed.BASE_NODES[i].name;
  for (i = 0; i < seed.HR_NODES.length; i++) if (seed.HR_NODES[i].code === id) return '热流道 · ' + seed.HR_NODES[i].name;
  for (i = 0; i < seed.TRIAL_NODES.length; i++) if (seed.TRIAL_NODES[i].code === id) return seed.TRIAL_NODES[i].name;
  if (id.indexOf('P:') === 0) {
    var q = id.split(':');
    var pr = seed.PROC_MAP[q[2]];
    return q[1] + ' · ' + (pr ? pr.name : q[2]);
  }
  return no;
}

function logId() {
  return 'lg' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}

function addLogRaw(s, key, text) {
  s.logs.unshift({
    id: logId(),
    no: key.split('|')[0],
    name: text,
    from: '',
    to: '',
    by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : '系统',
    byId: s.user,
    at: u.now()
  });
  if (s.logs.length > 300) s.logs = s.logs.slice(0, 300);
}

function addLog(s, key, from, to) {
  s.logs.unshift({
    id: logId(),
    no: key.split('|')[0],
    name: keyName(key),
    from: ST_TEXT[from] || from,
    to: ST_TEXT[to] || to,
    by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : '系统',
    byId: s.user,
    at: u.now()
  });
  if (s.logs.length > 300) s.logs = s.logs.slice(0, 300);
}

function logs(no, limit) {
  var s = state();
  var arr = no ? s.logs.filter(function (l) { return l.no === no; }) : s.logs;
  return arr.slice(0, limit || 20);
}

function allLogs(limit) {
  return state().logs.slice(0, limit || 20);
}

function simulateConcurrentEdit(key) {
  var s = state();
  var cur = s.t[key] || { st: 'todo', v: 0, by: '', at: '', mode: 'own', sup: '' };
  s.t[key] = { st: cur.st, v: cur.v + 1, by: 'zhou', at: u.now(), mode: cur.mode, sup: cur.sup };
  commit(s);
  return s.t[key];
}

/* ---------------- 个人 ---------------- */

/* 演示用的身份切换。绑定云端账号后身份由登录账号决定，这里直接拒绝，
 * 否则任何人在自己手机上点两下就能变成"主管"去改数据。
 */
/* ---------------- 成员与名额 ----------------
 * 名额 = 这个系统最多能放几个人。默认 8 人（内置 7 人 + 1 个空位），
 * 数量存在 state.quota，可在「协作成员」页直接改，不写死在代码里。
 */

/* 全部成员：内置 7 人 + 自建成员 */
function members() {
  var s = state();
  var out = seed.PEOPLE.map(function (p) {
    return {
      id: p.id, name: p.name, role: p.role, color: p.color,
      duty: p.duty || '', group: perm.groupOf(p.id),
      groupName: perm.groupName(perm.groupOf(p.id)),
      builtin: true
    };
  });
  (s.extra || []).forEach(function (p) {
    var g = p.group || perm.groupOf(p.id);
    out.push({
      id: p.id, name: p.name, role: p.role || perm.groupName(g), color: p.color || '#4A6FA5',
      duty: p.duty || '', group: g, groupName: perm.groupName(g), builtin: false
    });
  });
  // 服务端账号若不在本地档案里（换设备、档案未同步），也要能当身份用，
  // 且岗位组以服务端为准 —— 否则会 fallback 到第一个人造成越权
  if (authUser && authUser.uid) {
    var hit = null;
    out.forEach(function (x) { if (x.id === authUser.uid) hit = x; });
    if (hit) {
      hit.group = authUser.grp || hit.group;
      hit.groupName = perm.groupName(hit.group);
      hit.name = authUser.name || hit.name;
    } else {
      out.push({
        id: authUser.uid, name: authUser.name || authUser.uid,
        role: perm.groupName(authUser.grp), color: '#4A6FA5', duty: '',
        group: authUser.grp, groupName: perm.groupName(authUser.grp), builtin: false
      });
    }
  }
  return out;
}

/* 名额用量 */
function quota() {
  var s = state();
  var max = parseInt(s.quota, 10) || seed.QUOTA || 8;
  var used = members().length;
  return { used: used, max: max, left: Math.max(0, max - used) };
}

/* 改名额：1~50 人，且不能小于已有人数 */
function setQuota(n) {
  n = parseInt(n, 10);
  if (!n || isNaN(n)) return { ok: false, msg: '请输入数字' };
  if (n < 1 || n > 50) return { ok: false, msg: '名额需在 1~50 人之间' };
  var used = members().length;
  if (n < used) return { ok: false, msg: '名额不能小于现有 ' + used + ' 人' };
  var s = state();
  s.quota = n;
  commit(s);
  var q = quota();
  return { ok: true, msg: '名额已改为 ' + q.max + ' 人（已用 ' + q.used + '）', quota: q };
}

/* 新增成员：先在后端建账号（密码只落服务端），成功后再写本地业务档案
 * 返回 Promise，失败时 msg 直接给页面提示
 */
function addMember(o) {
  o = o || {};
  var name = (o.name || '').replace(/\s+/g, '');
  if (name.length < 2) return Promise.resolve({ ok: false, msg: '姓名至少 2 个字' });
  if (name.length > 8) return Promise.resolve({ ok: false, msg: '姓名最多 8 个字' });
  var q = quota();
  if (q.used >= q.max) {
    return Promise.resolve({ ok: false, msg: '名额已满（' + q.used + '/' + q.max + '），请先调整名额' });
  }
  var dup = members().filter(function (p) { return p.name === name; });
  if (dup.length) return Promise.resolve({ ok: false, msg: '已有同名成员：' + name });

  var g = o.group || 'fitter';
  if (!perm.GROUP_NAME[g] || g === 'guest') return Promise.resolve({ ok: false, msg: '岗位组无效' });

  var pwd = String(o.pwd == null ? '' : o.pwd);
  if (pwd.length < 4 || pwd.length > 32) return Promise.resolve({ ok: false, msg: '进入密码需 4-32 位' });

  var id = 'u' + (Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36));

  return createAccount({ uid: id, name: name, grp: g, pwd: pwd }).then(function (r) {
    if (!r || !r.ok) return { ok: false, msg: r.msg || '建号失败' };

    var s = state();
    s.extra = s.extra || [];
    s.extra.push({
      id: id, name: name, role: perm.groupName(g),
      color: o.color || '#4A6FA5', duty: o.duty || '', group: g
    });
    // 密码已由服务端托管，本地不再保存任何摘要
    if (s.pwds && s.pwds[id]) delete s.pwds[id];
    perm.registerGroup(id, g);
    commit(s);
    return { ok: true, id: id, msg: '已添加 ' + name + '（' + perm.groupName(g) + '）' };
  });
}

/* 移除成员：只能删自建的，内置 7 人不动；当前身份不能删自己
 * 同步停用服务端账号（否则旧密码仍能登录），返回 Promise
 */
function removeMember(id) {
  var s = state();
  var extra = s.extra || [];
  var idx = -1;
  for (var i = 0; i < extra.length; i++) {
    if (extra[i].id === id) idx = i;
  }
  if (idx < 0) return Promise.resolve({ ok: false, msg: '内置成员不可删除' });
  if (s.user === id) return Promise.resolve({ ok: false, msg: '不能删除当前登录身份' });
  var name = extra[idx].name;

  return api('POST', '/api/accounts/off', { uid: id }).then(function (r) {
    if (!r || !r.ok) return { ok: false, msg: (r && r.error) || '停用账号失败' };
    var s2 = state();
    var list = s2.extra || [];
    s2.extra = list.filter(function (x) { return x.id !== id; });
    perm.registerGroup(id, 'guest');
    commit(s2);
    return { ok: true, msg: '已移除 ' + name + '（账号已停用）' };
  }).catch(function (e) {
    return { ok: false, msg: (e && e.message) || '移除失败' };
  });
}

/* ---------------- 密码 ----------------
 * 密码已整体迁移到服务端：accounts 表存 PBKDF2-SHA256 加盐哈希，
 * 前端既不存明文也不存摘要，本地无任何可离线爆破的材料。
 * 登录走 login()，改密走 changePwd()，重置走 resetPwd()。
 */

/* ---- 旧版本地密码逻辑：已整体废弃 ----
 * 密码校验搬到服务端（见上方 login()），前端不再持有任何密码或摘要。
 * 这几个函数保留成"永远拒绝"的桩，防止任何残留调用意外放行。
 */
function hasPwd() { return false; }

function verifyPwd() {
  return { ok: false, msg: '密码校验已迁移到服务端，请重新登录' };
}

function checkAuth() { return false; }

function setPwd() {
  return { ok: false, msg: '密码由服务端管理，请使用「修改密码」' };
}


function setUser(id) {
  var s = state();
  s.user = id;
  commit(s);
  return { ok: true };
}

function getUser() {
  var s = state();
  var list = members();
  // 已登录时身份以 token 的 uid 为准，避免本地 state.user 被改包提权
  var want = (authUser && authUser.uid) || s.user;
  var p = null;
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === want) p = list[i];
  }
  if (!p) p = list[0] || seed.PEOPLE[0];
  var g = perm.groupOf(p.id);
  return merge({ group: g, groupName: perm.groupName(g), scope: perm.scopeOf(p.id).label }, p);
}

/* 一个人名下的全部节点（含设计、供应、零件工序、试模） */
function myNodes(personId, onlyTodo) {
  var out = [];

  allMolds().forEach(function (m) {
    var shift = m.tpl === 'B' ? 4 : 0;

    function push(id, name, stageCode, stageName, plan) {
      var key = k(m.no, id);
      var t = taskOf(key);
      var s = t.st;
      if (onlyTodo && s === 'done') return;
      out.push({
        no: m.no,
        part: m.part,
        prod: m.prod,
        key: key,
        name: name,
        stageCode: stageCode,
        stageName: stageName,
        plan: plan,
        planTxt: u.md(plan),
        st: s,
        v: t.v,
        stText: ST_TEXT[s],
        stCls: ST_CLASS[s],
        dotCls: DOT_CLASS[s],
        mode: t.mode,
        modeText: t.mode === 'out' ? '外发' : '本厂',
        sup: t.sup,
        over: s !== 'done' && plan < u.today(),
        due: s !== 'done' && plan >= u.today() && u.diffDays(u.today(), plan) <= 7
      });
    }

    if (personId === 'tang') {
      push('G1', '确认开工 · 建档', 'S1', '建档开工', m.start);
      seed.TRIAL_NODES.forEach(function (n) {
        if (n.owner !== 'tang') return;
        push(n.code, n.name, 'S6', '试模交付', u.addDays(m.start, n.off));
      });
    }

    seed.DESIGN.forEach(function (n) {
      if (n.owner !== personId) return;
      push(n.code, n.name, 'S2', '设计图纸', u.addDays(m.start, n.off));
    });

    if (personId === 'zhangys') {
      push('G3', '采购报价 · 确认外发工序', 'S3', '报价定外发', u.addDays(m.start, 13));
    }

    seed.BASE_NODES.forEach(function (n) {
      if (n.owner !== personId) return;
      push(n.code, '模胚 · ' + n.name, 'S4', '加工执行', u.addDays(m.start, n.off + shift));
    });
    if (m.hr) {
      seed.HR_NODES.forEach(function (n) {
        if (n.owner !== personId) return;
        push(n.code, '热流道 · ' + n.name, 'S4', '加工执行', u.addDays(m.start, n.off + shift));
      });
    }

    // 零件工序：承接方决定责任人（外发归采购跟）
    moldPartsFor(m).forEach(function (p) {
      seed.PROC.forEach(function (pr) {
        var key = k(m.no, 'P:' + p.name + ':' + pr.code);
        var t = taskOf(key);
        var owner = t.mode === 'out' ? 'luo' : pr.owner;
        if (owner !== personId) return;
        var stageCode = pr.code === 'Z7' ? 'S5' : 'S4';
        var stageName = pr.code === 'Z7' ? '钳工装配' : '加工执行';
        push('P:' + p.name + ':' + pr.code, p.name + ' · ' + pr.name, stageCode, stageName,
          u.addDays(m.start, 13 + p.off + pr.off + shift));
      });
    });
  });

  out.sort(function (a, b) {
    return a.plan < b.plan ? -1 : 1;
  });
  return out;
}

function myStat(personId) {
  var all = myNodes(personId, false);
  var todo = 0, done = 0, over = 0, week = 0;
  var byStage = {};
  all.forEach(function (n) {
    if (n.st === 'done') done++;
    else {
      todo++;
      if (n.over) over++;
      else if (n.due) week++;
    }
    var key = n.stageCode;
    if (!byStage[key]) byStage[key] = { code: key, name: n.stageName, total: 0, done: 0, pct: 0 };
    byStage[key].total++;
    if (n.st === 'done') byStage[key].done++;
  });
  var order = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
  var stages = [];
  order.forEach(function (c) {
    if (byStage[c]) {
      byStage[c].pct = Math.round((byStage[c].done / byStage[c].total) * 100);
      stages.push(byStage[c]);
    }
  });
  return {
    total: all.length,
    done: done,
    todo: todo,
    over: over,
    week: week,
    ontime: all.length ? Math.round((done / all.length) * 100) : 0,
    stages: stages
  };
}

/* ---------------- 修模 ---------------- */

function revOf(no) {
  return state().rev[no] || 0;
}

function addRevision(no, reason, newT0) {
  var no1 = deny('editInfo');
  if (no1) return no1;
  var s = state();
  var cur = s.rev[no] || 0;
  s.rev[no] = cur + 1;
  s.revs.push({
    no: no,
    rev: cur + 1,
    reason: reason,
    t0: newT0 || '',
    by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : '',
    at: u.now()
  });
  s.logs.unshift({
    id: logId(),
    no: no,
    name: '修模 R' + (cur + 1) + '：' + reason,
    from: 'R' + cur,
    to: 'R' + (cur + 1),
    by: seed.PEOPLE_MAP[s.user] ? seed.PEOPLE_MAP[s.user].name : '',
    byId: s.user,
    at: u.now()
  });
  commit(s);
  return { ok: true, rev: cur + 1 };
}

function reset() {
  // 云端模式下重置等于把同事的记录一起抹掉，直接不给入口
  if (cloudState.status === 'on' || cloudState.status === 'busy') {
    return { ok: false, msg: '已接入云端，重置会清掉全组的记录，已禁用' };
  }
  var s = initState();
  commit(s);
  return s;
}

module.exports = {
  bootstrap: bootstrap,
  reset: reset,
  listMolds: listMolds,
  groups: groups,
  allStats: allStats,
  moldStat: moldStat,
  getMold: getMold,
  supply: supply,
  procOverview: procOverview,
  // 供应商名录
  suppliers: suppliers,
  supOptions: supOptions,
  supName: supName,
  supById: supById,
  addSupplier: addSupplier,
  supplierOp: supplierOp,
  supplierSync: supplierSync,
  supplierSyncRetry: supplierSyncRetry,
  toggleSupplier: toggleSupplier,
  // 外发分派
  assignOf: assignOf,
  setAssign: setAssign,
  assignOptions: assignOptions,
  taskInfo: taskInfo,
  personName: personName,
  // 建号与档案
  createMold: createMold,
  updateMold: updateMold,
  delMold: delMold,          // 删除模号：服务端验角色 + 本人登录密码
  moldDoc: moldDoc,
  setDesign: setDesign,
  // 齐套装配
  assemblyOf: assemblyOf,
  designOf: designOf,
  markFlow: markFlow,
  canDo: canDo,
  myPerm: myPerm,
  visibleMolds: visibleMolds,
  visibleStats: visibleStats,
  addPart: addPart,          // 新建零件（全员，不用密码）
  renamePart: renamePart,    // 零件改名 / 改承接方式（要本人密码）
  removePart: removePart,    // 删除零件（要本人密码）
  moldPartsFor: moldPartsFor,
  permGroups: perm.GROUP_NAME,
  scopeOf: perm.scopeOf,
  capsOf: perm.capsOf,
  capsDef: perm.CAPS,
  cats: seed.CATS,
  overview: overview,
  partsOf: partsOf,
  updateTask: updateTask,
  setProcMode: setProcMode,
  simulateConcurrentEdit: simulateConcurrentEdit,
  logs: logs,
  allLogs: allLogs,
  setUser: setUser,
  // 成员与名额
  members: members,
  quota: quota,
  setQuota: setQuota,
  addMember: addMember,
  removeMember: removeMember,
  groupList: perm.groupList,
  // 鉴权（HttpOnly Cookie 会话 + CSRF）
  login: login,
  logout: logout,
  whoami: whoami,
  roster: roster,
  changePwd: changePwd,
  createAccount: createAccount,
  resetPwd: resetPwd,
  onUnauth: onUnauth,
  getCsrf: getCsrf,
  setAuthUser: setAuthUser,
  getAuthUser: getAuthUser,
  // 已废弃的本地密码接口（恒返回拒绝，仅为兼容残留调用）
  verifyPwd: verifyPwd,
  setPwd: setPwd,
  checkAuth: checkAuth,
  hasPwd: hasPwd,
  hydrate: hydrate,
  cloudInfo: cloudInfo,
  bindMember: bindMember,
  cloudSignIn: cloudSignIn,
  cloudSignOut: cloudSignOut,
  cloudRetry: cloudRetry,
  getUser: getUser,
  myNodes: myNodes,
  myStat: myStat,
  revOf: revOf,
  addRevision: addRevision,
  nextStatus: function (st) {
    return NEXT[st] || 'doing';
  },
  stText: function (st) {
    return ST_TEXT[st] || st;
  }
};
