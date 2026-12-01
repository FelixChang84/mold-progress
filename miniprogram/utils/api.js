/* 云接口：小程序侧的薄封装
 *
 * 与网页共用同一个 Worker（https://jofuki.ccwu.cc/api），
 * 差别只在凭证形式：网页用 HttpOnly Cookie，小程序没有可靠的 Cookie 罐，
 * 改为登录后拿 sid 存本地、每次请求带 Authorization: Bearer <sid>。
 * sid 就是 sessions 表里的会话串，登出 / 改密 / 停用账号一律立即失效。
 *
 * 供应商维护的权限与"本人密码"校验全在服务端，这里只负责传参，
 * 前端 hideButton 只是体验，不作为安全边界。
 */

var BASE = 'https://jofuki.ccwu.cc/api';
var K_TOKEN = 'mp_api_token';
var K_ME = 'mp_api_me';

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
 * 注意供应商接口的"密码错误"返回 403，不会误触发登录态清除。 */
function req(method, path, data, opt) {
  opt = opt || {};
  return new Promise(function (resolve, reject) {
    var header = { 'Content-Type': 'application/json' };
    var t = token();
    if (t) header.Authorization = 'Bearer ' + t;

    wx.request({
      url: BASE + path,
      method: method,
      data: data || {},
      header: header,
      timeout: opt.timeout || 15000,
      success: function (res) {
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
        if (msg.indexOf('domain') >= 0 || msg.indexOf('合法域名') >= 0) {
          msg = '未配置合法域名，请在小程序后台把 jofuki.ccwu.cc 加入 request 域名';
        }
        reject(new Error(msg));
      }
    });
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

module.exports = {
  BASE: BASE,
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
