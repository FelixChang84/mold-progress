-- 供应商变更 → Git 仓库同步流水
-- 每次「新增 / 修改 / 删除供应商」都记一条，记录成功或失败原因，供页面状态条展示与人工重试。
-- 保留最近 60 条（写入时自动裁剪），不做长期归档：仓库里的 data/suppliers.json 本身就是归档。
CREATE TABLE IF NOT EXISTS git_sync_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT    NOT NULL,            -- ISO 时间（UTC）
  action  TEXT    NOT NULL,            -- add | update | delete | retry
  actor   TEXT    NOT NULL,            -- 操作人姓名
  target  TEXT,                        -- 涉及的供应商名称
  status  TEXT    NOT NULL,            -- ok | failed | unconfigured
  message TEXT,                        -- 失败原因 / 提交信息
  sha     TEXT,                        -- 提交后文件 blob sha
  attempt INTEGER NOT NULL DEFAULT 1   -- 实际尝试次数
);

CREATE INDEX IF NOT EXISTS idx_git_sync_at ON git_sync_log(id DESC);
