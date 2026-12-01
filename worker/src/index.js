/**
 * 松宝工模部 · 模号进度协同 —— 后端 API
 * Cloudflare Worker + D1
 *
 * 鉴权模型（v2，服务端 token 校验）
 *   - 账号密码只存在服务端 accounts 表（PBKDF2-SHA256 加盐哈希，明文永不落库）
 *   - POST /api/login  校验密码 → 签发短期 JWT 风格 HMAC token
 *   - GET  /api/state、POST /api/commit 等业务端点一律要求 Authorization: Bearer <token>
 *   - 伪造 Origin / 直接 curl 打接口都拿不到也改不了数据
 *
 * 端点
 *   GET  /api/health          公开，健康检查
 *   GET  /api/roster          公开，仅 uid + 姓名 + 岗位（供首页身份下拉，不含任何业务数据）
 *   POST /api/login           公开，{ uid, pwd } → { token, exp, uid, name, grp }
 *   GET  /api/state           需 token
 *   POST /api/commit          需 token
 *   POST /api/pwd             需 token，{ old, next } 改自己的密码
 *   GET  /api/accounts        需 token，成员列表（不含哈希）
 *   POST /api/accounts        需 token + 管理权限，新建成员
 *   POST /api/accounts/pwd    需 token + 管理权限，重置他人密码
 */

const CORS_ORIGINS = [
  'https://jofuki.ccwu.cc',
  'https://mold-progress-12f.pages.dev',
];

const TOKEN_TTL = 7 * 24 * 3600;          // token 有效期 7 天
const PBKDF2_ITER = 100000;                // PBKDF2 迭代次数（Cloudflare 生产环境硬上限 100000，别再调高）
const MAX_FAIL = 5;                        // 连续失败次数上限
const LOCK_MS = 15 * 60 * 1000;            // 锁定时长 15 分钟
const MIN_PWD = 4;
const MAX_PWD = 32;

const MANAGE_GROUPS = ['manager', 'design'];   // 可新建/重置成员的岗位组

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

async function hmacSign(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

/** 定长比较，避免时序侧信道 */
function safeEqual(a, b) {
  const x = String(a), y = String(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function authSecret(env) {
  const s = env.AUTH_SECRET;
  if (!s || String(s).length < 16) throw new Error('AUTH_SECRET 未配置或过短');
  return String(s);
}

async function signToken(env, acc) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { uid: acc.uid, nm: acc.name, gr: acc.grp, iat: now, exp: now + TOKEN_TTL };
  const body = b64u(enc.encode(JSON.stringify(payload)));
  const sig = await hmacSign(authSecret(env), 'v1.' + body);
  return { token: 'v1.' + body + '.' + sig, payload };
}

/** 校验 token，返回 payload；无效 / 过期 / 账号停用 一律 null */
async function verifyToken(env, req) {
  const h = req.headers.get('Authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  if (!m) return null;
  const parts = m[1].split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;

  const expect = await hmacSign(authSecret(env), 'v1.' + parts[1]);
  if (!safeEqual(expect, parts[2])) return null;

  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(b64uDec(parts[1]))); } catch (e) { return null; }
  if (!payload || !payload.uid || !payload.exp) return null;
  if (payload.exp * 1000 < Date.now()) return null;

  // 账号被停用 / 删除后，旧 token 立即失效
  const row = await env.DB.prepare('SELECT uid, name, grp, active FROM accounts WHERE uid = ?').bind(payload.uid).first();
  if (!row || row.active !== 1) return null;

  return { uid: row.uid, name: row.name, grp: row.grp, exp: payload.exp };
}

function isManager(grp) { return MANAGE_GROUPS.indexOf(grp) >= 0; }

/* 业务权限守卫：token 只证明"你是谁"，这里再判"你能不能动这个"。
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

/* ---------------- CORS / 响应 ---------------- */

function cors(request) {
  const origin = request.headers.get('Origin') || '';
  if (!origin) return { allow: true, origin: '' };
  const allow = CORS_ORIGINS.includes(origin) || origin === 'null' ||
    /^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin);
  return { allow, origin: allow ? origin : CORS_ORIGINS[0] };
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
  });
}

function baseHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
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
  async fetch(request, env) {
    const { allow, origin } = cors(request);
    const headers = baseHeaders(origin);

    if (!allow && request.method !== 'OPTIONS') {
      return json({ ok: false, error: 'forbidden origin' }, 403, headers);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      /* ---- 公开端点 ---- */

      if (method === 'GET' && path === '/api/health') {
        return json({ ok: true, ts: new Date().toISOString() }, 200, headers);
      }

      if (method === 'GET' && path === '/api/roster') {
        return json({ ok: true, members: await listRoster(env) }, 200, headers);
      }

      if (method === 'POST' && path === '/api/login') {
        let body;
        try { body = await request.json(); } catch (e) {
          return json({ ok: false, error: 'invalid json' }, 400, headers);
        }
        const uid = String(body.uid || '').trim();
        const pwd = String(body.pwd || '');
        if (!uid || !pwd) return json({ ok: false, error: '请输入身份与密码' }, 400, headers);

        const acc = await findAccount(env, uid);
        // 账号不存在也走一次哈希，避免用响应时间探测账号是否存在
        if (!acc) {
          await hashPwd(pwd, randB64u(16), PBKDF2_ITER);
          return json({ ok: false, error: '密码不正确' }, 401, headers);
        }
        if (acc.active !== 1) return json({ ok: false, error: '该账号已停用' }, 403, headers);

        const nowMs = Date.now();
        if (acc.lock_until && Number(acc.lock_until) > nowMs) {
          const left = Math.ceil((Number(acc.lock_until) - nowMs) / 60000);
          return json({ ok: false, error: `密码错误次数过多，请 ${left} 分钟后再试` }, 429, headers);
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
          return json({ ok: false, error: msg, remain: Math.max(0, MAX_FAIL - fails) }, 401, headers);
        }

        if (acc.fail_count || acc.lock_until) {
          await env.DB.prepare('UPDATE accounts SET fail_count = 0, lock_until = 0 WHERE uid = ?').bind(uid).run();
        }

        const t = await signToken(env, acc);
        return json({
          ok: true,
          token: t.token,
          exp: t.payload.exp,
          uid: acc.uid,
          name: acc.name,
          grp: acc.grp,
        }, 200, headers);
      }

      /* ---- 以下全部需要 token ---- */

      const who = await verifyToken(env, request);
      if (!who) return json({ ok: false, error: '未登录或登录已过期' }, 401, headers);

      if (method === 'GET' && path === '/api/whoami') {
        return json({ ok: true, uid: who.uid, name: who.name, grp: who.grp }, 200, headers);
      }

      if (method === 'GET' && path === '/api/state') {
        return json({ ok: true, ...(await getState(env)) }, 200, headers);
      }

      if (method === 'POST' && path === '/api/commit') {
        let body;
        try { body = await request.json(); } catch (e) {
          return json({ ok: false, error: 'invalid json' }, 400, headers);
        }
        if (typeof body.row_ver !== 'number' || body.data === undefined) {
          return json({ ok: false, error: 'missing row_ver or data' }, 400, headers);
        }

        // 服务端二次校验：关键业务动作不能只信前端权限矩阵
        const prev = await getState(env);
        const blocked = guardCommit(who, prev.data, body.data);
        if (blocked) return json({ ok: false, error: blocked }, 403, headers);

        const r = await commit(env, body.data, body.row_ver);
        return json(r, r.ok ? 200 : 409, headers);
      }

      if (method === 'POST' && path === '/api/pwd') {
        let body;
        try { body = await request.json(); } catch (e) {
          return json({ ok: false, error: 'invalid json' }, 400, headers);
        }
        const oldPwd = String(body.old || '');
        const next = String(body.next || '');
        if (next.length < MIN_PWD || next.length > MAX_PWD) {
          return json({ ok: false, error: `新密码需 ${MIN_PWD}-${MAX_PWD} 位` }, 400, headers);
        }
        const acc = await findAccount(env, who.uid);
        if (!acc) return json({ ok: false, error: '账号不存在' }, 404, headers);
        const got = await hashPwd(oldPwd, acc.salt, acc.iter || PBKDF2_ITER);
        if (!safeEqual(got, acc.pwd_hash)) return json({ ok: false, error: '原密码不正确' }, 401, headers);

        const salt = randB64u(16);
        const hash = await hashPwd(next, salt, PBKDF2_ITER);
        await env.DB.prepare('UPDATE accounts SET pwd_hash = ?, salt = ?, iter = ?, fail_count = 0, lock_until = 0, updated_at = ? WHERE uid = ?')
          .bind(hash, salt, PBKDF2_ITER, new Date().toISOString(), who.uid).run();

        return json({ ok: true, msg: '密码已更新' }, 200, headers);
      }

      if (method === 'GET' && path === '/api/accounts') {
        const r = await env.DB.prepare('SELECT uid, name, grp, active, created_at FROM accounts WHERE active = 1 ORDER BY rowid').all();
        return json({ ok: true, members: (r.results || []).map(x => ({ id: x.uid, name: x.name, grp: x.grp })) }, 200, headers);
      }

      if (method === 'POST' && path === '/api/accounts') {
        if (!isManager(who.grp)) return json({ ok: false, error: '只有主管 / 设计人员可以新建成员' }, 403, headers);
        let body;
        try { body = await request.json(); } catch (e) {
          return json({ ok: false, error: 'invalid json' }, 400, headers);
        }
        const uid = String(body.uid || '').trim();
        const name = String(body.name || '').trim();
        const grp = String(body.grp || 'clerk').trim();
        const pwd = String(body.pwd || '');
        if (!/^[a-z][a-z0-9_]{1,19}$/.test(uid)) return json({ ok: false, error: '账号标识需小写字母开头、2-20 位' }, 400, headers);
        if (name.length < 2 || name.length > 8) return json({ ok: false, error: '姓名需 2-8 字' }, 400, headers);
        if (pwd.length < MIN_PWD || pwd.length > MAX_PWD) return json({ ok: false, error: `密码需 ${MIN_PWD}-${MAX_PWD} 位` }, 400, headers);

        const dup = await findAccount(env, uid);
        if (dup) return json({ ok: false, error: '该账号标识已存在' }, 409, headers);

        const salt = randB64u(16);
        const hash = await hashPwd(pwd, salt, PBKDF2_ITER);
        const now = new Date().toISOString();
        await env.DB.prepare(
          'INSERT INTO accounts (uid, name, grp, pwd_hash, salt, iter, active, fail_count, lock_until, created_at, updated_at) VALUES (?,?,?,?,?,?,1,0,0,?,?)'
        ).bind(uid, name, grp, hash, salt, PBKDF2_ITER, now, now).run();

        return json({ ok: true, uid, name, grp }, 200, headers);
      }

      if (method === 'POST' && path === '/api/accounts/pwd') {
        if (!isManager(who.grp)) return json({ ok: false, error: '只有主管 / 设计人员可以重置密码' }, 403, headers);
        let body;
        try { body = await request.json(); } catch (e) {
          return json({ ok: false, error: 'invalid json' }, 400, headers);
        }
        const uid = String(body.uid || '').trim();
        const pwd = String(body.pwd || '');
        if (pwd.length < MIN_PWD || pwd.length > MAX_PWD) return json({ ok: false, error: `密码需 ${MIN_PWD}-${MAX_PWD} 位` }, 400, headers);
        const acc = await findAccount(env, uid);
        if (!acc) return json({ ok: false, error: '账号不存在' }, 404, headers);

        const salt = randB64u(16);
        const hash = await hashPwd(pwd, salt, PBKDF2_ITER);
        await env.DB.prepare('UPDATE accounts SET pwd_hash = ?, salt = ?, iter = ?, fail_count = 0, lock_until = 0, updated_at = ? WHERE uid = ?')
          .bind(hash, salt, PBKDF2_ITER, new Date().toISOString(), uid).run();
        return json({ ok: true, msg: '密码已重置' }, 200, headers);
      }

      if (method === 'POST' && path === '/api/accounts/off') {
        if (!isManager(who.grp)) return json({ ok: false, error: '只有主管 / 设计人员可以停用账号' }, 403, headers);
        let body;
        try { body = await request.json(); } catch (e) {
          return json({ ok: false, error: 'invalid json' }, 400, headers);
        }
        const uid = String(body.uid || '').trim();
        if (uid === who.uid) return json({ ok: false, error: '不能停用自己的账号' }, 400, headers);
        await env.DB.prepare('UPDATE accounts SET active = 0, updated_at = ? WHERE uid = ?')
          .bind(new Date().toISOString(), uid).run();
        return json({ ok: true, msg: '账号已停用' }, 200, headers);
      }

      return json({ ok: false, error: 'not found' }, 404, headers);
    } catch (e) {
      return json({ ok: false, error: (e && e.message) || 'server error' }, 500, headers);
    }
  },
};
