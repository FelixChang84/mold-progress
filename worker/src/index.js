/**
 * 松宝工模部 · 模号进度协同 —— 后端 API
 * Cloudflare Worker + D1
 *
 * 数据模型：单行 state（整个工作台状态序列化成 JSON）+ row_ver 乐观锁
 *   GET  /api/state   拉取全量 state
 *   GET  /api/health  健康检查
 *   POST /api/commit  带 row_ver 提交，冲突返回云端最新
 */

const CORS_ORIGINS = [
  'https://jofuki.ccwu.cc',
  'https://mold-progress-12f.pages.dev',
];

function cors(request) {
  const origin = request.headers.get('Origin') || '';
  // 无 Origin（curl 等非浏览器请求）不涉及跨域，直接放行
  if (!origin) return { allow: true, origin: '' };
  const allow = CORS_ORIGINS.includes(origin) || origin === 'null' || /^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin);
  return {
    allow,
    origin: allow ? origin : CORS_ORIGINS[0],
  };
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
  });
}

async function getState(env) {
  const row = await env.DB.prepare('SELECT data, row_ver FROM app_state WHERE id = 1').first();
  if (!row) return { data: null, row_ver: 0 };
  let data = null;
  try { data = JSON.parse(row.data); } catch (e) { data = null; }
  return { data, row_ver: row.row_ver };
}

async function getConflict(env) {
  const row = await env.DB.prepare('SELECT data, row_ver FROM app_state WHERE id = 1').first();
  if (!row) return { ok: false, conflict: true, current: { data: null, row_ver: 0 } };
  let data = null;
  try { data = JSON.parse(row.data); } catch (e) { data = null; }
  return { ok: false, conflict: true, current: { data, row_ver: row.row_ver } };
}

async function commit(env, data, rowVer) {
  const jsonStr = JSON.stringify(data);
  const now = new Date().toISOString();

  if (rowVer === 0) {
    try {
      await env.DB.prepare(
        'INSERT INTO app_state (id, data, row_ver, updated_at) VALUES (1, ?, 1, ?)'
      ).bind(jsonStr, now).run();
      return { ok: true, row_ver: 1 };
    } catch (e) {
      return getConflict(env);
    }
  }

  const res = await env.DB.prepare(
    'UPDATE app_state SET data = ?, row_ver = row_ver + 1, updated_at = ? WHERE id = 1 AND row_ver = ?'
  ).bind(jsonStr, now, rowVer).run();

  if (res.meta && res.meta.changes === 1) {
    return { ok: true, row_ver: rowVer + 1 };
  }
  return getConflict(env);
}

export default {
  async fetch(request, env) {
    const { allow, origin } = cors(request);
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    };

    if (!allow && request.method !== 'OPTIONS') {
      return json({ ok: false, error: 'forbidden origin' }, 403, headers);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === 'GET' && path === '/api/health') {
        return json({ ok: true, ts: new Date().toISOString() }, 200, headers);
      }

      if (request.method === 'GET' && path === '/api/state') {
        const s = await getState(env);
        return json({ ok: true, ...s }, 200, headers);
      }

      if (request.method === 'POST' && path === '/api/commit') {
        let body;
        try { body = await request.json(); } catch (e) {
          return json({ ok: false, error: 'invalid json' }, 400, headers);
        }
        if (typeof body.row_ver !== 'number' || body.data === undefined) {
          return json({ ok: false, error: 'missing row_ver or data' }, 400, headers);
        }
        const r = await commit(env, body.data, body.row_ver);
        return json(r, r.ok ? 200 : 409, headers);
      }

      return json({ ok: false, error: 'not found' }, 404, headers);
    } catch (e) {
      return json({ ok: false, error: (e && e.message) || 'server error' }, 500, headers);
    }
  },
};
