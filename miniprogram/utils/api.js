/* 云接口：小程序侧的薄封装
 *
 * 与网页共用同一套 Cloudflare 部署，差别只在凭证形式：
 * 网页用 HttpOnly Cookie，小程序没有可靠的 Cookie 罐，
 * 改为登录后拿 sid 存本地、每次请求带 Authorization: Bearer <sid>。
 * sid 就是 sessions 表里的会话串，登出 / 改密 / 停用账号一律立即失效。
 *
 * 供应商维护的权限与"本人密码"校验全在服务端，这里只负责传参，
 * 前端 hideButton 只是体验，不作为安全边界。
 *
 * 双入口：ccwu.cc 是免费共享后缀，个别运营商（如江西移动）会整段重置；
 * pages.dev 是 Cloudflare 官方域，被针对性拦截的概率低得多。
 * 所以默认走 pages.dev，连不上再自动回退 ccwu.cc，并记住这次能用的那个。
 */

var BASES = [
  'https://mold-progress-12f.pages.dev/api',
  'https://jofuki.ccwu.cc/api'
];
var K_BASE = 'mp_api_base';
var K_TOKEN = 'mp_api_token';
var K_ME = 'mp_api_me';

/* 当前入口：优先复用上次成功的，其次默认第一个（pages.dev） */
var BASE = (function () {
  var s = '';
  try { s = wx.getStorageSync(K_BASE) || ''; } catch (e) {}
  return BASES.indexOf(s) >= 0 ? s : BASES[0];
})();

function remember(b) {
  BASE = b;
  try { wx.setStorageSync(K_BASE, b); } catch (e) {}
}

/* 与 Worker 的 SUP_GROUPS 保持一致：主管 / 设计 / 采购 */
var EDIT_GROUPS = ['manager', 'design', 'buyer'];

function token() {
  try { return wx.getStorageSync(K_TOKEN) || ''; } catch (e) { return ''; }
}

function me() {
  try { return wx.getStorageSync(K_ME) || null; } catch (e) { return null; }
}

function setAuth(sid, who) {
  try {
    if (sid) wx.setStorageSync(K_TOKEN, sid);
    if (who) wx.setStorageSync(K_ME, who);
  } catch (e) {}
}

function clearAuth() {
  try {
    wx.removeStorageSync(K_TOKEN);
    wx.removeStorageSync(K_ME);
  } catch (e) {}
}

function logged() {
  return !!token() && !!me();
}

/* 当前登录人是不是供应商可编辑岗位（主管 / 设计 / 采购） */
function isSupEditor() {
  var m = me();
  return !!(m && EDIT_GROUPS.indexOf(m.grp) >= 0);
}

function groupText(g) {
  return {
    manager: '模具主管', design: '设计人员', buyer: '采购',
    clerk: '文员', cnc: 'CNC 编程', fitter: '钳工组长'
  }[g] || '未分配岗位';
}

/* 统一请求：401 视为会话失效，直接清掉本地凭证让页面回未登录态。
 * 注意供应商接口的"密码错误"返回 403，不会误触发登录态清除。
 *
 * 换入口的规则：只有网络层失败（连不上 / 域名不合法）才换下一个；
 * 业务状态码（401/403/409…）说明服务器已答复，绝不重试。
 * POST 的超时也不重试，避免请求已达服务端却重复提交。 */
function req(method, path, data, opt) {
  opt = opt || {};
  var order = [BASE];
  BASES.forEach(function (b) { if (b !== BASE) order.push(b); });

  return new Promise(function (resolve, reject) {
    (function attempt(i) {
      var base = order[i];
      var header = { 'Content-Type': 'application/json' };
      var t = token();
      if (t) header.Authorization = 'Bearer ' + t;

      wx.request({
        url: base + path,
        method: method,
        data: data || {},
        header: header,
        timeout: opt.timeout || 15000,
        success: function (res) {
          if (base !== BASE) remember(base);
          var b = res.data || {};
          if (res.statusCode === 401 && !opt.keep401) clearAuth();
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300 && b.ok !== false,
            status: res.statusCode,
            data: b
          });
        },
        fail: function (e) {
          var msg = (e && e.errMsg) || '网络异常';
          var noDomain = msg.indexOf('domain') >= 0 || msg.indexOf('合法域名') >= 0;
          var timeout = msg.indexOf('timeout') >= 0;
          /* 还有备用入口，且不是"可能已送达"的 POST 超时 → 换一个再试 */
          if (i + 1 < order.length && !(timeout && method !== 'GET')) {
            attempt(i + 1);
            return;
          }
          if (noDomain) {
            msg = '未配置合法域名，请在小程序后台把 pages.dev 与 ccwu.cc 两个域名加入 request 域名';
          }
          reject(new Error(msg));
        }
      });
    })(0);
  });
}

/* ---------------- 身份 ---------------- */

function roster() {
  return req('GET', '/roster').then(function (r) {
    return (r.data && r.data.members) || [];
  });
}

function login(uid, pwd) {
  return req('POST', '/mp/login', { uid: uid, pwd: pwd }, { keep401: true }).then(function (r) {
    if (!r.ok) throw new Error((r.data && r.data.error) || '登录失败');
    var who = { uid: r.data.uid, name: r.data.name, grp: r.data.grp };
    setAuth(r.data.sid, who);
    return who;
  });
}

function logout() {
  return req('POST', '/logout', {}, { keep401: true }).then(function () {
    clearAuth();
  }, function () {
    clearAuth();
  });
}

/* ---------------- 数据 ---------------- */

function state() {
  return req('GET', '/state').then(function (r) {
    if (!r.ok) throw new Error((r.data && r.data.error) || '读取云端数据失败');
    return { rowVer: r.data.row_ver, data: r.data.data || {} };
  });
}

/* op: add | edit | del
 * add 只需 patch；edit / del 必须带 id 与 pwd（本人登录密码） */
function supOp(op, payload) {
  return req('POST', '/supplier/op', Object.assign({ op: op }, payload || {}));
}

function supSync() {
  return req('GET', '/supplier/sync');
}

function supSyncRetry() {
  return req('POST', '/supplier/sync/retry', {});
}

/* 当前实际在用的入口（可能已被自动回退改过）；排查网络问题时显示用 */
function currentBase() {
  return BASE;
}

module.exports = {
  BASE: BASE,
  BASES: BASES,
  currentBase: currentBase,
  EDIT_GROUPS: EDIT_GROUPS,
  token: token,
  me: me,
  setAuth: setAuth,
  clearAuth: clearAuth,
  logged: logged,
  isSupEditor: isSupEditor,
  groupText: groupText,
  req: req,
  roster: roster,
  login: login,
  logout: logout,
  state: state,
  supOp: supOp,
  supSync: supSync,
  supSyncRetry: supSyncRetry
};
