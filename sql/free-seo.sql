-- 2026-12-02 소개 페이지 검색 노출(SEO). 한 번 실행:
--   npx wrangler d1 execute bizhelp-leads --remote --file sql/free-seo.sql
-- plan: free(기본 SEO) · pro(유료형, 강화 SEO·광고 없는 푸터) · demo(시험·예시, 검색 제외)
-- 유료 전환: UPDATE free_pages SET plan='pro' WHERE slug='<슬러그>'
ALTER TABLE free_pages ADD COLUMN plan TEXT NOT NULL DEFAULT 'free';
UPDATE free_pages SET plan = 'demo' WHERE slug IN ('p7m3r', 'g2wda'); -- 홈 예시·시험 페이지
