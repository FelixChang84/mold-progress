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
 *   POST /api/mp/login        公开（来源限 servicewechat.com），同一套账号，
 *                             { uid, pwd } → 响应体返回 { sid, csrf, uid, name, grp }，
 *                             供小程序用 Authorization: Bearer <sid> 调后续接口
 *   POST /api/logout          需会话，吊销当前会话并清 cookie
 *   GET  /api/whoami          需会话，返回当前身份
 *   GET  /api/state           需会话
 *   POST /api/commit          需会话 + CSRF
 *   POST /api/pwd             需会话 + CSRF，改自己的密码
 *   GET  /api/accounts        需会话，成员列表（不含哈希）
 *   POST /api/accounts        需会话 + CSRF + 管理权限，新建成员
 *   POST /api/accounts/pwd    需会话 + CSRF + 管理权限，重置他人密码
 *   POST /api/accounts/off    需会话 + CSRF + 管理权限，停用账号
 *   POST /api/supplier/op     需会话 + CSRF + 主管/设计/采购 + 本人登录密码，改/删供应商
 *   GET  /api/supplier/sync   需会话 + 主管/设计/采购，查最近一次仓库同步结果
 *   POST /api/supplier/sync/retry  需会话 + CSRF + 主管/设计/采购，重试仓库同步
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

/* 供应商名录维护权限：主管 / 设计 / 采购。
 * 名单在服务端独立定义，前端 perm.js 只是"显示层"的同一份规则，
 * 改前端改不动这里的判定。 */
const SUP_GROUPS = ['manager', 'design', 'buyer'];
const SUP_GROUP_TEXT = '主管 / 设计 / 采购';
const SUP_NAME_MAX = 40;

/* 删除模号的权限沿用"主管 / 设计"，但角色只是第一道门：
 * 真正的删除必须由 /api/mold/del 完成（那里再验一次本人登录密码），
 * 任何人都不能靠一份改过的整包数据把模号"提交"没了。 */
const MOLD_GROUPS = ['manager', 'design'];
const MOLD_GROUP_TEXT = '主管 / 设计人员';
const PART_NAME_MAX = 10;

const GIT_TIMEOUT = 4000;                   // 单次 GitHub 请求超时
const GIT_TRY = 2;                          // 同步失败后再补一次的次数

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
 * 原生客户端（微信小程序）没有浏览器的 Cookie 罐，靠手动存 set-cookie 既不可靠
 * 也会被证书/平台策略拦。这里允许它用 Authorization: Bearer <sid> 传同一张会话。
 * sid 仍来自 sessions 表，所以登出 / 改密 / 停用账号的吊销效果与网页完全一致。
 */
function bearerSid(request) {
  const h = String(request.headers.get('Authorization') || '').trim();
  const m = /^Bearer\s+([A-Za-z0-9_\-+/=]{20,200})$/.exec(h);
  return m ? m[1] : '';
}

/**
 * 从 cookie（或 Bearer 头）读 sid，回库取会话 + 账号状态。
 * 账号被停用或会话过期都会顺手删掉，避免脏数据堆积。
 * 返回行的 via 表示凭证来源：cookie = 浏览器，bearer = 原生客户端。
 */
