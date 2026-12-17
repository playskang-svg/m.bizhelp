import postsIndex from './posts-index.json' with { type: 'json' };
// 무료 원페이지: /free 폼 → POST /api/free → D1 free_pages → /p/<슬러그>.
// 주소는 신청한 이메일로만 알려 준다. 페이지는 FREE_DELAY_MIN분(기본 10) 뒤에 열리고, 그 시각에 Durable Object 알람이 메일을 보낸다
// (크론은 계정 한도가 차서 못 쓴다). 메일은 Apps Script(FORM_URL, action 'mail') — 소스는 apps-script-mail.gs.
import { esc, json, html } from './orders.js';
import { CATS, FREE_CATS, MAX_LINKS, normUrl } from './free-data.js';
import { renderPage, formPage } from './free-ui.js';
import { PROVIDERS, MEMBER_COOKIE, CLEAR_MEMBER, CLEAR_PENDING, cookieOf, memberCookie, pendingOf, parseSocialSignup, socialProviders, authRoutes } from './auth.js';
export { CATS, renderPage }; // 시험(scripts/free.test.mjs)이 한 곳에서 가져오도록

const MAX_BODY = 1_900_000; // 글자 + 이미지 4장(각 base64 42만자 이하)
const MAX_IMG = 420_000;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const OPS_MAIL = 'playskang@gmail.com';
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
export const delayMin = (env) => { const n = Number(env.FREE_DELAY_MIN ?? 10); return Number.isFinite(n) && n >= 0 ? n : 10; };

