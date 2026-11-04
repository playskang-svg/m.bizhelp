-- 파트너 수수료 v2(2026-11-04): 착수금 결제 당일 1차, 잔금 결제 3일 이내 2차 지급. 거치·출금 신청 없음.
-- partners.sql·orders-ref.sql 다음에 한 번 실행(commissions를 새로 만든다. v1 수수료 데이터는 없을 때만 실행):
-- npx wrangler d1 execute bizhelp-leads --remote --file sql/partners-v2.sql
DROP TABLE IF EXISTS commissions;
-- 주문 1건당 최대 2건: stage deposit(착수금×율) / final(잔금×율)
-- due(지급 예정) → paid(지급 완료). 지급 전 환불은 canceled, 지급 뒤 환불은 reclaim(다음 지급에서 차감) → reclaimed
CREATE TABLE commissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  order_id INTEGER NOT NULL,
  stage TEXT NOT NULL,
  base INTEGER NOT NULL,
  rate INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'due',
  due_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  payout_id INTEGER,
  note TEXT,
  UNIQUE (order_id, stage)
);
CREATE INDEX IF NOT EXISTS commissions_partner ON commissions (partner_id, status);
-- 잔금 입금 확인 시각(관리 화면 "잔금 확인")
ALTER TABLE orders ADD COLUMN final_paid_at TEXT;
-- 지급 때 뺀 환불 차감액
ALTER TABLE payouts ADD COLUMN deduct INTEGER NOT NULL DEFAULT 0;