async function loadSession(env, request, isHttps) {
  const names = cookieNames(isHttps);
  const cookies = parseCookies(request.headers.get('Cookie'));
  const fromCookie = !!cookies[names.sid];
  const sid = fromCookie ? cookies[names.sid] : bearerSid(request);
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
  row.via = fromCookie ? 'cookie' : 'bearer';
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

  /* Bearer 凭证（小程序）不依赖浏览器自动带凭证，CSRF 的攻击前提不成立：
   * 攻击者页面无法把 Authorization 头附加到受害人的请求上，也读不到响应。
   * 这里放行，其余角色 / 密码 / 版本校验一个都不少。 */
  if (sess && sess.via === 'bearer') return null;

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

/* ---------------- 登录 ---------------- */

/**
 * 账号密码 → 服务端会话。网页与小程序共用这一套判定，
 * 区别只在凭证怎么发给客户端：网页走 Cookie，小程序走 Bearer。
 * ok:false 时 body 可原样回给客户端；ok:true 时带 sid / csrf 供调用方下发。
 */
async function createSession(env, request, uidRaw, pwdRaw) {
  const uid = String(uidRaw || '').trim();
  const pwd = String(pwdRaw || '');
  if (!uid || !pwd) return { ok: false, status: 400, body: { ok: false, error: '请输入身份与密码' } };

  const acc = await findAccount(env, uid);
  // 账号不存在也走一次哈希，避免用响应时间探测账号是否存在
  if (!acc) {
    await hashPwd(pwd, randB64u(16), PBKDF2_ITER);
    return { ok: false, status: 401, body: { ok: false, error: '密码不正确' } };
  }
  if (acc.active !== 1) return { ok: false, status: 403, body: { ok: false, error: '该账号已停用' } };

  const nowMs = Date.now();
  if (acc.lock_until && Number(acc.lock_until) > nowMs) {
    const left = Math.ceil((Number(acc.lock_until) - nowMs) / 60000);
    return { ok: false, status: 429, body: { ok: false, error: `密码错误次数过多，请 ${left} 分钟后再试` } };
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
    return { ok: false, status: 401, body: { ok: false, error: msg, remain: Math.max(0, MAX_FAIL - fails) } };
  }

  if (acc.fail_count || acc.lock_until) {
    await env.DB.prepare('UPDATE accounts SET fail_count = 0, lock_until = 0 WHERE uid = ?').bind(uid).run();
  }

  /* 签发会话：sid 与会话内容全部在服务端，客户端手里只有一个随机串 */
  const now = Math.floor(Date.now() / 1000);
  const sid = randB64u(32);
  const csrf = randB64u(32);
  const exp = now + SESSION_TTL;
  const ua = String(request.headers.get('User-Agent') || '').slice(0, 120);

  await env.DB.prepare(
    'INSERT INTO sessions (sid, uid, csrf, iat, last, exp, ua) VALUES (?,?,?,?,?,?,?)'
  ).bind(sid, uid, csrf, now, now, exp, ua).run();

  return {
    ok: true, status: 200, sid, csrf, exp, uid: acc.uid,
    body: { ok: true, uid: acc.uid, name: acc.name, grp: acc.grp, csrf: csrf, exp: exp }
  };
}

/** 登录后顺手清理：过期会话 + 该用户超出上限的旧会话（按活跃时间留最新的） */
async function gcSessions(env, uid) {
  try {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare('DELETE FROM sessions WHERE exp < ?').bind(now).run();
    await env.DB.prepare(
      'DELETE FROM sessions WHERE uid = ? AND sid NOT IN (' +
      'SELECT sid FROM sessions WHERE uid = ? ORDER BY last DESC LIMIT ?)'
    ).bind(uid, uid, MAX_SESSIONS_PER_USER).run();
  } catch (e) { /* 清理失败不影响登录 */ }
}

/* ---------------- 业务权限守卫 ---------------- */

/* 写请求的角色守卫：会话只证明"你是谁"，这里再判"你能不能动这个"。
 *
 *   - 新增模号：仅主管、设计人员
 *   - 删除模号：仅主管、设计人员，且必须带 /api/mold/del 签发的 moldStamp
 *     （删除是靠 moldDel 打标记或从 molds 里移除，两种都算删除）
 *   - 零件清单（moldParts）：必须带 /api/part/op 签发的 moldStamp
 *   - 供应商名录（sups）：必须带 /api/supplier/op 签发的 supStamp
 * 这样一来，即使有人跳过界面直接 POST /api/commit 改整包数据，
 * 也过不了"本人登录密码"这一关 —— 密码只有在服务端校验通过后才会签发签名。
 */
async function guardCommit(env, who, prev, next) {
  const p = prev || {};
  const n = next || {};

  const prevNos = new Set((p.molds || []).map(m => m && m.no).filter(Boolean));
  const nextNos = new Set((n.molds || []).map(m => m && m.no).filter(Boolean));

  const added = [...nextNos].filter(x => !prevNos.has(x));
  const removed = [...prevNos].filter(x => !nextNos.has(x));

  const prevDel = p.moldDel || {};
  const nextDel = n.moldDel || {};
  const newlyDeleted = Object.keys(nextDel).filter(k => nextDel[k] && !prevDel[k]);

  if (added.length) {
    if (!isManager(who.grp)) {
      return '当前岗位无权新建模号（仅主管 / 设计人员）';
    }
  }

  /* 删除：角色 + 本人密码签名，两道都要。签名由 /api/mold/del 通过密码校验后签发，
   * 客户端伪造不出来，所以"点一下确认就删掉"这条老路被彻底堵死。 */
  if (removed.length || newlyDeleted.length) {
    if (!isMoldManager(who.grp)) {
      return '当前岗位无权删除模号（仅主管 / 设计人员）';
    }
    const stamped = await verifyMoldStamp(env, who, n.moldStamp, n);
    if (!stamped) return '删除模号需输入你本人的登录密码验证，请刷新页面后重试';
  }

  /* 零件清单：改名 / 删除要验密码，新增也走同一端点，所以任何改动都必须带签名。
   * 新建模号自带的清单不算"改动"，否则新建模号就提交不上去了。
   * 首次从"按穴数推导"升级成"可维护清单"时云端还没有这份数据，放行一次。 */
  if (partsTouched(p.moldParts, n.moldParts, added)) {
    const stamped = await verifyMoldStamp(env, who, n.moldStamp, n);
    if (!stamped && Object.keys(p.moldParts || {}).length) {
      return '零件的新建 / 改名 / 删除需先通过密码验证，请刷新页面后重试';
    }
  }

  /* 名录像不像被直接改过：没有有效签名一律拒绝。
   * 首次播种（云端还没有任何供应商）例外，否则第一次上线写不进去。 */
  if (JSON.stringify(p.sups || []) !== JSON.stringify(n.sups || [])) {
    const stamped = await verifySupStamp(env, who, n.supStamp, n.sups);
    if (!stamped) {
      if (!p.sups || !p.sups.length) return null;
      return '供应商变更需先通过密码验证，请刷新页面后重试';
    }
  }
  return null;
}

/* 两端都存在的模号，零件清单是否被改过（新建的模号跳过） */
function partsTouched(prev, next, addedNos) {
  const a = prev || {};
  const b = next || {};
  const skip = new Set(addedNos || []);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const no of keys) {
    if (skip.has(no)) continue;
    if (JSON.stringify(a[no] || null) !== JSON.stringify(b[no] || null)) return true;
  }
  return false;
}

