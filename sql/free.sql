-- 무료 원페이지(/free → /p/<slug>). D1 bizhelp-leads에 한 번 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/free.sql
-- 내리기(신고·악용): npx wrangler d1 execute bizhelp-leads --remote --command "UPDATE free_pages SET status='removed' WHERE slug='<슬러그>'"
CREATE TABLE IF NOT EXISTS free_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  publish_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  cat TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  addr TEXT NOT NULL DEFAULT '',
  links TEXT NOT NULL DEFAULT '[]',
  img1 TEXT,
  img2 TEXT,
  img3 TEXT,
  cap2 TEXT NOT NULL DEFAULT '',
  cap3 TEXT NOT NULL DEFAULT '',
  about_title TEXT NOT NULL DEFAULT '',
  title2 TEXT NOT NULL DEFAULT '',
  title3 TEXT NOT NULL DEFAULT '',
  img4 TEXT,
  color TEXT NOT NULL DEFAULT '',
  call_label TEXT NOT NULL DEFAULT '',
  sms_label TEXT NOT NULL DEFAULT '',
  contact_title TEXT NOT NULL DEFAULT '',
  biz TEXT NOT NULL DEFAULT '',
  pts TEXT NOT NULL DEFAULT '',
  mailed_at TEXT,
  mail_error TEXT,
  plan TEXT NOT NULL DEFAULT 'free'  -- free · pro · demo (sql/free-seo.sql)
);
CREATE INDEX IF NOT EXISTS free_pages_email ON free_pages (email, created_at);
CREATE INDEX IF NOT EXISTS free_pages_created ON free_pages (created_at);
