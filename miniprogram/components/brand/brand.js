/* 品牌条：LOGO + 部门名 + 英文名 + 当前身份
 * 右侧默认显示"当前是谁在看"，身份切换后回到页面会自动刷新，
 * 让"这份数据我能改什么"从第一眼就成立；需要固定文案时用 tag 覆盖。
 */
var store = require('../../utils/store.js');

Component({
  options: {
    addGlobalClass: false
  },

  properties: {
    name: {
      type: String,
      value: '松宝工模部'
    },
    sub: {
      type: String,
      value: 'SUNG POWER TOOLING'
    },
    tag: {
      type: String,
      value: ''
    }
  },

  data: {
    roleTxt: ''
  },

  lifetimes: {
    attached: function () {
      this.sync();
    }
  },

  pageLifetimes: {
    show: function () {
      this.sync();
    }
  },

  methods: {
    sync: function () {
      var u = store.getUser();
      // 右侧显示数据范围而不是角色：角色在页面里已经有，范围才是"我看得到多少"的提示
      this.setData({ roleTxt: (store.scopeOf(u.id) || {}).short || '全部模号' });
    }
  }
});