/* ---------------- 供应商名录：编辑 / 删除 ---------------- */
/*
 * 判定顺序（任何一步不过就直接返回，不写库）：
 *   1. 会话有效？        否 → 401 未登录或登录已过期
 *   2. 操作人非空？      否 → 401 未识别到操作人
 *   3. 角色在名单内？    否 → 403 无权限（含岗位已变更的情况）
 *   4. 目标供应商存在？  否 → 404 已被他人删除
 *   5. 数据版本一致？    否 → 409 已被他人更新（此时不校验密码，避免白白消耗尝试次数）
 *   6. 密码非空？        否 → 400 请输入本人登录密码
 *   7. 账号未锁定？      否 → 429 锁定中
 *   8. 密码正确？        否 → 401 密码不正确（还可尝试 N 次）／429 已锁定 15 分钟
 * 全过才改库：写一条变更流水 → 给 sups 打 HMAC 签名（供 /api/commit 校验）→ 同步 Git 仓库
 */

function isSupEditor(grp) { return SUP_GROUPS.indexOf(grp) >= 0; }

function fail(error, status) { return { ok: false, error, status: status || 400 }; }

/* 北京时间 '2026-12-01 16:40'，与前端 u.now() 同格式，方便和本地流水对齐 */
function cnNow() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  const p = n => (n < 10 ? '0' + n : '' + n);
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) +
    ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}

/* 校验"操作人本人"的登录密码。与登录共用 fail_count / lock_until，
 * 所以不存在"这里可以无限猜密码"的旁路。 */
async function verifySelfPwd(env, uid, pwd) {
  if (!uid) return { ok: false, status: 401, error: '未识别到操作人，请返回首页重新选择身份并登录' };
  const acc = await findAccount(env, uid);
  if (!acc) return { ok: false, status: 401, error: '账号不存在，请返回首页重新登录' };
  if (acc.active !== 1) return { ok: false, status: 403, error: '该账号已停用，无法执行此操作' };

  const nowMs = Date.now();
  if (acc.lock_until && Number(acc.lock_until) > nowMs) {
    const left = Math.ceil((Number(acc.lock_until) - nowMs) / 60000);
    return { ok: false, status: 429, error: `密码错误次数过多，请 ${left} 分钟后再试` };
  }

  const got = await hashPwd(pwd, acc.salt, acc.iter || PBKDF2_ITER);
  if (!safeEqual(got, acc.pwd_hash)) {
    const fails = (acc.fail_count || 0) + 1;
    const lockUntil = fails >= MAX_FAIL ? nowMs + LOCK_MS : 0;
    await env.DB.prepare('UPDATE accounts SET fail_count = ?, lock_until = ? WHERE uid = ?')
      .bind(lockUntil ? 0 : fails, lockUntil, uid).run();
    if (lockUntil) {
      return { ok: false, status: 429, error: `密码连续错误 ${MAX_FAIL} 次，账号锁定 15 分钟`, remain: 0 };
    }
    const remain = MAX_FAIL - fails;
    /* 密码错用 403 而不是 401：401 在本系统里专指"没有有效会话"，
     * 前端一旦收到 401 会直接跳回登录页，这里只是本次验证没过 */
    return { ok: false, status: 403, error: `密码不正确（还可尝试 ${remain} 次）`, remain };
  }

  if (acc.fail_count || acc.lock_until) {
    await env.DB.prepare('UPDATE accounts SET fail_count = 0, lock_until = 0 WHERE uid = ?').bind(uid).run();
  }
  return { ok: true };
}

/* 名录签名：把「本次提交的 sups 内容 + 操作人 + 随机串」用服务端密钥做 HMAC。
 * 只有 /api/supplier/op 通过密码校验后才会生成，客户端伪造不出来，
 * 于是 /api/commit 能识别出"绕过密码直接改名录"的请求。 */
async function supMac(env, uid, nonce, sups) {
  const key = env.SUP_SECRET || 'mold-progress-sup-v1-fallback';
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const msg = uid + '|' + nonce + '|' + JSON.stringify(sups || []);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(msg));
  return b64u(sig);
}

async function makeSupStamp(env, uid, sups) {
  const nonce = randB64u(9);
  return { n: nonce, sig: await supMac(env, uid, nonce, sups) };
}

async function verifySupStamp(env, who, stamp, sups) {
  if (!stamp || !stamp.n || !stamp.sig) return false;
  if (!who || !who.uid) return false;
  const want = await supMac(env, who.uid, stamp.n, sups);
  return safeEqual(want, String(stamp.sig));
}

/* 模号删除 / 零件清单签名：覆盖「已删模号 + 现存模号 + 每套模的零件清单」。
 * 先规范化再算 HMAC（数组排序、只取语义字段），这样同一份内容不管键序怎么排
 * 都得到同一个签名，客户端携带时不会因为序列化差异而失效。 */
function canonMoldDel(del, molds) {
  const d = del && typeof del === 'object' ? del : {};
  const dels = Object.keys(d).filter(k => d[k]).sort().join(',');
  const nos = (molds || []).map(x => (x && x.no) || '').filter(Boolean).sort().join(',');
  return dels + '#' + nos;
}

function canonParts(map) {
  const m = map && typeof map === 'object' ? map : {};
  return Object.keys(m).sort().map(no => {
    const list = Array.isArray(m[no]) ? m[no] : [];
    return no + ':' + list.map(p => [
      (p && p.name) || '', (p && p.mode) || '', p && p.keyPart ? 1 : 0
    ].join('~')).join(',');
  }).join('|');
}

