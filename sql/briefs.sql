-- 내장 제작 의뢰서(/request/<token>) 접수. D1 bizhelp-leads에 한 번 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/briefs.sql
CREATE TABLE IF NOT EXISTS briefs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  data TEXT NOT NULL,
  brief TEXT NOT NULL
);
