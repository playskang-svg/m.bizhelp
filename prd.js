// 홈페이지 PRD 마법사(/free). 화면은 public/free-wizard/(정적), 여기는 API와 PRD 보기.
//   GET  /api/prd/config          간편로그인 버튼·템플릿 목록·로그인 상태
//   GET  /api/prd/slug?s=         m.bizhelp.kr/h/<슬러그> 쓸 수 있는지(free_pages·prd_requests 함께 확인)
//   POST /api/prd/file            사진(JPEG)·첨부 한 개씩 올리기 → { id }
//   GET  /api/prd/file/<id>       올린 파일 보기(아이디가 곧 열쇠)
//   GET/PUT /api/prd/draft        회원의 작성 중 내용(다른 기기에서 이어 쓰기)
//   POST /api/prd                 신청하기 → prd_requests, leads, 메일(페이지는 자동 생성하지 않고 PRD대로 제작해 /h/<slug>/ 로 배포)
//   /admin/prd                    관리자 목록·PRD 복사·ZIP(prd-admin.js)
//   GET  /prd/<token>             PRD 문서 보기·인쇄(PDF 저장)
//   GET  /h/<slug>/               PRD로 만든 사이트(public/h/<slug>/, sites.json) → 없으면 예전 무료형 페이지(free_pages)
// 테이블 sql/prd.sql. 운영 D1에 먼저 실행한다.
import { FREE_MAX_PAGES, PRO_BASE, PRO_ADDONS, proTotal, proUnit, freeBlocks, pageCountOf, LANDING, LANDINGS, landingOf } from './pricing.js';
import templates from './templates.json';
import { esc, json, html } from './orders.js';
import { toSlug, romanize, SLUG_RE, DEMOS, memberOf, servePage } from './free.js';
import sites from './sites.json';
import { prdAdmin } from './prd-admin.js';
import { socialProviders, pendingOf, PROVIDERS } from './auth.js';

const OPS_MAIL = 'playskang@gmail.com';
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;
const DOMAIN_RE = /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.[a-z0-9-]{1,63})*\.[a-z]{2,}$/i;
export const DOMAIN_FEE = 50_000;
const MAX_IMG = 420_000;          // base64 글자 수(브라우저에서 1280px JPEG로 줄여 올린다)
const MAX_DOC = 1_400_000;        // 첨부 1MB 안팎
const MAX_DATA = 200_000;         // 답 전체 JSON
const FILES_PER_HOUR = 80;
const DOC_TYPES = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/x-hwp': 'hwp', 'application/haansofthwp': 'hwp', 'application/vnd.hancom.hwp': 'hwp', 'application/octet-stream': 'bin' };
const SLUG_ERR = '주소는 영문 소문자·숫자·하이픈(-)으로 4~30자로 적어 주세요.';
const SLUG_DUP = '이미 쓰고 있는 주소예요. 다른 주소를 적어 주세요.';
const RESERVED = new Set(['free', 'admin', 'order', 'api', 'auth', 'prd', 'templates', 'posts', 'blog', 'detail', 'sian', 'partner', 'bizhelp', 'test', 'www', 'mail', 'help']);

const forbidden = () => json({ error: '허용되지 않은 요청이에요.' }, 403);
const sameOrigin = (request, url) => request.headers.get('origin') === url.origin;

async function readJson(request, readBody, max) {
  const raw = await readBody(request, max);
  if (raw === null) return { error: json({ error: '보내는 내용이 너무 커요.' }, 413) };
  try { return { body: JSON.parse(raw) }; } catch { return { error: json({ error: '요청 형식을 확인해 주세요.' }, 400) }; }
}

/* ---------- 설정 ---------- */
// 결제한 적 있는 회원(주문 결제완료)은 유료 템플릿을 바로 고를 수 있다
async function paidMember(env, m) {
  // 2026-12-17~ 결제 전 3칸 주문은 이메일 없이 휴대폰(숫자만)으로 저장된다. 회원 번호는 하이픈이 있을 수 있어 숫자만 맞춰 비교한다
  const digits = String(m.phone || '').replace(/\D/g, '');
  const r = await env.LEADS.prepare("SELECT 1 FROM orders WHERE status = 'paid' AND (email = ? OR phone = ? OR phone = ?) LIMIT 1").bind(m.email || '-', m.phone || '-', digits || '-').first().catch(() => null);
  return !!r;
}
async function config(request, env) {
  const m = env.LEADS ? await memberOf(request, env).catch(() => null) : null;
  const p = m ? null : await pendingOf(request, env).catch(() => null);
  return json({
    providers: socialProviders(env).map((k) => ({ key: k, label: PROVIDERS[k].label })),
    templates: templates.map(({ slug, code, cat, name, title, tier, kind, inds }) => ({ slug, code, cat, name, title, tier: tier || 'free', kind: kind || 'one', inds: inds || [] })),
    paid: m ? await paidMember(env, m) : false,
    member: m ? { name: m.name, phone: m.phone, email: m.email } : null,
    pending: p ? { provider: p.p, label: PROVIDERS[p.p]?.label || p.p, name: p.name, email: p.email, phone: p.phone || '', fixed: !!(p.email && p.v) } : null,
    domainFee: DOMAIN_FEE,
    // 프리미엄에 들어 있는 항목(맞춤 도메인 연결)은 단가 0원으로 보낸다(서버 proTotal과 같은 계산)
    price: { freeMax: FREE_MAX_PAGES, base: PRO_BASE, addons: Object.fromEntries(Object.entries(PRO_ADDONS).map(([k, a]) => [k, { ...a, unit: proUnit(k) }])), landing: LANDING, landings: LANDINGS },
  });
}