async function moldMac(env, uid, nonce, data) {
  const key = env.SUP_SECRET || 'mold-progress-sup-v1-fallback';
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const msg = uid + '|' + nonce + '|' +
    canonMoldDel(data && data.moldDel, data && data.molds) + '|' +
    canonParts(data && data.moldParts);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

async function makeMoldStamp(env, uid, data) {
  const nonce = randB64u(9);
  return { n: nonce, sig: await moldMac(env, uid, nonce, data) };
}

async function verifyMoldStamp(env, who, stamp, data) {
  if (!stamp || !stamp.n || !stamp.sig) return false;
  if (!who || !who.uid) return false;
  const want = await moldMac(env, who.uid, stamp.n, data);
  return safeEqual(want, String(stamp.sig));
}

function isMoldManager(grp) { return MOLD_GROUPS.indexOf(grp) >= 0; }

const SUP_TEXT_LIMIT = { name: SUP_NAME_MAX, short: 8, cat: 20, catName: 20, contact: 20, phone: 30, addr: 80 };

/* 逐字段校验 + 归一化，返回 { patch } 或 { error, status } */
function checkSupPatch(input, list, selfId) {
  const p = input && typeof input === 'object' ? input : {};
  const out = {};

  if (Object.prototype.hasOwnProperty.call(p, 'name')) {
    const name = String(p.name || '').trim();
    if (!name) return { error: '请填写供应商名称', status: 400 };
    if (name.length > SUP_NAME_MAX) return { error: `供应商名称最多 ${SUP_NAME_MAX} 个字`, status: 400 };
    const dup = (list || []).some(x => x && x.id !== selfId && x.name === name);
    if (dup) return { error: '已存在同名供应商', status: 409 };
    out.name = name;
    if (!Object.prototype.hasOwnProperty.call(p, 'short')) out.short = name.slice(0, 4);
  }

  for (const f of ['short', 'cat', 'catName', 'contact', 'phone', 'addr']) {
    if (!Object.prototype.hasOwnProperty.call(p, f)) continue;
    const v = String(p[f] == null ? '' : p[f]).trim();
    if (v.length > SUP_TEXT_LIMIT[f]) return { error: f + ' 超长', status: 400 };
    out[f] = v;
  }
  if (out.contact && out.contact.length > 20) return { error: '联系人最多 20 个字', status: 400 };
  if (out.phone && out.phone.length > 30) return { error: '电话最多 30 个字符', status: 400 };
  if (out.addr && out.addr.length > 80) return { error: '地址最多 80 个字', status: 400 };
  if (out.cat === '') return { error: '请选择供应商类别', status: 400 };
  if (out.name && out.name.length > SUP_NAME_MAX) return { error: `供应商名称最多 ${SUP_NAME_MAX} 个字`, status: 400 };

  if (Object.prototype.hasOwnProperty.call(p, 'email')) {
    const email = String(p.email || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: '邮件格式不正确', status: 400 };
    if (email.length > 60) return { error: '邮件最多 60 个字符', status: 400 };
    out.email = email;
  }

  if (Object.prototype.hasOwnProperty.call(p, 'lead')) {
    const n = Number(p.lead);
    if (!isFinite(n) || Math.floor(n) !== n || n < 0 || n > 999) {
      return { error: '交期需为 0-999 的整数', status: 400 };
    }
    out.lead = n;
  }

  if (Object.prototype.hasOwnProperty.call(p, 'on')) out.on = !!p.on;

  if (!Object.keys(out).length) return { error: '没有需要修改的内容', status: 400 };
  return { patch: out };
}

/* 改 / 删 / 新增：op = edit | del | add（add 不需要密码，其余必须） */
async function supOp(env, who, body) {
  const op = String(body.op || '');
  if (['edit', 'del', 'add'].indexOf(op) < 0) return fail('未知操作类型', 400);

  if (!who || !who.uid) return fail('未识别到操作人，请返回首页重新选择身份并登录', 401);
  if (!isSupEditor(who.grp)) {
    return fail('当前岗位无供应商维护权限（仅 ' + SUP_GROUP_TEXT + ' 可操作）', 403);
  }

  const state0 = await getState(env);
  const data = state0.data;
  if (!data || !Array.isArray(data.sups)) return fail('云端名录尚未初始化，请刷新页面后重试', 409);

  let idx = -1;
  let before = null;
  if (op !== 'add') {
    const id = String(body.id || '');
    if (!id) return fail('缺少供应商标识', 400);
    idx = data.sups.findIndex(x => x && x.id === id);
    if (idx < 0) return fail('该供应商不存在或已被他人删除，请刷新后重试', 404);
    before = data.sups[idx];
  }

  // 版本先对齐再验密码：冲突时提示刷新，不白扣一次密码尝试
  if (typeof body.row_ver !== 'number' || body.row_ver !== state0.row_ver) {
    return {
      ok: false, conflict: true, status: 409,
      error: '名录已被他人更新，已为你载入最新数据，请重试',
      current: state0
    };
  }

  if (op !== 'add') {
    const pwd = String(body.pwd || '');
    if (!pwd) return fail('请输入你本人的登录密码', 400);
    const v = await verifySelfPwd(env, who.uid, pwd);
    if (!v.ok) return fail(v.error, v.status);
  }

  let action = 'update';
  let target = '';
  let text = '';

  if (op === 'del') {
    data.sups.splice(idx, 1);
    action = 'delete';
    target = before.name;
    text = '删除供应商「' + before.name + '」';
  } else if (op === 'add') {
    const r = checkSupPatch(body.patch, data.sups, '');
    if (r.error) return fail(r.error, r.status);
    const id = 'sp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const row = Object.assign({
      id, name: r.patch.name, short: (r.patch.name || '').slice(0, 4),
      cat: 'other', catName: '其他外协', contact: '', phone: '', email: '', addr: '', lead: 0, on: true
    }, r.patch);
    data.sups.push(row);
    action = 'add';
    target = row.name;
    text = '新增供应商「' + row.name + '」';
  } else {
    const r = checkSupPatch(body.patch, data.sups, before.id);
    if (r.error) return fail(r.error, r.status);
    Object.keys(r.patch).forEach(k => { before[k] = r.patch[k]; });
    target = before.name;
    const keys = Object.keys(r.patch);
    const desc = keys.map(k => {
      const map = { name: '名称', short: '简称', cat: '类别', catName: '类别名', contact: '联系人', phone: '电话', email: '邮件', addr: '地址', lead: '交期', on: '状态' };
      if (k === 'on') return r.patch.on ? '启用' : '停用';
      return (map[k] || k) + '→' + r.patch[k];
    }).join('，');
    text = '修改供应商「' + before.name + '」：' + desc;
  }

  data.logs = Array.isArray(data.logs) ? data.logs : [];
  data.logs.unshift({
    id: 'lg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    no: '', name: text, from: '', to: '',
    by: who.name, byId: who.uid, at: cnNow()
  });
  if (data.logs.length > 300) data.logs.length = 300;

  data.supStamp = await makeSupStamp(env, who.uid, data.sups);
  data.updatedAt = new Date().toISOString();

  const r = await commit(env, data, body.row_ver);
  if (!r.ok) {
    return {
      ok: false, conflict: true, status: 409,
      error: '名录已被他人更新，已为你载入最新数据，请重试',
      current: r.current
    };
  }

  /* 仓库同步：更新 / 删除必须同步；新增也顺手同步，避免仓库与实际越走越远 */
  const sync = await gitSync(env, action, who, target, data.sups);

  return {
    ok: true, row_ver: r.row_ver, sups: data.sups, logs: data.logs, sync,
    msg: (op === 'del' ? '已删除 ' : op === 'add' ? '已添加 ' : '已保存 ') + target
  };
}

