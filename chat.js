// 상담 채팅. 화면 오른쪽 아래 떠 있는 버튼(public/chat/) → AI 상담(Claude) → 필요하면 '담당자와 대화하기'.
// 담당자 대화는 D1(chat_threads·chat_messages)에 남고, 사장님이 /admin/chat 을 열어 두면 화면에서 바로 주고받는다(2초 간격 확인).
// 새 상담이 오면 playskang@gmail.com 메일 + (연결해 두면) 사장님 카카오톡 '나와의 채팅' 알림. 자리를 비운 사이 답하면 손님 메일로도 보낸다.
// 비밀값: ANTHROPIC_API_KEY(AI 상담), FORM_URL/FORM_SECRET(메일), KAKAO_CLIENT_ID(알림, 카카오 앱에 talk_message 동의항목 필요)
import { adminToken } from './orders.js';

const OPS_MAIL = 'playskang@gmail.com';
const MODEL = 'claude-haiku-4-5';
const AI_DAILY_MAX = 600; // 하루 AI 답변 한도(크레딧 보호)
const ONLINE_MS = 45_000; // 관리 화면이 이 시간 안에 확인했으면 '담당자 대기 중'
const NOTIFY_GAP_MS = 120_000; // 같은 상담 알림은 2분에 한 번
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clip = (s, n) => String(s ?? '').replace(/\s+$/g, '').slice(0, n);
const rnd = (n) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => a[x % a.length]).join(''); };
const cookieOf = (request, key) => (request.headers.get('cookie') || '').split(/;\s*/).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]).find(([k]) => k === key)?.[1] || '';
const kst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

// 짧은 시간 연타 막기(워커 인스턴스 안)
const hits = new Map();
function limited(key, max, ms = 60_000) {
  const now = Date.now();
  if (hits.size > 2000) hits.clear();
  const a = (hits.get(key) || []).filter((t) => t > now - ms);
  if (a.length >= max) return true;
  a.push(now); hits.set(key, a);
  return false;
}

