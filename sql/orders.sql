-- m.bizhelp.kr 제작 주문. D1 bizhelp-leads에 한 번 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/orders.sql
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  plan TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  tpl TEXT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  method TEXT NOT NULL,
  depositor TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  paid_at TEXT,
  pay_ref TEXT UNIQUE,
  mul_no TEXT,
  invited_at TEXT,
  invite_error TEXT
);
CREATE INDEX IF NOT EXISTS orders_pending ON orders (status, method, created_at);
-- 팝빌 조회 간격 제한(1분에 한 번)
CREATE TABLE IF NOT EXISTS orders_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
INSERT OR IGNORE INTO orders_meta (k, v) VALUES ('bank_check', '2000-01-01 00:00:00');