/* ---------------- 删除模号：角色 + 本人登录密码 ----------------
 *
 * 判定顺序（任何一步不过就直接返回，不写库）：
 *   1. 会话有效？        否 → 401（路由层已挡）
 *   2. 操作人非空？      否 → 401 未识别到操作人
 *   3. 角色在名单内？    否 → 403 无删除权限（仅主管 / 设计）
 *   4. 模号存在？        否 → 404 不存在或已删除
 *   5. 数据版本一致？    否 → 409 已被他人更新（先对齐版本，不白扣密码次数）
 *   6. 密码非空？        否 → 400 请输入你本人的登录密码
 *   7. 账号锁定？        否 → 429 锁定中
 *   8. 密码正确？        否 → 403 密码不正确（还可尝试 N 次）／429 连错 5 次锁定
 * 全过才删：打删除标记或从 molds 移除 → 清理关联数据 → 写流水 → 签发 moldStamp
 */
async function moldDel(env, who, body) {
  if (!who || !who.uid) return fail('未识别到操作人，请返回首页重新选择身份并登录', 401);
  if (!isMoldManager(who.grp)) {
    return fail('当前岗位无权删除模号（仅 ' + MOLD_GROUP_TEXT + ' 可操作）', 403);
  }

  const no = String(body.no || '').trim().toUpperCase();
  if (!no) return fail('缺少模号', 400);

  const st0 = await getState(env);
  const data = st0.data || {};
  const molds = Array.isArray(data.molds) ? data.molds : [];
  const del = data.moldDel && typeof data.moldDel === 'object' ? data.moldDel : {};

  if (del[no]) return fail('模号 ' + no + ' 已被删除，请刷新页面', 404);

  const inList = molds.some(m => m && m.no === no);
  // 基线模号不在 molds[] 里，没有档案的话只能认为它不存在
  if (!inList && !(data.docs && data.docs[no]) && !(data.moldParts && data.moldParts[no])) {
    return fail('模号不存在或已被删除，请刷新后重试', 404);
  }

  if (typeof body.row_ver !== 'number' || body.row_ver !== st0.row_ver) {
    return {
      ok: false, conflict: true, status: 409,
      error: '数据已被他人更新，已为你载入最新数据，请重试',
      current: st0
    };
  }

  const pwd = String(body.pwd || '');
  if (!pwd) return fail('请输入你本人的登录密码', 400);
  const v = await verifySelfPwd(env, who.uid, pwd);
  if (!v.ok) return fail(v.error, v.status);

  const cur = inList ? molds.find(m => m && m.no === no) : null;
  const label = cur ? (cur.part || '') : ((data.docs && data.docs[no] && data.docs[no].part) || '');

  if (inList) {
    data.molds = molds.filter(m => !(m && m.no === no));
  } else {
    data.moldDel = del;
    data.moldDel[no] = true;
  }

  // 关联数据一并清理：工序任务 / 档案 / 供应分派 / 零件清单 / 修模记录 / 档案覆盖层
  if (data.t) {
    Object.keys(data.t).forEach(key => {
      if (key.indexOf(no + '|') === 0) delete data.t[key];
    });
  }
  ['docs', 'ag', 'parts', 'moldParts', 'rev', 'moldOv'].forEach(k => {
    if (data[k] && typeof data[k] === 'object') delete data[k][no];
  });

  data.logs = Array.isArray(data.logs) ? data.logs : [];
  data.logs.unshift({
    id: 'lg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    no: no, name: '删除模号 ' + no + (label ? ' · ' + label : ''), from: '', to: '',
    by: who.name, byId: who.uid, at: cnNow()
  });
  if (data.logs.length > 300) data.logs.length = 300;

  data.moldStamp = await makeMoldStamp(env, who.uid, data);
  data.updatedAt = new Date().toISOString();

  const r = await commit(env, data, body.row_ver);
  if (!r.ok) {
    return {
      ok: false, conflict: true, status: 409,
      error: '数据已被他人更新，已为你载入最新数据，请重试',
      current: r.current
    };
  }

  return {
    ok: true, row_ver: r.row_ver,
    moldDel: data.moldDel || {}, molds: data.molds || [],
    moldParts: data.moldParts || {}, logs: data.logs,
    msg: '已删除模号 ' + no
  };
}

