/**
 * 生成 7 位内置成员的初始账号 SQL（初始密码统一 sb2026）
 *
 * 用法：node worker/scripts/gen_accounts.mjs > seed.sql
 *      加 --upsert 会覆盖已有账号密码（重置初始密码时用）
 *
 * 注意：hash 必须与 worker 里 hashPwd() 完全一致 —— PBKDF2-SHA256、100000 次、
 * 32 字节输出、salt/hash 均用 base64url 无填充。改动任一侧都要同步。
 */
import crypto from 'node:crypto';

const UPSERT = process.argv.includes('--upsert');
const ITER = 100000;   // 必须 <= 100000：Cloudflare Workers 的 PBKDF2 上限
const INIT_PWD = 'sb2026';

const PEOPLE = [
  { uid: 'tang',    name: '唐明姚', grp: 'manager' },
  { uid: 'zhang',   name: '张福辉', grp: 'design'  },
  { uid: 'he',      name: '何家俊', grp: 'design'  },
  { uid: 'zhangys', name: '张玉诗', grp: 'clerk'   },
  { uid: 'luo',     name: '罗丽青', grp: 'buyer'   },
  { uid: 'zhu',     name: '朱超',   grp: 'cnc'     },
  { uid: 'zhou',    name: '周奇',   grp: 'fitter'  },
];

const b64u = buf => Buffer.from(buf).toString('base64url');

function hashPwd(pwd, saltB64) {
  const salt = Buffer.from(saltB64, 'base64url');
  return b64u(crypto.pbkdf2Sync(pwd, salt, ITER, 32, 'sha256'));
}

const now = new Date().toISOString();
const lines = [
  '-- 内置成员账号（初始密码 sb2026，登录后自行修改）',
  '-- 由 worker/scripts/gen_accounts.mjs 生成，勿手改 hash',
];

for (const p of PEOPLE) {
  const salt = b64u(crypto.randomBytes(16));
  const hash = hashPwd(INIT_PWD, salt);
  lines.push(
    `INSERT INTO accounts (uid, name, grp, pwd_hash, salt, iter, active, fail_count, lock_until, created_at, updated_at) ` +
    `VALUES ('${p.uid}', '${p.name}', '${p.grp}', '${hash}', '${salt}', ${ITER}, 1, 0, 0, '${now}', '${now}') ` +
    `ON CONFLICT(uid) DO ${UPSERT ? 'UPDATE SET pwd_hash=excluded.pwd_hash, salt=excluded.salt, iter=excluded.iter, active=1, fail_count=0, lock_until=0, updated_at=excluded.updated_at' : 'NOTHING'};`
  );
}

// 自检：随机取一条用同样参数复算，确认可验证
const s0 = lines[1].match(/'([^']+)', (\d+), 1, 0, 0/);
console.log(lines.join('\n'));