/* ---------- 주소 ---------- */
// 상호 → 소리 나는 대로 영문 주소(하이픈 없이). 외래어는 원래 철자(인테리어→interior),
// 맨 앞 한 글자 성씨 뒤에 외래어가 오면 흔히 쓰는 철자(윤인테리어→yooninterior). 겹치면 뒤에 2, 3, 4…
const LOAN = {
  '인테리어': 'interior', '리모델링': 'remodeling', '마켓': 'market', '이마트': 'emart', '마트': 'mart', '로지스틱스': 'logistics', '로지스': 'logis', '익스프레스': 'express',
  '폰': 'phone', '모바일': 'mobile', '텔레콤': 'telecom', '카센터': 'carcenter', '센터': 'center', '모터스': 'motors', '모터': 'motor', '오토': 'auto',
  '카페': 'cafe', '커피': 'coffee', '베이커리': 'bakery', '키친': 'kitchen', '레스토랑': 'restaurant', '펜션': 'pension', '호텔': 'hotel', '스테이': 'stay',
  '하우스': 'house', '하우징': 'housing', '홈즈': 'homes', '홈': 'home', '리빙': 'living', '스튜디오': 'studio', '헤어': 'hair', '살롱': 'salon', '네일': 'nail',
  '뷰티': 'beauty', '스킨': 'skin', '클리닉': 'clinic', '덴탈': 'dental', '필라테스': 'pilates', '피트니스': 'fitness', '요가': 'yoga', '아카데미': 'academy',
  '에듀': 'edu', '스쿨': 'school', '클래스': 'class', '랩': 'lab', '컴퍼니': 'company', '코리아': 'korea', '그룹': 'group', '솔루션': 'solution', '테크': 'tech',
  '시스템': 'system', '디자인': 'design', '플라워': 'flower', '샵': 'shop', '숍': 'shop', '스토어': 'store', '컴퓨터': 'computer', '서비스': 'service', '케어': 'care',
  '클린': 'clean', '크린': 'clean', '클리닝': 'cleaning', '오피스': 'office', '플러스': 'plus', '월드': 'world', '라이프': 'life', '푸드': 'food', '팜': 'farm',
  '마스터': 'master', '프로': 'pro', '스마트': 'smart', '해피': 'happy', '베스트': 'best', '스타': 'star', '웨딩': 'wedding', '포토': 'photo', '아트': 'art',
  '뮤직': 'music', '펫': 'pet', '스포츠': 'sports', '렌탈': 'rental', '빌딩': 'building', '스카이': 'sky', '에어컨': 'aircon', '모터사이클': 'motorcycle',
};
const SURNAME = { 김: 'kim', 이: 'lee', 박: 'park', 최: 'choi', 정: 'jung', 강: 'kang', 조: 'cho', 윤: 'yoon', 장: 'jang', 임: 'lim', 한: 'han', 오: 'oh', 서: 'seo', 신: 'shin', 권: 'kwon', 황: 'hwang', 안: 'ahn', 송: 'song', 류: 'ryu', 유: 'yoo', 홍: 'hong', 전: 'jeon', 고: 'ko', 문: 'moon', 양: 'yang', 손: 'son', 배: 'bae', 백: 'baek', 허: 'heo', 남: 'nam', 심: 'shim', 노: 'noh', 하: 'ha', 곽: 'kwak', 성: 'sung', 차: 'cha', 주: 'joo', 우: 'woo', 구: 'koo', 민: 'min', 진: 'jin', 지: 'ji', 채: 'chae', 원: 'won', 천: 'cheon', 방: 'bang', 공: 'kong', 현: 'hyun', 함: 'ham', 변: 'byun', 추: 'choo', 도: 'do', 석: 'seok', 선: 'sun', 설: 'seol', 마: 'ma', 길: 'gil', 연: 'yeon', 표: 'pyo', 명: 'myung', 기: 'ki', 왕: 'wang', 금: 'keum', 옥: 'ok', 육: 'yook', 탁: 'tak', 국: 'kook', 은: 'eun', 용: 'yong' };
const LOAN_KEYS = Object.keys(LOAN).sort((a, b) => b.length - a.length);
const loanAt = (w, i) => LOAN_KEYS.find((k) => w.startsWith(k, i));
export function brandSlug(name) {
  const out = [];
  for (const word of String(name || '').normalize('NFC').toLowerCase().split(/[^0-9a-z\uac00-\ud7a3]+/).filter(Boolean)) {
    let i = 0, run = '';
    const flush = () => { if (run) { out.push(romanize(run)); run = ''; } };
    while (i < word.length) {
      const k = loanAt(word, i);
      if (k) { flush(); out.push(LOAN[k]); i += k.length; continue; }
      if (i === 0 && SURNAME[word[0]] && loanAt(word, 1)) { out.push(SURNAME[word[0]]); i += 1; continue; }
      if (/[0-9a-z]/.test(word[i])) { flush(); out.push(word[i]); i += 1; continue; }
      run += word[i]; i += 1;
    }
    flush();
  }
  let s = out.join('').replace(/[^a-z0-9]/g, '').slice(0, 26);
  if (s && s.length < 4) s += 'biz';
  return s;
}

