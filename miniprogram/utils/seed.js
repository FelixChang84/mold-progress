/* 基线数据：15 套模 / 7 人 / 3 类供应对象 / 零件 7 道工序
 *
 * 分类逻辑（本次重构的核心）：
 *   供应对象统一为三类并列 —— 模胚、热流道、零件
 *   · 模胚、热流道：整体外发，供应商做好后交付，按 4 个交付节点跟
 *   · 零件：分「本厂自加工」「外发加工」两类，每件走 7 道工序
 *
 * 工序顺序：钻孔 → 车床 → CNC → 铜公放电 → 慢走丝 → 快走丝 → 钳工装配
 * 每道工序单独标承接方（本厂 / 外发供应商）
 *
 * 角色流程：模具主管建号开工 → 设计图纸 → 文员报价并确认外发工序 → 加工 → 钳工装配 → 试模
 */

var PEOPLE = [
  { id: 'tang', name: '唐明姚', role: '模具主管', duty: '建新模号 · 确认开工 · 审批外发 · 放试模', color: '#1B5FBE', stage: 'S1' },
  { id: 'zhang', name: '张福辉', role: '设计组长', duty: '结构方案 · 审图签署 · 热流道点位', color: '#6E56CF', stage: 'S2' },
  { id: 'he', name: '何家俊', role: '设计助理', duty: '拆图 · BOM · 图纸下发', color: '#8E74D8', stage: 'S2' },
  { id: 'zhangys', name: '张玉诗', role: '文员', duty: '采购报价 · 确认哪些工序外发 · 台账', color: '#2C7F9E', stage: 'S3' },
  { id: 'luo', name: '罗丽青', role: '采购', duty: '外发下单 · 到货跟催 · 对账', color: '#12876A', stage: 'S3' },
  { id: 'zhu', name: '朱超', role: 'CNC编程', duty: '工艺路线 · 程式 · 铜公电极', color: '#B8791F', stage: 'S4' },
  { id: 'zhou', name: '周奇', role: '钳工组长', duty: '全流程跟踪 · 钳工装配 · 试模整改', color: '#C0562A', stage: 'S4' }
];

var PEOPLE_MAP = {};
PEOPLE.forEach(function (p) {
  PEOPLE_MAP[p.id] = p;
});

/* 协作名额：默认 8 人（内置 7 人 + 1 个空位）
 * 运行期可在「我的 → 协作成员」里改，值存在本地，改完立即生效
 */
var QUOTA = 8;

/* 新增成员时可选的岗位组，与 perm.js 的 GROUP_NAME 对应 */
var GROUPS = [
  { code: 'manager', name: '模具主管' },
  { code: 'design', name: '设计人员' },
  { code: 'clerk', name: '文员' },
  { code: 'buyer', name: '采购' },
  { code: 'fitter', name: '钳工组长' },
  { code: 'cnc', name: 'CNC 编程' }
];

/* 六段主流程：每段绑定一个主责角色，界面按此顺序呈现 */
var STAGES = [
  { code: 'S1', name: '建档开工', role: '模具主管', owner: 'tang', hint: '建模号 · 定 T0 · 确认开工' },
  { code: 'S2', name: '设计图纸', role: '设计组', owner: 'zhang', hint: '结构方案 · 3D · 2D · 审图下发' },
  { code: 'S3', name: '报价定外发', role: '文员 · 采购', owner: 'zhangys', hint: '采购报价 · 确认哪些工序外发' },
  { code: 'S4', name: '加工执行', role: '本厂 + 外发', owner: 'zhou', hint: '钻孔 · 车床 · CNC · 放电 · 线割' },
  { code: 'S5', name: '钳工装配', role: '钳工组长', owner: 'zhou', hint: '配模 · 合模 · 飞模' },
  { code: 'S6', name: '试模交付', role: '模具主管', owner: 'tang', hint: 'T0 试模 · 整改闭环' }
];

/* 零件 7 道工序：kind 只是默认承接倾向，实际以 state 里每条工序的 mode 为准 */
var PROC = [
  { code: 'Z1', name: '钻孔', short: '钻孔', w: 1.0, kind: 'own', owner: 'zhou', off: 0 },
  { code: 'Z2', name: '车床', short: '车床', w: 1.5, kind: 'own', owner: 'zhou', off: 2 },
  { code: 'Z3', name: 'CNC', short: 'CNC', w: 3.0, kind: 'own', owner: 'zhu', off: 4 },
  { code: 'Z4', name: '铜公放电', short: '放电', w: 2.6, kind: 'own', owner: 'zhu', off: 7 },
  { code: 'Z5', name: '慢走丝', short: '慢丝', w: 2.2, kind: 'out', owner: 'luo', off: 9 },
  { code: 'Z6', name: '快走丝', short: '快丝', w: 1.6, kind: 'out', owner: 'luo', off: 11 },
  { code: 'Z7', name: '钳工装配', short: '装配', w: 2.5, kind: 'own', owner: 'zhou', off: 14 }
];

