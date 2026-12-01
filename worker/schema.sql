-- 工作台云端状态表：单行存储整个 state JSON + 乐观锁版本号
CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data TEXT NOT NULL,
  row_ver INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
