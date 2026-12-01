/* 临时 UI 验证（线上 jofuki.ccwu.cc）：供应商权限 / 密码验证 / 品牌回首页
 * 跑完即删 */
import { spawn } from 'node:child_process';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PROF = 'C:\\Users\\Administrator\\AppData\\Local\\Temp\\uiprof-sup';
const PORT = 9333;
const URL0 = 'https://jofuki.ccwu.cc/#supply';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const child = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu',
  '--proxy-server=http://127.0.0.1:7897', '--window-size=1280,900', URL0
], { stdio: 'ignore' });

let ws, msgId = 0;
const pending = new Map();

async function findTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const p = list.find(t => t.type === 'page' && /jofuki/.test(t.url));
      if (p && p.webSocketDebuggerUrl) return p.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(400);
  }
  throw new Error('浏览器未就绪');
}

function send(method, params) {
  return new Promise((res, rej) => {
    const i = ++msgId;
    pending.set(i, (m) => m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error))) : res(m));
    ws.send(JSON.stringify({ id: i, method, params: params || {} }));
  });
}

async function evalJS(expr) {
  const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (m.result && m.result.exceptionDetails) {
    throw new Error('页面异常: ' + JSON.stringify(m.result.exceptionDetails.exception && m.result.exceptionDetails.exception.description || m.result.exceptionDetails.text));
  }
  return m.result && m.result.result ? m.result.result.value : undefined;
}

let pass = 0, fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.log('  ✗', msg, extra === undefined ? '' : JSON.stringify(extra)); }
}