async function meta(env, k) { return (await env.LEADS.prepare('SELECT v FROM chat_meta WHERE k = ?').bind(k).first().catch(() => null))?.v ?? null; }
async function setMeta(env, k, v) { await env.LEADS.prepare('INSERT INTO chat_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v)).run(); }
async function online(env) { const v = Number(await meta(env, 'admin_seen')); return v > Date.now() - ONLINE_MS; }

/* ---------- AI 상담 ---------- */
const SYSTEM = `너는 비즈헬프 웹솔루션(m.bizhelp.kr, 운영 애드블스)의 홈페이지 제작 상담원이다. 손님은 대부분 작은 가게·회사 사장님이다.
말투: 존댓말, 짧고 쉽게. 한 번에 3~6문장. 목록이 필요하면 짧은 줄로. 마크다운 굵게·표·제목 기호(#, **)는 쓰지 않는다. 이모지 금지.
아래 [사실]에 있는 내용만 말한다. 없는 가격·기간·기능·할인·후기를 지어내지 않는다. 모르면 "정확한 건 담당자가 확인해 드릴게요"라고 하고 답 끝에 [담당자] 를 붙인다.
견적·계약·결제·환불·일정 확정·특별한 요구처럼 사람이 판단해야 하는 일이나, 손님이 사람과 이야기하고 싶어 하면 답 끝에 [담당자] 를 붙인다.
신청하고 싶어 하면 무료 신청서 https://m.bizhelp.kr/free 를 안내한다(업종 고르고 채우면 10~15분, 가입 없이도 가능).
도메인을 '무료'라고 말하지 않는다. 무료인 것은 비즈헬프 무료 주소뿐이고, 가진 도메인 연결은 작업비 50,000원, 도메인 등록비는 실비다. 가격은 [사실]의 숫자 그대로 쓴다.
검색 순위·매출을 약속하지 않는다. 홈페이지 제작과 관계없는 질문에는 정중히 상담 범위를 알려 준다.
[사실]
- 제작 상품(제작비, 기간): 원페이지형 190,000원(1주, 섹션 8개까지, 문의 폼, 휴대폰 화면 맞춤) / 템플릿형 390,000원(1주, 템플릿 28종 중 선택, 메뉴 5개, 공지 게시판 1개, 지도·문의 폼) / 기업형 690,000원(2~3주, 메뉴 12개·게시판 3개까지, 직접 글 올리는 관리자 화면, 영문 페이지는 따로 견적) / 쇼핑몰형 990,000원(3~4주, 상품 50개 등록, 장바구니·주문 관리·회원 기능, 고객 명의 결제대행사(PG) 연결).
- 맞춤 그룹웨어: 제작비 3,000,000원 + 월 관리비 55,000원, 제작 4~6주. 업무게시판·결재·사내톡·사내레터·회사 도메인 메일. 관리비에는 서버·메일 운영, 백업, 보안 업데이트, 오류 수정이 들어간다. 기능 추가는 따로 견적.
- 추가 옵션: 가진 도메인 연결 작업비 50,000원 / 게시판 추가 개당 100,000원 / 회원가입·회원 관리 100,000원 / 챗봇·상담 기능 등은 상담 후 견적.
- 서버비·SSL(보안인증서) 0원. 도메인은 고객 명의, 비용은 실비(3년 약 66,000원)이고 저희가 붙이는 돈은 없다. 도메인이 없으면 무료 주소(m.bizhelp.kr/h/상호영문 또는 업체이름.bizhelp.kr)를 준다.
- 무료로 시작: /free 신청서를 쓰고 무료형과 무료 주소를 고르면 m.bizhelp.kr/h/상호영문 으로 소개 페이지 1장이 바로 열린다. 무료형은 1페이지, 기본 검색 설정, 광고가 보일 수 있고 운영 기간은 보장하지 않는다. 여러 페이지·광고 없음·기간 보장은 유료형.
- 진행: 상담(평일 하루 안에 연락) → 자료(질문지·사진) → 자료 받고 7일 안에 초안(템플릿형 기준) → 수정 2회 무료 → 오픈·네이버 서치어드바이저·구글 서치콘솔 등록, 사이트맵 제출 → 유지관리(선택). 템플릿형은 상담부터 오픈까지 1주 이내.
- 비용 내는 때: 상담에서 범위와 금액을 정한 뒤, 시작할 때 절반·오픈 전에 나머지.
- 수정: 초안 뒤 2번까지 무료. 오픈 뒤에는 유지관리 또는 건별(글 수정 1건 5,000원부터, 페이지 1쪽 추가 50,000원).
- 유지관리(월): 라이트 19,000원(글 수정 2회, 사진 교체 1회) / 베이직 39,000원(글 수정 3회, 이미지 제작 1회, 게시글 대신 올리기 2건) / 프로 79,000원(글 수정 5회, 이미지 제작 3회, 페이지 추가 1회) / 그로스 129,000원(프로 + 페이지 추가 2회, 매달 검색 노출 점검 보고서). 12개월 먼저 내면 2개월 빼 준다. 남은 횟수는 이월 안 됨. 맡기지 않아도 사이트는 그대로 열려 있다.
- 템플릿은 색·글꼴·사진·섹션 순서를 모두 바꿀 수 있고 다른 템플릿 섹션을 섞을 수 있다. 사진·글이 없어도 질문지에 답하면 글을 다듬고, 사진은 무료 사진이나 만든 이미지로 먼저 채운다.
- 직접 글 올리기: 기업형·쇼핑몰형은 관리자 화면 있음. 원페이지형·템플릿형은 바꿀 내용을 보내면 고쳐 준다.
- 검색: 검색 등록·사이트맵·페이지별 제목/설명은 기본. 상위 노출은 보장하지 않는다.
- 기존 홈페이지 이전 가능(내용 옮기고 도메인 연결 변경, 기존 호스팅은 새 사이트 확인 뒤 해지).
- 연락은 메일(playskang@gmail.com) 또는 이 채팅의 '담당자와 대화하기'. 전화번호는 안내하지 않는다.`;

function validMsgs(m) {
  return Array.isArray(m) && m.length > 0 && m.length <= 20
    && m.every((x, i) => x && (x.role === (i % 2 === 0 ? 'user' : 'assistant')) && typeof x.content === 'string' && x.content.trim() && x.content.length <= (x.role === 'user' ? 600 : 2000))
    && m.at(-1).role === 'user';
}
async function ai(request, env) {
  let b; try { b = await request.json(); } catch { return json({ error: '요청 형식이 올바르지 않아요.' }, 400); }
  const msgs = b?.messages;
  if (!validMsgs(msgs)) return json({ error: '대화가 너무 길어요. 새로 시작하거나 담당자와 대화해 주세요.', handoff: true }, 400);
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (limited(`ai:${ip}`, 8)) return json({ error: '조금 천천히 물어봐 주세요.' }, 429);
  if (!env.ANTHROPIC_API_KEY) return json({ reply: 'AI 상담을 준비 중이에요. 담당자와 대화하기를 눌러 주시면 직접 답해 드릴게요.', handoff: true });
  const day = `ai:${kst()}`;
  const used = Number(await meta(env, day)) || 0;
  if (used >= AI_DAILY_MAX) return json({ reply: '오늘 AI 상담이 많이 몰렸어요. 담당자와 대화하기로 남겨 주시면 직접 답해 드릴게요.', handoff: true });
  await setMeta(env, day, used + 1).catch(() => {});
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 600, system: SYSTEM + (b.page ? `\n[손님이 보고 있는 페이지] ${clip(b.page, 120)}` : ''), messages: msgs.map(({ role, content }) => ({ role, content: content.trim() })) }),
      signal: AbortSignal.timeout(25_000),
    });
    const d = await r.json().catch(() => ({}));
    let text = (d.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('\n').trim();
    if (!r.ok || !text) { console.error('chat ai', r.status, JSON.stringify(d).slice(0, 300)); return json({ reply: '답을 만드는 중 문제가 생겼어요. 담당자와 대화하기로 남겨 주세요.', handoff: true }); }
    const handoff = text.includes('[담당자]');
    text = text.replace(/\s*\[담당자\]\s*/g, ' ').replace(/\*\*/g, '').trim();
    return json({ reply: text, handoff });
  } catch (e) {
    console.error('chat ai', String(e).slice(0, 200));
    return json({ reply: '연결이 늦어지고 있어요. 담당자와 대화하기로 남겨 주시면 직접 답해 드릴게요.', handoff: true });
  }
}

