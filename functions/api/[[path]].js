/**
 * Cloudflare Pages Functions —— /api/* 同源反代到 Worker
 *
 * 为什么需要这一层：
 *   页面在 jofuki.ccwu.cc，Worker 在 *.workers.dev，两者是**不同的站点**。
 *   跨站要带 cookie 必须 SameSite=None + Secure，而 Safari、Firefox 以及微信/QQ
 *   内置浏览器都会直接丢弃第三方 cookie —— 登录会莫名其妙地"成功但进不去"。
 *
 *   把 API 挂到页面自己的域名下（/api/*），浏览器视角完全同源：
 *     - cookie 用 SameSite=Strict 就够，不涉及任何第三方 cookie 策略
 *     - 不需要 CORS，也不会有预检请求
 *     - 顺带绕过一切广告拦截插件对 workers.dev 的误伤
 *
 * 转发是"透明"的：Origin、Cookie、Sec-Fetch-*、X-CSRF-Token 原样透传给 Worker，
 * 因此 Worker 里的来源校验与 CSRF 校验看到的仍是浏览器的真实意图，没有被削弱。
 */

/* 上游 Workder 地址。
 * 优先读 Pages 环境变量 UPSTREAM_BASE（Settings → Environment variables），
 * 这样以后换 workers.dev 子域或绑自定义域，只改配置、不用改代码重新构建。
 * 兜底值必须与 wrangler 账号下实际的 workers.dev 子域一致：
 *   账号 JoFuKi → 子域 jofuki（2026-12-02 由 felix-chang84 改名，改名后旧地址直接 1016）。 */
const DEFAULT_UPSTREAM = 'https://mold-progress-api.jofuki.workers.dev';

function upstreamBase(env) {
  const v = (env && env.UPSTREAM_BASE) || '';
  return (v || DEFAULT_UPSTREAM).replace(/\/+$/, '');
}

/** 取全部 Set-Cookie；Workers 运行时提供 getSetCookie()，拿不到时退回单值 */
function allSetCookie(headers) {
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  const raw = headers.get('set-cookie');
  return raw ? [raw] : [];
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, upstreamBase(env));

  const headers = new Headers(request.headers);
  // Host 必须交给上游；Content-Length 由运行时按实际 body 重算
  headers.delete('host');
  headers.delete('content-length');

  const init = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = await request.arrayBuffer();
  }

  let upstream;
  try {
    upstream = await fetch(target.toString(), init);
  } catch (e) {
    return new Response(
      JSON.stringify({ ok: false, error: '后端服务暂时不可达' }),
      { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }
    );
  }

  // 复制响应头。三个例外：
  //   set-cookie    —— 必须逐条 append，合并成一条浏览器只认第一个
  //   content-encoding / content-length
  //                 —— 上游 body 已被运行时解压，原样带下去会让浏览器按压缩格式
  //                    解析已解压的内容，表现是"登录接口返回了但前端解析成空对象"
  const out = new Headers();
  upstream.headers.forEach((value, key) => {
    const k = key.toLowerCase();
    if (k === 'set-cookie' || k === 'content-encoding' || k === 'content-length' || k === 'transfer-encoding') return;
    out.set(key, value);
  });
  for (const c of allSetCookie(upstream.headers)) out.append('Set-Cookie', c);

  return new Response(upstream.body, { status: upstream.status, headers: out });
}
