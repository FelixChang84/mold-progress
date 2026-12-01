-- 账号表：密码只存 PBKDF2-SHA256 加盐哈希，明文永不落库
-- 与 app_state 分离：业务数据一套，登录凭据一套
CREATE TABLE IF NOT EXISTS accounts (
  uid        TEXT PRIMARY KEY,          -- 账号标识（小写字母开头，2-20 位）
  name       TEXT NOT NULL,             -- 显示姓名
  grp        TEXT NOT NULL DEFAULT 'clerk',  -- 岗位组：manager/design/clerk/buyer/cnc/fitter
  pwd_hash   TEXT NOT NULL,             -- base64url(PBKDF2-SHA256(pwd, salt, iter))
  salt       TEXT NOT NULL,             -- base64url(16 字节随机盐)
  iter       INTEGER NOT NULL DEFAULT 120000,
  active     INTEGER NOT NULL DEFAULT 1,
  fail_count INTEGER NOT NULL DEFAULT 0,
  lock_until INTEGER NOT NULL DEFAULT 0, -- 毫秒时间戳，0 表示未锁定
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_active ON accounts(active);
