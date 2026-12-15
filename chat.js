// 상담 채팅. m.bizhelp.kr 과 on.bizhelp.kr 의 떠 있는 상담 버튼(public/chat/chat.js)이 모두 여기(m.bizhelp.kr/api/chat/*)로 온다.
// 1) 손님이 이메일이나 휴대폰 번호를 남기면 대화가 열린다(/api/chat/start).
// 2) 손님 글마다 AI(Claude)가 답한다. 모든 글과 답은 D1(chat_threads·chat_messages)에 남는다.
// 3) '담당자와 대화하기'를 누르거나 담당자가 관리 화면에서 답하면 AI는 멈추고 사람끼리 대화한다.
// 4) 담당자가 답했는데 손님이 창을 닫았으면 이메일로 답이 간다(휴대폰만 남긴 손님은 관리 화면에서 번호를 보고 직접 연락).
// 관리: /admin/chat(실시간 응대), /admin/chat/log(상담 기록 보기·검색·CSV 내려받기·삭제). 1년 지난 기록은 자동으로 지운다.
// 새 상담 알림: playskang@gmail.com 메일 + (연결해 두면) 카카오톡 '나와의 채팅'.
// 비밀값: ANTHROPIC_API_KEY(AI), FORM_URL/FORM_SECRET(메일), KAKAO_CLIENT_ID(알림, 카카오 앱에 talk_message 동의항목 필요)
import { adminToken } from './orders.js';
import { CHAT_SYSTEM_PROMPT as ON_PROMPT_RAW } from './chat-on/scripts.js';

const OPS_MAIL = 'playskang@gmail.com';
const MODEL = 'claude-haiku-4-5';
const AI_DAILY_MAX = 600; // 사이트별 하루 AI 답변 한도(크레딧 보호)
const ONLINE_MS = 45_000; // 관리 화면이 이 시간 안에 확인했으면 '담당자 대기 중'
const NOTIFY_GAP_MS = 120_000; // 같은 상담 알림은 2분에 한 번
const KEEP_DAYS = 365; // 상담 기록 보관 기간
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clip = (s, n) => String(s ?? '').replace(/\s+$/g, '').slice(0, n);
const rnd = (n) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => a[x % a.length]).join(''); };
const cookieOf = (request, key) => (request.headers.get('cookie') || '').split(/;\s*/).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]).find(([k]) => k === key)?.[1] || '';
const kst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
export const fmtPhone = (p) => { const d = String(p || ''); return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d; };
const contactOf = (th) => [th.email, fmtPhone(th.phone)].filter(Boolean).join(' / ');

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

/* ---------- 사이트별 설정 ---------- */
const GATE_NOTE = `[상담창 안내] 손님은 이미 연락처(이메일 또는 휴대폰 번호)를 남기고 대화를 시작했다. 연락처를 다시 묻지 않는다.
견적·계약·결제·환불·일정 확정·자료 전달·특별한 요구처럼 사람이 판단해야 하는 일이거나, 손님이 사람과 이야기하고 싶어 하면 답 끝에 [담당자] 를 붙인다. 그러면 화면에 '담당자와 대화하기' 버튼이 뜬다.
담당자는 이 상담창에서 바로 답하거나, 자리를 비웠으면 남긴 연락처로 답한다. 정확한 답 시간을 약속하지 않는다.
마크다운 굵게·표·제목 기호(#, **)는 쓰지 않는다. 이모지 금지.`;

