-- 홈페이지 PRD 신청(/free 마법사). 운영 D1에 먼저 실행해야 신청이 저장된다.
-- 실행: npx wrangler d1 execute bizhelp-leads --remote --file sql/prd.sql
-- 내리기: DROP TABLE prd_requests; DROP TABLE prd_files; DROP TABLE prd_drafts;
CREATE TABLE IF NOT EXISTS prd_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  token TEXT NOT NULL UNIQUE,      -- /prd/<token> 보기 주소(추측 불가 24자)
  member_id INTEGER,               -- free_members.id (비회원이면 NULL)
  provider TEXT,                   -- kakao | naver | google | apple | email | guest
  name TEXT,                       -- 담당자 이름
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  biz_name TEXT NOT NULL,          -- 상호
  cat TEXT,                        -- 마법사 업종(대분류/세부)
  mode TEXT NOT NULL,              -- free | pro | sian
  domain_type TEXT NOT NULL,       -- free | connect | buy
  slug TEXT,                       -- m.bizhelp.kr/h/<slug>
  domain TEXT,                     -- 연결할 도메인
  extra_cost INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,              -- 마법사 답 전체(JSON)
  note TEXT,                       -- 개발자에게 전할 말
  status TEXT NOT NULL DEFAULT 'new', -- new | contacted | building | open | canceled
  page_slug TEXT,                  -- 무료형 자동 생성된 free_pages.slug
  mailed_at TEXT,
  mail_error TEXT
);
CREATE INDEX IF NOT EXISTS prd_requests_email ON prd_requests(email);
CREATE INDEX IF NOT EXISTS prd_requests_slug ON prd_requests(slug);

-- 마법사에서 올린 사진·첨부. 한 줄에 파일 하나(base64). 신청 전 올린 파일은 request_id가 비어 있다.
CREATE TABLE IF NOT EXISTS prd_files (
  id TEXT PRIMARY KEY,             -- 추측 불가 20자
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip TEXT,
  kind TEXT NOT NULL,              -- img | doc
  name TEXT,
  mime TEXT NOT NULL,
  data TEXT NOT NULL,
  request_id INTEGER
);
CREATE INDEX IF NOT EXISTS prd_files_ip ON prd_files(ip, created_at);
CREATE INDEX IF NOT EXISTS prd_files_req ON prd_files(request_id);

-- 회원의 작성 중 내용(다른 기기에서 이어 쓰기)
CREATE TABLE IF NOT EXISTS prd_drafts (
  member_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
