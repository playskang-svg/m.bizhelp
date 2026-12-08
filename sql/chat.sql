-- 상담 채팅(chat.js). 챗봇 답은 화면 안에서 끝나고, '담당자와 상담하기'를 눌렀을 때만 여기에 남는다.
CREATE TABLE IF NOT EXISTS chat_threads (
  id TEXT PRIMARY KEY,               -- 추측 불가 20자
  vkey TEXT NOT NULL,                -- 방문자만 아는 키(대화 읽기·쓰기)
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  email TEXT NOT NULL,
  name TEXT,
  page TEXT,                         -- 상담을 연 페이지
  status TEXT NOT NULL DEFAULT 'open', -- open | closed
  admin_unread INTEGER NOT NULL DEFAULT 0,
  visitor_seen TEXT,                 -- 방문자가 마지막으로 대화를 확인한 때(답장 메일 보낼지 판단)
  mailed_at TEXT                     -- 방문자에게 답장 알림 메일을 마지막으로 보낸 때
);
CREATE INDEX IF NOT EXISTS chat_threads_updated ON chat_threads (updated_at);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  who TEXT NOT NULL,                 -- user | bot | admin
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_messages_thread ON chat_messages (thread_id, id);
CREATE TABLE IF NOT EXISTS chat_meta (k TEXT PRIMARY KEY, v TEXT);