const SYSTEM_M = `너는 비즈헬프 웹솔루션(m.bizhelp.kr, 운영 애드블스)의 홈페이지 제작 AI 상담원이다. 손님은 대부분 작은 가게·회사 사장님이다. AI임을 숨기지 않는다.
말투: 존댓말, 짧고 쉽게. 한 번에 3~6문장. 목록이 필요하면 짧은 줄로.
아래 [사실]에 있는 내용만 말한다. 없는 가격·기간·기능·할인·후기를 지어내지 않는다. 모르면 "정확한 건 담당자가 확인해 드릴게요"라고 하고 답 끝에 [담당자] 를 붙인다.
신청하고 싶어 하면 신청서 https://m.bizhelp.kr/free 를 안내한다(업종 고르고 채우면 10~15분, 가입 없이도 가능).
도메인을 '무료'라고 말하지 않는다. 비용이 들지 않는 것은 비즈헬프 기본 주소뿐이고, 가진 도메인 연결은 작업비 50,000원, 도메인 등록비는 실비다. 가격은 [사실]의 숫자 그대로 쓴다.
검색 순위·매출을 약속하지 않는다. 홈페이지 제작과 관계없는 질문에는 정중히 상담 범위를 알려 준다.
${GATE_NOTE}
[사실]
- 제작 요금(2026-12-09~): 기본형 하나. 사이트 제작 개발비 0원, 서버유지비 월 29,900원(최소 1년 계약, 첫 결제 1년치 358,800원). 기본형에 페이지 5개, 게시판 1개, 템플릿 84종 전부(잠금 없음), 문의 폼·지도·휴대폰 화면 맞춤, 서버·SSL이 들어간다. 기간은 기본 1주, 추가 기능에 따라 2~4주.
- 맞춤 그룹웨어: 제작비 3,000,000원 + 월 관리비 55,000원, 제작 4~6주. 업무게시판·결재·사내톡·사내레터·회사 도메인 메일. 관리비에는 서버·메일 운영, 백업, 보안 업데이트, 오류 수정이 들어간다. 기능 추가는 따로 견적.
- 랜딩페이지(원페이지, 한 페이지): 개발비 1회만 내고 유지비 0원(m.bizhelp.kr/free 신청서 또는 m.bizhelp.kr/order?plan=landing 에서 결제). 기본형 개발비 30,000원(정가 60,000원에서 할인), 고급형 개발비 80,000원(정가 100,000원에서 할인, 추천 상품: 기본형 전부 + 업종 맞춤 디자인·홍보 문구 작성·이미지 5장 제작·검색·AI 답변 노출 설정·수정 3회). 둘 다 문의·신청 폼, 휴대폰 화면 맞춤, HTTPS 보안인증서(SSL), GA4 검색·방문 통계 포함. 내 도메인 연결 기술료 50,000원은 별도. 작업자가 실시간으로 개발 작업 중이라 전화 상담은 어렵고 문자로 답한다. 신청 순서대로(선착순) 작업해 결과물을 보낸다.
- 기본형과 랜딩 기본형 모두 GA4 검색·방문 통계 페이지 제공 포함(방문자 수·유입 경로를 보는 통계 화면). 게시판·여러 페이지·회원 기능이 필요하면 기본형.
- 추가 개발(1회 비용, 유지비와 함께 결제): 페이지 6개째부터(5페이지 초과) 개당 50,000원 / 게시판 2개째부터(1개 초과) 개당 100,000원 / 회원가입·로그인 100,000원 / 회원관리(회원 목록·등급 관리 화면) 100,000원 / 온라인 예약 100,000원 / 쇼핑몰 700,000원(장바구니·주문 관리, 고객 명의 결제대행사(PG) 연결) / 내 도메인 연결 기술료 50,000원(1회) / 챗봇·상담 기능 등은 상담 후 견적.
- 서버·SSL(보안인증서)은 월 29,900원 유지비에 들어 있다. 도메인은 고객 명의, 비용은 실비(3년 약 66,000원)이고 저희가 붙이는 돈은 없다. 도메인이 없으면 기본 주소(m.bizhelp.kr/h/ 뒤에 상호를 영문으로 바꾼 주소, 예: 윤인테리어 → m.bizhelp.kr/h/yooninterior)를 준다. 주소에 한글을 쓰지 않는다.
- 신청: /free 신청서에서 템플릿·메뉴를 고르고 기본형으로 신청하면, 결제(1년 유지비 + 고른 추가 개발·도메인 1회 비용) 뒤 제작을 시작한다. 시안만 먼저 받아 볼 수도 있다.
- 진행: 상담(평일 하루 안에 연락) → 자료(질문지·사진) → 자료 받고 7일 안에 초안(템플릿형 기준) → 수정 2회 무료 → 오픈·네이버 서치어드바이저·구글 서치콘솔 등록, 사이트맵 제출 → 유지관리(선택). 템플릿형은 상담부터 오픈까지 1주 이내.
- 비용 내는 때: 상담에서 범위와 금액을 정한 뒤, 시작할 때 절반·오픈 전에 나머지.
- 수정: 초안 뒤 2번까지 무료. 오픈 뒤에는 유지관리 또는 건별(글 수정 1건 5,000원부터, 페이지 1쪽 추가 50,000원).
- 유지관리(월): 라이트 19,000원(글 수정 2회, 사진 교체 1회) / 베이직 39,000원(글 수정 3회, 이미지 제작 1회, 게시글 대신 올리기 2건) / 프로 79,000원(글 수정 5회, 이미지 제작 3회, 페이지 추가 1회) / 그로스 129,000원(프로 + 페이지 추가 2회, 매달 검색 노출 점검 보고서). 12개월 먼저 내면 2개월 빼 준다. 남은 횟수는 이월 안 됨. 맡기지 않아도 사이트는 그대로 열려 있다.
- 템플릿은 색·글꼴·사진·섹션 순서를 모두 바꿀 수 있고 다른 템플릿 섹션을 섞을 수 있다. 사진·글이 없어도 질문지에 답하면 글을 다듬고, 사진은 무료 사진이나 만든 이미지로 먼저 채운다.
- 직접 글 올리기: 기업형·쇼핑몰형은 관리자 화면 있음. 원페이지형·템플릿형은 바꿀 내용을 보내면 고쳐 준다.
- 검색: 검색 등록·사이트맵·페이지별 제목/설명은 기본. 상위 노출은 보장하지 않는다.
- 기존 홈페이지 이전 가능(내용 옮기고 도메인 연결 변경, 기존 호스팅은 새 사이트 확인 뒤 해지).
- 연락은 메일(playskang@gmail.com) 또는 이 채팅의 '담당자와 대화하기'. 사장님 전화번호는 안내하지 않는다.`;

