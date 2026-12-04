-- 간편로그인(카카오·네이버·구글·애플) 계정 연결. 회원(free_members) 한 명에 여러 계정이 붙을 수 있다.
-- 실행: npx wrangler d1 execute bizhelp-leads --remote --file sql/free-social.sql  (free-members.sql 다음)
CREATE TABLE IF NOT EXISTS free_identities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  provider TEXT NOT NULL,     -- kakao | naver | google | apple
  sub TEXT NOT NULL,          -- 제공자가 주는 회원 고유값
  member_id INTEGER NOT NULL, -- free_members.id
  email TEXT,
  UNIQUE(provider, sub)
);
CREATE INDEX IF NOT EXISTS free_identities_member ON free_identities(member_id);
