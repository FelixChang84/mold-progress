/* 角色守卫：入口按职责开放，无权限时不硬拦，而是提示"这件事归谁"并允许一键切换
 * 演示环境里身份是切着看的，拦死会让人以为功能没做；
 * 真机上把「切换并继续」换成申请授权即可，判定逻辑不用改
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
  var target = store.personName(r.ids[0]);
  wx.showModal({
    title: '这项由' + r.text + '负责',
    content: '「' + actText(act) + '」当前身份是' + store.getUser().name + '。切换为' + target + '继续操作？',
    confirmText: '切换并继续',
    cancelText: '取消',
    success: function (res) {
      if (!res.confirm) return;
      store.setUser(r.ids[0]);
      wx.showToast({ title: '已切换为' + target, icon: 'none' });
      onOk();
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
