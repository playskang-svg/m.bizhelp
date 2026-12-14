-- 유입 분석(/traffic). 방문 기록을 자체 수집한다(외부 분석 도구 없이).
-- 실행: npx wrangler d1 execute bizhelp-leads --remote --file sql/traffic.sql
-- 내리기: DROP TABLE traffic_hits;
CREATE TABLE IF NOT EXISTS traffic_hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,          -- UTC 'YYYY-MM-DD HH:MM:SS'
  day TEXT NOT NULL,         -- 한국 날짜 YYYY-MM-DD
  hour INTEGER,              -- 한국 시각 0~23
  kind TEXT NOT NULL,        -- pv(페이지 보기) | click(버튼 클릭)
  host TEXT,
  path TEXT,
  entry INTEGER NOT NULL DEFAULT 0, -- 1: 바깥(검색·SNS·직접)에서 들어온 첫 페이지
  ref_host TEXT,
  source TEXT,               -- 네이버 검색, 구글, 인스타그램, 직접 방문 ...
  medium TEXT,               -- 검색 | SNS | 추천 | 직접 | 광고 | AI | 내 사이트 | 내부
  campaign TEXT,             -- utm_campaign
  term TEXT,                 -- 네이버 검색어(알 수 있을 때만)
  device TEXT,               -- 모바일 | PC | 태블릿
  app TEXT,                  -- 카카오톡·네이버앱·인스타 등 앱 안 브라우저
  country TEXT,
  vid TEXT,                  -- 브라우저별 무작위 아이디의 해시(개인정보 아님)
  label TEXT                 -- click일 때 누른 버튼
);
CREATE INDEX IF NOT EXISTS traffic_ts ON traffic_hits (ts);
CREATE INDEX IF NOT EXISTS traffic_kind_ts ON traffic_hits (kind, ts);