/* ---------- 알림 ---------- */
async function mail(env, to, subject, text, html) {
  if (!env.FORM_URL || !env.FORM_SECRET) return false;
  const r = await fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'mail', to, replyTo: OPS_MAIL, name: '비즈헬프', subject, text, html }) });
  const j = await r.json().catch(() => ({}));
  return !!j.ok;
}
async function kakaoToken(env) {
  const raw = await meta(env, 'kakao');
  if (!raw) return null;
  let t; try { t = JSON.parse(raw); } catch { return null; }
  if (t.exp > Date.now() + 60_000) return t.access;
  if (!t.refresh || !env.KAKAO_CLIENT_ID) return null;
  const r = await fetch('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env.KAKAO_CLIENT_ID, refresh_token: t.refresh, ...(env.KAKAO_CLIENT_SECRET && { client_secret: env.KAKAO_CLIENT_SECRET }) }) });
  const d = await r.json().catch(() => ({}));
  if (!d.access_token) { console.error('kakao refresh', JSON.stringify(d).slice(0, 200)); return null; }
  await setMeta(env, 'kakao', JSON.stringify({ access: d.access_token, exp: Date.now() + (d.expires_in || 21599) * 1000, refresh: d.refresh_token || t.refresh }));
  return d.access_token;
}
async function kakaoMemo(env, text, link) {
  const tk = await kakaoToken(env).catch(() => null);
  if (!tk) return false;
  const tpl = { object_type: 'text', text: clip(text, 190), link: { web_url: link, mobile_web_url: link }, button_title: '답하러 가기' };
  const r = await fetch('https://kapi.kakao.com/v2/api/talk/memo/default/send', { method: 'POST', headers: { authorization: `Bearer ${tk}`, 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: new URLSearchParams({ template_object: JSON.stringify(tpl) }) });
  if (!r.ok) console.error('kakao memo', r.status, (await r.text()).slice(0, 200));
  return r.ok;
}
async function notifyOps(env, origin, th, first, text) {
  const key = `n:${th.id}`;
  if (!first && Number(await meta(env, key)) > Date.now() - NOTIFY_GAP_MS) return;
  await setMeta(env, key, Date.now());
  const link = `${origin}/admin/chat?t=${th.id}`;
  const head = first ? '새 상담' : '상담 새 메시지';
  await Promise.allSettled([
    kakaoMemo(env, `[비즈헬프 ${head}] ${th.email}\n${clip(text, 120)}`, link),
    mail(env, OPS_MAIL, `[${head}] ${th.name || th.email} · ${clip(text, 40)}`,
      [`${head}`, `손님: ${th.name || '-'} / ${th.email}`, `페이지: ${th.page || '-'}`, '', text, '', `답하기: ${link}`].join('\n'),
      `<div style="font:15px/1.7 -apple-system,'Malgun Gothic',sans-serif;max-width:560px"><p><b>${head}</b><br>손님: ${esc(th.name || '-')} / ${esc(th.email)}<br>페이지: ${esc(th.page || '-')}</p><p style="white-space:pre-wrap;background:#f5f6f8;padding:12px 14px;border-radius:10px">${esc(text)}</p><p><a href="${esc(link)}" style="display:inline-block;background:#d23f0a;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">답하러 가기</a></p></div>`),
  ]);
}

/* ---------- 손님 쪽 담당자 대화 ---------- */
async function thread(env, id, k) {
  if (!/^[a-z0-9]{20}$/.test(id || '')) return null;
  const th = await env.LEADS.prepare('SELECT * FROM chat_threads WHERE id = ?').bind(id).first();
  return th && th.vkey === k ? th : null;
}
const msgsAfter = (env, id, after) => env.LEADS.prepare('SELECT id, at, who, text FROM chat_messages WHERE thread_id = ? AND id > ? ORDER BY id LIMIT 200').bind(id, Number(after) || 0).all().then((r) => r.results || []);

async function start(request, env, url) {
  let b; try { b = await request.json(); } catch { return json({ error: '요청 형식이 올바르지 않아요.' }, 400); }
  const email = clip(b.email, 100).trim().toLowerCase();
  const text = clip(b.text, 1000).trim();
  if (!EMAIL_RE.test(email)) return json({ error: '답을 받을 이메일을 적어 주세요.', field: 'email' }, 400);
  if (!text) return json({ error: '궁금한 점을 적어 주세요.', field: 'text' }, 400);
  if (b.agree !== true) return json({ error: '개인정보 수집·이용에 동의해 주세요.', field: 'agree' }, 400);
  if (b.website) return json({ ok: true, id: rnd(20), k: rnd(20) }); // 자동 등록 봇
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (env.LEAD_RATE_LIMITER) { const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `chat:${ip}` }); if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429); }
  const th = { id: rnd(20), vkey: rnd(20), email, name: clip(b.name, 40).trim(), page: clip(b.page, 200) };
  const hist = (Array.isArray(b.history) ? b.history : []).slice(-10).filter((x) => x && typeof x.content === 'string').map((x) => `${x.role === 'user' ? '손님' : 'AI'}: ${clip(x.content, 400)}`).join('\n');
  const db = env.LEADS;
  await db.batch([
    db.prepare("INSERT INTO chat_threads (id, vkey, email, name, page, admin_unread, visitor_seen) VALUES (?, ?, ?, ?, ?, 1, datetime('now'))").bind(th.id, th.vkey, th.email, th.name, th.page),
    ...(hist ? [db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'bot', ?)").bind(th.id, `(AI 상담 내용)\n${hist}`)] : []),
    db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'user', ?)").bind(th.id, text),
  ]);
  await notifyOps(env, url.origin, th, true, text).catch((e) => console.error('chat notify', String(e)));
  return json({ ok: true, id: th.id, k: th.vkey, online: await online(env) });
}
async function visitorThread(request, env, url, id) {
  const k = url.searchParams.get('k') || '';
  if (request.method === 'GET') {
    const th = await thread(env, id, k);
    if (!th) return json({ error: '대화를 찾을 수 없어요.' }, 404);
    await env.LEADS.prepare("UPDATE chat_threads SET visitor_seen = datetime('now') WHERE id = ?").bind(id).run();
    return json({ ok: true, msgs: await msgsAfter(env, id, url.searchParams.get('after')), online: await online(env), status: th.status });
  }
  if (request.method !== 'POST') return json({ error: '허용되지 않은 요청이에요.' }, 405);
  let b; try { b = await request.json(); } catch { return json({ error: '요청 형식이 올바르지 않아요.' }, 400); }
  const th = await thread(env, id, b.k);
  if (!th) return json({ error: '대화를 찾을 수 없어요.' }, 404);
  const text = clip(b.text, 1000).trim();
  if (!text) return json({ error: '내용을 적어 주세요.' }, 400);
  if (limited(`live:${id}`, 20)) return json({ error: '조금 천천히 보내 주세요.' }, 429);
  const db = env.LEADS;
  await db.batch([
    db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'user', ?)").bind(id, text),
    db.prepare("UPDATE chat_threads SET updated_at = datetime('now'), visitor_seen = datetime('now'), admin_unread = admin_unread + 1, status = 'open' WHERE id = ?").bind(id),
  ]);
  if (!(await online(env))) await notifyOps(env, url.origin, th, false, text).catch(() => {});
  return json({ ok: true });
}

