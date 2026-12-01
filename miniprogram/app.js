const store = require('./utils/store.js');

App({
  globalData: {
    appName: '松宝工模部 · 模号进度',
    authReady: null
  },

  onLaunch: function () {
    // 本地模式：先把本地基线铺好，不涉及任何网络请求
    // store 内部带结构版本号，页面结构升级后旧缓存会自动重建
    store.bootstrap();
    this.authReady = Promise.resolve({ data: null, error: null });
  },

  onShow: function () {
    this.authReady = Promise.resolve({ data: null, error: null });
  }
});