export async function slugFree(env, slug) {
  if (!SLUG_RE.test(slug)) return SLUG_ERR;
  if (DEMOS[slug] || RESERVED.has(slug) || sites[slug]) return SLUG_DUP;
  if (!env.LEADS) return '';
  const a = await env.LEADS.prepare('SELECT 1 FROM free_pages WHERE slug = ?').bind(slug).first().catch(() => null);
  const b = a ? null : await env.LEADS.prepare("SELECT 1 FROM prd_requests WHERE slug = ? AND domain_type = 'free' AND status != 'canceled'").bind(slug).first().catch(() => null);
  return a || b ? SLUG_DUP : '';
}

// ?name=1: 상호를 받아 자동으로 만든다(겹치면 뒤에 2, 3, 4…를 붙여 빈 것을 돌려줌).
// 직접 적은 주소는 그대로 확인하고, 겹치면 숫자 붙인 대안 3개를 준다.
const numbered = async (env, base, n) => {
  const list = [];
  for (let k = 2; k < 60 && list.length < n; k++) {
    const t = `${base.slice(0, 30 - String(k).length)}${k}`;
    if (!(await slugFree(env, t))) list.push(t);
  }
  return list;
};
async function slugCheck(env, url) {
  const raw = clip(url.searchParams.get('s'), 60);
  if (url.searchParams.get('name')) {
    const base = brandSlug(raw);
    if (!base) return json({ ok: false, slug: '', error: SLUG_ERR, alts: [] });
    if (!(await slugFree(env, base))) return json({ ok: true, slug: base });
    const [next] = await numbered(env, base, 1);
    return next ? json({ ok: true, slug: next }) : json({ ok: false, slug: base, error: SLUG_DUP, alts: [] });
  }
  const slug = toSlug(raw);
  const err = await slugFree(env, slug);
  if (!err) return json({ ok: true, slug });
  const base = slug.replace(/\d+$/, '');
  return json({ ok: false, slug, error: err, alts: SLUG_RE.test(slug) || base.length >= 3 ? await numbered(env, base, 3) : [] });
}

/* ---------- 파일 ---------- */
async function upload(request, env, url, readBody) {
  if (!env.LEADS) return json({ error: '저장소를 준비 중이에요.' }, 503);
  if (!sameOrigin(request, url)) return forbidden();
  const { body, error } = await readJson(request, readBody, MAX_DOC + 2000);
  if (error) return error;
  const kind = body?.kind === 'doc' ? 'doc' : 'img';
  const d = String(body?.data || '');
  const m = d.match(/^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/]+={0,2})$/i);
  if (!m) return json({ error: '파일을 읽지 못했어요. 다시 올려 주세요.' }, 400);
  const mime = m[1].toLowerCase(), b64 = m[2];
  if (kind === 'img') {
    if (mime !== 'image/jpeg' || !b64.startsWith('/9j/')) return json({ error: '사진은 JPG·PNG 파일만 올릴 수 있어요.' }, 400);
    if (b64.length > MAX_IMG) return json({ error: '사진 용량이 커요. 다른 사진으로 올려 주세요.' }, 413);
  } else {
    if (!DOC_TYPES[mime]) return json({ error: 'PDF·워드·파워포인트·엑셀·한글·사진 파일만 올릴 수 있어요.' }, 400);
    if (b64.length > MAX_DOC) return json({ error: '첨부는 1MB 이하로 올려 주세요.' }, 413);
  }
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const n = await env.LEADS.prepare("SELECT COUNT(*) c FROM prd_files WHERE ip = ? AND created_at > datetime('now', '-1 hour')").bind(ip).first();
  if (n.c >= FILES_PER_HOUR) return json({ error: '파일을 너무 많이 올렸어요. 잠시 뒤 다시 시도해 주세요.' }, 429);
  const id = rnd(20);
  await env.LEADS.prepare('INSERT INTO prd_files (id, ip, kind, name, mime, data) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, ip, kind, clip(body?.name, 120), mime, b64).run();
  return json({ ok: true, id });
}