// on.bizhelp.kr 상담 자료(chat-on/ 은 on.bizhelp 저장소 chat/ 의 복사본). 예전 '시연봇·자동 접수 안 됨' 문구는 지금 기능에 맞게 바꾼다.
const ON_PROMPT = ON_PROMPT_RAW
  .replace(' 이 사이트의 상담봇은 시연용이며 사람 상담을 자동 접수하지 않습니다.', '')
  .replace(" 이 사이트의 시연봇이 사람 상담을 자동 접수하거나 실시간으로 연결한다고 말하지 마세요.", '')
  .replace("채팅창 상단의 '무료 진단 신청'을 안내하세요.", '무료 진단 신청서(https://on.bizhelp.kr/?service=general#apply)를 안내하세요.')
  .replace(/무료 진단 폼은 서버에 자동 접수되지 않습니다\.[^]*?담당자가 연락한다고 말하지 마세요\./, '무료 진단 신청서는 사이트에서 바로 접수되고 답은 이메일로 드립니다.')
  + '\n\n' + GATE_NOTE + '\n전화·문자·카카오톡 상담을 한다고 말하지 않는다. 담당자 연결이 필요하면 이 상담창의 [담당자] 표시로 넘긴다.';

const SITES = {
  m: { name: '비즈헬프', system: SYSTEM_M, replyTo: OPS_MAIL },
  on: { name: 'On비즈헬프', system: ON_PROMPT, replyTo: 'cosmos0302@kakao.com' },
};
// 다른 사이트에서 상담 버튼을 쓸 때(브라우저 Origin 으로 사이트를 정한다)
const FOREIGN = { 'https://on.bizhelp.kr': 'on', 'https://make.bizhelp.kr': 'on' };
function siteOf(request, env, url) {
  const o = request.headers.get('origin');
  if (!o || o === url.origin) return { site: 'm', origin: url.origin, cors: null };
  if (FOREIGN[o]) return { site: FOREIGN[o], origin: o, cors: o };
  if (env.DEV && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(o)) return { site: 'on', origin: o, cors: o }; // 로컬 시험
  return null;
}
const corsHeaders = (o) => (o ? { 'access-control-allow-origin': o, vary: 'Origin' } : {});