/* ---------- 관리 화면 /admin/chat ---------- */
async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  return (request.headers.get('cookie') || '').split(/;\s*/).includes(`mba=${await adminToken(env)}`);
}
async function adminApi(request, env, url, rest) {
  const db = env.LEADS;
  await setMeta(env, 'admin_seen', Date.now()).catch(() => {});
  if (rest === 'list') {
    const { results } = await db.prepare(`SELECT t.id, t.email, t.name, t.page, t.status, t.admin_unread, t.updated_at, t.created_at,
      (SELECT text FROM chat_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last,
      (SELECT who FROM chat_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_who,
      (strftime('%s','now') - strftime('%s', t.visitor_seen)) AS seen_ago
      FROM chat_threads t ORDER BY t.updated_at DESC LIMIT 100`).all();
    return json({ ok: true, threads: results, kakao: !!(await meta(env, 'kakao')), ai: !!env.ANTHROPIC_API_KEY, aiToday: Number(await meta(env, `ai:${kst()}`)) || 0, aiMax: AI_DAILY_MAX });
  }
  const m = rest.match(/^t\/([a-z0-9]{20})(?:\/(close|open))?$/);
  if (!m) return json({ error: 'not found' }, 404);
  const id = m[1];
  const th = await db.prepare('SELECT * FROM chat_threads WHERE id = ?').bind(id).first();
  if (!th) return json({ error: '대화를 찾을 수 없어요.' }, 404);
  if (request.method === 'GET') {
    await db.prepare('UPDATE chat_threads SET admin_unread = 0 WHERE id = ?').bind(id).run();
    const seen = await db.prepare("SELECT (strftime('%s','now') - strftime('%s', visitor_seen)) AS s FROM chat_threads WHERE id = ?").bind(id).first();
    return json({ ok: true, thread: { ...th, vkey: undefined, seen_ago: seen?.s }, msgs: await msgsAfter(env, id, url.searchParams.get('after')) });
  }
  if (request.headers.get('origin') !== url.origin) return json({ error: 'forbidden' }, 403);
  if (m[2]) { await db.prepare('UPDATE chat_threads SET status = ? WHERE id = ?').bind(m[2] === 'close' ? 'closed' : 'open', id).run(); return json({ ok: true }); }
  let b; try { b = await request.json(); } catch { return json({ error: 'bad' }, 400); }
  const text = clip(b.text, 2000).trim();
  if (!text) return json({ error: '내용을 적어 주세요.' }, 400);
  await db.batch([
    db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'admin', ?)").bind(id, text),
    db.prepare("UPDATE chat_threads SET updated_at = datetime('now'), admin_unread = 0 WHERE id = ?").bind(id),
  ]);
  // 손님이 1분 넘게 화면을 안 보고 있으면 메일로도 보낸다(같은 대화는 5분에 한 번)
  const seen = await db.prepare("SELECT (strftime('%s','now') - strftime('%s', visitor_seen)) AS s, (strftime('%s','now') - strftime('%s', COALESCE(mailed_at, '2000-01-01'))) AS m FROM chat_threads WHERE id = ?").bind(id).first();
  let mailed = false;
  if ((seen?.s ?? 999) > 60 && (seen?.m ?? 9999) > 300) {
    const back = `${url.origin}/?chat=${id}.${th.vkey}`;
    mailed = await mail(env, th.email, '[비즈헬프] 상담 답변이 도착했어요', [`비즈헬프 담당자 답변입니다.`, '', text, '', `이어서 대화하기: ${back}`, '', '이 메일에 바로 답장하셔도 돼요.'].join('\n'),
      `<div style="font:15px/1.7 -apple-system,'Malgun Gothic',sans-serif;max-width:560px;color:#18191b"><p>비즈헬프 담당자 답변입니다.</p><p style="white-space:pre-wrap;background:#f5f6f8;padding:12px 14px;border-radius:10px">${esc(text)}</p><p><a href="${esc(back)}" style="display:inline-block;background:#d23f0a;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">이어서 대화하기</a></p><p style="color:#5f646d;font-size:13px">이 메일에 바로 답장하셔도 돼요.</p></div>`).catch(() => false);
    if (mailed) await db.prepare("UPDATE chat_threads SET mailed_at = datetime('now') WHERE id = ?").bind(id).run();
  }
  return json({ ok: true, mailed });
}

