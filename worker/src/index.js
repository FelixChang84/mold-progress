/**
 * 松宝工模部 · 模号进度协同 —— 后端 API
 * Cloudflare Worker + D1
 *
 * 鉴权模型（v3：HttpOnly Cookie 会话 + CSRF 三重防护）
 *
 *   凭证不再放在 JS 能读到的地方：
 *     - 登录成功后下发 __Host-wb_sid（HttpOnly + Secure + SameSite=Strict），
 *       页面脚本读不到、偷不走；XSS 也拿不到会话凭证。
 *     - 会话状态全部在服务端 sessions 表：sid 只是随机的 32 字节，不可伪造、
 *       可随时吊销（登出 / 改密 / 停用账号立即生效）。
 *     - 另发一个 __Host-wb_csrf（不带 HttpOnly，JS 可读）做双提交校验，
 *       攻击者能自动带上 cookie，但读不到这个值，写请求就过不去。
 *
 *   写请求三重校验（任一不满足即 403）：
 *     1. Sec-Fetch-Site 必须是 same-origin（现代浏览器强制携带）
 *     2. Origin / Referer 必须命中白名单
 *     3. X-CSRF-Token 必须与会话内绑定的 csrf 一致（定长比较）
 *
 *   同源部署：前端页面通过 Cloudflare Pages Functions 把 /api/* 反代到本 Worker，
 *   浏览器视角与页面完全同源，不涉及第三方 Cookie，Safari / Firefox / 微信内置
 *   浏览器都不会因为拦截第三方 Cookie 而登录失败。
 *
 * 端点
 *   GET  /api/health          公开，健康检查
 *   GET  /api/roster          公开，仅 uid + 姓名 + 岗位（供首页身份下拉）
 *   POST /api/login           公开，{ uid, pwd } → 下发会话 cookie
 *   POST /api/logout          需会话，吊销当前会话并清 cookie
 *   GET  /api/whoami          需会话，返回当前身份
 *   GET  /api/state           需会话
 *   POST /api/commit          需会话 + CSRF
 *   POST /api/pwd             需会话 + CSRF，改自己的密码
 *   GET  /api/accounts        需会话，成员列表（不含哈希）
 *   POST /api/accounts        需会话 + CSRF + 管理权限，新建成员
 *   POST /api/accounts/pwd    需会话 + CSRF + 管理权限，重置他人密码
 *   POST /api/accounts/off    需会话 + CSRF + 管理权限，停用账号
 */

const ALLOWED_ORIGINS = [
  'https://jofuki.ccwu.cc',
  'https://mold-progress-12f.pages.dev',
  // 本地开发（wrangler dev / 静态预览）
  'http://127.0.0.1:8321', 'http://localhost:8321',
  'http://127.0.0.1:8787', 'http://localhost:8787',
  'http://127.0.0.1:8788', 'http://localhost:8788',
];

const SESSION_TTL = 7 * 24 * 3600;          // 会话有效期 7 天
const SESSION_RENEW_AT = 3 * 24 * 3600;     // 剩余不足 3 天时懒续期，避免频繁写库
const PBKDF2_ITER = 100000;                 // Cloudflare 生产环境硬上限 100000，别再调高
const MAX_FAIL = 5;                         // 连续失败次数上限
const LOCK_MS = 15 * 60 * 1000;             // 锁定时长 15 分钟
const MIN_PWD = 4;
const MAX_PWD = 32;
const MAX_SESSIONS_PER_USER = 10;           // 单账号最多保留的活跃会话数

const MANAGE_GROUPS = ['manager', 'design'];

/* ---------------- 编码 / 加密工具 ---------------- */

const enc = new TextEncoder();

function b64u(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64uDec(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function randB64u(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return b64u(a);
}

/** PBKDF2-SHA256 → base64url 摘要 */
async function hashPwd(pwd, saltB64, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pwd)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: b64uDec(saltB64), iterations: iter || PBKDF2_ITER, hash: 'SHA-256' },
    key,
    256
  );
  return b64u(bits);
}

