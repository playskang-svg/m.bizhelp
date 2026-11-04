-- 주문에 파트너 추천 코드를 붙인다. 한 번만 실행(두 번 실행하면 duplicate column 오류):
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/orders-ref.sql
ALTER TABLE orders ADD COLUMN ref_code TEXT;
