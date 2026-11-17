-- 사진 3장(헤더·대표·약도/보충) + 사진 설명 + 소개·사진 제목. 이미 만든 테이블에 한 번 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/free-img3.sql
ALTER TABLE free_pages ADD COLUMN img3 TEXT;
ALTER TABLE free_pages ADD COLUMN cap2 TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN cap3 TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN about_title TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN title2 TEXT NOT NULL DEFAULT '';
ALTER TABLE free_pages ADD COLUMN title3 TEXT NOT NULL DEFAULT '';
