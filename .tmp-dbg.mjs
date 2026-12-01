import { spawn } from 'node:child_process';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PROF = 'C:\\Users\\Administrator\\AppData\\Local\\Temp\\uiprof-dbg';
const PORT = 9334;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`,
  '--no-first-run', '--disable-gpu', '--proxy-server=http://127.0.0.1:7897', 'https://jofuki.ccwu.cc/#supply'], { stdio: 'ignore' });

let ws, id = 0; const pend = new Map();
async function findTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find(t => t.type === 'page' && /jofuki/.test(t.url));
      if (p) return p.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(400);
  }
  throw new Error('no target');
}
function send(method, params) {
  return new Promise((res, rej) => {
    const i = ++id; pend.set(i, (m) => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m));
    ws.send(JSON.stringify({ id: i, method, params: params || {} }));
  });
}
async function js(expr) {
  const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'ex');
  return m.result.result.value;
}
async function waitFor(expr, ms = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { if (await js(expr)) return true; } catch (e) {} await sleep(200); }
  throw new Error('timeout: ' + expr);
}
const dump = async (tag) => {
  const d = await js(`JSON.stringify({
    modals: Array.from(document.querySelectorAll('.modal')).map(m => (m.querySelector('.modal-hd')||{}).textContent||'?'),
    toast: (document.getElementById('toast')||{}).textContent||'',
    gateHidden: document.getElementById('gate').hidden,
    hasPwd2: !!document.querySelector('#fPwd2'),
    okBtns: Array.from(document.querySelectorAll('[data-ok]')).map(b=>b.textContent+(b.disabled?'(禁用)':''))
  })`);
  console.log(tag, d);
};

(async () => {
  ws = new WebSocket(await findTarget());
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  await send('Runtime.enable');

  await waitFor(`document.readyState==='complete' && document.getElementById('gate') && !document.getElementById('gate').hidden`);
  await js(`document.querySelector('#whoSelectBtn').click()`);
  await waitFor(`!!document.querySelector('[data-gate-id="tang"]')`);
  await js(`document.querySelector('[data-gate-id="tang"]').click()`);
  await waitFor(`!!document.querySelector('#fPwd')`);
  await js(`document.querySelector('#fPwd').value='sb2026'`);
  await js(`document.querySelector('.modal [data-ok]').click()`);
  await waitFor(`document.getElementById('topbar').style.display!=='none'`);
  await sleep(1500);
  await dump('登录后');

  const tmp = await js(`store.addSupplier({name:'DBG测试', cat:'other', lead:2})`);
  console.log('add result', JSON.stringify(tmp));
  await sleep(1500);
  await js(`document.querySelector('[data-view="supply"]').click()`);
  await sleep(700);
  await dump('供应页');

  const sid = await js(`(function(){var ls=document.querySelectorAll('[data-action="edit-supplier"]');for(var i=0;i<ls.length;i++){if(ls[i].closest('tr').textContent.indexOf('DBG测试')>=0)return ls[i].getAttribute('data-id');}return '';})()`);
  console.log('sid', sid);
  await js(`document.querySelector('[data-action="edit-supplier"][data-id="${sid}"]').click()`);
  await waitFor(`!!document.querySelector('#fPwd2')`);
  await dump('编辑弹窗打开');

  // 先错一次
  await js(`document.querySelector('#fPwd2').value='bad';document.querySelector('.modal [data-ok]').click()`);
  await sleep(2000);
  await dump('错密码后');

  // 再对
  await js(`document.querySelector('#fPwd2').value='sb2026';document.querySelector('#fLead').value='5';document.querySelector('.modal [data-ok]').click()`);
  await sleep(1200);
  await dump('正确密码点击后1.2s');
  await sleep(2500);
  await dump('正确密码点击后3.7s');

  const lead = await js(`(function(){var b=document.querySelector('[data-action="edit-supplier"][data-id="${sid}"]');if(!b)return 'row-missing';return b.closest('tr').querySelector('td.num').textContent;})()`);
  console.log('表格交期', lead);

  // 清理
  const del = await js(`store.supplierOp('del','${sid}',null,'sb2026')`);
  console.log('cleanup', JSON.stringify(del));
})().catch(e => console.log('ERR', e.message)).finally(async () => {
  try { ws.close(); } catch (e) {}
  try { child.kill('SIGKILL'); } catch (e) {}
  await sleep(300); process.exit(0);
});
