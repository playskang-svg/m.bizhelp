-- 무료 간편가입(/free 첫 단계). sql/free.sql 다음에 한 번만 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/free-members.sql
-- (ALTER는 두 번 실행하면 "duplicate column" 오류가 난다. 이미 있으면 무시)
CREATE TABLE IF NOT EXISTS free_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  terms_at TEXT NOT NULL,            -- 필수 동의(이용약관·개인정보) 시각
  marketing INTEGER NOT NULL DEFAULT 0, -- 선택 동의(광고성 정보 수신), 필수 동의와 따로 받는다
  marketing_at TEXT,
  token TEXT NOT NULL UNIQUE         -- 로그인 쿠키(fm) 값
);
ALTER TABLE free_pages ADD COLUMN member_id INTEGER;