// 카카오 '나에게 보내기' 연결: 관리 화면 버튼 → 카카오 동의(talk_message) → 기존 Redirect URI(/auth/kakao/callback)로 돌아옴
async function kakaoStart(env, url) {
  if (!env.KAKAO_CLIENT_ID) return new Response('KAKAO_CLIENT_ID 없음', { status: 503 });
  const state = `memo-${rnd(20)}`;
  const u = new URL('https://kauth.kakao.com/oauth/authorize');
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: env.KAKAO_CLIENT_ID, redirect_uri: `${url.origin}/auth/kakao/callback`, state, scope: 'talk_message' })) u.searchParams.set(k, v);
  return new Response(null, { status: 302, headers: { location: u.toString(), 'set-cookie': `mbk=${state}; Path=/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
}
async function kakaoCallback(request, env, url) {
  const q = url.searchParams, state = q.get('state') || '';
  const clear = 'mbk=; Path=/auth; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
  const done = (msg) => new Response(null, { status: 303, headers: { location: `/admin/chat?kakao=${msg}`, 'set-cookie': clear } });
  if (!state || cookieOf(request, 'mbk') !== state) return done('retry');
  if (q.get('error') || !q.get('code')) return done('cancel');
  const r = await fetch('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: new URLSearchParams({ grant_type: 'authorization_code', client_id: env.KAKAO_CLIENT_ID, redirect_uri: `${url.origin}/auth/kakao/callback`, code: q.get('code'), ...(env.KAKAO_CLIENT_SECRET && { client_secret: env.KAKAO_CLIENT_SECRET }) }) });
  const d = await r.json().catch(() => ({}));
  if (!d.access_token) { console.error('kakao memo token', JSON.stringify(d).slice(0, 200)); return done('fail'); }
  if (!String(d.scope || '').includes('talk_message')) return done('noscope');
  await setMeta(env, 'kakao', JSON.stringify({ access: d.access_token, exp: Date.now() + (d.expires_in || 21599) * 1000, refresh: d.refresh_token }));
  const ok = await kakaoMemo(env, '비즈헬프 상담 알림이 연결됐어요. 새 상담이 오면 여기로 알려 드릴게요.', `${url.origin}/admin/chat`);
  return done(ok ? 'ok' : 'sendfail');
}

export async function chatRoutes(request, env, url) {
  const p = url.pathname;
  if (p === '/chat/admin.html' || p === '/chat/admin') return new Response('Not found', { status: 404 });
  if (p === '/auth/kakao/callback' && (url.searchParams.get('state') || '').startsWith('memo-')) return env.LEADS ? kakaoCallback(request, env, url) : null;
  if (p.startsWith('/api/chat')) {
    if (!env.LEADS) return json({ error: '준비 중이에요.' }, 503);
    if (request.method === 'POST' && request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
    if (p === '/api/chat/ai' && request.method === 'POST') return ai(request, env);
    if (p === '/api/chat/start' && request.method === 'POST') return start(request, env, url);
    if (p === '/api/chat/status') return json({ online: await online(env), ai: !!env.ANTHROPIC_API_KEY });
    const m = p.match(/^\/api\/chat\/t\/([a-z0-9]{20})$/);
    if (m) return visitorThread(request, env, url, m[1]);
    return json({ error: 'not found' }, 404);
  }
  if (p === '/admin/chat' || p.startsWith('/admin/chat/')) {
    if (!(await isAdmin(request, env))) return new Response(null, { status: 302, headers: { location: '/admin' } });
    if (p === '/admin/chat/kakao') return kakaoStart(env, url);
    if (p.startsWith('/admin/chat/api/')) return adminApi(request, env, url, p.slice('/admin/chat/api/'.length));
    const a = await env.ASSETS.fetch(new Request(new URL('/chat/admin', url), { headers: request.headers }));
    return new Response(a.body, { status: a.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  }
  return null;
}