/* ---------- 주소(슬러그) ---------- */
// 한글 → 로마자(국어의 로마자 표기법, 소리 나는 대로). 받침+ㅇ 연음, 비음화(ㄱㄷㅂ+ㄴㅁ), 유음화(ㄴㄹ·ㄹㄴ→ll), ㅇㅁ+ㄹ→n만 반영.
// shortcut: 경음화·구개음화·ㅎ 축약은 빠짐(같이 → gati). 고객이 주소 칸에서 바로 고칠 수 있어 이 정도로 둔다.
const CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']; // 받침 끝소리
const LIAISON = { 1: 'g', 2: 'kk', 4: 'n', 7: 'd', 8: 'r', 16: 'm', 17: 'b', 19: 's', 20: 'ss', 22: 'j', 23: 'ch', 24: 'k', 25: 't', 26: 'p', 27: '' }; // 뒤가 ㅇ이면 넘어가는 소리
const NASAL = { k: 'ng', t: 'n', p: 'm' };
const syl = (ch) => { const c = (ch || '').charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 ? c : -1; };
export function romanize(text) {
  const a = [...String(text || '').normalize('NFC').toLowerCase()];
  let out = '', init = null; // init: 앞 받침 때문에 바뀐 이번 글자의 첫소리
  for (let i = 0; i < a.length; i++) {
    const c = syl(a[i]);
    if (c < 0) { out += a[i]; init = null; continue; }
    const jong = c % 28, n = syl(a[i + 1]);
    let f = JONG[jong], next = null;
    if (jong && n >= 0) {
      const ni = Math.floor(n / 588);
      if (ni === 11 && jong in LIAISON) { f = ''; next = LIAISON[jong]; }
      else if (ni === 2 || ni === 6) { f = NASAL[f] ?? f; if (f === 'l' && ni === 2) next = 'l'; }
      else if (ni === 5) { if (f === 'n' || f === 'l') { f = 'l'; next = 'l'; } else { f = NASAL[f] ?? f; next = 'n'; } }
    }
    out += (init ?? CHO[Math.floor(c / 588)]) + JUNG[Math.floor((c % 588) / 28)] + f;
    init = next;
  }
  return out;
}
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,28}[a-z0-9]$/; // 4~30자, /p/ 라우트와 같은 범위
export const toSlug = (text) => romanize(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
const SLUG_ERR = '주소는 영문 소문자·숫자·하이픈(-)으로 4~30자로 적어 주세요.';
const SLUG_DUP = '이미 쓰고 있는 주소예요. 다른 주소를 적어 주세요.';

// /free 화면 샘플 휴대폰에 보여 주는 업종별 예시. DB 없이 코드에서 그리고(검색 제외), 사진은 템플릿용으로 직접 만든 것을 쓴다.
// 고객이 무료로 만들 수 있는 범위(일반 사업장, 사진·링크·이용 안내 입력) 안에서만 꾸민다.
const DEMO = { status: 'live', plan: 'demo', cat: 'etc', phone: '010-0000-0000', addr: '', biz: '보기용 예시 페이지예요. 실제 업체가 아니에요.' };
export const DEMOS = {
  'sample-interior': {
    row: { ...DEMO, slug: 'sample-interior', name: '새봄 인테리어', tagline: '아파트·상가 리모델링, 실측부터 마감까지', color: '#3b5272', about_title: '집을 새로 짓는 마음으로', about: '철거부터 목공·전기·도배·마감까지 한 팀이 맡아요. 공사 전에 실측하고, 도면과 일정표를 먼저 보여 드려요.', img1: 1, img2: 1, title2: '시공 사례', cap2: '상가 리모델링 · 조명과 목재 마감', call_label: '견적 문의', sms_label: '사진 보내기', links: JSON.stringify(['https://www.instagram.com/', 'https://www.threads.net/', 'https://blog.naver.com/']), pts: JSON.stringify([['실측·상담', '현장을 직접 보고 공사 범위를 함께 정해요.'], ['견적·일정', '항목별 견적서와 공사 일정표를 드려요.'], ['마감 확인', '공사가 끝나면 함께 둘러보고 손볼 곳을 챙겨요.']]) },
    imgs: { 1: '/templates/interior-y/img/show-island.webp', 2: '/templates/interior-y/img/ba-after.webp' },
  },
  'sample-auto': {
    row: { ...DEMO, slug: 'sample-auto', name: '든든모터스', tagline: '엔진오일·타이어·브레이크, 동네 정비소', color: '#373a40', about_title: '차를 맡기기 전에', about: '증상을 먼저 듣고 필요한 정비만 권해요. 작업 전에 비용을 알려 드리고, 바꾼 부품은 보여 드려요.', img1: 1, img2: 1, title2: '정비소 전경', cap2: '리프트 2대 · 주차 가능', call_label: '정비 예약', sms_label: '증상 보내기', links: JSON.stringify(['https://www.instagram.com/', 'https://blog.naver.com/', 'https://pf.kakao.com/']), pts: JSON.stringify([['증상 상담', '차종과 증상을 알려 주시면 점검 방법을 안내해요.'], ['예약 정비', '예약하고 오시면 기다리는 시간이 줄어요.'], ['비용 안내', '작업 전에 예상 비용을 먼저 알려 드려요.']]) },
    imgs: { 1: '/templates/auto-repair/img/hero.webp', 2: '/templates/auto-repair/img/shop.webp' },
  },
};

// 주소 칸을 비워 보낸 예전 화면용: 업체명 소리대로 + 무작위 5자
export function makeSlug(name) {
  const base = toSlug(name).slice(0, 24).replace(/-+$/, '');
  const rnd = [...crypto.getRandomValues(new Uint8Array(5))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return base ? `${base}-${rnd}` : rnd;
}

/* ---------- 검색엔진 알림 ---------- */
// IndexNow(네이버 서치어드바이저·빙 등): 새 페이지를 바로 알린다. 키는 공개값(/<키>.txt로 소유 확인). 실패해도 사이트맵으로 수집된다
const INDEXNOW_KEY = '06ce0278af69956278f8f1167fab7587';
const pingIndex = (u) => Promise.all(['https://searchadvisor.naver.com/indexnow', 'https://api.indexnow.org/indexnow']
  .map((e) => fetch(`${e}?url=${encodeURIComponent(u)}&key=${INDEXNOW_KEY}`).catch(() => {})));

// 사이트맵: 고정 화면 + 공개된 소개 페이지(demo 제외). 유료형(pro)은 우선순위를 높이고 대표 사진을 함께 싣는다
const STATIC_URLS = ['/', '/blog', '/detail', '/free', '/privacy', '/terms', '/posts/', ...postsIndex.map((p) => `/posts/${p.slug}/`)];
const POST_DATES = Object.fromEntries(postsIndex.map((p) => [`/posts/${p.slug}/`, p.date]));
async function sitemap(env, url) {
  let rows = [];
  try {
    rows = (await env.LEADS.prepare("SELECT slug, plan, created_at, img1 IS NOT NULL AS i1 FROM free_pages WHERE status = 'live' AND plan != 'demo' AND publish_at <= datetime('now') ORDER BY id DESC LIMIT 45000").all()).results;
  } catch {} // plan 열 적용 전이면 고정 화면만
  const day = (s) => String(s).slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${STATIC_URLS.map((p) => { const d = POST_DATES[p]; return `<url><loc>${url.origin}${p}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`; }).join('\n')}
${rows.map((r) => { const loc = `${url.origin}/p/${r.slug}`; return `<url><loc>${loc}</loc><lastmod>${day(r.created_at)}</lastmod><priority>${r.plan === 'pro' ? '0.9' : '0.5'}</priority>${r.plan === 'pro' && r.i1 ? `<image:image><image:loc>${loc}/img/1</image:loc></image:image>` : ''}</url>`; }).join('\n')}
</urlset>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}

// 입력 중 확인: 소리대로 바꾼 주소와 쓸 수 있는지
async function slugCheck(env, url) {
  const slug = toSlug(clip(url.searchParams.get('s'), 60));
  if (!SLUG_RE.test(slug)) return json({ ok: false, slug, error: SLUG_ERR });
  if (DEMOS[slug]) return json({ ok: false, slug, error: SLUG_DUP });
  if (!env.LEADS) return json({ ok: true, slug });
  const hit = await env.LEADS.prepare('SELECT 1 FROM free_pages WHERE slug = ?').bind(slug).first();
  return json(hit ? { ok: false, slug, error: SLUG_DUP } : { ok: true, slug });
}

// 입력 검사. 문제가 있으면 { error }, 아니면 { data }
export function parseFree(b) {
  const name = clip(b?.name, 50);
  const tagline = clip(b?.tagline, 60);
  if (!name) return { error: '업체명을 적어 주세요.' };
  if (!tagline) return { error: '한 줄 소개를 적어 주세요.' };
  const slug = toSlug(clip(b?.slug, 60)); // 비어 있으면 create가 업체명으로 만든다
  if (b?.slug && !SLUG_RE.test(slug)) return { error: SLUG_ERR, field: 'slug' };
  if (DEMOS[slug]) return { error: SLUG_DUP, field: 'slug' };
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
  return { data: { name, slug, tagline, cat, about: clip(b?.about, 400), phone, email, addr: clip(b?.addr, 100), links, imgs, caps, titles, aboutTitle: clip(b?.aboutTitle, 40), color: /^#[0-9a-fA-F]{6}$/.test(b?.color) ? b.color.toLowerCase() : '', callLabel: clip(b?.callLabel, 12), smsLabel: clip(b?.smsLabel, 12), contactTitle: clip(b?.contactTitle, 20), biz: clip(b?.biz, 120), pts: b?.hidePts === true ? 'none' : (Array.isArray(b?.pts) ? JSON.stringify(b.pts.slice(0, 3).map((x) => [clip(x?.[0], 20), clip(x?.[1], 80)])) : '') } };
}

/* ---------- 간편가입 ---------- */
// 이메일+휴대폰 간편가입. 비밀번호 없이 쿠키(fm)로 알아본다. 무료 페이지 생성은 가입 뒤에만 된다.
// shortcut: 같은 이메일로 다시 가입하면 새 쿠키가 나가고 이전 쿠키는 끊긴다(본인 확인 없음). 회원이 자기 페이지를 고치는 기능을 붙일 때 이메일 인증으로 바꾼다.
// 간편로그인(카카오·네이버·구글·애플)은 auth.js. 로그인 뒤 처음이면 약관 동의만 받고(social:true) 가입시킨다. 간편로그인으로 묶인 이메일은 이메일 가입으로 덮어쓸 수 없다.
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
  const social = body?.social === true;
  const pend = social ? await pendingOf(request, env) : null;
  if (social && !pend) return json({ error: '로그인 시간이 지났어요. 다시 로그인해 주세요.', relogin: true }, 401);
  const r = pend ? parseSocialSignup(body, pend) : parseSignup(body);
  if (r.error) return json({ error: r.error }, 400);
  const d = r.data;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `signup:${ip}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  // 간편로그인으로 묶인 이메일은 그 계정으로만 들어온다(제공자가 확인해 준 이메일이면 통과)
  if (!d.trusted) {
    const linked = await env.LEADS.prepare('SELECT i.provider FROM free_members m JOIN free_identities i ON i.member_id = m.id WHERE m.email = ? LIMIT 1').bind(d.email).first().catch(() => null);
    if (linked) {
      const label = PROVIDERS[linked.provider]?.label || '간편로그인';
      return json({ error: `이 이메일은 ${label} 계정으로 가입돼 있어요. ${label} 버튼으로 로그인해 주세요.` }, 409);
    }
  }
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  await env.LEADS.prepare(`INSERT INTO free_members (name, phone, email, terms_at, marketing, marketing_at, token) VALUES (?, ?, ?, datetime('now'), ?, CASE WHEN ? = 1 THEN datetime('now') END, ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, phone = CASE WHEN excluded.phone = '' THEN free_members.phone ELSE excluded.phone END, terms_at = excluded.terms_at, marketing = excluded.marketing, marketing_at = excluded.marketing_at, token = excluded.token, updated_at = datetime('now')`)
    .bind(d.name, d.phone, d.email, d.marketing, d.marketing, token).run();
  if (pend) {
    await env.LEADS.prepare('INSERT INTO free_identities (provider, sub, member_id, email) SELECT ?, ?, id, ? FROM free_members WHERE email = ? ON CONFLICT(provider, sub) DO UPDATE SET member_id = excluded.member_id, email = excluded.email')
      .bind(pend.p, pend.sub, d.email, d.email).run();
  }
  ctx.waitUntil(env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(d.name, d.phone, d.email, `무료 간편가입${pend ? `(${PROVIDERS[pend.p]?.label || pend.p})` : ''}${d.marketing ? ' · 광고성 정보 수신 동의' : ''}`, `${url.origin}/free`).run().catch(() => {}));
  const res = json({ ok: true, member: { name: d.name, phone: d.phone, email: d.email } });
  res.headers.append('set-cookie', memberCookie(token));
  if (pend) res.headers.append('set-cookie', CLEAR_PENDING);
  return res;
}

async function me(request, env) {
  const m = await memberOf(request, env).catch(() => null);
  if (m) return json({ ok: true, member: { name: m.name, phone: m.phone, email: m.email } });
  const p = await pendingOf(request, env).catch(() => null); // 간편로그인은 했고 약관 동의만 남은 상태
  return json(p ? { ok: false, pending: { provider: p.p, name: p.name, email: p.email, fixed: !!(p.email && p.v) } } : { ok: false }, 401);
}

// 다른 계정으로 바꿀 때: 로그인·임시 쿠키를 지운다
function logout(request, url) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const res = json({ ok: true });
  res.headers.append('set-cookie', CLEAR_MEMBER);
  res.headers.append('set-cookie', CLEAR_PENDING);
  return res;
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
    '', '비즈헬프 홈페이지 강석호', `${OPS_MAIL} · m.bizhelp.kr`,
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
<p style="margin:0 0 24px;font-size:14px;color:#5f646d">${OPS_MAIL} · <a href="https://m.bizhelp.kr" style="color:#5f646d">m.bizhelp.kr</a></p>
<p style="margin:0;font-size:13px;color:#8a8f98">신청하신 적이 없다면 이 메일에 답장해 주세요. 페이지를 바로 내려 드려요.</p></div>`;
  return { subject, text, html: body };
}

// 반환 true면 끝(보냈거나 더 시도해도 소용없음), false면 다시 시도
export async function sendFreeMail(env, slug, origin = 'https://m.bizhelp.kr', prefix = 'p') {
  const row = await env.LEADS.prepare('SELECT * FROM free_pages WHERE slug = ?').bind(slug).first();
  if (!row || row.status !== 'live' || row.mailed_at) return true;
  if (!env.FORM_URL || !env.FORM_SECRET) {
    await env.LEADS.prepare('UPDATE free_pages SET mail_error = ? WHERE id = ?').bind(`메일 발송 없음 · 주소 ${origin}/${prefix}/${slug}`, row.id).run();
    return true;
  }
  try {
    const m = freeMail(row, `${origin}/${prefix}/${row.slug}`);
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
    const { slug, at, origin, prefix = 'p' } = await request.json();
    await this.state.storage.put({ slug, origin, prefix, tries: 0 });
    await this.state.storage.setAlarm(at);
    return new Response('ok');
  }
  async alarm() {
    const { slug, origin, prefix = 'p', tries = 0 } = await this.state.storage.get(['slug', 'origin', 'prefix', 'tries']).then((m) => Object.fromEntries(m));
    if (await sendFreeMail(this.env, slug, origin, prefix)) return;
    if (tries + 1 < 4) {
      await this.state.storage.put('tries', tries + 1);
      await this.state.storage.setAlarm(Date.now() + 5 * 60_000);
    }
  }
}

export async function scheduleMail(env, slug, at, origin, prefix = 'p') {
  if (!env.FREE_MAILER) return;
  await env.FREE_MAILER.get(env.FREE_MAILER.idFromName(slug)).fetch('https://free-mailer/', { method: 'POST', body: JSON.stringify({ slug, at, origin, prefix }) });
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
  if (r.error) return json({ error: r.error, field: r.field }, 400);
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
  // 고객이 고른 주소는 한 번만 시도하고, 겹치면 다시 입력받는다. 비어 있으면 무작위 꼬리를 붙여 6번까지
  for (let i = 0; i < (d.slug ? 1 : 6) && !slug; i++) {
    const s = d.slug || makeSlug(d.name);
    try {
      await env.LEADS.prepare("INSERT INTO free_pages (slug, publish_at, name, tagline, cat, about, phone, email, addr, links, img1, img2, img3, cap2, cap3, about_title, title2, title3, img4, color, call_label, sms_label, contact_title, biz, pts) VALUES (?, datetime('now', ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(s, `+${mins} minutes`, d.name, d.tagline, d.cat, d.about, d.phone, d.email, d.addr, JSON.stringify(d.links), d.imgs[0], d.imgs[1], d.imgs[2], d.imgs[1] ? d.caps[0] : '', d.imgs[2] ? d.caps[1] : '', d.aboutTitle, d.imgs[1] ? d.titles[0] : '', d.imgs[2] ? d.titles[1] : '', d.imgs[3], d.color, d.callLabel, d.smsLabel, d.contactTitle, d.biz, d.pts).run();
      slug = s;
    } catch (e) {
      if (!/UNIQUE/i.test(String(e.message))) throw e;
    }
  }
  if (!slug) return d.slug ? json({ error: SLUG_DUP, field: 'slug' }, 409) : json({ error: '잠시 뒤 다시 시도해 주세요.' }, 503);
  await env.LEADS.prepare('UPDATE free_pages SET member_id = ? WHERE slug = ?').bind(member.id, slug).run();
  if (!member.phone) ctx.waitUntil(env.LEADS.prepare("UPDATE free_members SET phone = ?, updated_at = datetime('now') WHERE id = ? AND phone = ''").bind(d.phone, member.id).run().catch(() => {})); // 간편로그인 가입은 휴대폰을 안 받는다. 첫 페이지의 연락처로 채운다
  // 영업 접수 목록(db.bizhelp.kr)에도 남겨 이후 상담으로 이어 간다
  ctx.waitUntil(env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(d.name, d.phone, d.email, `무료 원페이지 신청(${CATS[d.cat].label}) · ${url.origin}/p/${slug}`, `${url.origin}/free`).run().catch(() => {}));
  ctx.waitUntil(scheduleMail(env, slug, Date.now() + mins * 60_000, url.origin).catch(() => {}));
  if (!mins && !env.DEV) ctx.waitUntil(pingIndex(`${url.origin}/p/${slug}`)); // 늦게 열리는 설정이면 열리기 전이라 알리지 않는다(사이트맵이 맡음)
  return json({ ok: true, delayMin: mins }); // 주소는 응답에 싣지 않는다. 메일로만 알린다
}

const notePage = (title, msg, status) => html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>${status === 200 ? '<meta http-equiv="refresh" content="60">' : ''}
<style>body{margin:0;display:grid;place-items:center;min-height:100vh;padding:24px;font:17px/1.7 system-ui,'Malgun Gothic',sans-serif;background:#f7f7f8;color:#18191b;text-align:center}h1{font-size:22px;margin:0 0 8px}p{margin:0;color:#5f646d}</style></head><body><div><h1>${esc(title)}</h1><p>${esc(msg)}</p></div></body></html>`, status);

export async function servePage(env, url, slug, tail, prefix = 'p') {
  const demo = DEMOS[slug];
  if (demo) {
    if (!tail) return html(renderPage(demo.row, url.origin, prefix), 200, { 'cache-control': 'public, max-age=300', 'x-frame-options': 'SAMEORIGIN' });
    return demo.imgs[tail] ? env.ASSETS.fetch(new URL(demo.imgs[tail], url.origin)) : new Response('not found', { status: 404 });
  }
  const row = await env.LEADS.prepare('SELECT * FROM free_pages WHERE slug = ?').bind(slug).first();
  if (!row || row.status !== 'live') return notePage('없는 페이지예요', '주소를 다시 확인해 주세요.', 404);
  if (!isLive(row)) return notePage('페이지를 만들고 있어요', '곧 열려요. 이 화면은 자동으로 다시 확인해요.', 200);
  if (tail) {
    const b64 = tail === '1' ? row.img1 : tail === '2' ? row.img2 : tail === '3' ? row.img3 : tail === '4' ? row.img4 : null;
    if (!b64) return new Response('not found', { status: 404 });
    return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff', ...(row.plan === 'demo' && { 'x-robots-tag': 'noindex' }) } });
  }
  return html(renderPage(row, url.origin, prefix), 200, { 'cache-control': 'public, max-age=60', 'x-frame-options': 'SAMEORIGIN', 'x-robots-tag': row.plan === 'demo' ? 'noindex' : 'index, follow' });
}

export async function freeRoutes(request, env, url, ctx, readBody) {
  const p = url.pathname;
  if (p === '/free/quick' || p === '/free/quick/') return formPage(delayMin(env), socialProviders(env)); // 예전 1장 빠른 생성 화면. /free는 PRD 마법사(prd.js)
  if (p.startsWith('/auth/')) { const a = await authRoutes(request, env, url); if (a) return a; }
  if (p === '/api/free/logout') return request.method === 'POST' ? logout(request, url) : json({ error: '허용되지 않은 요청이에요.' }, 405);
  if (p === '/api/free/signup') return request.method === 'POST' ? signup(request, env, url, ctx, readBody) : json({ error: '허용되지 않은 요청이에요.' }, 405);
  if (p === '/api/free/me') return me(request, env);
  if (p === '/api/free/slug') return slugCheck(env, url);
  if (p === '/sitemap.xml') return sitemap(env, url);
  if (p === `/${INDEXNOW_KEY}.txt`) return new Response(INDEXNOW_KEY, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  if (p === '/api/free') return request.method === 'POST' ? create(request, env, url, ctx, readBody) : json({ error: '허용되지 않은 요청이에요.' }, 405);
  const m = p.match(/^\/p\/([a-z0-9-]{4,30})(?:\/img\/([1234]))?\/?$/);
  if (m && request.method === 'GET') return servePage(env, url, m[1], m[2]);
  return null;
}