/** 定长比较，避免时序侧信道 */
function safeEqual(a, b) {
  const x = String(a), y = String(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function isManager(grp) { return MANAGE_GROUPS.indexOf(grp) >= 0; }

function isAllowedOrigin(o) {
  if (!o) return false;
  if (ALLOWED_ORIGINS.indexOf(o) >= 0) return true;
  // 分支 / 预览部署域，形如 <hash>.mold-progress-12f.pages.dev
  return /^https:\/\/[a-z0-9-]+\.mold-progress-12f\.pages\.dev$/.test(o);
}

/* ---------------- Cookie ---------------- */

/**
 * https 下用 __Host- 前缀：浏览器会强制要求 Secure + Path=/ + 无 Domain，
 * 因此子域（这里是共享的 ccwu.cc 下别人的子域）无法写入同名 cookie 来覆盖或
 * 伪造我们的会话，这是共享二级域名场景下很关键的一道保护。
 * 本地 http 开发时浏览器不认 __Host-，自动降级为无前缀名。
 */
function cookieNames(isHttps) {
  return isHttps
    ? { sid: '__Host-wb_sid', csrf: '__Host-wb_csrf' }
    : { sid: 'wb_sid', csrf: 'wb_csrf' };
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  header.split(';').forEach(function (part) {
    const i = part.indexOf('=');
    if (i < 0) return;
    const k = part.slice(0, i).trim();
    if (!k) return;
    let v = part.slice(i + 1).trim();
    if (v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') v = v.slice(1, -1);
    try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
  });
  return out;
}

function cookieStr(name, value, maxAge, httpOnly, secure) {
  let s = name + '=' + value + '; Path=/; Max-Age=' + maxAge + '; SameSite=Strict';
  if (httpOnly) s += '; HttpOnly';
  if (secure) s += '; Secure';
  return s;
}

/* ---------------- 会话 ---------------- */

/**
 * 从 cookie 读 sid，回库取会话 + 账号状态。
 * 账号被停用或会话过期都会顺手删掉，避免脏数据堆积。
 */
async function loadSession(env, request, isHttps) {
  const names = cookieNames(isHttps);
  const cookies = parseCookies(request.headers.get('Cookie'));
  const sid = cookies[names.sid];
  if (!sid || sid.length < 20) return null;

  const row = await env.DB.prepare(
    'SELECT s.sid, s.uid, s.csrf, s.iat, s.last, s.exp, a.name, a.grp, a.active ' +
    'FROM sessions s JOIN accounts a ON a.uid = s.uid WHERE s.sid = ?'
  ).bind(sid).first();

  if (!row) return null;
  const now = Math.floor(Date.now() / 1000);
  if (Number(row.exp) <= now || row.active !== 1) {
    await env.DB.prepare('DELETE FROM sessions WHERE sid = ?').bind(sid).run();
    return null;
  }
  return row;
}

/** 剩余有效期不足阈值时延长，并把新的 Max-Age 重新下发 */
async function touchSession(env, row, isHttps) {
  const now = Math.floor(Date.now() / 1000);
  const exp = Number(row.exp);
  if (exp - now > SESSION_RENEW_AT) return null;
  const next = now + SESSION_TTL;
  await env.DB.prepare('UPDATE sessions SET last = ?, exp = ? WHERE sid = ?')
    .bind(now, next, row.sid).run();
  const names = cookieNames(isHttps);
  return cookieStr(names.sid, row.sid, SESSION_TTL, true, isHttps);
}

/** 清掉某账号的会话；keepSid 用于"改密后踢掉其他设备但保留当前这台" */
async function dropSessions(env, uid, keepSid) {
  if (keepSid) {
    await env.DB.prepare('DELETE FROM sessions WHERE uid = ? AND sid != ?').bind(uid, keepSid).run();
  } else {
    await env.DB.prepare('DELETE FROM sessions WHERE uid = ?').bind(uid).run();
  }
}

/* ---------------- CSRF ---------------- */

/**
 * 写请求三重校验。返回错误文案或 null。
 *   sess 为空说明是登录等未认证端点，此时只做来源校验（挡登录 CSRF）。
 */
function csrfCheck(request, sess) {
  const m = request.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return null;

  // 1) 现代浏览器对同源 fetch 标 same-origin，跨站标 cross-site；浏览器不允许页面伪造此头
  const sfs = (request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  if (sfs && sfs !== 'same-origin' && sfs !== 'none') {
    return '跨站请求已被拒绝';
  }

  // 2) 来源校验。跨站表单 / fetch 一定带 Origin；老浏览器退化为看 Referer
  const origin = request.headers.get('Origin');
  if (origin) {
    if (!isAllowedOrigin(origin)) return '请求来源不被允许';
  } else {
    const ref = request.headers.get('Referer');
    if (ref) {
      let ro = '';
      try { ro = new URL(ref).origin; } catch (e) { ro = ''; }
      if (!isAllowedOrigin(ro)) return '请求来源不被允许';
    }
    // 既无 Origin 也无 Referer：非浏览器客户端（curl / 脚本）。
    // 它拿不到 HttpOnly cookie，走到这里只能是无会话请求，后续会 401；
    // 真持有 cookie 的话下面还要过 CSRF token 那关。
  }

  // 3) 双提交 token：存在会话时必须带对
  if (sess) {
    const t = request.headers.get('X-CSRF-Token') || '';
    if (!safeEqual(t, sess.csrf)) return 'CSRF 校验失败，请刷新页面';
  }
  return null;
}

/* ---------------- 业务权限守卫 ---------------- */

/* token 只证明"你是谁"，这里再判"你能不能动这个"。
 * 前端权限矩阵可被改包绕过，所以关键动作必须在服务端再判一次。
 *   - 新增 / 删除模号：仅主管、设计人员
 *   - 删除是靠 moldDel 打标记（内置模号）或从 molds 里移除（自建模号），两种都要拦
 */
function guardCommit(who, prev, next) {
  const p = prev || {};
  const n = next || {};

  const prevNos = new Set((p.molds || []).map(m => m && m.no).filter(Boolean));
  const nextNos = new Set((n.molds || []).map(m => m && m.no).filter(Boolean));

  const added = [...nextNos].filter(x => !prevNos.has(x));
  const removed = [...prevNos].filter(x => !nextNos.has(x));

  const prevDel = p.moldDel || {};
  const nextDel = n.moldDel || {};
  const newlyDeleted = Object.keys(nextDel).filter(k => nextDel[k] && !prevDel[k]);

  if (added.length || removed.length || newlyDeleted.length) {
    if (!isManager(who.grp)) {
      return '当前岗位无权新增或删除模号（仅主管 / 设计人员）';
    }
  }
  return null;
}

/* ---------------- 数据访问 ---------------- */

async function getState(env) {
  const row = await env.DB.prepare('SELECT data, row_ver FROM app_state WHERE id = 1').first();
  if (!row) return { data: null, row_ver: 0 };
  let data = null;
  try { data = JSON.parse(row.data); } catch (e) { data = null; }
  return { data, row_ver: row.row_ver };
}

async function getConflict(env) {
  const s = await getState(env);
  return { ok: false, conflict: true, current: s };
}

async function commit(env, data, rowVer) {
  const jsonStr = JSON.stringify(data);
  const now = new Date().toISOString();

  if (rowVer === 0) {
    try {
      await env.DB.prepare('INSERT INTO app_state (id, data, row_ver, updated_at) VALUES (1, ?, 1, ?)')
        .bind(jsonStr, now).run();
      return { ok: true, row_ver: 1 };
    } catch (e) {
      return getConflict(env);
    }
  }

  const res = await env.DB.prepare(
    'UPDATE app_state SET data = ?, row_ver = row_ver + 1, updated_at = ? WHERE id = 1 AND row_ver = ?'
  ).bind(jsonStr, now, rowVer).run();

  if (res.meta && res.meta.changes === 1) return { ok: true, row_ver: rowVer + 1 };
  return getConflict(env);
}

async function findAccount(env, uid) {
  return env.DB.prepare('SELECT * FROM accounts WHERE uid = ?').bind(uid).first();
}

async function listRoster(env) {
  const r = await env.DB.prepare('SELECT uid, name, grp FROM accounts WHERE active = 1 ORDER BY rowid').all();
  return (r.results || []).map(x => ({ id: x.uid, name: x.name, grp: x.grp }));
}

/* ---------------- 入口 ---------------- */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isHttps = url.protocol === 'https:';
    const names = cookieNames(isHttps);
    const jar = [];            // 本次响应要下发的 Set-Cookie（可能多条）
    const method = request.method;
    const path = url.pathname;

    /* ---- 响应构造：统一带上安全头、CORS（同源时其实用不上，跨源调试时有用） ---- */

    const origin = request.headers.get('Origin') || '';
    const corsOk = isAllowedOrigin(origin);

    function reply(data, status, extraHeaders) {
      const h = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
      });
      if (origin && corsOk) {
        h.set('Access-Control-Allow-Origin', origin);
        h.set('Access-Control-Allow-Credentials', 'true');
        h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        h.set('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
        h.set('Vary', 'Origin');
      }
      if (extraHeaders) Object.keys(extraHeaders).forEach(k => h.set(k, extraHeaders[k]));
      jar.forEach(c => h.append('Set-Cookie', c));
      return new Response(JSON.stringify(data), { status: status || 200, headers: h });
    }

    if (method === 'OPTIONS') {
      const h = new Headers();
      if (origin && corsOk) {
        h.set('Access-Control-Allow-Origin', origin);
        h.set('Access-Control-Allow-Credentials', 'true');
        h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        h.set('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
        h.set('Access-Control-Max-Age', '86400');
        h.set('Vary', 'Origin');
      }
      return new Response(null, { status: 204, headers: h });
    }

    try {
      /* ---- 公开端点 ---- */

      if (method === 'GET' && path === '/api/health') {
        return reply({ ok: true, ts: new Date().toISOString() }, 200);
      }

      if (method === 'GET' && path === '/api/roster') {
        return reply({ ok: true, members: await listRoster(env) }, 200);
      }

      if (method === 'POST' && path === '/api/login') {
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: 'invalid json' }, 400);
        }

        // 登录也要过来源校验，防"诱导受害人登录攻击者账号"的登录 CSRF
        const blocked = csrfCheck(request, null);
        if (blocked) return reply({ ok: false, error: blocked }, 403);

        const uid = String(body.uid || '').trim();
        const pwd = String(body.pwd || '');
        if (!uid || !pwd) return reply({ ok: false, error: '请输入身份与密码' }, 400);

        const acc = await findAccount(env, uid);
        // 账号不存在也走一次哈希，避免用响应时间探测账号是否存在
        if (!acc) {
          await hashPwd(pwd, randB64u(16), PBKDF2_ITER);
          return reply({ ok: false, error: '密码不正确' }, 401);
        }
        if (acc.active !== 1) return reply({ ok: false, error: '该账号已停用' }, 403);

        const nowMs = Date.now();
        if (acc.lock_until && Number(acc.lock_until) > nowMs) {
          const left = Math.ceil((Number(acc.lock_until) - nowMs) / 60000);
          return reply({ ok: false, error: `密码错误次数过多，请 ${left} 分钟后再试` }, 429);
        }

        const got = await hashPwd(pwd, acc.salt, acc.iter || PBKDF2_ITER);
        if (!safeEqual(got, acc.pwd_hash)) {
          const fails = (acc.fail_count || 0) + 1;
          const lockUntil = fails >= MAX_FAIL ? nowMs + LOCK_MS : 0;
          await env.DB.prepare('UPDATE accounts SET fail_count = ?, lock_until = ? WHERE uid = ?')
            .bind(lockUntil ? 0 : fails, lockUntil, uid).run();
          const msg = lockUntil
            ? `密码连续错误 ${MAX_FAIL} 次，账号锁定 15 分钟`
            : `密码不正确（还可尝试 ${MAX_FAIL - fails} 次）`;
          return reply({ ok: false, error: msg, remain: Math.max(0, MAX_FAIL - fails) }, 401);
        }

        if (acc.fail_count || acc.lock_until) {
          await env.DB.prepare('UPDATE accounts SET fail_count = 0, lock_until = 0 WHERE uid = ?').bind(uid).run();
        }

        /* 签发会话：sid 与会话内容全部在服务端，cookie 里只有随机串 */
        const now = Math.floor(Date.now() / 1000);
        const sid = randB64u(32);
        const csrf = randB64u(32);
        const exp = now + SESSION_TTL;
        const ua = String(request.headers.get('User-Agent') || '').slice(0, 120);

        await env.DB.prepare(
          'INSERT INTO sessions (sid, uid, csrf, iat, last, exp, ua) VALUES (?,?,?,?,?,?,?)'
        ).bind(sid, uid, csrf, now, now, exp, ua).run();

        // 顺手清理：过期会话 + 该用户超出上限的旧会话（按活跃时间留最新的）
        ctx.waitUntil((async () => {
          try {
            await env.DB.prepare('DELETE FROM sessions WHERE exp < ?').bind(now).run();
            await env.DB.prepare(
              'DELETE FROM sessions WHERE uid = ? AND sid NOT IN (' +
              'SELECT sid FROM sessions WHERE uid = ? ORDER BY last DESC LIMIT ?)'
            ).bind(uid, uid, MAX_SESSIONS_PER_USER).run();
          } catch (e) { /* 清理失败不影响登录 */ }
        })());

        jar.push(cookieStr(names.sid, sid, SESSION_TTL, true, isHttps));
        jar.push(cookieStr(names.csrf, csrf, SESSION_TTL, false, isHttps));

        return reply({
          ok: true,
          uid: acc.uid,
          name: acc.name,
          grp: acc.grp,
          csrf: csrf,          // 同时回给前端一份，省一次读 cookie
          exp: exp,
        }, 200);
      }

      /* ---- 以下全部需要有效会话 ---- */

      const sess = await loadSession(env, request, isHttps);
      if (!sess) {
        // 清掉可能残留的无效 cookie，避免前端一直带着死凭证重试
        jar.push(cookieStr(names.sid, '', 0, true, isHttps));
        return reply({ ok: false, error: '未登录或登录已过期' }, 401);
      }

      // 会话快过期就自动续期
      const renewCookie = await touchSession(env, sess, isHttps);
      if (renewCookie) jar.push(renewCookie);

      // 所有写操作统一在这里过 CSRF，避免某个端点漏判
      const blocked = csrfCheck(request, sess);
      if (blocked) return reply({ ok: false, error: blocked }, 403);

      const who = { uid: sess.uid, name: sess.name, grp: sess.grp };

      if (method === 'POST' && path === '/api/logout') {
        await env.DB.prepare('DELETE FROM sessions WHERE sid = ?').bind(sess.sid).run();
        jar.push(cookieStr(names.sid, '', 0, true, isHttps));
        jar.push(cookieStr(names.csrf, '', 0, false, isHttps));
        return reply({ ok: true, msg: '已退出登录' }, 200);
      }

      if (method === 'GET' && path === '/api/whoami') {
        return reply({ ok: true, uid: who.uid, name: who.name, grp: who.grp, csrf: sess.csrf }, 200);
      }

      if (method === 'GET' && path === '/api/state') {
        return reply({ ok: true, ...(await getState(env)) }, 200);
      }

      if (method === 'POST' && path === '/api/commit') {
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: 'invalid json' }, 400);
        }
        if (typeof body.row_ver !== 'number' || body.data === undefined) {
          return reply({ ok: false, error: 'missing row_ver or data' }, 400);
        }

        // 服务端二次校验：关键业务动作不能只信前端权限矩阵
        const prev = await getState(env);
        const guard = guardCommit(who, prev.data, body.data);
        if (guard) return reply({ ok: false, error: guard }, 403);

        const r = await commit(env, body.data, body.row_ver);
        return reply(r, r.ok ? 200 : 409);
      }

      if (method === 'POST' && path === '/api/pwd') {
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: 'invalid json' }, 400);
        }
        const oldPwd = String(body.old || '');
        const next = String(body.next || '');
        if (next.length < MIN_PWD || next.length > MAX_PWD) {
          return reply({ ok: false, error: `新密码需 ${MIN_PWD}-${MAX_PWD} 位` }, 400);
        }
        const acc = await findAccount(env, who.uid);
        if (!acc) return reply({ ok: false, error: '账号不存在' }, 404);
        const got = await hashPwd(oldPwd, acc.salt, acc.iter || PBKDF2_ITER);
        if (!safeEqual(got, acc.pwd_hash)) return reply({ ok: false, error: '原密码不正确' }, 401);

        const salt = randB64u(16);
        const hash = await hashPwd(next, salt, PBKDF2_ITER);
        await env.DB.prepare('UPDATE accounts SET pwd_hash = ?, salt = ?, iter = ?, fail_count = 0, lock_until = 0, updated_at = ? WHERE uid = ?')
          .bind(hash, salt, PBKDF2_ITER, new Date().toISOString(), who.uid).run();

        // 改密后把其它设备上的会话全部踢掉，只保留当前这台
        await dropSessions(env, who.uid, sess.sid);

        return reply({ ok: true, msg: '密码已更新，其它设备需重新登录' }, 200);
      }

      if (method === 'GET' && path === '/api/accounts') {
        const r = await env.DB.prepare('SELECT uid, name, grp, active, created_at FROM accounts WHERE active = 1 ORDER BY rowid').all();
        return reply({ ok: true, members: (r.results || []).map(x => ({ id: x.uid, name: x.name, grp: x.grp })) }, 200);
      }

      if (method === 'POST' && path === '/api/accounts') {
        if (!isManager(who.grp)) return reply({ ok: false, error: '只有主管 / 设计人员可以新建成员' }, 403);
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: 'invalid json' }, 400);
        }
        const uid = String(body.uid || '').trim();
        const name = String(body.name || '').trim();
        const grp = String(body.grp || 'clerk').trim();
        const pwd = String(body.pwd || '');
        if (!/^[a-z][a-z0-9_]{1,19}$/.test(uid)) return reply({ ok: false, error: '账号标识需小写字母开头、2-20 位' }, 400);
        if (name.length < 2 || name.length > 8) return reply({ ok: false, error: '姓名需 2-8 字' }, 400);
        if (pwd.length < MIN_PWD || pwd.length > MAX_PWD) return reply({ ok: false, error: `密码需 ${MIN_PWD}-${MAX_PWD} 位` }, 400);

        const dup = await findAccount(env, uid);
        if (dup) return reply({ ok: false, error: '该账号标识已存在' }, 409);

        const salt = randB64u(16);
        const hash = await hashPwd(pwd, salt, PBKDF2_ITER);
        const now = new Date().toISOString();
        await env.DB.prepare(
          'INSERT INTO accounts (uid, name, grp, pwd_hash, salt, iter, active, fail_count, lock_until, created_at, updated_at) VALUES (?,?,?,?,?,?,1,0,0,?,?)'
        ).bind(uid, name, grp, hash, salt, PBKDF2_ITER, now, now).run();

        return reply({ ok: true, uid, name, grp }, 200);
      }

      if (method === 'POST' && path === '/api/accounts/pwd') {
        if (!isManager(who.grp)) return reply({ ok: false, error: '只有主管 / 设计人员可以重置密码' }, 403);
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: 'invalid json' }, 400);
        }
        const uid = String(body.uid || '').trim();
        const pwd = String(body.pwd || '');
        if (pwd.length < MIN_PWD || pwd.length > MAX_PWD) return reply({ ok: false, error: `密码需 ${MIN_PWD}-${MAX_PWD} 位` }, 400);
        const acc = await findAccount(env, uid);
        if (!acc) return reply({ ok: false, error: '账号不存在' }, 404);

        const salt = randB64u(16);
        const hash = await hashPwd(pwd, salt, PBKDF2_ITER);
        await env.DB.prepare('UPDATE accounts SET pwd_hash = ?, salt = ?, iter = ?, fail_count = 0, lock_until = 0, updated_at = ? WHERE uid = ?')
          .bind(hash, salt, PBKDF2_ITER, new Date().toISOString(), uid).run();

        // 被重置密码的人当前所有会话立即失效
        await dropSessions(env, uid, null);

        return reply({ ok: true, msg: '密码已重置' }, 200);
      }

      if (method === 'POST' && path === '/api/accounts/off') {
        if (!isManager(who.grp)) return reply({ ok: false, error: '只有主管 / 设计人员可以停用账号' }, 403);
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: 'invalid json' }, 400);
        }
        const uid = String(body.uid || '').trim();
        if (uid === who.uid) return reply({ ok: false, error: '不能停用自己的账号' }, 400);
        await env.DB.prepare('UPDATE accounts SET active = 0, updated_at = ? WHERE uid = ?')
          .bind(new Date().toISOString(), uid).run();
        await dropSessions(env, uid, null);
        return reply({ ok: true, msg: '账号已停用' }, 200);
      }

      return reply({ ok: false, error: 'not found' }, 404);
    } catch (e) {
      return reply({ ok: false, error: (e && e.message) || 'server error' }, 500);
    }
  },
};