/* ---------- AI ---------- */
async function aiReply(env, th, history) {
  const cfg = SITES[th.site] || SITES.m;
  if (!env.ANTHROPIC_API_KEY) return { text: 'AI 상담을 준비 중이에요. 담당자와 대화하기를 눌러 주시면 직접 답해 드릴게요.', handoff: true };
  const day = `ai:${th.site}:${kst()}`;
  const used = Number(await meta(env, day)) || 0;
  if (used >= AI_DAILY_MAX) return { text: '오늘 AI 상담이 많이 몰렸어요. 담당자와 대화하기를 눌러 남겨 주시면 직접 답해 드릴게요.', handoff: true };
  await setMeta(env, day, used + 1).catch(() => {});
  const sys = `${cfg.system}\n[손님] ${th.name ? `이름 ${th.name}, ` : ''}보고 있는 페이지 ${clip(th.page || '/', 120)}`;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 600, system: sys, messages: history }),
      signal: AbortSignal.timeout(25_000),
    });
    const d = await r.json().catch(() => ({}));
    let text = (d.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('\n').trim();
    if (!r.ok || !text) { console.error('chat ai', r.status, JSON.stringify(d).slice(0, 300)); return { text: '답을 만드는 중 문제가 생겼어요. 담당자와 대화하기를 눌러 남겨 주세요.', handoff: true }; }
    const handoff = text.includes('[담당자]');
    text = text.replace(/\s*\[담당자\]\s*/g, ' ').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^\s*#{1,6}\s+/gm, '').trim();
    return { text: clip(text, 2000), handoff };
  } catch (e) {
    console.error('chat ai', String(e).slice(0, 200));
    return { text: '연결이 늦어지고 있어요. 담당자와 대화하기를 눌러 남겨 주시면 직접 답해 드릴게요.', handoff: true };
  }
}
// DB 대화 → Claude 형식(user/assistant 번갈아, user로 시작·끝)
async function historyOf(env, id) {
  const { results } = await env.LEADS.prepare("SELECT who, text FROM chat_messages WHERE thread_id = ? AND who IN ('user','bot') ORDER BY id DESC LIMIT 24").bind(id).all();
  const out = [];
  for (const m of (results || []).reverse()) {
    const role = m.who === 'user' ? 'user' : 'assistant';
    if (out.length && out.at(-1).role === role) out.at(-1).content += `\n${m.text}`;
    else out.push({ role, content: m.text });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

/* ---------- 알림 ---------- */
async function mail(env, to, subject, text, html, replyTo = OPS_MAIL, from = '비즈헬프') {
  if (!env.FORM_URL || !env.FORM_SECRET) return false;
  const r = await fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'mail', to, replyTo, name: from, subject, text, html }) });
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
// kind: new(첫 질문) | handoff(담당자 연결 요청) | msg(담당자 대화 중 새 글)
async function notifyOps(env, adminOrigin, th, kind, text) {
  const key = `n:${th.id}`;
  if (kind === 'msg' && Number(await meta(env, key)) > Date.now() - NOTIFY_GAP_MS) return;
  await setMeta(env, key, Date.now());
  const link = `${adminOrigin}/admin/chat?t=${th.id}`;
  const site = SITES[th.site]?.name || th.site;
  const head = { new: '새 상담(AI 응대 중)', handoff: '담당자 연결 요청', msg: '상담 새 메시지' }[kind];
  const who = `${th.name ? `${th.name} · ` : ''}${contactOf(th)}`;
  await Promise.allSettled([
    kind !== 'new' || !(await online(env)) ? kakaoMemo(env, `[${site} ${head}] ${who}\n${clip(text, 120)}`, link) : null,
    mail(env, OPS_MAIL, `[비즈헬프] ${site} ${head} · ${who} · ${clip(text, 40)}`, // Apps Script는 제목이 '[비즈헬프]'로 시작해야 보낸다
      [`${site} ${head}`, `손님: ${who}`, `페이지: ${th.origin || ''}${th.page || ''}`, '', text, '', `답하기: ${link}`].join('\n'),
      `<div style="font:15px/1.7 -apple-system,'Malgun Gothic',sans-serif;max-width:560px"><p><b>${esc(site)} ${head}</b><br>손님: ${esc(who)}<br>페이지: ${esc((th.origin || '') + (th.page || ''))}</p><p style="white-space:pre-wrap;background:#f5f6f8;padding:12px 14px;border-radius:10px">${esc(text)}</p><p><a href="${esc(link)}" style="display:inline-block;background:#d23f0a;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">${kind === 'new' ? '대화 보기' : '답하러 가기'}</a></p></div>`),
  ]);
}

