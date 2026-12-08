-- 상담 채팅(chat.js). m.bizhelp.kr · on.bizhelp.kr 두 사이트가 같이 쓴다(site 칸으로 구분).
-- 손님이 이메일이나 휴대폰 번호를 남기면 대화가 시작되고, AI 답변·담당자 답변·손님 글이 모두 여기에 남는다.
-- 관리: m.bizhelp.kr/admin/chat(실시간 응대), m.bizhelp.kr/admin/chat/log(상담 기록 보기·내려받기). 1년 지난 기록은 자동으로 지운다.
CREATE TABLE IF NOT EXISTS chat_threads (
  id TEXT PRIMARY KEY,               -- 추측 불가 20자
  vkey TEXT NOT NULL,                -- 방문자만 아는 키(대화 읽기·쓰기)
  site TEXT NOT NULL DEFAULT 'm',    -- m | on
  origin TEXT,                       -- 대화를 연 사이트 주소(답장 메일의 '이어서 대화하기' 링크)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  email TEXT,                        -- 이메일 또는
  phone TEXT,                        -- 휴대폰 번호(숫자만) 중 하나는 꼭 있다
  name TEXT,
  page TEXT,                         -- 상담을 연 페이지
  mode TEXT NOT NULL DEFAULT 'ai',   -- ai(AI가 답함) | human(담당자 연결, AI 멈춤)
  status TEXT NOT NULL DEFAULT 'open', -- open | closed
  admin_unread INTEGER NOT NULL DEFAULT 0,
  msg_count INTEGER NOT NULL DEFAULT 0,
  visitor_seen TEXT,                 -- 방문자가 마지막으로 대화를 확인한 때(답장 메일 보낼지 판단)
  mailed_at TEXT                     -- 방문자에게 답장 알림 메일을 마지막으로 보낸 때
);
CREATE INDEX IF NOT EXISTS chat_threads_updated ON chat_threads (updated_at);
CREATE INDEX IF NOT EXISTS chat_threads_created ON chat_threads (created_at);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  who TEXT NOT NULL,                 -- user(손님) | bot(AI) | admin(담당자) | sys(안내)
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_messages_thread ON chat_messages (thread_id, id);
CREATE TABLE IF NOT EXISTS chat_meta (k TEXT PRIMARY KEY, v TEXT);