/* ---------------- 零件与工序：全员可维护，改名 / 删除验本人密码 ----------------
 *
 * op = add（不需要密码，但要登录）| ren（改名，需要密码）| del（删除，需要密码）
 * 判定顺序与删除模号一致：操作人 → 模号与零件存在 → 版本 → 密码 → 改库 → 签发签名
 * 改名会连带把工序任务键从 "模号|P:旧名:Z1" 迁到 "模号|P:新名:Z1"，进度不丢。
 */
async function partOp(env, who, body) {
  const op = String(body.op || '');
  if (['add', 'ren', 'del'].indexOf(op) < 0) return fail('未知操作类型', 400);
  if (!who || !who.uid) return fail('未识别到操作人，请返回首页重新选择身份并登录', 401);

  const no = String(body.no || '').trim().toUpperCase();
  if (!no) return fail('缺少模号', 400);

  const st0 = await getState(env);
  const data = st0.data || {};
  if (!data.moldParts || typeof data.moldParts !== 'object') data.moldParts = {};
  const list = data.moldParts[no];
  if (!Array.isArray(list)) {
    return fail('该模号的零件清单尚未同步到云端，请刷新页面后重试', 409);
  }

  let idx = -1;
  let before = null;
  if (op !== 'add') {
    const id = String(body.id || '');
    if (!id) return fail('缺少零件标识', 400);
    idx = list.findIndex(p => p && p.id === id);
    if (idx < 0) return fail('该零件不存在或已被他人删除，请刷新后重试', 404);
    before = list[idx];
  }

  if (typeof body.row_ver !== 'number' || body.row_ver !== st0.row_ver) {
    return {
      ok: false, conflict: true, status: 409,
      error: '零件清单已被他人更新，已为你载入最新数据，请重试',
      current: st0
    };
  }

  if (op !== 'add') {
    const pwd = String(body.pwd || '');
    if (!pwd) return fail('请输入你本人的登录密码', 400);
    const v = await verifySelfPwd(env, who.uid, pwd);
    if (!v.ok) return fail(v.error, v.status);
  }

  let text = '';

  if (op === 'add') {
    const name = String(body.name || '').trim();
    if (!name) return fail('请填写零件名称', 400);
    if (name.length > PART_NAME_MAX) return fail(`零件名称请控制在 ${PART_NAME_MAX} 个字内`, 400);
    if (list.some(p => p && p.name === name)) return fail('该模号下已有「' + name + '」', 409);
    list.push({
      id: 'pt-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: name,
      mode: body.mode === 'out' ? 'out' : 'own',
      keyPart: !!body.keyPart
    });
    text = '新建零件「' + name + '」';
  } else if (op === 'ren') {
    const name = String(body.name || '').trim();
    if (!name) return fail('请填写零件名称', 400);
    if (name.length > PART_NAME_MAX) return fail(`零件名称请控制在 ${PART_NAME_MAX} 个字内`, 400);
    if (name !== before.name) {
      if (list.some(p => p && p.id !== before.id && p.name === name)) {
        return fail('该模号下已有「' + name + '」', 409);
      }
      if (data.t && typeof data.t === 'object') {
        const from = no + '|P:' + before.name + ':';
        const to = no + '|P:' + name + ':';
        Object.keys(data.t).forEach(key => {
          if (key.indexOf(from) !== 0) return;
          data.t[to + key.slice(from.length)] = data.t[key];
          delete data.t[key];
        });
      }
      text = '零件改名「' + before.name + '」→「' + name + '」';
      before.name = name;
    } else {
      text = '编辑零件「' + before.name + '」';
    }
    if (body.mode !== undefined) before.mode = body.mode === 'out' ? 'out' : 'own';
    if (body.keyPart !== undefined) before.keyPart = !!body.keyPart;
  } else {
    const from = no + '|P:' + before.name + ':';
    if (data.t && typeof data.t === 'object') {
      Object.keys(data.t).forEach(key => {
        if (key.indexOf(from) === 0) delete data.t[key];
      });
    }
    list.splice(idx, 1);
    text = '删除零件「' + before.name + '」';
  }

  data.logs = Array.isArray(data.logs) ? data.logs : [];
  data.logs.unshift({
    id: 'lg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    no: no, name: no + ' · ' + text, from: '', to: '',
    by: who.name, byId: who.uid, at: cnNow()
  });
  if (data.logs.length > 300) data.logs.length = 300;

  data.moldStamp = await makeMoldStamp(env, who.uid, data);
  data.updatedAt = new Date().toISOString();

  const r = await commit(env, data, body.row_ver);
  if (!r.ok) {
    return {
      ok: false, conflict: true, status: 409,
      error: '零件清单已被他人更新，已为你载入最新数据，请重试',
      current: r.current
    };
  }

  return {
    ok: true, row_ver: r.row_ver, no: no,
    moldParts: data.moldParts || {}, logs: data.logs,
    msg: text
  };
}