var PROC_MAP = {};
PROC.forEach(function (p) {
  PROC_MAP[p.code] = p;
});

/* 设计图纸阶段 4 个节点 */
var DESIGN = [
  { code: 'D1', name: '结构方案 · 进胶点确认', short: '结构方案', owner: 'zhang', off: 1, out: '方案图 · 点位图' },
  { code: 'D2', name: '3D 分模设计', short: '3D 分模', owner: 'he', off: 4, out: '3D 图档' },
  { code: 'D3', name: '2D 出图', short: '2D 出图', owner: 'he', off: 8, out: '2D 零件图' },
  { code: 'D4', name: '审图签署 · 图纸下发', short: '审图下发', owner: 'zhang', off: 12, out: '签署版图纸' }
];

/* 模胚 / 热流道：整体外发，只跟 4 个交付节点，不拆工序 */
var BASE_NODES = [
  { code: 'B1', name: '外发下单', owner: 'luo', off: 10 },
  { code: 'B2', name: '供应商制造', owner: 'luo', off: 12 },
  { code: 'B3', name: '回厂到货', owner: 'zhou', off: 26 },
  { code: 'B4', name: '回厂验收', owner: 'zhou', off: 28 }
];

var HR_NODES = [
  { code: 'H1', name: '选型 · 点位确认', owner: 'zhang', off: 11 },
  { code: 'H2', name: '外发下单', owner: 'luo', off: 13 },
  { code: 'H3', name: '制造交付', owner: 'luo', off: 26 },
  { code: 'H4', name: '到货试压验收', owner: 'zhou', off: 30 }
];

var TRIAL_NODES = [
  { code: 'T1', name: 'T0 试模', owner: 'tang', off: 52 },
  { code: 'T2', name: '整改 · 闭环', owner: 'zhou', off: 56 }
];

/* 模号类型名（兼容页面引用） */
var TPL_NAME = { A: '新开模', B: '外发开模', C: '共用改制' };

/* 供应商类别：录入时的下拉按类别过滤，避免在模胚供应商里挑到蚀纹厂 */
var CATS = [
  { code: 'base', name: '模胚' },
  { code: 'hr', name: '热流道' },
  { code: 'design', name: '设计外发' },
  { code: 'wire', name: '线切割' },
  { code: 'cnc', name: 'CNC / 放电' },
  { code: 'mold', name: '整模外发' },
  { code: 'steel', name: '钢材' },
  { code: 'std', name: '标准件' },
  { code: 'heat', name: '热处理' },
  { code: 'drill', name: '钻孔' },
  { code: 'etch', name: '蚀纹' },
  { code: 'other', name: '其他外协' }
];

var CAT_NAME = {};
CATS.forEach(function (c) {
  CAT_NAME[c.code] = c.name;
});

/* 供应商名录：录入模胚 / 热流道 / 零件加工项时从这里下拉选择 */
/* 供应商名录：录入模胚 / 热流道 / 零件加工项时从这里下拉选择
 * email / addr 为后加字段，老数据没有时按空串处理
 */
