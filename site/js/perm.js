/* 角色权限矩阵：把"这件事归谁做"和"这个人能看到多少"分开定义
 *
 * 能力（capability）→ 允许的角色组：
 *   主管 / 设计人员 ：新建模号 + 编辑加工进度 + 标注工序承接方（外发哪家 / 本厂）
 *   文员 / 采购     ：模胚、热流道 + 记录对应加工商
 *   全体成员        ：在模号里新建零件；改名 / 删除要再验本人登录密码
 *   主管 / 设计 / 采购：供应商名录维护（增 / 改 / 删 / 启停），改删需再验本人登录密码
 *   钳工组长        ：更新零件当前所处加工步骤、标记流转
 *   档案登记        ：文员 / 主管
 *
 * 数据范围（scope）→ 能看见哪些模号：
 *   主管、设计、文员、采购：全部模号
 *   钳工、CNC 编程：只看到已进入加工的模号（设计未下发的模号不在其视野内）
 */

var GROUP = {
  tang: 'manager',
  zhang: 'design',
  he: 'design',
  zhangys: 'clerk',
  luo: 'buyer',
  zhu: 'cnc',
  zhou: 'fitter'
};

var GROUP_NAME = {
  manager: '模具主管',
  design: '设计人员',
  clerk: '文员',
  buyer: '采购',
  cnc: 'CNC 编程',
  fitter: '钳工组长',
  guest: '未分配岗位'
};

/* ids 同时给出人名，便于"切换为某某继续"的提示 */
var CAPS = {
  create: {
    ids: ['tang', 'zhang', 'he'], groups: ['manager', 'design'],
    text: '主管 / 设计人员', label: '新建模号', module: '建档'
  },
  delMold: {
    ids: ['tang', 'zhang', 'he'], groups: ['manager', 'design'],
    text: '主管 / 设计人员', label: '删除模号', module: '建档'
  },
  editInfo: {
    ids: ['zhangys', 'tang'], groups: ['clerk', 'manager'],
    text: '文员 / 主管', label: '档案信息登记', module: '档案'
  },
  design: {
    ids: ['zhang', 'he', 'tang'], groups: ['design', 'manager'],
    text: '设计人员 / 主管', label: '设计确认与外发', module: '设计'
  },
  progress: {
    ids: ['tang', 'zhang', 'he'], groups: ['manager', 'design'],
    text: '主管 / 设计人员', label: '编辑加工进度', module: '进度'
  },
  /* 零件工序：主管、设计、钳工都能推进当前步骤 */
  step: {
    ids: ['tang', 'zhang', 'he', 'zhou'], groups: ['manager', 'design', 'fitter'],
    text: '主管 / 设计 / 钳工', label: '更新加工步骤', module: '进度'
  },
  mode: {
    ids: ['tang', 'zhang', 'he'], groups: ['manager', 'design'],
    text: '主管 / 设计人员', label: '标注工序承接方', module: '进度'
  },
  /* 零件与工序：所有岗位都能新建零件，改名 / 删除由服务端再验一次本人登录密码 */
  intake: {
    ids: [], groups: ['manager', 'design', 'clerk', 'buyer', 'cnc', 'fitter'],
    text: '全体成员', label: '新建 / 改删零件', module: '进度'
  },
  assign: {
    ids: ['zhangys', 'luo'], groups: ['clerk', 'buyer'],
    text: '文员 / 采购', label: '供应商分派', module: '供应'
  },
  flow: {
    ids: ['zhou'], groups: ['fitter'],
    text: '钳工组长', label: '标记流转', module: '进度'
  },
  supplier: {
    ids: ['tang', 'zhang', 'he', 'luo'], groups: ['manager', 'design', 'buyer'],
    text: '主管 / 设计 / 采购', label: '供应商名录维护', module: '供应'
  }
};

/* 数据范围：all = 全部模号，working = 仅已进入加工的模号 */
var SCOPE = {
  manager: { molds: 'all', label: '全部模号', short: '全部模号' },
  design: { molds: 'all', label: '全部模号', short: '全部模号' },
  clerk: { molds: 'all', label: '全部模号', short: '全部模号' },
  buyer: { molds: 'all', label: '全部模号', short: '全部模号' },
  cnc: { molds: 'working', label: '仅已下料加工的模号', short: '仅加工中模号' },
  fitter: { molds: 'working', label: '仅已下料加工的模号', short: '仅加工中模号' },
  guest: { molds: 'working', label: '仅已下料加工的模号', short: '仅加工中模号' }
};

function groupOf(userId) {
  return GROUP[userId] || 'guest';
}

/* 运行期注册新成员的岗位组：新增成员不必改源码 */
function registerGroup(userId, g) {
  if (!userId) return;
  GROUP[userId] = GROUP_NAME[g] ? g : 'guest';
}

/* 已注册成员的岗位组，供名额管理页校验 */
function groupList() {
  var out = [];
  Object.keys(GROUP_NAME).forEach(function (g) {
    if (g === 'guest') return;
    out.push({ code: g, name: GROUP_NAME[g] });
  });
  return out;
}

function groupName(g) {
  return GROUP_NAME[g] || '协作成员';
}

function scopeOf(userId) {
  var g = groupOf(userId);
  return SCOPE[g] || SCOPE.manager;
}

/* 当前身份能不能做这件事；act 不存在时放行（纯查看类操作）
 * 先按 person_id 白名单认，再按岗位组兜底 —— 新加成员只注册岗位组即可继承权限
 */
function allows(userId, act) {
  var c = CAPS[act];
  if (!c) return true;
  if (c.ids.indexOf(userId) >= 0) return true;
  var g = groupOf(userId);
  return !!(c.groups && c.groups.indexOf(g) >= 0);
}

/* 当前身份可以做的全部能力，用于「我的 → 权限与范围」清单 */
function capsOf(userId) {
  var on = [];
  var off = [];
  Object.keys(CAPS).forEach(function (k) {
    var c = CAPS[k];
    var row = { key: k, label: c.label, module: c.module, who: c.text };
    if (allows(userId, k)) on.push(row);
    else off.push(row);
  });
  return { on: on, off: off };
}

/* 某套模是否在当前身份的数据范围内。
 * 已进入加工 = 设计已下发或加工段已有进展，避免钳工看到还在画图的模号
 */
function moldInScope(userId, stat) {
  if (!stat) return false;
  if (scopeOf(userId).molds === 'all') return true;
  if (stat.designDone) return true;
  var s4 = stat.stages && stat.stages[3];
  return !!(s4 && s4.pct > 0);
}

module.exports = {
  GROUP: GROUP,
  GROUP_NAME: GROUP_NAME,
  CAPS: CAPS,
  SCOPE: SCOPE,
  groupOf: groupOf,
  registerGroup: registerGroup,
  groupList: groupList,
  groupName: groupName,
  scopeOf: scopeOf,
  allows: allows,
  capsOf: capsOf,
  moldInScope: moldInScope
};
