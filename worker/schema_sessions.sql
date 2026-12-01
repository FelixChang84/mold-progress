-- 会话表：HttpOnly Cookie 里只放不可预测的随机 sid，服务端持有全部状态。
-- 相比自包含 HMAC token，多一次查表换来"可随时吊销"：
--   登出、改密、停用账号都能立刻让对应会话失效，而不是等 token 自然过期。
CREATE TABLE IF NOT EXISTS sessions (
  sid      TEXT PRIMARY KEY,   -- 32 字节随机数的 base64url，明文只存在用户的 HttpOnly cookie 里
  uid      TEXT NOT NULL,      -- 对应 accounts.uid
  csrf     TEXT NOT NULL,      -- 本会话专属 CSRF token，双提交校验用
  iat      INTEGER NOT NULL,   -- 签发时间（秒）
  last     INTEGER NOT NULL,   -- 最近一次活跃时间（秒），用于懒续期
  exp      INTEGER NOT NULL,   -- 过期时间（秒）
  ua       TEXT                -- 登录时 User-Agent 摘要，只用于展示/审计，不参与鉴权
);

CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(exp);
