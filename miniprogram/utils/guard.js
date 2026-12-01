/* 角色守卫：入口按职责开放，无权限时不硬拦页面，但要提示"这件事归谁"。
 * 与网页端保持同一套规则：这里不再提供"一键切换身份"，切换必须去登录页验证本人密码，
 * 否则小程序会变成绕过密码的旁路（网页端点无权限只会提示归谁负责）。
 */

var store = require('./store.js');

function actText(act) {
  var c = store.capsDef && store.capsDef[act];
  return c ? c.label : act;
}

function guard(act, onOk) {
  var r = store.canDo(act);
  if (r.ok) {
    onOk();
    return true;
  }
  var me = store.getUser();
  var target = store.personName(r.ids[0]);
  wx.showModal({
    title: '「' + actText(act) + '」由' + r.text + '负责',
    content: '当前身份是' + me.name + '，没有这项权限。要以' + target + '的身份操作，请到登录页输入本人密码后进入。',
    confirmText: '去登录',
    cancelText: '知道了',
    success: function (res) {
      if (res.confirm) wx.navigateTo({ url: '/pages/login/login' });
    }
  });
  return false;
}

/* 只标注、不阻断：给按钮挂上"归谁"的灰字提示用 */
function hint(act) {
  var r = store.canDo(act);
  return r.ok ? '' : '仅' + r.text;
}

module.exports = {
  guard: guard,
  hint: hint,
  actText: actText
};
