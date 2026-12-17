-- 2026-12-17 /order 개편: 결제 전 3칸(플레이스 링크 또는 상호), 주문이 들어온 주소(web.adbles.com / m.bizhelp.kr),
-- 애드블스 파트너 코드(adb_ref), 결제 후 상세 정보 입력 링크 문자 발송 기록. 열만 더한다(기존 주문은 그대로).
-- 한 번만 실행(두 번 실행하면 duplicate column 오류):
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/orders-v3.sql
ALTER TABLE orders ADD COLUMN place TEXT;
ALTER TABLE orders ADD COLUMN site TEXT;
ALTER TABLE orders ADD COLUMN partner_code TEXT;
ALTER TABLE orders ADD COLUMN sms_at TEXT;
ALTER TABLE orders ADD COLUMN sms_error TEXT;
