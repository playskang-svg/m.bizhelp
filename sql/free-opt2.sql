-- 로고(img4)·버튼 색·문구(전화/문자 버튼, 연락처 제목)·하단 사업자 정보. free-img3.sql 다음에 한 번 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/free-opt2.sql
ALTER TABLE free_pages ADD COLUMN img4 TEXT;
ALTER TABLE free_pages ADD COLUMN color TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN call_label TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN sms_label TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN contact_title TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN biz TEXT NOT NULL DEFAULT '';