/* ---------------- Git 仓库同步 ----------------
 *
 * 云端 D1 是唯一事实来源，仓库里的 data/suppliers.json 是它的只读镜像（留痕 + 可追溯）。
 * 触发时机：/api/supplier/op 成功写库之后（新增 / 修改 / 删除都触发），
 *           以及人工点「重试」（POST /api/supplier/sync/retry）。
 * 同步内容：全量供应商快照（不是增量），所以重复提交也不会把文件写乱。
 * 失败策略：不阻塞业务、不回滚数据；单次 4s 超时，失败后立即再补一次；
 *           最终结果写进 git_sync_log，前端「仓库同步」状态条可查看并手动重试。
 */

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* UTF-8 字符串 → base64（Workers 里 btoa 只吃 latin1，必须自己转字节） */
function toB64(str) {
  const bytes = enc.encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function ghFetch(url, opt, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms || GIT_TIMEOUT);
  try {
    return await fetch(url, Object.assign({}, opt, { signal: ctl.signal }));
  } finally {
    clearTimeout(timer);
  }
}

/* 读一次现有文件拿 sha（不存在则新建），再 PUT 覆盖 */
async function putRepoFile(env, text, message) {
  const token = env.GITHUB_TOKEN;
  const repo = env.GIT_REPO || 'FelixChang84/mold-progress';
  const branch = env.GIT_BRANCH || 'main';
  const file = env.GIT_PATH || 'data/suppliers.json';
  const url = 'https://api.github.com/repos/' + repo + '/contents/' +
    file.split('/').map(encodeURIComponent).join('/');
  const headers = {
    'Authorization': 'Bearer ' + token,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'mold-progress-worker'
  };

  let sha = '';
  try {
    const g = await ghFetch(url + '?ref=' + encodeURIComponent(branch), { headers }, GIT_TIMEOUT);
    if (g.ok) {
      const j = await g.json().catch(() => ({}));
      sha = (j && j.sha) || '';
    } else if (g.status === 401 || g.status === 403) {
      return { ok: false, fatal: true, error: '仓库令牌无写权限（HTTP ' + g.status + '）' };
    }
  } catch (e) {
    return { ok: false, error: '读取仓库文件超时' };
  }

  const payload = { message, content: toB64(text), branch };
  if (sha) payload.sha = sha;

  try {
    const p = await ghFetch(url, {
      method: 'PUT',
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
      body: JSON.stringify(payload)
    }, GIT_TIMEOUT + 2000);
    const j = await p.json().catch(() => ({}));
    if (p.ok) return { ok: true, sha: (j.content && j.content.sha) || '' };
    if (p.status === 409 || p.status === 422) {
      return { ok: false, retry: true, error: '仓库文件版本冲突（HTTP ' + p.status + '）' };
    }
    if (p.status === 401 || p.status === 403) {
      return { ok: false, fatal: true, error: '仓库令牌无写权限（HTTP ' + p.status + '）' };
    }
    return { ok: false, retry: p.status >= 500, error: '写入仓库失败（HTTP ' + p.status + '）' };
  } catch (e) {
    return { ok: false, retry: true, error: '写入仓库超时' };
  }
}

async function logGitSync(env, row) {
  try {
    await env.DB.prepare(
      'INSERT INTO git_sync_log (at, action, actor, target, status, message, sha, attempt) VALUES (?,?,?,?,?,?,?,?)'
    ).bind(row.at, row.action, row.actor, row.target, row.status, row.message || '', row.sha || '', row.attempt || 1).run();
    await env.DB.prepare(
      'DELETE FROM git_sync_log WHERE id NOT IN (SELECT id FROM git_sync_log ORDER BY id DESC LIMIT 60)'
    ).run();
  } catch (e) { /* 日志表缺失 / 写失败都不该影响业务 */ }
}

