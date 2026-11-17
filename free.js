// 무료 원페이지: /free 폼 → POST /api/free → D1 free_pages → /p/<슬러그>.
// 주소는 신청한 이메일로만 알려 준다. 페이지는 FREE_DELAY_MIN분(기본 10) 뒤에 열리고, 그 시각에 Durable Object 알람이 메일을 보낸다
// (크론은 계정 한도가 차서 못 쓴다). 메일은 Apps Script(FORM_URL, action 'mail') — 소스는 apps-script-mail.gs.
import { esc, json, html } from './orders.js';
import { CATS, FREE_CATS, MAX_LINKS, normUrl } from './free-data.js';
import { renderPage, formPage } from './free-ui.js';
export { CATS, renderPage }; // 시험(scripts/free.test.mjs)이 한 곳에서 가져오도록

const MAX_BODY = 1_900_000; // 글자 + 이미지 4장(각 base64 42만자 이하)
const MAX_IMG = 420_000;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const OPS_MAIL = 'adblesbiz@gmail.com';
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
export const delayMin = (env) => { const n = Number(env.FREE_DELAY_MIN ?? 10); return Number.isFinite(n) && n >= 0 ? n : 10; };

// 한글만 있는 상호는 영문 부분이 없으므로 무작위 5자만 쓴다. 영문이 있으면 앞에 붙인다.
export function makeSlug(name) {
  const base = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 16).replace(/-+$/, '');
  const rnd = [...crypto.getRandomValues(new Uint8Array(5))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return base ? `${base}-${rnd}` : rnd;
}

// 입력 검사. 문제가 있으면 { error }, 아니면 { data }
export function parseFree(b) {
  const name = clip(b?.name, 50);
  const tagline = clip(b?.tagline, 60);
  if (!name) return { error: '업체명을 적어 주세요.' };
  if (!tagline) return { error: '한 줄 소개를 적어 주세요.' };
  const phone = clip(b?.phone, 30);
  if (!/^[0-9+\-\s()]{9,20}$/.test(phone) || phone.replace(/\D/g, '').length < 9) return { error: '연락처를 정확히 적어 주세요.' };
  const email = clip(b?.email, 100).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: '주소를 받을 이메일을 정확히 적어 주세요.' };
  if (b?.agree !== true) return { error: '개인정보 수집에 동의해 주세요.' };
  const cat = clip(b?.cat, 20);
  if (!Object.hasOwn(CATS, cat)) return { error: '업종을 골라 주세요.' };
  if (!FREE_CATS.includes(cat)) return { error: '이 종류는 유료예요. 기본 소개 페이지를 골라 주세요.' };
  const links = [];
  for (const s of Array.isArray(b?.links) ? b.links.slice(0, MAX_LINKS) : []) {
    if (typeof s === 'string' && !s.trim()) continue;
    const u = normUrl(s);
    if (!u) return { error: '링크 주소를 확인해 주세요.' };
    if (!links.includes(u)) links.push(u);
  }
  // 자리 순서: [헤더, 대표, 약도·보충]. 비어 있으면 null
  const imgs = [null, null, null, null]; // 마지막은 로고
  const list = Array.isArray(b?.images) ? b.images.slice(0, 4) : [];
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    if (typeof d !== 'string' || !d) continue;
    const m = d.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!m || m[1].length > MAX_IMG || !m[1].startsWith('/9j/')) return { error: '사진은 JPG·PNG 파일만, 장당 용량을 줄여서 올려 주세요.' };
    imgs[i] = m[1];
  }
  const caps = [clip(b?.captions?.[0], 200), clip(b?.captions?.[1], 200)]; // 대표·약도 사진 설명(헤더 제외)
  const titles = [clip(b?.titles?.[0], 40), clip(b?.titles?.[1], 40)]; // 대표·약도 사진 제목
  return { data: { name, tagline, cat, about: clip(b?.about, 400), phone, email, addr: clip(b?.addr, 100), links, imgs, caps, titles, aboutTitle: clip(b?.aboutTitle, 40), color: /^#[0-9a-fA-F]{6}$/.test(b?.color) ? b.color.toLowerCase() : '', callLabel: clip(b?.callLabel, 12), smsLabel: clip(b?.smsLabel, 12), contactTitle: clip(b?.contactTitle, 20), biz: clip(b?.biz, 120), pts: b?.hidePts === true ? 'none' : (Array.isArray(b?.pts) ? JSON.stringify(b.pts.slice(0, 3).map((x) => [clip(x?.[0], 20), clip(x?.[1], 80)])) : '') } };
}

/* ---------- 간편가입 ---------- */
// 이메일+휴대폰 간편가입. 비밀번호 없이 쿠키(fm)로 알아본다. 무료 페이지 생성은 가입 뒤에만 된다.
// shortcut: 같은 이메일로 다시 가입하면 새 쿠키가 나가고 이전 쿠키는 끊긴다(본인 확인 없음). 회원이 자기 페이지를 고치는 기능을 붙일 때 이메일 인증으로 바꾼다.
const MEMBER_COOKIE = 'fm';
export function parseSignup(b) {
  const name = clip(b?.name, 50);
  if (!name) return { error: '이름 또는 업체명을 적어 주세요.' };
  const phone = clip(b?.phone, 30);
  if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(phone.replace(/\s/g, ''))) return { error: '휴대폰 번호를 정확히 적어 주세요.' };
  const email = clip(b?.email, 100).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: '이메일을 정확히 적어 주세요.' };
  if (b?.terms !== true) return { error: '필수 약관에 동의해 주세요.' };
  return { data: { name, phone, email, marketing: b?.marketing === true ? 1 : 0 } };
}

