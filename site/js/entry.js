/* 浏览器环境入口：wx 适配层 + 加载业务模块，暴露 window.store */
(function () {
  if (typeof window === 'undefined') return;

  // ---- wx shim：把小程序存储 API 映射到 localStorage ----
  if (!window.wx) window.wx = {};
  window.wx.getStorageSync = function (k) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : ''; } catch (e) { return ''; }
  };
  window.wx.setStorageSync = function (k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  };
  window.wx.removeStorageSync = function (k) {
    try { localStorage.removeItem(k); } catch (e) {}
  };
  window.wx.showToast = function (o) {
    try { window.dispatchEvent(new CustomEvent('app-toast', { detail: o })); } catch (e) {}
  };
  window.wx.showModal = function () {};
  window.wx.navigateTo = function () {};
  window.wx.switchTab = function () {};
  window.wx.setClipboardData = function () {};
  window.wx.getSystemInfoSync = function () { return { windowWidth: 375 }; };

  // ---- 加载业务模块 ----
  var store = require('./store.js');
  window.store = store;
})();
