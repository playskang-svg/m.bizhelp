-- 이용 안내 카드 문구(고객이 쓴 [[제목,내용],...] JSON, 'none'이면 영역 숨김, 빈 값이면 기본 문구). free-opt2.sql 다음에 한 번 실행:
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/free-pts.sql
ALTER TABLE free_pages ADD COLUMN pts TEXT NOT NULL DEFAULT '';