const click = (sel) => evalJS(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return 'nofound';e.click();return 'ok';})()`);
const text = (sel) => evalJS(`(function(){var e=document.querySelector(${JSON.stringify(sel)});return e?e.textContent:'';})()`);
const exists = (sel) => evalJS(`!!document.querySelector(${JSON.stringify(sel)})`);
const cnt = (sel) => evalJS(`document.querySelectorAll(${JSON.stringify(sel)}).length`);

async function waitFor(expr, label, ms = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    let v = false;
    try { v = await evalJS(expr); } catch (e) { v = false; }
    if (v) return true;
    await sleep(200);
  }
  throw new Error('超时等待: ' + label);
}

async function login(uid, pwd) {
  await waitFor(`document.readyState==='complete' && !!document.getElementById('gate')`, '页面加载');
  await waitFor(`!document.getElementById('gate').hidden`, '回到首页');
  await click('#whoSelectBtn');
  await waitFor(`!!document.querySelector('[data-gate-id="${uid}"]')`, '身份出现');
  await click(`[data-gate-id="${uid}"]`);
  await waitFor(`!!document.querySelector('#fPwd')`, '密码框出现');
  await evalJS(`(function(){var e=document.querySelector('#fPwd');e.value=${JSON.stringify(pwd)};return 1;})()`);
  await click('.modal [data-ok]').catch(() => {});
  await evalJS(`(function(){var b=document.querySelector('.modal [data-ok]')||document.querySelector('[data-ok]');if(b)b.click();return 1;})()`);
  await waitFor(`document.getElementById('topbar').style.display!=='none'`, '进入工作台');
  await sleep(1200);
}

async function logout() {
  await evalJS(`store.logout().then(function(){location.reload();})`);
  await sleep(2500);
  await waitFor(`document.readyState==='complete' && !document.getElementById('gate').hidden`, '登出后回首页');
}

async function goSupply() {
  await evalJS(`(function(){var b=document.querySelector('[data-view="supply"]');if(b)b.click();return 1;})()`);
  await sleep(600);
}

(async () => {
  const wsUrl = await findTarget();
  ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  await send('Runtime.enable');

  /* ---------- 1. 主管：权限与密码 ---------- */
  console.log('\n[1] 主管（唐明姚）进入供应页');
  await login('tang', 'sb2026');
  await goSupply();
  ok(await exists('#supSyncBar'), '出现仓库同步状态条');
  const bar = await text('#supSyncBar');
  ok(/已同步|就绪/.test(bar), '状态条文案：' + bar.trim());
  const editBtns = await cnt('[data-action="edit-supplier"]');
  const delBtns = await cnt('[data-action="del-supplier"]');
  ok(editBtns > 0 && editBtns === delBtns, '每行都有编辑/删除按钮：' + editBtns + ' 行');

  console.log('\n[2] 新建一次性测试供应商（避免改动真实数据）');
  await evalJS(`store.addSupplier({name:'UI测试-供应商', cat:'other', lead:2})`);
  await sleep(2000);
  await goSupply();
  const firstId = await evalJS(`(function(){var ls=document.querySelectorAll('[data-action="edit-supplier"]');for(var i=0;i<ls.length;i++){var tr=ls[i].closest('tr');if(tr.textContent.indexOf('UI测试-供应商')>=0)return ls[i].getAttribute('data-id');}return '';})()`);
  ok(!!firstId, '测试供应商已创建：' + firstId);
  await click(`[data-action="edit-supplier"][data-id="${firstId}"]`);
  await waitFor(`!!document.querySelector('#fPwd2')`, '编辑弹窗');
  ok(await exists('.modal #fPwd2'), '弹窗内含本人密码输入框');
  ok(/操作人：唐明姚/.test(await text('.modal .modal-bd')), '弹窗显示操作人');
  await evalJS(`(function(){var b=document.querySelector('.modal [data-ok]');b.click();return 1;})()`);
  await sleep(300);
  ok((await text('#fErr')).includes('请输入你本人的登录密码'), '空密码提示：' + (await text('#fErr')));
  ok(await exists('.modal'), '弹窗未关闭');

  console.log('\n[3] 编辑弹窗 · 错误密码');
  await evalJS(`(function(){document.querySelector('#fPwd2').value='wrongpwd';var b=document.querySelector('.modal [data-ok]');b.click();return 1;})()`);
  await sleep(2200);
  const errTxt = await text('#fErr');
  ok(/密码不正确（还可尝试 \d 次）/.test(errTxt), '错误密码提示：' + errTxt);
  ok(await exists('.modal'), '弹窗仍未关闭');

  console.log('\n[4] 编辑弹窗 · 正确密码（改交期）');
  const before = await evalJS(`document.querySelector('#fLead').value`);
  const nextLead = String(Number(before) + 1);
  await evalJS(`(function(){document.querySelector('#fPwd2').value='sb2026';document.querySelector('#fLead').value=${JSON.stringify(nextLead)};var b=document.querySelector('.modal [data-ok]');b.click();return 1;})()`);
  await waitFor(`!document.querySelector('.modal')`, '编辑保存完成（含仓库同步）', 20000);
  ok(true, '成功后弹窗关闭');
  const toastTxt = await text('#toast');
  ok(/已同步到仓库|已保存/.test(toastTxt), '提示：' + toastTxt.trim());
  const after = await evalJS(`(function(){var b=document.querySelector('[data-action="edit-supplier"][data-id="${firstId}"]');if(!b)return '';var tr=b.closest('tr');return tr.querySelector('td.num').textContent;})()`);
  ok(String(after) === nextLead, '表格交期已更新为 ' + after);

  /* ---------- 5. 删除（同一个一次性测试供应商） ---------- */
  console.log('\n[5] 删除：确认弹窗 + 密码');
  await goSupply(); await sleep(900);
  const delId = firstId;
  await click(`[data-action="del-supplier"][data-id="${delId}"]`);
  await waitFor(`!!document.querySelector('.del-warn')`, '删除确认弹窗');
  ok(/删除后不可恢复/.test(await text('.del-warn')), '删除弹窗有风险提示');
  await evalJS(`(function(){document.querySelector('#fPwd2').value='sb2026';var b=document.querySelector('.modal [data-ok]');b.click();return 1;})()`);
  await waitFor(`!document.querySelector('[data-action="del-supplier"][data-id="${delId}"]')`, '删除完成（含仓库同步）', 20000);
  const stillThere = await evalJS(`!!document.querySelector('[data-action="del-supplier"][data-id="${delId}"]')`);
  ok(!stillThere, '删除后该行已从名单移除');

  /* ---------- 6. 品牌区回首页 ---------- */
  console.log('\n[6] 品牌区点击 → 首页 + 返回按钮');
  await evalJS(`(function(){var b=document.querySelector('.brand');b.click();return 1;})()`);
  await sleep(500);
  ok(await evalJS(`!document.getElementById('gate').hidden`), '已回到身份选择首页');
  ok(await evalJS(`!document.getElementById('gateBack').hidden`), '出现「返回工作台」按钮');
  await click('#gateBack');
  await sleep(500);
  ok(await evalJS(`document.getElementById('gate').hidden`), '点返回直接回工作台');

  /* ---------- 7. 文员只读 ---------- */
  console.log('\n[7] 文员（张银师）：只读');
  await logout();
  await login('zhangys', 'sb2026');
  await goSupply();
  ok((await cnt('[data-action="edit-supplier"]')) === 0, '看不到编辑按钮');
  ok((await cnt('[data-action="del-supplier"]')) === 0, '看不到删除按钮');
  ok((await cnt('[data-action="add-supplier"]')) === 0, '看不到新增按钮');
  ok(!(await exists('#supSyncBar')), '看不到仓库同步状态条');

  await goSupply();
  await sleep(3000);
  const apiDenied = await evalJS(`fetch('/api/supplier/op',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json','X-CSRF-Token':store.getCsrf()},body:JSON.stringify({op:'del',id:'sp-hr',pwd:'sb2026',row_ver:0})}).then(r=>r.json()).then(j=>j.error||'')`);
  ok(/无供应商维护权限/.test(apiDenied), '文员直接调接口被拒：' + apiDenied);

  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
})().catch(e => { console.log('异常：', e.message); fail++; }).finally(async () => {
  try { ws && ws.close(); } catch (e) {}
  try { child.kill('SIGKILL'); } catch (e) {}
  await sleep(300);
  process.exit(fail ? 1 : 0);
});