const cookieOf = (request, key) => (request.headers.get('cookie') || '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === key)?.[1] || '';
export async function memberOf(request, env) {
  const t = cookieOf(request, MEMBER_COOKIE);
  if (!/^[a-z0-9]{24}$/.test(t) || !env.LEADS) return null;
  return env.LEADS.prepare('SELECT id, name, phone, email FROM free_members WHERE token = ?').bind(t).first();
}

async function signup(request, env, url, ctx, readBody) {
  if (!env.LEADS) return json({ error: '접수 저장소를 준비 중이에요.' }, 503);
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const raw = await readBody(request);
  if (raw === null) return json({ error: '입력이 너무 길어요.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: '요청 형식을 확인해 주세요.' }, 400); }
  if (body?.website) return json({ ok: true }); // 봇용 숨김 칸
  const r = parseSignup(body);
  if (r.error) return json({ error: r.error }, 400);
  const d = r.data;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `signup:${ip}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  await env.LEADS.prepare(`INSERT INTO free_members (name, phone, email, terms_at, marketing, marketing_at, token) VALUES (?, ?, ?, datetime('now'), ?, CASE WHEN ? = 1 THEN datetime('now') END, ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, phone = excluded.phone, terms_at = excluded.terms_at, marketing = excluded.marketing, marketing_at = excluded.marketing_at, token = excluded.token, updated_at = datetime('now')`)
    .bind(d.name, d.phone, d.email, d.marketing, d.marketing, token).run();
  ctx.waitUntil(env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(d.name, d.phone, d.email, `무료 간편가입${d.marketing ? ' · 광고성 정보 수신 동의' : ''}`, `${url.origin}/free`).run().catch(() => {}));
  const res = json({ ok: true, member: { name: d.name, phone: d.phone, email: d.email } });
  res.headers.set('set-cookie', `${MEMBER_COOKIE}=${token}; Path=/; Max-Age=${60 * 60 * 24 * 180}; HttpOnly; Secure; SameSite=Lax`);
  return res;
}

async function me(request, env) {
  const m = await memberOf(request, env).catch(() => null);
  return m ? json({ ok: true, member: { name: m.name, phone: m.phone, email: m.email } }) : json({ ok: false }, 401);
}

export const isLive =(row, now = Date.now()) => Date.parse(String(row.publish_at).replace(' ', 'T') + 'Z') <= now;

/* ---------- 메일 ---------- */
export function freeMail(row, link) {
  const name = esc(row.name);
  const subject = `[비즈헬프] ${row.name} 내소개 페이지 보기`;
  const text = [
    `${row.name} 대표님, 안녕하세요.`,
    '신청해 주신 내소개 페이지가 완성됐어요. 아래 주소로 바로 들어가 보실 수 있어요.',
    '', link, '',
    '· 문구나 사진을 바꾸고 싶으시면 이 메일에 답장으로 알려 주세요.',
    '· 이 주소는 문자, 명함, SNS 프로필에 그대로 넣어 쓰시면 돼요.',
    '· 자기 도메인 연결, 여러 페이지, 예약·견적 폼이 필요해지시면 그때 편하게 말씀해 주세요.',
    '', '비즈헬프 홈페이지 강석호', `010-5516-0301 · ${OPS_MAIL} · m.bizhelp.kr`,
    '', '신청하신 적이 없다면 이 메일에 답장해 주세요. 페이지를 바로 내려 드려요.',
  ].join('\n');
  const body = `<div style="font:16px/1.7 -apple-system,'Malgun Gothic',sans-serif;color:#18191b;max-width:520px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 12px"><b>${name}</b> 대표님, 안녕하세요.</p>
<p style="margin:0 0 20px">신청해 주신 내소개 페이지가 완성됐어요. 아래 버튼을 누르면 바로 들어가 보실 수 있어요.</p>
<p style="margin:0 0 8px"><a href="${esc(link)}" style="display:inline-block;background:#d9480f;color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:10px">내소개 페이지 보기</a></p>
<p style="margin:0 0 24px;font-size:14px;color:#5f646d;word-break:break-all">${esc(link)}</p>
<ul style="margin:0 0 24px;padding-left:20px;color:#3a3d42">
<li>문구나 사진을 바꾸고 싶으시면 이 메일에 <b>답장</b>으로 알려 주세요.</li>
<li>이 주소는 문자, 명함, SNS 프로필에 그대로 넣어 쓰시면 돼요.</li>
<li>자기 도메인 연결, 여러 페이지, 예약·견적 폼이 필요해지시면 그때 편하게 말씀해 주세요.</li></ul>
<p style="margin:0 0 4px"><b>비즈헬프 홈페이지 강석호</b></p>
<p style="margin:0 0 24px;font-size:14px;color:#5f646d">010-5516-0301 · ${OPS_MAIL} · <a href="https://m.bizhelp.kr" style="color:#5f646d">m.bizhelp.kr</a></p>
<p style="margin:0;font-size:13px;color:#8a8f98">신청하신 적이 없다면 이 메일에 답장해 주세요. 페이지를 바로 내려 드려요.</p></div>`;
  return { subject, text, html: body };
}

// 반환 true면 끝(보냈거나 더 시도해도 소용없음), false면 다시 시도
export async function sendFreeMail(env, slug, origin = 'https://m.bizhelp.kr') {
  const row = await env.LEADS.prepare('SELECT * FROM free_pages WHERE slug = ?').bind(slug).first();
  if (!row || row.status !== 'live' || row.mailed_at) return true;
  if (!env.FORM_URL || !env.FORM_SECRET) {
    await env.LEADS.prepare('UPDATE free_pages SET mail_error = ? WHERE id = ?').bind(`메일 발송 없음 · 주소 ${origin}/p/${slug}`, row.id).run();
    return true;
  }
  try {
    const m = freeMail(row, `${origin}/p/${row.slug}`);
    const r = await fetch(env.FORM_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.FORM_SECRET, action: 'mail', to: row.email, replyTo: OPS_MAIL, name: '비즈헬프', subject: m.subject, text: m.text, html: m.html }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    await env.LEADS.prepare("UPDATE free_pages SET mailed_at = datetime('now'), mail_error = NULL WHERE id = ?").bind(row.id).run();
    return true;
  } catch (e) {
    await env.LEADS.prepare('UPDATE free_pages SET mail_error = ? WHERE id = ?').bind(String(e.message).slice(0, 300), row.id).run();
    return false;
  }
}

// 공개 시각에 깨어나 메일을 보낸다. 실패하면 5분 뒤 다시, 최대 4번
export class FreeMailer {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch(request) {
    const { slug, at, origin } = await request.json();
    await this.state.storage.put({ slug, origin, tries: 0 });
    await this.state.storage.setAlarm(at);
    return new Response('ok');
  }
  async alarm() {
    const { slug, origin, tries = 0 } = await this.state.storage.get(['slug', 'origin', 'tries']).then((m) => Object.fromEntries(m));
    if (await sendFreeMail(this.env, slug, origin)) return;
    if (tries + 1 < 4) {
      await this.state.storage.put('tries', tries + 1);
      await this.state.storage.setAlarm(Date.now() + 5 * 60_000);
    }
  }
}

async function scheduleMail(env, slug, at, origin) {
  if (!env.FREE_MAILER) return;
  await env.FREE_MAILER.get(env.FREE_MAILER.idFromName(slug)).fetch('https://free-mailer/', { method: 'POST', body: JSON.stringify({ slug, at, origin }) });
}

/* ---------- 신청 ---------- */
async function create(request, env, url, ctx, readBody) {
  if (!env.LEADS) return json({ error: '접수 저장소를 준비 중이에요.' }, 503);
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const raw = await readBody(request, MAX_BODY);
  if (raw === null) return json({ error: '사진 용량이 너무 커요. 사진을 줄여서 다시 올려 주세요.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: '요청 형식을 확인해 주세요.' }, 400); }
  if (body?.website) return json({ ok: true, delayMin: delayMin(env) }); // 봇용 숨김 칸: 만들지 않고 성공처럼 답한다
  const member = await memberOf(request, env);
  if (!member) return json({ error: '먼저 위에서 간편가입을 해 주세요.', signup: true }, 401);
  const r = parseFree(body);
  if (r.error) return json({ error: r.error }, 400);
  const d = r.data;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `free:${ip}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  // Gmail 하루 발송 한도(일반 계정 100통)를 넘지 않도록 하루 상한을 둔다
  const dayMax = Number(env.FREE_DAILY_MAX ?? 80);
  const today = await env.LEADS.prepare("SELECT COUNT(*) c FROM free_pages WHERE created_at > datetime('now', '-1 day')").first();
  if (today.c >= dayMax) return json({ error: '오늘 신청이 가득 찼어요. 내일 다시 신청해 주세요.' }, 429);
  const mine = await env.LEADS.prepare("SELECT COUNT(*) c FROM free_pages WHERE email = ? AND created_at > datetime('now', '-1 day')").bind(d.email).first();
  if (mine.c >= 3) return json({ error: '같은 이메일로는 하루 3개까지 만들 수 있어요.' }, 429);

  const mins = delayMin(env);
  let slug = '';
  for (let i = 0; i < 6 && !slug; i++) {
    const s = makeSlug(d.name);
    try {
      await env.LEADS.prepare("INSERT INTO free_pages (slug, publish_at, name, tagline, cat, about, phone, email, addr, links, img1, img2, img3, cap2, cap3, about_title, title2, title3, img4, color, call_label, sms_label, contact_title, biz, pts) VALUES (?, datetime('now', ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(s, `+${mins} minutes`, d.name, d.tagline, d.cat, d.about, d.phone, d.email, d.addr, JSON.stringify(d.links), d.imgs[0], d.imgs[1], d.imgs[2], d.imgs[1] ? d.caps[0] : '', d.imgs[2] ? d.caps[1] : '', d.aboutTitle, d.imgs[1] ? d.titles[0] : '', d.imgs[2] ? d.titles[1] : '', d.imgs[3], d.color, d.callLabel, d.smsLabel, d.contactTitle, d.biz, d.pts).run();
      slug = s;
    } catch (e) {
      if (!/UNIQUE/i.test(String(e.message))) throw e;
    }
  }
  if (!slug) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 503);
  await env.LEADS.prepare('UPDATE free_pages SET member_id = ? WHERE slug = ?').bind(member.id, slug).run();
  // 영업 접수 목록(db.bizhelp.kr)에도 남겨 이후 상담으로 이어 간다
  ctx.waitUntil(env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(d.name, d.phone, d.email, `무료 원페이지 신청(${CATS[d.cat].label}) · ${url.origin}/p/${slug}`, `${url.origin}/free`).run().catch(() => {}));
  ctx.waitUntil(scheduleMail(env, slug, Date.now() + mins * 60_000, url.origin).catch(() => {}));
  return json({ ok: true, delayMin: mins }); // 주소는 응답에 싣지 않는다. 메일로만 알린다
}

const notePage = (title, msg, status) => html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>${status === 200 ? '<meta http-equiv="refresh" content="60">' : ''}
<style>body{margin:0;display:grid;place-items:center;min-height:100vh;padding:24px;font:17px/1.7 system-ui,'Malgun Gothic',sans-serif;background:#f7f7f8;color:#18191b;text-align:center}h1{font-size:22px;margin:0 0 8px}p{margin:0;color:#5f646d}</style></head><body><div><h1>${esc(title)}</h1><p>${esc(msg)}</p></div></body></html>`, status);

async function servePage(env, url, slug, tail) {
  const row = await env.LEADS.prepare('SELECT * FROM free_pages WHERE slug = ?').bind(slug).first();
  if (!row || row.status !== 'live') return notePage('없는 페이지예요', '주소를 다시 확인해 주세요.', 404);
  if (!isLive(row)) return notePage('페이지를 만들고 있어요', '곧 열려요. 이 화면은 자동으로 다시 확인해요.', 200);
  if (tail) {
    const b64 = tail === '1' ? row.img1 : tail === '2' ? row.img2 : tail === '3' ? row.img3 : tail === '4' ? row.img4 : null;
    if (!b64) return new Response('not found', { status: 404 });
    return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
  }
  return html(renderPage(row, url.origin), 200, { 'cache-control': 'public, max-age=60', 'x-frame-options': 'SAMEORIGIN' });
}

export async function freeRoutes(request, env, url, ctx, readBody) {
  const p = url.pathname;
  if (p === '/free' || p === '/free/') return formPage(delayMin(env));
  if (p === '/api/free/signup') return request.method === 'POST' ? signup(request, env, url, ctx, readBody) : json({ error: '허용되지 않은 요청이에요.' }, 405);
  if (p === '/api/free/me') return me(request, env);
  if (p === '/api/free') return request.method === 'POST' ? create(request, env, url, ctx, readBody) : json({ error: '허용되지 않은 요청이에요.' }, 405);
  const m = p.match(/^\/p\/([a-z0-9-]{4,30})(?:\/img\/([1234]))?\/?$/);
  if (m && request.method === 'GET') return servePage(env, url, m[1], m[2]);
  return null;
}