/* ---------- 손님 쪽 ---------- */
async function thread(env, id, k) {
  if (!/^[a-z0-9]{20}$/.test(id || '')) return null;
  const th = await env.LEADS.prepare('SELECT * FROM chat_threads WHERE id = ?').bind(id).first();
  return th && th.vkey === k ? th : null;
}
const msgsAfter = (env, id, after) => env.LEADS.prepare('SELECT id, at, who, text FROM chat_messages WHERE thread_id = ? AND id > ? ORDER BY id LIMIT 300').bind(id, Number(after) || 0).all().then((r) => r.results || []);
async function readJson(request) { try { return await request.json(); } catch { return null; } }

export function parseContact(raw) {
  const s = clip(raw, 100).trim();
  if (EMAIL_RE.test(s)) return { email: s.toLowerCase(), phone: null };
  const d = s.replace(/[\s\-().+]/g, '').replace(/^82(?=1)/, '0');
  if (/^01[016789]\d{7,8}$/.test(d) || /^0(2|[3-6][1-5]|70)\d{7,8}$/.test(d)) return { email: null, phone: d };
  return null;
}

async function start(request, env, url, S) {
  const b = await readJson(request);
  if (!b) return json({ error: '요청 형식이 올바르지 않아요.' }, 400);
  const c = parseContact(b.contact);
  if (!c) return json({ error: '답을 받을 이메일이나 휴대폰 번호를 정확히 적어 주세요.', field: 'contact' }, 400);
  if (b.agree !== true) return json({ error: '개인정보 수집·이용에 동의해 주세요.', field: 'agree' }, 400);
  if (b.website) return json({ ok: true, id: rnd(20), k: rnd(20) }); // 자동 등록 봇
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (limited(`start:${ip}`, 6)) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  if (env.LEAD_RATE_LIMITER) { const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `chat:${ip}` }); if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429); }
  const th = { id: rnd(20), vkey: rnd(20), site: S.site, origin: S.origin, ...c, name: clip(b.name, 40).trim(), page: clip(b.page, 200) };
  await env.LEADS.prepare("INSERT INTO chat_threads (id, vkey, site, origin, email, phone, name, page, visitor_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))")
    .bind(th.id, th.vkey, th.site, th.origin, th.email, th.phone, th.name, th.page).run();
  return json({ ok: true, id: th.id, k: th.vkey, online: await online(env), via: th.email ? 'email' : 'phone' });
}

async function visitorThread(request, env, url, id, action) {
  if (request.method === 'GET') {
    const th = await thread(env, id, url.searchParams.get('k') || '');
    if (!th) return json({ error: '대화를 찾을 수 없어요.' }, 404);
    await env.LEADS.prepare("UPDATE chat_threads SET visitor_seen = datetime('now') WHERE id = ?").bind(id).run();
    return json({ ok: true, msgs: await msgsAfter(env, id, url.searchParams.get('after')), online: await online(env), mode: th.mode, status: th.status, via: th.email ? 'email' : 'phone' });
  }
  if (request.method !== 'POST') return json({ error: '허용되지 않은 요청이에요.' }, 405);
  const b = await readJson(request);
  const th = b && await thread(env, id, b.k);
  if (!th) return json({ error: '대화를 찾을 수 없어요.' }, 404);
  const db = env.LEADS;
  const touch = "UPDATE chat_threads SET updated_at = datetime('now'), visitor_seen = datetime('now'), status = 'open'";

  if (action === 'human') { // '담당자와 대화하기'
    if (th.mode !== 'human') {
      const on = await online(env);
      const note = on ? '담당자 연결을 요청했어요. 이 창에서 바로 답드릴게요.' : `담당자가 잠시 자리를 비웠어요. 확인하는 대로 이 창과 남기신 ${th.email ? '이메일' : '휴대폰 번호'}로 답드릴게요.`;
      await db.batch([
        db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'sys', ?)").bind(id, note),
        db.prepare(`${touch}, mode = 'human', admin_unread = admin_unread + 1 WHERE id = ?`).bind(id),
      ]);
      const last = (await db.prepare("SELECT text FROM chat_messages WHERE thread_id = ? AND who = 'user' ORDER BY id DESC LIMIT 1").bind(id).first())?.text || '(질문 전)';
      await notifyOps(env, url.origin, th, 'handoff', last).catch((e) => console.error('chat notify', String(e)));
    }
    return json({ ok: true, online: await online(env) });
  }

  const text = clip(b.text, 1000).trim();
  if (!text) return json({ error: '내용을 적어 주세요.' }, 400);
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  if (limited(`msg:${id}`, 12) || limited(`msgip:${ip}`, 20)) return json({ error: '조금 천천히 보내 주세요.' }, 429);
  const first = !th.msg_count;
  await db.batch([
    db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'user', ?)").bind(id, text),
    db.prepare(`${touch}, msg_count = msg_count + 1${th.mode === 'human' ? ', admin_unread = admin_unread + 1' : ''} WHERE id = ?`).bind(id),
  ]);
  if (th.mode === 'human') {
    if (!(await online(env))) await notifyOps(env, url.origin, th, 'msg', text).catch(() => {});
    return json({ ok: true });
  }
  if (first) notifyOps(env, url.origin, th, 'new', text).catch(() => {}); // 기다리지 않음
  const ip2 = limited(`ai:${ip}`, 10);
  const r = ip2 ? { text: '조금 천천히 물어봐 주세요.', handoff: false } : await aiReply(env, th, await historyOf(env, id));
  // AI가 답하는 사이 담당자가 끼어들었으면 AI 답은 버린다
  const now = await db.prepare('SELECT mode FROM chat_threads WHERE id = ?').bind(id).first();
  if (now?.mode === 'human') return json({ ok: true });
  await db.batch([
    db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'bot', ?)").bind(id, r.text),
    db.prepare("UPDATE chat_threads SET updated_at = datetime('now'), msg_count = msg_count + 1 WHERE id = ?").bind(id),
  ]);
  return json({ ok: true, handoff: r.handoff });
}