var SUPPLIER_LIST = [
  { id: 'sp-base', name: '金锐模胚', short: '金锐', cat: 'base', contact: '', phone: '', email: '3770636941@qq.com', addr: '', lead: 25, on: true },
  { id: 'sp-base2', name: '欧佑模架', short: '欧佑', cat: 'base', contact: '', phone: '', email: 'zsg111@dgoymp.com', addr: '', lead: 20, on: true },
  { id: 'sp-hr', name: '金鸿热流道', short: '金鸿', cat: 'hr', contact: '', phone: '', email: 'jinhonghr168@163.com', addr: '', lead: 22, on: true },
  { id: 'sp-ds', name: '戴祖迪', short: '戴祖迪', cat: 'design', contact: '', phone: '', email: '', addr: '', lead: 12, on: true },
  { id: 'sp-ds2', name: '王永生', short: '王永生', cat: 'design', contact: '', phone: '', email: '', addr: '', lead: 15, on: true },
  { id: 'sp-wire', name: '天贤精密组件', short: '天贤', cat: 'wire', contact: '', phone: '', email: 'zh6868qi@126.com', addr: '', lead: 3, on: true },
  { id: 'sp-wire2', name: '铭捷慢走丝', short: '铭捷', cat: 'wire', contact: '', phone: '', email: '1771167388@qq.com', addr: '', lead: 4, on: true },
  { id: 'sp-wire3', name: '松宝线割', short: '松宝', cat: 'wire', contact: '', phone: '', email: 'tengfei16888@163.com', addr: '', lead: 3, on: true },
  { id: 'sp-cnc', name: '新铭杰', short: '新铭杰', cat: 'cnc', contact: '', phone: '', email: 'mingyuejm@126.com', addr: '', lead: 5, on: true },
  { id: 'sp-cnc2', name: '铭富新', short: '铭富新', cat: 'cnc', contact: '', phone: '', email: 'mfh81111930@126.com', addr: '', lead: 6, on: true },
  { id: 'sp-cnc3', name: '天贤精密组件', short: '天贤', cat: 'cnc', contact: '', phone: '', email: 'zh6868qi@126.com', addr: '', lead: 4, on: true },
  { id: 'sp-mold', name: '新铭杰', short: '新铭杰', cat: 'mold', contact: '', phone: '', email: 'mingyuejm@126.com', addr: '', lead: 45, on: true },
  { id: 'sp-mold2', name: '铭富新', short: '铭富新', cat: 'mold', contact: '', phone: '', email: 'mfh81111930@126.com', addr: '', lead: 50, on: true },
  { id: 'sp-mold3', name: '天贤精密组件', short: '天贤', cat: 'mold', contact: '', phone: '', email: 'zh6868qi@126.com', addr: '', lead: 40, on: true },
  { id: 'sp-steel', name: '富兴', short: '富兴', cat: 'steel', contact: '', phone: '', email: '', addr: '', lead: 7, on: true },
  { id: 'sp-std', name: '燕秀', short: '燕秀', cat: 'std', contact: '', phone: '', email: '', addr: '', lead: 5, on: true },
  { id: 'sp-heat', name: '富兴', short: '富兴', cat: 'heat', contact: '', phone: '', email: '', addr: '', lead: 4, on: true },
  { id: 'sp-drill', name: '腾鑫深孔钻', short: '腾鑫', cat: 'drill', contact: '', phone: '', email: '', addr: '', lead: 3, on: true },
  { id: 'sp-etch', name: '蚀纹', short: '蚀纹', cat: 'etch', contact: '', phone: '', email: '', addr: '', lead: 6, on: true }
];

/* 常用供应商快捷引用（沿用原有字段名，页面不必改） */
var SUPPLIERS = {
  base: { id: 'sp-base', name: '金锐模胚', short: '金锐' },
  hr: { id: 'sp-hr', name: '金鸿热流道', short: '金鸿' },
  wire: { id: 'sp-wire', name: '天贤精密组件', short: '天贤' },
  cnc: { id: 'sp-cnc', name: '新铭杰', short: '新铭杰' },
  mold: { id: 'sp-mold', name: '新铭杰', short: '新铭杰' }
};

/* 每道工序默认找哪类供应商（下拉时按此过滤，仍可手动改选其它类） */
var PROC_SUP_CAT = {
  Z1: ['drill', 'cnc', 'other'],
  Z2: ['cnc', 'other'],
  Z3: ['cnc'],
  Z4: ['cnc'],
  Z5: ['wire'],
  Z6: ['wire'],
  Z7: ['other']
};

/* 新的可建模号：类型 + 穴数选项 */
var CAV_OPTIONS = ['1×2', '1×4', '1×8'];
var BASE_OPTIONS = ['2530', '3035', '3540', '4045'];
var MAT_OPTIONS = ['ABS', 'PP', 'PE', 'POM', 'PC', 'PA', 'PMMA'];

