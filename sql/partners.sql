-- 파트너(제휴 마케팅) 프로그램. D1 bizhelp-leads에 한 번 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/partners.sql
-- 주민번호·계좌 같은 정산 정보는 여기 두지 않는다. 구글 시트(Apps Script)에만 있고 여기엔 준비 여부와 은행·끝 4자리만 남긴다.
CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  pw_hash TEXT NOT NULL,
  pw_salt TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  channel TEXT NOT NULL,
  channel_url TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  rate INTEGER NOT NULL DEFAULT 20,
  payout_ready INTEGER NOT NULL DEFAULT 0,
  payout_hint TEXT,
  marketing INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login TEXT
);
-- 하루 단위 클릭 수(?ref= 로 들어온 페이지 보기)
CREATE TABLE IF NOT EXISTS partner_clicks (
  code TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (code, day)
);
-- 주문 1건당 수수료 1건. hold(거치) → confirmed(확정) → requested(출금 신청) → paid(지급), 거치 중 환불이면 canceled
CREATE TABLE IF NOT EXISTS commissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  order_id INTEGER NOT NULL UNIQUE,
  base INTEGER NOT NULL,
  rate INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'hold',
  hold_until TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  payout_id INTEGER,
  note TEXT
);
CREATE INDEX IF NOT EXISTS commissions_partner ON commissions (partner_id, status);
CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  gross INTEGER NOT NULL,
  tax_income INTEGER NOT NULL,
  tax_local INTEGER NOT NULL,
  net INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT,
  memo TEXT
);