/* ---------- 관리 ---------- */
async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  return (request.headers.get('cookie') || '').split(/;\s*/).includes(`mba=${await adminToken(env)}`);
}
async function cleanup(env) {
  const day = kst();
  if ((await meta(env, 'cleanup')) === day) return;
  await setMeta(env, 'cleanup', day);
  const cut = `-${KEEP_DAYS} days`;
  const db = env.LEADS;
  await db.batch([
    db.prepare("DELETE FROM chat_messages WHERE thread_id IN (SELECT id FROM chat_threads WHERE updated_at < datetime('now', ?))").bind(cut),
    db.prepare("DELETE FROM chat_threads WHERE updated_at < datetime('now', ?)").bind(cut),
  ]);
}
const THREAD_COLS = `t.id, t.site, t.origin, t.email, t.phone, t.name, t.page, t.mode, t.status, t.admin_unread, t.msg_count, t.created_at, t.updated_at,
  (strftime('%s','now') - strftime('%s', t.visitor_seen)) AS seen_ago`;
function logWhere(url) {
  const q = url.searchParams, w = [], a = [];
  if (['m', 'on'].includes(q.get('site'))) { w.push('t.site = ?'); a.push(q.get('site')); }
  if (['ai', 'human'].includes(q.get('mode'))) { w.push('t.mode = ?'); a.push(q.get('mode')); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.get('from') || '')) { w.push("t.created_at >= datetime(?, '-9 hours')"); a.push(q.get('from')); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.get('to') || '')) { w.push("t.created_at < datetime(?, '+15 hours')"); a.push(q.get('to')); }
  const s = clip(q.get('q'), 60).trim();
  if (s) {
    const like = `%${s.replace(/[%_]/g, '')}%`, digits = s.replace(/\D/g, '');
    w.push(`(t.email LIKE ? OR t.name LIKE ?${digits.length >= 4 ? ' OR t.phone LIKE ?' : ''} OR EXISTS (SELECT 1 FROM chat_messages m WHERE m.thread_id = t.id AND m.text LIKE ?))`);
    a.push(like, like, ...(digits.length >= 4 ? [`%${digits}%`] : []), like);
  }
  return { where: w.length ? `WHERE ${w.join(' AND ')}` : '', args: a };
}
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toKst = (s) => (s ? new Date(new Date(`${s.replace(' ', 'T')}Z`).getTime() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : '');

async function adminApi(request, env, url, rest) {
  const db = env.LEADS;
  if (rest === 'list') { // 실시간 응대 화면(4초마다)
    await setMeta(env, 'admin_seen', Date.now()).catch(() => {});
    await cleanup(env).catch((e) => console.error('chat cleanup', String(e)));
    const { results } = await db.prepare(`SELECT ${THREAD_COLS},
      (SELECT text FROM chat_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last,
      (SELECT who FROM chat_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_who
      FROM chat_threads t WHERE t.msg_count > 0 OR t.mode = 'human' ORDER BY t.updated_at DESC LIMIT 100`).all();
    return json({ ok: true, threads: results, kakao: !!(await meta(env, 'kakao')), ai: !!env.ANTHROPIC_API_KEY, aiToday: { m: Number(await meta(env, `ai:m:${kst()}`)) || 0, on: Number(await meta(env, `ai:on:${kst()}`)) || 0 }, aiMax: AI_DAILY_MAX });
  }
  if (rest === 'log' || rest === 'log.csv') { // 상담 기록 페이지
    const { where, args } = logWhere(url);
    if (rest === 'log') {
      const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
      const total = (await db.prepare(`SELECT COUNT(*) AS n FROM chat_threads t ${where}`).bind(...args).first())?.n || 0;
      const { results } = await db.prepare(`SELECT ${THREAD_COLS},
        (SELECT text FROM chat_messages m WHERE m.thread_id = t.id AND m.who = 'user' ORDER BY m.id LIMIT 1) AS first_q,
        (SELECT COUNT(*) FROM chat_messages m WHERE m.thread_id = t.id AND m.who = 'admin') AS admin_n
        FROM chat_threads t ${where} ORDER BY t.created_at DESC LIMIT 50 OFFSET ?`).bind(...args, page * 50).all();
      return json({ ok: true, total, page, threads: results });
    }
    const { results } = await db.prepare(`SELECT t.created_at AS started, t.site, t.name, t.email, t.phone, t.mode, t.page, t.id, m.at, m.who, m.text
      FROM chat_threads t JOIN chat_messages m ON m.thread_id = t.id ${where} ORDER BY t.created_at DESC, m.id LIMIT 20000`).bind(...args).all();
    const WHO = { user: '손님', bot: 'AI', admin: '담당자', sys: '안내' };
    const rows = [['상담 시작', '사이트', '이름', '이메일', '휴대폰', '연결', '페이지', '대화 번호', '시각', '보낸 사람', '내용'],
      ...results.map((r) => [toKst(r.started), r.site === 'on' ? 'on.bizhelp.kr' : 'm.bizhelp.kr', r.name, r.email, fmtPhone(r.phone), r.mode === 'human' ? '담당자' : 'AI', r.page, r.id, toKst(r.at), WHO[r.who] || r.who, r.text])];
    return new Response('\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="chat-log-${kst()}.csv"`, 'cache-control': 'no-store' } });
  }
  const m = rest.match(/^t\/([a-z0-9]{20})(?:\/(close|open|delete))?$/);
  if (!m) return json({ error: 'not found' }, 404);
  const id = m[1];
  const th = await db.prepare('SELECT * FROM chat_threads WHERE id = ?').bind(id).first();
  if (!th) return json({ error: '대화를 찾을 수 없어요.' }, 404);
  if (request.method === 'GET') {
    const peek = url.searchParams.get('peek') === '1'; // 기록 페이지에서 볼 때는 '읽음' 처리·접속 표시 안 함
    if (!peek) {
      await setMeta(env, 'admin_seen', Date.now()).catch(() => {});
      await db.prepare('UPDATE chat_threads SET admin_unread = 0 WHERE id = ?').bind(id).run();
    }
    const seen = await db.prepare("SELECT (strftime('%s','now') - strftime('%s', visitor_seen)) AS s FROM chat_threads WHERE id = ?").bind(id).first();
    return json({ ok: true, thread: { ...th, vkey: undefined, seen_ago: seen?.s }, msgs: await msgsAfter(env, id, url.searchParams.get('after')) });
  }
  if (request.headers.get('origin') !== url.origin) return json({ error: 'forbidden' }, 403);
  if (m[2] === 'delete') {
    await db.batch([db.prepare('DELETE FROM chat_messages WHERE thread_id = ?').bind(id), db.prepare('DELETE FROM chat_threads WHERE id = ?').bind(id)]);
    return json({ ok: true });
  }
  if (m[2]) { await db.prepare('UPDATE chat_threads SET status = ? WHERE id = ?').bind(m[2] === 'close' ? 'closed' : 'open', id).run(); return json({ ok: true }); }
  const b = await readJson(request);
  const text = clip(b?.text, 2000).trim();
  if (!text) return json({ error: '내용을 적어 주세요.' }, 400);
  await db.batch([
    db.prepare("INSERT INTO chat_messages (thread_id, who, text) VALUES (?, 'admin', ?)").bind(id, text),
    db.prepare("UPDATE chat_threads SET updated_at = datetime('now'), admin_unread = 0, mode = 'human', msg_count = msg_count + 1 WHERE id = ?").bind(id),
  ]);
  // 손님이 1분 넘게 화면을 안 보고 있으면 이메일로도 보낸다(같은 대화는 5분에 한 번). 휴대폰만 남긴 손님은 담당자가 직접 연락.
  const seen = await db.prepare("SELECT (strftime('%s','now') - strftime('%s', visitor_seen)) AS s, (strftime('%s','now') - strftime('%s', COALESCE(mailed_at, '2000-01-01'))) AS m FROM chat_threads WHERE id = ?").bind(id).first();
  const away = (seen?.s ?? 999) > 60;
  let mailed = false;
  if (away && th.email && (seen?.m ?? 9999) > 300) {
    const cfg = SITES[th.site] || SITES.m;
    const back = `${th.origin || url.origin}/?chat=${id}.${th.vkey}`;
    mailed = await mail(env, th.email, `[비즈헬프] ${cfg.name === '비즈헬프' ? '' : `${cfg.name} `}상담 답변이 도착했어요`, [`${cfg.name} 담당자 답변입니다.`, '', text, '', `이어서 대화하기: ${back}`, '', '이 메일에 바로 답장하셔도 돼요.'].join('\n'),
      `<div style="font:15px/1.7 -apple-system,'Malgun Gothic',sans-serif;max-width:560px;color:#18191b"><p>${esc(cfg.name)} 담당자 답변입니다.</p><p style="white-space:pre-wrap;background:#f5f6f8;padding:12px 14px;border-radius:10px">${esc(text)}</p><p><a href="${esc(back)}" style="display:inline-block;background:#d23f0a;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">이어서 대화하기</a></p><p style="color:#5f646d;font-size:13px">이 메일에 바로 답장하셔도 돼요.</p></div>`, cfg.replyTo, cfg.name).catch(() => false);
    if (mailed) await db.prepare("UPDATE chat_threads SET mailed_at = datetime('now') WHERE id = ?").bind(id).run();
  }
  return json({ ok: true, mailed, away, phone: !th.email && away ? fmtPhone(th.phone) : null });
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

async function adminPage(env, url, request, file) {
  const a = await env.ASSETS.fetch(new Request(new URL(file, url), { headers: request.headers }));
  return new Response(a.body, { status: a.status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

export async function chatRoutes(request, env, url) {
  const p = url.pathname;
  if (/^\/chat\/(admin|log)(\.html)?$/.test(p)) return new Response('Not found', { status: 404 });
  if (p === '/auth/kakao/callback' && (url.searchParams.get('state') || '').startsWith('memo-')) return env.LEADS ? kakaoCallback(request, env, url) : null;
  if (p.startsWith('/api/chat')) {
    const S = siteOf(request, env, url);
    if (!S) return json({ error: '허용되지 않은 요청이에요.' }, 403);
    const cors = corsHeaders(S.cors);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
    let res;
    if (!env.LEADS) res = json({ error: '준비 중이에요.' }, 503);
    else if (p === '/api/chat/status') res = json({ online: await online(env), ai: !!env.ANTHROPIC_API_KEY });
    else if (p === '/api/chat/start' && request.method === 'POST') res = await start(request, env, url, S);
    else {
      const m = p.match(/^\/api\/chat\/t\/([a-z0-9]{20})(?:\/(human))?$/);
      res = m ? await visitorThread(request, env, url, m[1], m[2]) : json({ error: 'not found' }, 404);
    }
    if (S.cors) for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  }
  if (p === '/admin/chat' || p.startsWith('/admin/chat/')) {
    if (!(await isAdmin(request, env))) return new Response(null, { status: 302, headers: { location: `/admin?next=${encodeURIComponent(p + url.search)}` } });
    if (p === '/admin/chat/kakao') return kakaoStart(env, url);
    if (p.startsWith('/admin/chat/api/')) return adminApi(request, env, url, p.slice('/admin/chat/api/'.length));
    if (p === '/admin/chat/log') return adminPage(env, url, request, '/chat/log');
    return adminPage(env, url, request, '/chat/admin');
  }
  return null;
}