/* 15 套模：start 开工日，base 模胚规格，hr 是否配热流道 */
var MOLDS = [
  { no: 'SP26128', part: '上盖浴具', prod: 'DM1390', mat: 'ABS', cav: '1×2', tpl: 'C', start: '2026-10-25', base: '2530', hr: false, note: '共用 SP26106/107 模胚，前模镶件与 SP26097 通用' },
  { no: 'SP26129', part: '上盖', prod: 'DF288', mat: 'ABS', cav: '1×8', tpl: 'B', start: '2026-10-25', base: '3540', hr: true, note: '外发开模，热流道随模由外发厂配套' },
  { no: 'SP26130', part: '密封盖', prod: 'DF288', mat: 'PE', cav: '1×8', tpl: 'C', start: '2026-11-08', base: '3540', hr: true, note: '共用 SP26110 模胚' },
  { no: 'SP26131', part: '中束外壳', prod: 'DF288', mat: 'PP', cav: '1×8', tpl: 'A', start: '2026-11-08', base: '3540', hr: true, note: '新开模，8 点针阀进胶' },
  { no: 'SP26132', part: '螺杆料杯', prod: 'DF288', mat: 'POM', cav: '1×8', tpl: 'A', start: '2026-11-08', base: '3540', hr: true, note: '新开模' },
  { no: 'SP26133', part: '料杯推板', prod: 'DF288', mat: 'PP', cav: '1×8', tpl: 'A', start: '2026-11-08', base: '3540', hr: true, note: '新开模' },
  { no: 'SP26134', part: '旋转底座', prod: 'DF288', mat: 'PP', cav: '1×8', tpl: 'A', start: '2026-11-08', base: '3540', hr: true, note: '新开模' },
  { no: 'SP26135', part: '下底', prod: 'DF288', mat: 'ABS', cav: '1×8', tpl: 'B', start: '2026-10-27', base: '3540', hr: true, note: '外发开模；热流道点位待客户确认，整条热流道已挂起' },
  { no: 'SP26136', part: '下底浴具', prod: 'DM1284', mat: 'ABS', cav: '1×2', tpl: 'C', start: '2026-10-26', base: '2530', hr: false, note: '共用 SP26128 模胚' },
  { no: 'SP26137', part: '十字面板', prod: 'DZ18080', mat: 'ABS', cav: '1×4', tpl: 'A', start: '2026-11-18', base: '3035', hr: false, note: '新开模' },
  { no: 'SP26138', part: '十字底板', prod: 'DZ18080', mat: 'ABS', cav: '1×4', tpl: 'A', start: '2026-11-18', base: '3035', hr: false, note: '新开模' },
  { no: 'SP26139', part: 'T字面板', prod: 'DZ18081', mat: 'ABS', cav: '1×4', tpl: 'A', start: '2026-11-18', base: '3035', hr: false, note: '新开模' },
  { no: 'SP26140', part: 'T字底板', prod: 'DZ18081', mat: 'ABS', cav: '1×4', tpl: 'A', start: '2026-11-18', base: '3035', hr: false, note: '新开模' },
  { no: 'SP26141', part: 'L字面板', prod: 'DZ18082', mat: 'ABS', cav: '1×4', tpl: 'A', start: '2026-11-18', base: '3035', hr: false, note: '新开模' },
  { no: 'SP26142', part: 'L字底板', prod: 'DZ18082', mat: 'ABS', cav: '1×4', tpl: 'A', start: '2026-11-18', base: '3035', hr: false, note: '新开模' }
];

/* 零件清单：按穴数决定件数，按模板决定承接方式
 * B 类（外发开模）整模外发，全部工序在外发厂
 * A/C 类型腔、型芯本厂做，行位/斜顶/镶件外发
 */
function partsOf(mold) {
  var names;
  if (mold.cav === '1×8') names = ['型腔', '型芯', '行位', '斜顶', '镶件'];
  else if (mold.cav === '1×4') names = ['型腔', '型芯', '行位', '镶件'];
  else names = ['型腔', '型芯', '镶件'];

  return names.map(function (n, i) {
    var out;
    if (mold.tpl === 'B') out = true;
    else out = (n === '行位' || n === '斜顶' || n === '镶件');
    return {
      name: n,
      key: mold.no + '|' + n,
      idx: i,
      off: i * 2,
      mode: out ? 'out' : 'own',
      modeText: out ? '外发加工' : '本厂自加工',
      sup: mold.tpl === 'B' ? SUPPLIERS.mold : SUPPLIERS.cnc,
      keyPart: (n === '型腔' || n === '型芯')
    };
  });
}

module.exports = {
  PEOPLE: PEOPLE,
  PEOPLE_MAP: PEOPLE_MAP,
  QUOTA: QUOTA,
  GROUPS: GROUPS,
  STAGES: STAGES,
  PROC: PROC,
  PROC_MAP: PROC_MAP,
  DESIGN: DESIGN,
  BASE_NODES: BASE_NODES,
  HR_NODES: HR_NODES,
  TRIAL_NODES: TRIAL_NODES,
  SUPPLIERS: SUPPLIERS,
  SUPPLIER_LIST: SUPPLIER_LIST,
  CATS: CATS,
  CAT_NAME: CAT_NAME,
  PROC_SUP_CAT: PROC_SUP_CAT,
  CAV_OPTIONS: CAV_OPTIONS,
  BASE_OPTIONS: BASE_OPTIONS,
  MAT_OPTIONS: MAT_OPTIONS,
  TPL_NAME: TPL_NAME,
  MOLDS: MOLDS,
  partsOf: partsOf
};