async function fileGet(env, id) {
  if (!/^[a-z0-9]{20}$/.test(id) || !env.LEADS) return new Response('not found', { status: 404 });
  const f = await env.LEADS.prepare('SELECT kind, name, mime, data FROM prd_files WHERE id = ?').bind(id).first();
  if (!f) return new Response('not found', { status: 404 });
  const inline = f.mime.startsWith('image/') || f.mime === 'application/pdf';
  const name = encodeURIComponent(f.name || `file.${DOC_TYPES[f.mime] || 'bin'}`);
  return new Response(Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)), {
    headers: { 'content-type': f.mime, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`, 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" },
  });
}

/* ---------- 임시 저장(회원) ---------- */
async function draft(request, env, url, readBody) {
  if (!env.LEADS) return json({ error: '저장소를 준비 중이에요.' }, 503);
  const m = await memberOf(request, env).catch(() => null);
  if (!m) return json({ ok: false }, 401);
  if (request.method === 'GET') {
    const r = await env.LEADS.prepare('SELECT data, updated_at FROM prd_drafts WHERE member_id = ?').bind(m.id).first().catch(() => null);
    return json({ ok: true, data: r ? JSON.parse(r.data) : null, updatedAt: r?.updated_at || null });
  }
  if (request.method !== 'PUT') return json({ error: '허용되지 않은 요청이에요.' }, 405);
  if (!sameOrigin(request, url)) return forbidden();
  const { body, error } = await readJson(request, readBody, MAX_DATA);
  if (error) return error;
  await env.LEADS.prepare("INSERT INTO prd_drafts (member_id, data) VALUES (?, ?) ON CONFLICT(member_id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')")
    .bind(m.id, JSON.stringify(body?.data ?? {})).run();
  return json({ ok: true });
}

/* ---------- 신청 검사 ---------- */
// d: 마법사 답(state). prd: 화면이 만든 문서 [{ h, rows: [[이름, 값]] }]. 값은 글자, 글자 배열, { files: [id] }
export function parsePrd(body) {
  const d = body?.data;
  if (!d || typeof d !== 'object') return { error: '입력 내용을 읽지 못했어요.' };
  const bizName = clip(d.basic?.name, 60);
  if (!clip(d.cat?.key, 30)) return { error: '업종을 골라 주세요.', step: 1 };
  if (!bizName) return { error: '상호(업체명)를 적어 주세요.', step: 3 };
  const a = d.applicant || {};
  const email = clip(a.email, 100).toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: '이메일을 정확히 적어 주세요.', step: 7, field: 'contact-email' };
  const phone = clip(a.phone, 20);
  if (!PHONE_RE.test(phone.replace(/\s/g, ''))) return { error: '연락처를 정확히 적어 주세요.', step: 7, field: 'contact-phone' };
  if (a.agree !== true) return { error: '개인정보 수집·이용에 동의해 주세요.', step: 11, field: 'a-agree' };
  const dm = d.domain || {};
  const domainType = ['free', 'connect', 'buy'].includes(dm.type) ? dm.type : '';
  if (!domainType) return { error: '홈페이지 주소(도메인)를 골라 주세요.', step: 10 };
  let slug = '', domain = '';
  if (domainType === 'free') {
    slug = toSlug(clip(dm.slug, 60));
    if (!SLUG_RE.test(slug)) return { error: SLUG_ERR, step: 10, field: 'slug' };
  }
  if (domainType === 'connect') {
    domain = clip(dm.domain, 100).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    if (!DOMAIN_RE.test(domain)) return { error: '연결할 도메인 주소를 확인해 주세요. 예) mycompany.co.kr', step: 10, field: 'domain' };
  }
  // 2026-12-17~: pro=웹사이트 프리미엄(개발비 0원·월 49,000원), landing=웹사이트 기본형(원페이지, 월 19,000원). 둘 다 1년 선결제. 예전 'free' 답은 pro, 'landing_pro'는 기본형으로 받는다
  const mode = d.mode === 'free' ? 'pro' : ['pro', 'sian', 'landing', 'landing_pro'].includes(d.mode) ? d.mode : '';
  if ((mode === 'landing' || mode === 'landing_pro') && !['one', 'landing'].includes(d.pageType)) return { error: `웹사이트 기본형은 한 페이지형(한 페이지 스크롤·랜딩)만 돼요. 페이지 구조를 바꾸거나 ${PRO_BASE.name}으로 신청해 주세요.`, step: 4 };
  if (mode === 'landing' || mode === 'landing_pro') d.add = { dom: domainType === 'free' ? 0 : 1 };
  if (!mode) return { error: '진행 방식을 골라 주세요.', step: 12 };
  const tpl = templates.find((t) => t.slug === d.design?.template);
  const needPaid = false; // 템플릿 잠금 없음(2026-12-09): 모든 템플릿을 기본형에서 고를 수 있다
  // 기본형: 5페이지·게시판 1개 포함(pricing.js). 그 밖의 추가 개발·도메인 연결은 신청서 답으로 채운다
  let pro = null;
  if (mode === 'pro') {
    const n = pageCountOf(d);
    pro = proTotal({ ...(d.add && typeof d.add === 'object' ? d.add : {}), page: Math.max(Math.floor(Number(d.add?.page) || 0), n - PRO_BASE.pages), shop: d.pageType === 'shop' ? 1 : 0, dom: domainType === 'free' ? 0 : 1 });
    d.add = pro.add;
  }
  const prd = Array.isArray(body?.prd) ? body.prd.slice(0, 30).map((s) => ({
    h: clip(s?.h, 60),
    rows: (Array.isArray(s?.rows) ? s.rows.slice(0, 80) : []).map((r) => [clip(r?.[0], 60), cleanVal(r?.[1])]),
  })) : [];
  const fileIds = [...new Set((JSON.stringify(d).match(/"[a-z0-9]{20}"/g) || []).map((s) => s.slice(1, -1)))].slice(0, 80);
  return {
    data: {
      pro, needPaid, tplName: tpl ? tpl.name : '', d, prd, bizName, email, phone, slug, domain, domainType, mode, fileIds,
      name: clip(a.name, 50), note: clip(a.note, 2000), cat: `${clip(d.cat?.label, 30)}${d.cat?.key === 'etc' && d.catOther ? ' / ' + clip(d.catOther, 30) : ''}${d.sub?.label ? ' / ' + clip(d.sub.label, 30) : ''}`,
      extra: domainType === 'free' ? 0 : DOMAIN_FEE, provider: clip(a.provider, 12) || 'guest',
    },
  };
}
function cleanVal(v) {
  if (typeof v === 'string') return v.trim().slice(0, 3000);
  if (Array.isArray(v)) return v.slice(0, 40).map((x) => clip(String(x ?? ''), 300)).filter(Boolean);
  if (v && Array.isArray(v.files)) return { files: v.files.filter((x) => /^[a-z0-9]{20}$/.test(x)).slice(0, 12), note: clip(v.note, 200) };
  return '';
}

/* ---------- 신청 ---------- */
async function submit(request, env, url, ctx, readBody) {
  if (!env.LEADS) return json({ error: '접수 저장소를 준비 중이에요.' }, 503);
  if (!sameOrigin(request, url)) return forbidden();
  const { body, error } = await readJson(request, readBody, MAX_DATA);
  if (error) return error;
  if (body?.website) return json({ ok: true }); // 봇용 숨김 칸
  const r = parsePrd(body);
  if (r.error) return json({ error: r.error, step: r.step, field: r.field }, 400);
  const v = r.data;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `prd:${ip}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const mine = await env.LEADS.prepare("SELECT COUNT(*) c FROM prd_requests WHERE email = ? AND created_at > datetime('now', '-1 day')").bind(v.email).first();
  if (mine.c >= 3) return json({ error: '같은 이메일로는 하루 3번까지 신청할 수 있어요. 고칠 내용은 메일 답장으로 알려 주세요.' }, 429);
  if (v.domainType === 'free') {
    const e = await slugFree(env, v.slug);
    if (e) return json({ error: e, step: 10, field: 'slug' }, 409);
  }
  const member = await memberOf(request, env).catch(() => null);
  if (v.needPaid && !(member && await paidMember(env, member))) return json({ error: `${v.tplName}은 유료 템플릿이라 결제 뒤에 쓸 수 있어요. 결제하거나 무료 템플릿을 골라 주세요.`, step: 6, pay: `/order?plan=tpl&tpl=${encodeURIComponent(v.d.design?.template || '')}&from=free` }, 400);
  const token = rnd(24);
  await env.LEADS.prepare(`INSERT INTO prd_requests (token, member_id, provider, name, phone, email, biz_name, cat, mode, domain_type, slug, domain, extra_cost, data, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(token, member?.id ?? null, member ? v.provider : 'guest', v.name, v.phone, v.email, v.bizName, v.cat, v.mode, v.domainType, v.slug || null, v.domain || null, v.extra,
      JSON.stringify({ answers: v.d, prd: v.prd }), v.note).run();
  const row = await env.LEADS.prepare('SELECT id FROM prd_requests WHERE token = ?').bind(token).first();
  if (v.fileIds.length) {
    await env.LEADS.prepare(`UPDATE prd_files SET request_id = ? WHERE request_id IS NULL AND id IN (${v.fileIds.map(() => '?').join(',')})`).bind(row.id, ...v.fileIds).run();
  }
  if (member) ctx.waitUntil(env.LEADS.prepare('DELETE FROM prd_drafts WHERE member_id = ?').bind(member.id).run().catch(() => {}));
  if (member && !member.phone) ctx.waitUntil(env.LEADS.prepare("UPDATE free_members SET phone = ?, updated_at = datetime('now') WHERE id = ? AND phone = ''").bind(v.phone, member.id).run().catch(() => {}));

  const view = `${url.origin}/prd/${token}`;
  const isLand = v.mode === 'landing' || v.mode === 'landing_pro';
  const LD = landingOf(v.mode);
  const land = isLand ? LD.price + (v.domainType === 'free' ? 0 : PRO_ADDONS.dom.unit) : 0;
  const costs = isLand ? `${LD.name} 총 ${land.toLocaleString('ko-KR')}원(개발비 0원, 월 ${LD.monthly.toLocaleString('ko-KR')}원 × ${LD.months}개월 선결제, 부가세 별도)` : v.pro ? `${v.pro.label} · 총 ${v.pro.total.toLocaleString('ko-KR')}원` : [v.mode === 'sian' ? '시안 먼저(무료)' : '무료 0원', v.extra ? `도메인 연결 ${v.extra.toLocaleString('ko-KR')}원` : ''].filter(Boolean).join(' + ');
  const pay = isLand ? (land ? `/order?plan=landing${v.mode === 'landing_pro' ? '&tier=premium' : ''}${v.domainType === 'free' ? '' : '&add_dom=1'}${v.d.design?.template ? `&tpl=${encodeURIComponent(v.d.design.template)}` : ''}&from=prd` : '') : v.pro ? `/order?plan=pro${Object.entries(v.pro.add).map(([k, q]) => `&add_${k}=${q}`).join('')}${v.d.design?.template ? `&tpl=${encodeURIComponent(v.d.design.template)}` : ''}&from=prd` : '';
  ctx.waitUntil(env.LEADS.prepare('INSERT INTO leads (name, phone, email, message, page) VALUES (?, ?, ?, ?, ?)')
    .bind(v.name || v.bizName, v.phone, v.email, `홈페이지 PRD 신청 · ${v.bizName}(${v.cat}) · ${costs} · ${v.domainType === 'free' ? `m.bizhelp.kr/h/${v.slug}` : v.domain || '도메인 구매 상담'} · ${view}${v.note ? ` · 메모: ${v.note.slice(0, 300)}` : ''}`, `${url.origin}/free`).run().catch(() => {}));
  ctx.waitUntil(sendPrdMails(env, { ...v, view, costs, pay, origin: url.origin, id: row.id }).catch(() => {}));
  return json({ ok: true, token, view: `/prd/${token}`, pay, total: land || v.pro?.total || 0 });
}

/* ---------- 메일 ---------- */
async function mail(env, to, subject, text, htmlBody) {
  if (!env.FORM_URL || !env.FORM_SECRET) throw new Error('메일 발송 설정 없음');
  const r = await fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'mail', to, replyTo: OPS_MAIL, name: '비즈헬프', subject, text, html: htmlBody }) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
}
async function sendPrdMails(env, o) {
  const btn = (href, label) => `<p style="margin:0 0 8px"><a href="${esc(href)}" style="display:inline-block;background:#d23f0a;color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:10px">${esc(label)}</a></p>`;
  const wrap = (s) => `<div style="font:16px/1.7 -apple-system,'Malgun Gothic',sans-serif;color:#18191b;max-width:560px;margin:0 auto;padding:24px 16px">${s}</div>`;
  const addr = o.domainType === 'free' ? `m.bizhelp.kr/h/${o.slug}` : o.domain || '도메인 구매 상담';
  const next = (o.mode === 'landing' || o.mode === 'landing_pro') ? (o.pay ? `${o.costs}으로 접수했어요. 결제하시면 바로 만들기 시작해요: ${o.origin}${o.pay}` : `${o.costs}으로 접수했어요. 담당자가 신청서대로 랜딩페이지를 만들어, 완성되면 주소를 이 메일로 보내 드려요.`) : o.pro ? `${PRO_BASE.name}(개발비 0원, 월 ${PRO_BASE.monthly.toLocaleString('ko-KR')}원·1년 선결제, 부가세 별도) 총 ${o.pro.total.toLocaleString('ko-KR')}원(${o.pro.label})으로 접수했어요. 결제하시면 바로 만들기 시작해요: ${o.origin}${o.pay}` : o.mode === 'free' ? '담당자가 신청서대로 홈페이지를 만들어, 완성되면 주소를 이 메일로 보내 드려요.'
    : o.mode === 'sian' ? '담당자가 첫 화면 시안을 만들어 이 메일로 보내 드려요.' : '담당자가 1영업일 안에 연락드려요.';
  let err = '';
  try {
    await mail(env, o.email, `[비즈헬프] ${o.bizName} 홈페이지 신청서가 접수됐어요`,
      [`${o.bizName} 대표님, 신청해 주셔서 고맙습니다.`, '', `주소: ${addr}`, `비용: ${o.costs}`, next, '', '신청서 보기·PDF 저장:', o.view, '', '고칠 내용은 이 메일에 답장으로 알려 주세요.', '', '비즈헬프 홈페이지', `${OPS_MAIL} · m.bizhelp.kr`].join('\n'),
      wrap(`<p style="margin:0 0 12px"><b>${esc(o.bizName)}</b> 대표님, 신청해 주셔서 고맙습니다.</p><ul style="margin:0 0 16px;padding-left:20px"><li>주소: ${esc(addr)}</li><li>비용: ${esc(o.costs)}</li></ul><p style="margin:0 0 20px">${esc(next)}</p>${btn(o.view, '신청서 보기 · PDF 저장')}<p style="margin:16px 0 0;font-size:14px;color:#5f646d">고칠 내용은 이 메일에 답장으로 알려 주세요.<br>비즈헬프 홈페이지 · ${OPS_MAIL}</p>`));
  } catch (e) { err = `고객: ${e.message}`; }
  try {
    await mail(env, OPS_MAIL, `[PRD 신청] ${o.bizName} · ${o.cat} · ${o.costs}`,
      [`상호: ${o.bizName}`, `업종: ${o.cat}`, `신청자: ${o.name || '-'} · ${o.phone} · ${o.email}`, `가입: ${o.provider}`, `진행: ${o.costs}`, `주소: ${addr}`, `관리: ${o.origin}/admin/prd (PRD 복사·ZIP)`, `신청서: ${o.view}`, '', `개발자에게 전할 말:\n${o.note || '(없음)'}`].filter((x) => x !== '').join('\n'),
      wrap(`<p style="margin:0 0 8px"><b>${esc(o.bizName)}</b> · ${esc(o.cat)}</p><p style="margin:0 0 8px">${esc(o.name || '-')} · ${esc(o.phone)} · ${esc(o.email)} (${esc(o.provider)})</p><p style="margin:0 0 8px">${esc(o.costs)} · ${esc(addr)}</p><p style="margin:0 0 8px"><a href="${esc(o.origin)}/admin/prd">관리자에서 PRD 복사·ZIP 받기</a></p><p style="margin:0 0 16px;white-space:pre-wrap;background:#f4f5f7;padding:12px;border-radius:8px">${esc(o.note || '(개발자 메모 없음)')}</p>${btn(o.view, 'PRD 열기')}`));
  } catch (e) { err += ` 운영: ${e.message}`; }
  await env.LEADS.prepare(`UPDATE prd_requests SET ${err ? 'mail_error = ?' : "mailed_at = datetime('now'), mail_error = ?"} WHERE id = ?`).bind(err || null, o.id).run().catch(() => {});
}

/* ---------- PRD 보기 ---------- */
function valHtml(v) {
  if (Array.isArray(v)) return v.length ? `<ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<span class="nil">추후 확인</span>';
  if (v && Array.isArray(v.files)) {
    if (!v.files.length) return `<span class="nil">${esc(v.note || '없음')}</span>`;
    return `<div class="ph">${v.files.map((id) => `<a href="/api/prd/file/${id}" target="_blank" rel="noopener"><img src="/api/prd/file/${id}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'첨부 파일 열기'}))"></a>`).join('')}</div>${v.note ? `<p class="sm">${esc(v.note)}</p>` : ''}`;
  }
  const s = String(v ?? '').trim();
  return s ? `<p>${esc(s).replace(/\n/g, '<br>')}</p>` : '<span class="nil">추후 확인</span>';
}
export function prdPage(row) {
  let prd = [];
  try { prd = JSON.parse(row.data).prd || []; } catch {}
  const st = { new: '접수', contacted: '상담 중', building: '제작 중', open: '오픈', canceled: '취소' }[row.status] || row.status;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(row.biz_name)} 홈페이지 PRD · 비즈헬프</title>
<style>:root{--a:#d23f0a;--l:#e4e6ea;--m:#5a606a}*{box-sizing:border-box}body{margin:0;font:16px/1.65 "Pretendard Variable",Pretendard,-apple-system,system-ui,"Malgun Gothic",sans-serif;color:#14161a;background:#f4f5f7}
.top{position:sticky;top:0;background:#fff;border-bottom:1px solid var(--l);display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 16px;z-index:2}.top a{color:#14161a;text-decoration:none;font-weight:700}
.top button{background:var(--a);color:#fff;border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer}
main{max-width:860px;margin:0 auto;padding:24px 16px 64px}.doc{background:#fff;border:1px solid var(--l);border-radius:16px;padding:28px}
h1{margin:0 0 4px;font-size:26px}.meta{color:var(--m);margin:0 0 20px;font-size:14px}h2{font-size:18px;margin:28px 0 8px;padding-bottom:6px;border-bottom:2px solid #14161a}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:9px 8px;border-bottom:1px solid var(--l)}th{width:30%;color:var(--m);font-weight:600;font-size:15px}td p{margin:0}td ul{margin:0;padding-left:18px}
.nil{color:#a1a6ae}.ph{display:flex;flex-wrap:wrap;gap:6px}.ph img{width:96px;height:72px;object-fit:cover;border-radius:6px;border:1px solid var(--l)}.sm{font-size:13px;color:var(--m);margin:4px 0 0}
.badge{display:inline-block;background:#fff4ef;color:#c2410c;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700;margin-left:6px}
@media print{.top{display:none}body{background:#fff}main{padding:0}.doc{border:0;padding:0}h2{break-after:avoid}tr{break-inside:avoid}}</style></head><body>
<div class="top"><a href="/">← 비즈헬프 홈</a><button type="button" onclick="print()">PDF로 저장·인쇄</button></div>
<main><article class="doc"><h1>${esc(row.biz_name)} 홈페이지 PRD<span class="badge">${esc(st)}</span></h1>
<p class="meta">신청 ${esc(String(row.created_at).slice(0, 16))} (UTC) · 문서 번호 PRD-${row.id}</p>
${prd.map((s) => `<h2>${esc(s.h)}</h2><table>${s.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${valHtml(v)}</td></tr>`).join('')}</table>`).join('')}
</article></main></body></html>`;
}

async function prdView(env, token) {
  if (!/^[a-z0-9]{24}$/.test(token) || !env.LEADS) return html('<!doctype html><meta charset="utf-8"><p>없는 신청서예요.</p>', 404);
  const row = await env.LEADS.prepare('SELECT * FROM prd_requests WHERE token = ?').bind(token).first();
  if (!row) return html('<!doctype html><meta charset="utf-8"><p>없는 신청서예요.</p>', 404);
  return html(prdPage(row), 200, { 'x-frame-options': 'DENY' });
}

/* ---------- 라우팅 ---------- */
export async function prdRoutes(request, env, url, ctx, readBody) {
  const p = url.pathname;
  const adm = await prdAdmin(request, env, url, mail);
  if (adm) return adm;
  // PRD로 만들어 배포한 사이트(public/h/<slug>/). 여러 페이지·이미지도 같은 폴더에서
  let hs = p.match(/^\/h\/([a-z0-9-]{4,30})(\/.*)?$/);
  if (hs && sites[hs[1]] && (request.method === 'GET' || request.method === 'HEAD')) {
    if (!hs[2]) return Response.redirect(new URL(`/h/${hs[1]}/${url.search}`, url), 301);
    return env.ASSETS.fetch(new Request(new URL(p, url), request));
  }
  if (p === '/free' || p === '/free/') {
    if (request.method !== 'GET' && request.method !== 'HEAD') return null;
    const res = await env.ASSETS.fetch(new Request(new URL('/free-wizard/', url), request));
    const out = new Response(res.body, res);
    out.headers.set('cache-control', 'no-cache');
    return out;
  }
  if (p === '/api/prd/config') return config(request, env);
  if (p === '/api/prd/slug') return slugCheck(env, url);
  if (p === '/api/prd/file') return request.method === 'POST' ? upload(request, env, url, readBody) : json({ error: '허용되지 않은 요청이에요.' }, 405);
  let m = p.match(/^\/api\/prd\/file\/([a-z0-9]{20})$/);
  if (m) return fileGet(env, m[1]);
  if (p === '/api/prd/draft') return draft(request, env, url, readBody);
  if (p === '/api/prd') return request.method === 'POST' ? submit(request, env, url, ctx, readBody) : json({ error: '허용되지 않은 요청이에요.' }, 405);
  m = p.match(/^\/prd\/([a-z0-9]{24})\/?$/);
  if (m) return prdView(env, m[1]);
  m = p.match(/^\/h\/([a-z0-9-]{4,30})(?:\/img\/([1234]))?\/?$/);
  if (m && request.method === 'GET') return servePage(env, url, m[1], m[2], 'h');
  return null;
}