async function gitSync(env, action, who, target, sups) {
  const at = new Date().toISOString();
  const actor = (who && who.name) || '';
  const base = { at, action, actor, target: target || '' };

  if (!env.GITHUB_TOKEN) {
    const message = '未配置 GITHUB_TOKEN，跳过仓库同步（数据已存云端）';
    await logGitSync(env, Object.assign({}, base, { status: 'unconfigured', message }));
    return { status: 'unconfigured', at, msg: '已保存到云端 · 仓库同步未配置' };
  }

  const list = sups || [];
  const text = JSON.stringify({
    updatedAt: at,
    updatedBy: actor,
    action,
    target: target || '',
    count: list.length,
    suppliers: list
  }, null, 2) + '\n';
  const verb = action === 'delete' ? '删除' : (action === 'add' ? '新增' : '更新');
  const message = 'chore(suppliers): ' + verb + '供应商「' + (target || '全量') + '」 · ' + actor;

  let last = { ok: false, error: '未执行' };
  let attempt = 0;
  for (let i = 1; i <= GIT_TRY; i++) {
    attempt = i;
    last = await putRepoFile(env, text, message);
    if (last.ok) break;
    if (last.fatal) break;                       // 令牌没权限，重试也没用
    if (i < GIT_TRY) await sleep(600 * i);       // 冲突 / 超时再补一次
  }

  if (last.ok) {
    await logGitSync(env, Object.assign({}, base, { status: 'ok', message: '已提交 ' + attempt + ' 次', sha: last.sha, attempt }));
    return { status: 'ok', at, sha: last.sha, msg: '已同步到仓库' };
  }
  await logGitSync(env, Object.assign({}, base, { status: 'failed', message: last.error || '同步失败', attempt }));
  return { status: 'failed', at, msg: '已保存到云端 · 仓库同步失败（可重试）', error: last.error };
}

async function lastGitSync(env) {
  try {
    const r = await env.DB.prepare(
      'SELECT at, action, actor, target, status, message, sha, attempt FROM git_sync_log ORDER BY id DESC LIMIT 5'
    ).all();
    return (r.results || []).map(x => ({
      at: x.at, action: x.action, actor: x.actor, target: x.target,
      status: x.status, message: x.message, sha: x.sha, attempt: x.attempt
    }));
  } catch (e) {
    return [];
  }
}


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

        const r = await createSession(env, request, body.uid, body.pwd);
        if (!r.ok) return reply(r.body, r.status);

        ctx.waitUntil(gcSessions(env, r.uid));
        jar.push(cookieStr(names.sid, r.sid, SESSION_TTL, true, isHttps));
        jar.push(cookieStr(names.csrf, r.csrf, SESSION_TTL, false, isHttps));
        return reply(r.body, 200);
      }

      /* ---- 小程序登录：同一套账号与判定，凭证改为 Bearer 下发 ----
       * 微信小程序的请求来源域是 servicewechat.com，不是网页白名单里的域，
       * 所以这里单独放宽来源校验；但来自其他 Origin 的请求仍然拒绝，
       * 避免有人用网页跨域把用户登进自己的账号。
       */
      if (method === 'POST' && path === '/api/mp/login') {
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: '请求格式错误' }, 400);
        }
        const o = String(request.headers.get('Origin') || '');
        if (o && !isAllowedOrigin(o) && !/^https:\/\/servicewechat\.com$/.test(o)) {
          return reply({ ok: false, error: '请求来源不被允许' }, 403);
        }

        const r = await createSession(env, request, body.uid, body.pwd);
        if (!r.ok) return reply(r.body, r.status);

        ctx.waitUntil(gcSessions(env, r.uid));
        return reply(Object.assign({}, r.body, { sid: r.sid, via: 'mp' }), 200);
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
        const guard = await guardCommit(env, who, prev.data, body.data);
        if (guard) return reply({ ok: false, error: guard }, 403);

        const r = await commit(env, body.data, body.row_ver);
        return reply(r, r.ok ? 200 : 409);
      }

      /* 供应商名录：改 / 删 / 新增（服务端判角色 + 判本人密码 + 同步仓库） */
      if (method === 'POST' && path === '/api/supplier/op') {
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: '请求格式错误' }, 400);
        }
        const r = await supOp(env, who, body);
        const status = r.ok ? 200 : (r.status || 400);
        return reply(r, status);
      }

      if (method === 'GET' && path === '/api/supplier/sync') {
        if (!isSupEditor(who.grp)) {
          return reply({ ok: false, error: '当前岗位无供应商维护权限（仅 ' + SUP_GROUP_TEXT + ' 可操作）' }, 403);
        }
        return reply({
          ok: true,
          configured: !!env.GITHUB_TOKEN,
          repo: env.GIT_REPO || 'FelixChang84/mold-progress',
          branch: env.GIT_BRANCH || 'main',
          path: env.GIT_PATH || 'data/suppliers.json',
          last: await lastGitSync(env)
        }, 200);
      }

      if (method === 'POST' && path === '/api/supplier/sync/retry') {
        if (!isSupEditor(who.grp)) {
          return reply({ ok: false, error: '当前岗位无供应商维护权限（仅 ' + SUP_GROUP_TEXT + ' 可操作）' }, 403);
        }
        const st = await getState(env);
        if (!st.data || !Array.isArray(st.data.sups)) {
          return reply({ ok: false, error: '云端名录尚未初始化' }, 409);
        }
        const sync = await gitSync(env, 'retry', who, '全量名录', st.data.sups);
        return reply({ ok: true, sync }, 200);
      }

      /* 删除模号：服务端判角色 + 判本人登录密码，删完签发 moldStamp */
      if (method === 'POST' && path === '/api/mold/del') {
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: '请求格式错误' }, 400);
        }
        const r = await moldDel(env, who, body);
        return reply(r, r.ok ? 200 : (r.status || 400));
      }

      /* 零件与工序：新建不用密码，改名 / 删除必须验本人密码 */
      if (method === 'POST' && path === '/api/part/op') {
        let body;
        try { body = await request.json(); } catch (e) {
          return reply({ ok: false, error: '请求格式错误' }, 400);
        }
        const r = await partOp(env, who, body);
        return reply(r, r.ok ? 200 : (r.status || 400));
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
