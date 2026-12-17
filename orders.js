// 제작 주문·결제: 카드(페이앱) 또는 계좌이체(팝빌 계좌조회로 자동 입금 확인).
// 결제가 확인되면 결제 화면이 제작 의뢰서로 자동 이동한다. FORM_URL(구글 Apps Script 폼)이 있으면 그쪽 링크를 메일로 보내고, 없으면 내장 의뢰서(brief.js, /request/<token>)를 쓴다.
import { popbillReady, recentDeposits, sendLms, smsReady, checkSender } from './popbill.js';
import { briefRoutes } from './brief.js';
import { partnerRoutes, refFor, addCommission } from './partners.js';
import sians from './sians.json';
import TEMPLATES from './templates.json';
import { MEMBER_COOKIE, cookieOf, pendingOf, socialProviders, PROVIDERS } from './auth.js';
import { SOC } from './free-ui.js';
import { PRO_BASE, PRO_ADDONS, proTotal, proUnit, LANDING, LANDINGS, landingOf, PRO_LIST, GW, AI, AI_BUILD_FROM, VAT_NOTE } from './pricing.js';

// 결제 금액은 제작비의 절반(착수금). 나머지 절반은 오픈 전에 따로 받는다(FAQ).
export const PLANS = {
  pro: { name: PRO_BASE.name, price: PRO_BASE.price },
  landing: { name: LANDING.name, price: LANDING.price }, // 서버유지비 없음, 제작비 1회 전액 // 2026-12-08~ 유료는 이것 하나 + 옵션(pricing.js). 아래 넷은 예전 주문·시안 기준가로만 남김
  one: { name: '원페이지형', price: 290000 },
  tpl: { name: '템플릿형', price: 390000 },
  biz: { name: '기업형', price: 690000 },
  shop: { name: '쇼핑몰형', price: 990000 },
  gw: { name: GW.name, price: GW.price, monthly: GW.monthly }, // 2026-12-17~ 초기 900,000원부터 + 유지보수 월 50,000원, 착수금 50%
};
// AI 업무자동화(2026-12-17~): 진단은 전액, 시범(PoC)은 착수금 50%. PLANS와 따로 두는 이유: partners.js(비즈헬프 파트너 화면)가 PLANS를 그대로 나열한다
export const AI_PLANS = Object.fromEntries(Object.entries(AI).map(([k, a]) => [k, { name: a.name, price: a.price }]));
// 업체별 시안(sians.json, /sian/<슬러그>/): 이미 만들어 둔 페이지라 할인가 전액을 한 번에 받는다. 맞춤 도메인 연결은 작업비 5만원 추가
// 2026-12-08 무료 우선 구조: 무료로 계속 이용(주문 없음, /api/lead) / sian_dom 내 도메인 연결 작업비 5만원 전액(서버·SSL 10년 무료)
// / sian_pro 고급 수정·제작(제작 상품 + 옵션, 착수금 절반). sian(이전 상품)은 예전 주문 표시용으로만 남기고 새 주문은 받지 않는다.
export const SIAN_PLANS = {
  sian: { name: '시안 홈페이지 열기(이전 상품)', price: 290000, legacy: true },
  sian_dom: { name: '시안 + 내 도메인 연결', price: 50000 },
  sian_pro: { name: '시안 고급 수정·제작', price: 290000 },
};
// 고급 수정·제작 옵션: [이름, 단가, 최대 수량]
export const SIAN_ADDONS = { login: ['회원가입·로그인', 100000, 1], board: ['게시판', 100000, 10], page: ['페이지 추가', 50000, 20], dom: ['내 도메인 연결', 50000, 1] };
export const SIAN_BASES = ['one', 'tpl', 'biz', 'shop'];
export function sianProTotal(base, add) {
  const p = PLANS[SIAN_BASES.includes(base) ? base : 'one'];
  let total = p.price; const parts = [];
  for (const [k, [n, unit, max]] of Object.entries(SIAN_ADDONS)) {
    const q = Math.max(0, Math.min(max, Math.floor(Number(add?.[k]) || 0)));
    if (q) { total += unit * q; parts.push(max > 1 ? `${n} ${q}` : n); }
  }
  return { total, label: `${p.name}${parts.length ? ' + ' + parts.join(' + ') : ''}` };
}
export const planOf = (k) => PLANS[k] || SIAN_PLANS[k] || AI_PLANS[k];
const DEPOSIT_RATE = 0.5;
// 기본형(pro, 2026-12-09~)은 1년 서버유지비 + 1회 비용 전액을 한 번에 받는다
const rateOf = (k) => (k === 'sian_dom' || k === 'sian' || k === 'pro' || k === 'landing' ? 1 : AI[k] ? AI[k].rate : DEPOSIT_RATE);
export const BANK = { name: 'KEB하나은행', number: '676-910744-19007', holder: '박서희' };
const PAYAPP_ENDPOINT = 'https://api.payapp.kr/oapi/v2';
const BANK_WATCH_DAYS = 3; // 이 기간이 지난 계좌이체 주문은 자동 확인을 멈추고 관리 화면에서 처리

export const won = (n) => Number(n).toLocaleString('ko-KR');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
export const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...extra } });
const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

const payapp = (env) => ({ userId: env.PAYAPP_USER_ID, linkKey: env.PAYAPP_LINK_KEY, linkVal: env.PAYAPP_LINK_VAL, apiKey: env.PAYAPP_API_KEY });
const payappReady = (env) => { const p = payapp(env); return !!(p.userId && p.linkKey && p.linkVal); };
// 의뢰서는 항상 사이트 안(/request/<token>, 결제 확인된 주문만). FORM_URL(Apps Script)은 메일 발송·드라이브 저장에만 쓴다
// 유료 템플릿(P번호)을 고르고 결제한 주문은 PRD 신청서(/free)로 돌아가 이어서 쓴다. 나머지는 기존 의뢰서.
const proTplOf = (o) => TEMPLATES.find((t) => t.slug === o.tpl && t.tier === 'pro');
const formLink = (env, o) => (proTplOf(o) ? `/free?paid=${encodeURIComponent(o.tpl)}` : `/request/${o.token}`);

// 주문이 들어온 주소(web.adbles.com 프록시면 애드블스, 아니면 비즈헬프)에 맞춰 문자·메일 링크와 이름을 고른다
const siteOf = (o) => (/(^|\.)adbles\.com$/.test(String(o?.site || '')) ? { host: 'https://web.adbles.com', brand: '애드블스' } : { host: 'https://m.bizhelp.kr', brand: '비즈헬프' });
const isUrl = (s) => /^https?:\/\//i.test(String(s || '').trim());
const HOME_PLANS = ['pro', 'landing'];
const REF_RE = /^ad[a-z0-9]{5}$/; // 애드블스 파트너 코드(adb_ref 쿠키, web.adbles.com 프록시를 거친 주문만)

// 네이버 플레이스 링크면 가게 이름(og:title)을 읽어 주문 이름으로 쓴다. 실패해도 주문은 그대로 진행한다
async function placeName(link) {
  let u;
  try { u = new URL(link); } catch { return ''; }
  if (u.protocol !== 'https:' || !/(^|\.)(naver\.me|naver\.com)$/.test(u.hostname)) return '';
  try {
    const r = await fetch(u.toString(), { redirect: 'follow', signal: AbortSignal.timeout(5000), headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', 'accept-language': 'ko-KR' } });
    if (!r.ok) return '';
    const t = (await r.text()).slice(0, 200000);
    const m = t.match(/<meta[^>]+property="og:title"[^>]+content="([^"]{1,80})"/i) || t.match(/<title>([^<]{1,80})<\/title>/i);
    const name = m ? m[1].replace(/\s*[:：|-]\s*네이버.*$/, '').replace(/&amp;/g, '&').trim() : '';
    // 잘못된 링크의 오류 화면 제목(페이지를 찾을 수 없습니다 등)은 가게 이름으로 쓰지 않는다
    if (!name || /^(네이버|naver)(\s*(지도|플레이스|map|place))?$/i.test(name) || /찾을 수 없|존재하지 않|없는 페이지|잘못된|오류|에러|error|not\s*found|로그인|login|접근|차단|서비스 점검/i.test(name)) return '';
    return name.slice(0, 30);
  } catch { return ''; }
}

// 결제 확인 뒤 고객 휴대폰으로 상세 정보 입력 링크(제작 의뢰서)를 문자로 보낸다(팝빌 LMS, 2026-12-17)
export async function sendFormSms(env, o) {
  const s = siteOf(o);
  const link = s.host + formLink(env, o);
  try {
    await sendLms(env, {
      to: o.phone, name: /^고객\d{4}$/.test(o.name || '') ? '' : o.name,
      subject: `[${s.brand}] 홈페이지 제작 상세 정보 입력`,
      text: [
        `[${s.brand}] 결제가 확인됐어요. (주문 ${o.id}번)`,
        '',
        '아래 링크에서 업종, 사진, 소개 문구, 수정 요청을 넣어 주시면 바로 제작을 시작해요. 저장하면 담당자에게 바로 전달돼요.',
        link,
        '',
        '이 링크는 이 주문 전용이에요. 문의 contact@adbles.com',
      ].join('\n'),
    });
    await env.LEADS.prepare("UPDATE orders SET sms_at = datetime('now'), sms_error = NULL WHERE id = ?").bind(o.id).run();
    return { ok: true };
  } catch (e) {
    await env.LEADS.prepare('UPDATE orders SET sms_error = ? WHERE id = ?').bind(String(e.message).slice(0, 200), o.id).run().catch(() => {});
    return { ok: false, error: String(e.message) };
  }
}

// 입금 안내 문구(의뢰서 화면에서도 쓴다)
export const depositNote = () => '입금자명을 위 이름으로 바꿔서 보내 주시고, 금액도 정확히 맞춰 주세요. 영업시간 안에 확인해 드려요.';
const byToken = (env, token) => env.LEADS.prepare('SELECT * FROM orders WHERE token = ?').bind(token).first();
const byId = (env, id) => env.LEADS.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();

/* ---------- 결제 확정 → 의뢰서 발송 ---------- */
async function markPaid(env, o, ref) {
  const r = await env.LEADS.prepare("UPDATE orders SET status = 'paid', paid_at = datetime('now'), pay_ref = ? WHERE id = ? AND status = 'pending'").bind(ref, o.id).run();
  if (!r.meta.changes) return; // 이미 처리됨(페이앱 통보는 여러 번 온다)
  const paid = await byId(env, o.id);
  await addCommission(env, paid);
  await invite(env, paid);
}

export async function invite(env, o) {
  // 의뢰서를 이미 보냈으면(입금 전 작성) 링크 메일·문자는 보내지 않는다
  if (await env.LEADS.prepare('SELECT 1 FROM briefs WHERE order_id = ?').bind(o.id).first()) {
    await env.LEADS.prepare("UPDATE orders SET invited_at = datetime('now') WHERE id = ?").bind(o.id).run(); // 드라이브 저장 오류 표시는 그대로 둔다
    return;
  }
  // 휴대폰 문자(2026-12-17~). 이메일 없이 주문한 고객(결제 전 3칸)은 문자가 유일한 안내다
  const sms = o.phone ? await sendFormSms(env, o) : { ok: false, error: '휴대폰 없음' };
  if (!o.email) {
    if (sms.ok) await env.LEADS.prepare("UPDATE orders SET invited_at = datetime('now'), invite_error = NULL WHERE id = ?").bind(o.id).run();
    else await env.LEADS.prepare('UPDATE orders SET invite_error = ? WHERE id = ?').bind(`문자 미발송(${sms.error}) · 의뢰서 주소 ${formLink(env, o)}`.slice(0, 300), o.id).run();
    return;
  }
  if (!env.FORM_URL || !env.FORM_SECRET) {
    await env.LEADS.prepare('UPDATE orders SET invite_error = ? WHERE id = ?').bind(`메일 발송 없음 · 의뢰서 주소 /request/${o.token}`, o.id).run();
    return;
  }
  try {
    const r = await fetch(env.FORM_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.FORM_SECRET, action: 'invite', lead: String(o.id), tpl: o.tpl || '', name: o.name, email: o.email, link: `${siteOf(o).host}/request/${o.token}` }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    await env.LEADS.prepare("UPDATE orders SET invited_at = datetime('now'), invite_error = NULL WHERE id = ?").bind(o.id).run();
  } catch (e) {
    await env.LEADS.prepare('UPDATE orders SET invite_error = ? WHERE id = ?').bind(String(e.message).slice(0, 300), o.id).run();
  }
}

/* ---------- 주문 생성 ---------- */
async function createOrder(request, env, url, ctx) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const b = await request.json().catch(() => ({}));
  if (b?.website) return json({ ok: true });
  let plan = planOf(b?.plan);
  if (!plan || plan.legacy) return json({ error: '상품을 골라 주세요.' }, 400);
  if (b.plan === 'pro') { const t = proTotal(b?.add); plan = { name: `${t.label} (총 ${won(t.total)}원)`, price: t.total }; }

  if (b.plan === 'landing') { const L = landingOf(b?.tier); const d = b?.add?.dom ? 1 : 0; plan = { name: `${L.name}${d ? ' + 내 도메인 연결' : ''} (총 ${won(L.price + d * PRO_ADDONS.dom.unit)}원)`, price: L.price + d * PRO_ADDONS.dom.unit }; }
  if (b.plan === 'sian_pro') { const t = sianProTotal(b?.base, b?.add); plan = { name: `시안 고급 제작: ${t.label} (총 ${won(t.total)}원)`, price: t.total }; }
  if (SIAN_PLANS[b.plan] && !sians.some((s) => `sian-${s.slug}` === b?.tpl && s.status === 'preview')) return json({ error: '시안을 찾지 못했어요. 시안 화면에서 다시 눌러 주세요.' }, 400);
  // 웹사이트 기본형·프리미엄(2026-12-17~): 결제 전에는 3칸(템플릿 · 플레이스 링크 또는 상호 · 휴대폰)만 받는다. 이메일은 선택
  const home = HOME_PLANS.includes(b.plan) && !b?.email;
  const place = clip(b?.place, 300);
  let name = clip(b?.name, 30);
  if (home && !name) {
    if (!place) return json({ error: '네이버 플레이스 링크나 상호를 적어 주세요.' }, 400);
    if (!isUrl(place)) name = place.slice(0, 30);
  }
  if (!name && !home) return json({ error: '이름이나 상호를 적어 주세요.' }, 400);
  const phone = clip(b?.phone, 20).replace(/[^\d]/g, '');
  if (!/^0\d{8,10}$/.test(phone)) return json({ error: home ? '휴대폰 번호를 정확히 적어 주세요.' : '연락처를 정확히 적어 주세요.' }, 400);
  if (home && !/^01\d{8,9}$/.test(phone)) return json({ error: '상세 정보 입력 링크를 문자로 보내 드려요. 휴대폰 번호를 적어 주세요.' }, 400);
  const named = !!name;
  if (!name) name = `고객${phone.slice(-4)}`;
  const email = clip(b?.email, 100).toLowerCase();
  if ((email || !home) && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(email)) return json({ error: '제작 의뢰서를 받을 이메일을 확인해 주세요.' }, 400);
  if (b?.agree !== true) return json({ error: '결제·환불 안내와 개인정보 수집에 동의해 주세요.' }, 400);
  const method = b?.method === 'card' ? 'card' : 'bank';
  if (method === 'card' && !payappReady(env)) return json({ error: '카드 결제를 준비 중이에요. 계좌이체를 골라 주세요.' }, 503);
  const tpl = clip(b?.tpl, 60).replace(/[^a-z0-9-]/gi, '');
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `order:${request.headers.get('cf-connecting-ip') || 'x'}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const amount = Math.round(plan.price * rateOf(b.plan));
  const token = crypto.randomUUID();
  // 입금자명: 이름 앞 세 글자 + 숫자 4자리(같은 이름·금액이 겹쳐도 구분)
  // 상호 대신 플레이스 링크만 받은 주문은 '주문'+숫자 4자리
  const depositor = method === 'bank' ? `${named ? name.replace(/\s/g, '').slice(0, 3) : '주문'}${String(crypto.getRandomValues(new Uint16Array(1))[0] % 9000 + 1000)}` : null;
  const ref = await refFor(request, env, email, phone);
  // web.adbles.com(프록시)을 거친 주문: 주소와 애드블스 파트너 코드(adb_ref)를 같이 남긴다. 커미션 계산은 파트너 시스템(partner.adbles.com)이 한다
  const site = clip(request.headers.get('x-forwarded-host') || url.host, 60);
  const adb = (cookieOf(request, 'adb_ref') || '').toLowerCase();
  const ins = await env.LEADS.prepare(
    "INSERT INTO orders (token, plan, plan_name, amount, tpl, name, phone, email, method, depositor, status, ref_code, place, site, partner_code) VALUES (?,?,?,?,?,?,?,?,?,?, 'pending', ?, ?, ?, ?)",
  ).bind(token, b.plan, plan.name, amount, tpl, name, phone, email, method, depositor, ref, place || null, site, REF_RE.test(adb) ? adb : null).run();
  const id = ins.meta.last_row_id;
  if (!named && isUrl(place)) {
    const fill = placeName(place).then((n) => n && env.LEADS.prepare("UPDATE orders SET name = ? WHERE id = ? AND name LIKE '고객%'").bind(n, id).run()).catch(() => {});
    if (ctx?.waitUntil) ctx.waitUntil(fill);
  }

  if (method === 'card') {
    const P = payapp(env);
    const r = await fetch(PAYAPP_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' },
      body: new URLSearchParams({
        cmd: 'payrequest', userid: P.userId,
        goodname: b.plan === 'sian_dom' ? '홈페이지 시안 내 도메인 연결' : b.plan === 'pro' ? `홈페이지 ${plan.name}`.slice(0, 60) : rateOf(b.plan) === 1 ? plan.name.slice(0, 60) : `착수금 (${plan.name})`.slice(0, 60), price: String(amount), recvphone: phone,
        memo: `${siteOf({ site }).brand} 홈페이지 제작 주문 ${id}`, smsuse: 'n',
        feedbackurl: `${url.origin}/api/pay/feedback`, returnurl: `${url.origin}/request/${token}`,
        var1: String(id), checkretry: 'y',
      }),
    });
    const res = Object.fromEntries(new URLSearchParams(await r.text()));
    if (res.state !== '1' || !res.payurl) {
      await env.LEADS.prepare("UPDATE orders SET status = 'canceled', invite_error = ? WHERE id = ?").bind(`페이앱 요청 실패: ${res.errorMessage || ''}`.slice(0, 300), id).run();
      return json({ error: res.errorMessage || '결제창을 열지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, 502);
    }
    await env.LEADS.prepare('UPDATE orders SET mul_no = ? WHERE id = ?').bind(res.mul_no, id).run();
    return json({ token, payurl: res.payurl });
  }
  return json({ token });
}

/* ---------- 페이앱 결제 통보 (서버→서버) ---------- */
async function payappFeedback(request, env) {
  if (!payappReady(env)) return new Response('FAIL', { status: 400 }); // 키 없을 때 위조 통보 통과 방지
  const P = payapp(env);
  const f = Object.fromEntries(new URLSearchParams(await request.text()));
  const o = f.var1 ? await byId(env, Number(f.var1)) : null;
  let bad = null;
  if (f.userid !== P.userId) bad = 'userid';
  else if (f.linkkey !== P.linkKey) bad = 'linkkey';
  else if (f.linkval !== P.linkVal) bad = 'linkval';
  else if (P.apiKey && f.hash && f.hash.toLowerCase() !== await sha256(f.userid + f.responsedate + P.apiKey)) bad = 'hash';
  else if (!o || o.method !== 'card') bad = 'order';
  else if (Number(f.price) !== o.amount) bad = 'price';
  if (bad) { console.error('[payapp] 통보 검증 실패:', bad, f.mul_no); return new Response('FAIL', { status: 400 }); }
  const state = String(f.pay_state);
  if (state === '4') await markPaid(env, o, `payapp:${f.mul_no}`);
  else if (['8', '9', '16', '31', '32', '64'].includes(state)) await env.LEADS.prepare("UPDATE orders SET status = 'canceled' WHERE id = ? AND status = 'pending'").bind(o.id).run();
  return new Response('SUCCESS');
}

/* ---------- 계좌이체 자동 확인 (cron) ---------- */
export function matchDeposits(orders, deposits, usedRefs = new Set()) {
  const norm = (v) => String(v || '').normalize('NFKC').replace(/\s/g, '').toLowerCase();
  const bankTime = (at) => {
    const m = String(at || '').match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
    return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+09:00`) : NaN;
  };
  const candidates = orders.map((o) => {
    const depositor = norm(o.depositor);
    // D1 datetime('now')는 UTC, 은행 거래일시는 한국 시간이다.
    const created = Date.parse(String(o.created_at || '').replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/, '$1T$2Z'));
    const matching = deposits.filter((d) => d.tid && !usedRefs.has(d.tid)
      && Number.isSafeInteger(d.amount) && d.amount > 0 && d.amount === o.amount
      && depositor.length > 4 && /\d{4}$/.test(depositor) && norm(d.text).includes(depositor)
      && Number.isFinite(created) && bankTime(d.at) >= created);
    // 같은 거래가 페이지에 중복되거나 다른 주문과 겹쳐도 자동으로 추정하지 않는다.
    return [o, matching];
  });
  return candidates.filter(([, ds]) => ds.length === 1
    && candidates.filter(([, others]) => others.some((d) => d.tid === ds[0].tid)).length === 1)
    .map(([o, ds]) => [o, ds[0]]);
}

// 크론 대신: 입금 대기 화면이 5초마다 상태를 물을 때 전체에서 1분에 한 번만 팝빌을 부른다
async function maybeCheckBank(env) {
  if (!popbillReady(env)) return;
  const r = await env.LEADS.prepare("UPDATE orders_meta SET v = datetime('now') WHERE k = 'bank_check' AND v < datetime('now', '-60 seconds')").run();
  if (r.meta.changes) await checkBankDeposits(env).catch((e) => console.error('[bank] 입금 확인 실패:', e.message));
}

export async function checkBankDeposits(env) {
  if (!env.LEADS || !popbillReady(env) || !env.POPBILL_ACCOUNT) return;
  const { results: pending } = await env.LEADS.prepare(
    `SELECT * FROM orders WHERE method = 'bank' AND status = 'pending' AND created_at > datetime('now', '-${BANK_WATCH_DAYS} days') ORDER BY id`,
  ).all();
  if (!pending.length) return; // 기다리는 주문이 없으면 팝빌을 부르지 않는다
  const deposits = await recentDeposits(env, { days: BANK_WATCH_DAYS });
  const { results: used } = await env.LEADS.prepare("SELECT pay_ref FROM orders WHERE pay_ref LIKE 'bank:%'").all();
  for (const [o, d] of matchDeposits(pending, deposits, new Set(used.map((u) => u.pay_ref.slice(5))))) {
    await markPaid(env, o, `bank:${d.tid}`);
  }
}

/* ---------- 화면 ---------- */
export const shell = (title, body, script = '', opt = {}) => html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · ${opt.site || '비즈헬프 웹솔루션'}</title>${opt.head || ''}
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>
:root{--ink:#18191b;--sub:#5f646d;--line:#e4e6ea;--bg:#f7f7f8;--accent:#ff4a1f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Pretendard,system-ui,sans-serif}
main{max-width:560px;margin:0 auto;padding:28px 16px 64px}a{color:inherit}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;font-size:14px}.top b{font-size:16px}
h1{font-size:24px;line-height:1.35;margin:0 0 6px;letter-spacing:-.02em}.lead{color:var(--sub);margin:0 0 20px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:14px}
label{display:block;font-weight:600;font-size:15px;margin:0 0 6px}.f{margin-bottom:14px}
input[type=text],input[type=tel],input[type=email]{width:100%;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff}
input:focus{outline:2px solid var(--ink);outline-offset:-1px}
.opts{display:grid;gap:8px}.opt{display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:12px;cursor:pointer;font-weight:500}
.opt:has(input:checked){border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}.opt small{margin-left:auto;color:var(--sub);text-align:right;line-height:1.5}.opt.add .an{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.opt.add .an b{font-weight:700}.opt.add .an small{margin-left:0;font-size:13px}.opt.add input[type=number]{flex:none;width:64px;margin-left:10px;font:inherit;padding:6px;border:1px solid var(--line);border-radius:8px;text-align:center}
.sum{display:flex;justify-content:space-between;align-items:baseline;font-size:15px}.sum b{font-size:22px}
.note{font-size:13px;color:var(--sub);margin:6px 0 0}.agree{display:flex;gap:10px;font-size:14px;color:var(--sub)}.agree input{margin-top:5px}
button,.btn{display:block;width:100%;text-align:center;font:inherit;font-weight:700;font-size:17px;padding:15px;border:0;border-radius:12px;background:var(--ink);color:#fff;cursor:pointer;text-decoration:none}
button:disabled{opacity:.6}.err{color:#c02a12;font-size:14px;min-height:1em;margin:10px 0 0}
.acc{font-size:20px;font-weight:700;letter-spacing:.01em}.copy{display:inline-block;margin-left:8px;font-size:13px;padding:4px 10px;border:1px solid var(--line);border-radius:999px;background:#fff;color:var(--ink);width:auto;font-weight:600}
.row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}.row:last-child{border:0}.row span{color:var(--sub)}
.wait{display:flex;gap:10px;align-items:center;color:var(--sub);font-size:14px}.dot{width:10px;height:10px;border-radius:50%;background:var(--accent);animation:p 1.2s infinite}
@keyframes p{50%{opacity:.25}}@media (prefers-reduced-motion:reduce){.dot{animation:none}}
.hp{position:absolute;left:-9999px}footer{font-size:12px;color:var(--sub);margin-top:28px;line-height:1.7}
</style></head><body><main><div class="top"><b><a href="/" style="text-decoration:none">${opt.brand || opt.site || '비즈헬프 웹솔루션'}</a></b><a href="/#faq">자주 묻는 질문</a></div>${body}
<footer>운영 애드블스 · 대표 박서희 · 사업자등록번호 479-93-02093<br><a href="/terms">이용약관</a> · <a href="/privacy">개인정보처리방침</a></footer></main><script>${script}</script></body></html>`);

// 시안 '계속 보기' → 이 화면. 위: 지금 홈페이지 vs 새 홈페이지(구글 측정) + 차별점, 아래: 무료 / 내 도메인 5만원 / 고급 제작 29만원부터 중 하나 고르기.
// 2026-12-08: 로그인하고 신청. 로그인 전에는 간편로그인 버튼만, 로그인 뒤에 무료(기본 페이지)와 유료(로그인·게시판 같은 확장 기능, 도메인 연결)의 차이와 선택이 나온다.
// 간편로그인 키가 하나도 없으면 예전처럼 로그인 없이 신청을 받는다.
async function sianOrderPage(env, url, request) {
  const s = sians.find((x) => x.slug === (url.searchParams.get('sian') || '').replace(/[^a-z0-9-]/gi, '') && x.status === 'preview');
  if (!s) return shell('시안 없음', '<h1>시안을 찾지 못했어요</h1><p class="lead">이미 열렸거나 내려간 시안이에요. <a href="/#sians">다른 시안 보기</a></p>');
  const pk = url.searchParams.get('pick');
  // 2026-12-17~: 세 가지 모두 프리미엄(PRO_BASE, 개발비 0원·월 49,000원, 1년 선결제, 맞춤 도메인 포함). free=그대로, dom=+내 도메인 연결(0원), pro=+추가 개발
  const pick0 = ['free', 'dom', 'pro'].includes(pk) ? pk : ({ sian_dom: 'dom', sian_pro: 'pro' }[url.searchParams.get('plan')] || 'free');
  const social = request ? socialProviders(env) : [];
  const tok = request ? cookieOf(request, MEMBER_COOKIE) : '';
  const mem = /^[a-z0-9]{24}$/.test(tok) && env.LEADS ? await env.LEADS.prepare('SELECT name, email FROM free_members WHERE token = ?').bind(tok).first().catch(() => null) : null;
  const pend = !mem && social.length ? await pendingOf(request, env).catch(() => null) : null;
  const lock = social.length > 0 && !mem;
  const next = `/order?plan=sian&sian=${s.slug}&pick=${pick0}`;
  const why = { cancel: '로그인을 취소하셨어요. 다시 눌러 주세요.', retry: '시간이 지나 다시 로그인해 주세요.', fail: '로그인 중 문제가 생겼어요. 다른 방법으로 해 보세요.', off: '이 로그인 방법은 지금 쓸 수 없어요.' }[url.searchParams.get('login')] || '';
  const loginBox = !lock ? '' : pend ? `
<div class="card lg"><h2>${esc(PROVIDERS[pend.p]?.label || '간편')} 로그인 완료</h2><p class="lg-p">약관 동의만 하시면 바로 신청 화면이 열려요.</p>
<form id="cs" novalidate>
<div class="f"><label for="cs-name">회사명 또는 이름</label><input type="text" id="cs-name" value="${esc(pend.name || s.name)}" autocomplete="organization" required></div>
<div class="f"><label for="cs-email">이메일</label><input type="email" id="cs-email" value="${esc(pend.email || '')}" autocomplete="email" required${pend.email && pend.v ? ' readonly' : ''}></div>
<label class="agree"><input type="checkbox" id="cs-terms"><span>[필수] <a href="/terms" target="_blank">이용약관</a>과 <a href="/privacy" target="_blank">개인정보 수집·이용</a>에 동의해요.</span></label>
<label class="agree"><input type="checkbox" id="cs-mk"><span>[선택] 새 기능·혜택 안내(광고성 정보)를 받을게요.</span></label>
<button id="cs-go">동의하고 계속</button><p class="err" id="cs-err" role="alert"></p></form></div>
<script>(()=>{const f=document.getElementById('cs'),e=document.getElementById('cs-err'),b=document.getElementById('cs-go');f.addEventListener('submit',async(ev)=>{ev.preventDefault();e.textContent='';if(!document.getElementById('cs-terms').checked){e.textContent='필수 약관에 동의해 주세요.';return}b.disabled=true;b.textContent='처리 중...';try{const r=await fetch('/api/free/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({social:true,name:document.getElementById('cs-name').value,email:document.getElementById('cs-email').value,terms:true,marketing:document.getElementById('cs-mk').checked})});const j=await r.json().catch(()=>({}));if(!r.ok||j.error)throw new Error(j.error||'잠시 뒤 다시 시도해 주세요.');location.replace(${JSON.stringify(next)})}catch(x){e.textContent=x.message;b.disabled=false;b.textContent='동의하고 계속'}})})();</script>` : `
<div class="card lg"><h2>로그인하고 신청하기</h2>
<p class="lg-p">개발비는 <b>0원</b>, ${PRO_BASE.name} 월 이용료만 <b>월 ${won(PRO_BASE.monthly)}원</b>(1년 선결제, ${VAT_NOTE})이에요. 로그인하시면 바로 신청하거나, 회원가입·로그인·쇼핑몰 같은 <b>추가 개발</b>을 골라 함께 맡기실 수 있어요.</p>
<div class="soc">${social.map((p) => `<a class="sb ${p}" href="/auth/${p}/start?next=${encodeURIComponent(next)}" rel="nofollow">${SOC[p]?.[1] || ''}<span>${SOC[p]?.[0] || p}</span></a>`).join('')}</div>
<p class="note" style="text-align:center">버튼 하나로 가입돼요. 이미 가입하셨다면 바로 로그인돼요.</p>${why ? `<p class="err">${why}</p>` : ''}</div>`;
  const cmp = `<div class="card"><p class="who">${mem ? `✓ <b>${esc(mem.name)}</b> (${esc(mem.email)})로 로그인됐어요` : `${PRO_BASE.name}에 이만큼 들어가요`}</p>
<table class="cmp"><thead><tr><th></th><th class="pd">${PRO_BASE.name}<small>개발비 0원</small></th><th>추가 개발<small>필요할 때만</small></th></tr></thead><tbody>
<tr><td>지금 보신 새 홈페이지</td><td class="pd">✓</td><td>-</td></tr>
<tr><td>페이지</td><td class="pd">✓ ${PRO_BASE.pages}개까지</td><td>${PRO_BASE.pages + 1}개째부터 개당 ${won(PRO_ADDONS.page.unit)}원</td></tr>
<tr><td>게시판</td><td class="pd">✓ ${PRO_BASE.boards}개</td><td>2개째부터 개당 ${won(PRO_ADDONS.board.unit)}원</td></tr>
<tr><td>보안 접속(SSL)·서버</td><td class="pd">✓ 월 이용료 포함</td><td>-</td></tr>
<tr><td>주소</td><td class="pd ad">m.bizhelp.kr/<br>${esc(s.slug)}</td><td>맞춤 도메인 연결 포함(기술료 0원)</td></tr>
<tr><td>회원가입·로그인 · 회원관리</td><td class="pd no">-</td><td>각 ${won(PRO_ADDONS.login.unit)}원</td></tr>
<tr><td>온라인 예약 · 쇼핑몰</td><td class="pd no">-</td><td>${won(PRO_ADDONS.booking.unit)}원 · ${won(PRO_ADDONS.shop.unit)}원</td></tr>
<tr class="pr"><td>비용</td><td class="pd"><b>월 ${won(PRO_BASE.monthly)}원</b><small style="display:block;font-size:11.5px">1년 선결제 ${won(PRO_BASE.price)}원 · ${VAT_NOTE}</small></td><td><b>1회 결제</b></td></tr>
</tbody></table></div>`;
  const card = payappReady(env);
  const c = s.compare || {};
  const rows = c.rows || [];
  const vs = c.ssl ? `
<div class="vs"><div class="now"><small>지금 홈페이지</small><b>${esc(c.ssl)}</b>${rows.map(([l, a]) => `<span>${esc(l)} ${esc(a)}</span>`).join('')}</div>
<div class="new"><small>새 홈페이지</small><b>보안 접속 정상</b>${rows.map(([l, , b]) => `<span>${esc(l)} ${esc(b)}</span>`).join('')}</div></div>
<p class="note" style="text-align:center;margin:8px 0 0">구글 PageSpeed Insights 모바일 측정${c.date ? ` · ${esc(c.date)}` : ''}</p>` : '';
  const adds = Object.entries(PRO_ADDONS).map(([k, a]) => a.max > 1
    ? `<label class="opt">${a.name}<small>${a.desc} · 개당 ${won(proUnit(k))}원</small><input type="number" name="add_${k}" data-unit="${proUnit(k)}" min="0" max="${a.max}" value="0" inputmode="numeric" aria-label="${a.name} 개수"></label>`
    : `<label class="opt"><input type="checkbox" name="add_${k}" data-unit="${proUnit(k)}">${a.name}<small>${a.desc} · ${proUnit(k) ? won(proUnit(k)) + '원' : `${PRO_BASE.name}에 포함(0원)`}</small></label>`).join('');
  return shell(`${s.name} 새 홈페이지`, `
<style>
.hero{position:relative;overflow:hidden;isolation:isolate;background:#0c0e12;color:#fff;border-radius:22px;padding:24px 18px 20px;margin-bottom:14px;box-shadow:0 20px 50px -20px rgba(12,14,18,.6)}
.hero::before{content:"";position:absolute;inset:-20px;z-index:-2;background:var(--ph) center/cover;opacity:.34;filter:blur(4px) saturate(1.25)}
.hero::after{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(110% 60% at 0% 0%,rgba(255,74,31,.42),transparent 62%),radial-gradient(80% 50% at 100% 62%,rgba(74,222,128,.16),transparent 65%),linear-gradient(180deg,rgba(12,14,18,.5),rgba(12,14,18,.94) 72%)}
.hero .k{display:inline-flex;align-items:center;gap:8px;margin:0 0 12px;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);font-size:12.5px;font-weight:700;color:#ffd6c9;backdrop-filter:blur(8px)}
.hero .k i{width:7px;height:7px;border-radius:50%;background:#4ade80;animation:hpl 2s infinite}
.hero h1{color:#fff;margin:0 0 10px;font-size:27px;line-height:1.25;letter-spacing:-.035em}
.hero h1 span{background:linear-gradient(90deg,#ff6a3d,#ffc75a);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p{margin:0;color:#d3d6dc;font-size:14.5px}
.dev{position:relative;display:block;margin:20px 2px 18px;padding-right:21%;color:#fff;text-decoration:none;animation:hfl 6s ease-in-out infinite}
.dev .lap{display:block;border-radius:10px;overflow:hidden;background:#1f2228;border:1px solid rgba(255,255,255,.16);box-shadow:0 26px 50px -12px rgba(0,0,0,.7)}
.dev .bar{display:flex;align-items:center;gap:5px;height:22px;padding:0 8px;background:#2a2d34}
.dev .bar i{width:7px;height:7px;border-radius:50%;background:#ff5f57}.dev .bar i+i{background:#febc2e}.dev .bar i+i+i{background:#28c840}
.dev .bar em{flex:1;margin-left:8px;font-style:normal;font-size:10.5px;color:#c5f2d4;background:#17191e;border-radius:6px;padding:2px 8px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dev .lap img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover}
.dev .ph{position:absolute;right:0;bottom:-12px;width:26%;border-radius:14px;overflow:hidden;border:3px solid #0c0e12;outline:1px solid rgba(255,255,255,.28);box-shadow:0 20px 40px -8px rgba(0,0,0,.75);background:#000}
.dev .ph img{display:block;width:100%;height:auto;aspect-ratio:300/650;object-fit:cover}
.hero p.ex{margin:0 0 12px;padding:9px 12px;border-radius:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);font-size:13px;color:#e6e8ec}.hero p.ex b{color:#ffc75a}
.dev .go{position:absolute;left:10px;bottom:10px;font-size:12px;font-weight:700;background:rgba(12,14,18,.72);border:1px solid rgba(255,255,255,.2);padding:6px 11px;border-radius:999px;backdrop-filter:blur(6px)}
@keyframes hfl{50%{transform:translateY(-6px)}}
@keyframes hpl{0%{box-shadow:0 0 0 0 rgba(74,222,128,.7)}70%{box-shadow:0 0 0 9px rgba(74,222,128,0)}100%{box-shadow:0 0 0 0 rgba(74,222,128,0)}}
@media (prefers-reduced-motion:reduce){.dev,.hero .k i{animation:none}}
.vs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.vs div{border-radius:14px;padding:12px;display:grid;gap:2px;font-size:13.5px;backdrop-filter:blur(8px)}
.vs small{font-weight:700;font-size:12px;opacity:.85}.vs b{font-size:16px;line-height:1.3;margin-bottom:4px}
.vs .now{background:rgba(110,34,20,.55);border:1px solid rgba(255,140,110,.28);color:#ffd5c9}.vs .new{background:rgba(18,84,48,.55);border:1px solid rgba(120,230,160,.3);color:#c8f1d6}.vs .new b::before{content:"✓ "}.hero .note{color:#9aa0a8}
.why{list-style:none;margin:0;padding:0;display:grid;gap:10px}.why li{padding-left:26px;position:relative;font-size:14px;color:var(--sub)}
.why li::before{content:"✓";position:absolute;left:0;top:0;width:18px;height:18px;border-radius:50%;background:var(--ink);color:#fff;font-size:11px;display:grid;place-items:center;margin-top:3px}
.why b{display:block;color:var(--ink);font-size:15px}
.anchor{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;padding-top:14px;border-top:1px dashed var(--line);font-size:14px;color:var(--sub)}
.anchor s{color:#9aa0a8}.anchor b{color:var(--accent);font-size:17px}
.pick{display:grid;gap:10px}.pk{display:block;border:1.5px solid var(--line);border-radius:14px;padding:14px;cursor:pointer;background:#fff}
.pk:has(input:checked){border-color:var(--accent);box-shadow:0 0 0 3px rgba(255,74,31,.12)}
.pk .t{display:flex;gap:10px;align-items:center;font-weight:700}.pk .t em{margin-left:auto;font-style:normal;color:var(--accent);white-space:nowrap}
.pk p{margin:4px 0 0 26px;font-size:13.5px;color:var(--sub)}.pk .badge{white-space:nowrap;font-size:11px;font-weight:700;color:#fff;background:var(--accent);border-radius:999px;padding:2px 8px;margin-left:6px}
.opt input[type=number]{width:64px;margin-left:10px;font:inherit;padding:6px;border:1px solid var(--line);border-radius:8px;text-align:center}
.sub{font-size:14px;font-weight:700;margin:14px 0 8px}
.lg h2{margin:0 0 6px;font-size:21px}.lg-p{margin:0 0 14px;font-size:14.5px;color:var(--sub)}.lg-p b{color:var(--ink)}
.soc{display:grid;gap:10px;margin:0 0 10px}
.sb{display:flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 16px;border:1px solid transparent;border-radius:12px;font-size:16px;font-weight:700;text-decoration:none}.sb svg{flex:none;width:20px;height:20px}
.sb.kakao{background:#fee500;color:rgba(0,0,0,.85)}.sb.naver{background:#03c75a;color:#fff}.sb.naver svg{width:16px;height:16px}.sb.google{background:#fff;color:#1f1f1f;border-color:#747775}.sb.apple{background:#000;color:#fff}
#cs button{width:100%;margin-top:12px}
.who{margin:0 0 10px;font-size:14px;color:var(--sub)}.who b{color:var(--ink)}
.cmp{width:100%;border-collapse:collapse;font-size:13.5px;table-layout:fixed}.cmp th:first-child{width:38%}.cmp td{word-break:keep-all;overflow-wrap:anywhere}.cmp .ad{font-size:12px;word-break:break-all}.cmp th,.cmp td{padding:9px 6px;border-bottom:1px solid var(--line);text-align:center;vertical-align:middle}
.cmp td:first-child,.cmp th:first-child{text-align:left;color:var(--sub)}.cmp th{font-size:15px}.cmp th small{display:block;font-size:11.5px;font-weight:600;color:var(--sub)}
.cmp .pd{background:rgba(255,74,31,.06)}.cmp th.pd{color:var(--accent)}.cmp .no{color:#b8bcc3}.cmp tr.pr td{border-bottom:0;font-size:15px}.cmp tr.pr .pd b{color:var(--accent)}
</style>
<div class="hero" style="--ph:url('/img/sian/${esc(s.slug)}/hero.webp')"><p class="k"><i></i>${esc(s.name)} 전용으로 지어 둔 홈페이지</p>
<h1>손님은 전화하기 전에<br><span>홈페이지부터</span> 열어 봅니다</h1>
<p>지금은 그 첫 화면에서 손님을 놓치고 있어요. 새 홈페이지는 바로 쓸 수 있게 준비돼 있습니다.</p>
<a class="dev" href="/sian/${esc(s.slug)}/?full=1" target="_blank" rel="noopener" aria-label="새 홈페이지 전체 미리보기"><span class="lap"><span class="bar"><i></i><i></i><i></i><em>🔒 m.bizhelp.kr/${esc(s.slug)}</em></span><img src="${esc(s.shotD2x || s.shotD)}" width="1280" height="800" alt="${esc(s.name)} 새 홈페이지 PC 화면"></span><span class="ph"><img src="${esc(s.shotM)}" width="300" height="650" alt="${esc(s.name)} 새 홈페이지 휴대폰 화면"></span><span class="go">전체 미리보기 ↗</span></a><p class="ex">미리보기는 <b>구조를 보여 드리는 예시</b>예요. 회사의 실제 사진·영상을 채우면 완성도가 훨씬 올라갑니다.</p>${vs}</div>
<div class="card"><ul class="why">
<li><b>보안 경고 없이 열리는 온라인 건물</b>인증서 자동 갱신으로 만료 걱정이 없어요</li>
<li><b>검색과 AI 답변에 잡히는 설계</b>구글·네이버, ChatGPT 같은 AI가 회사 정보를 정확히 가져가게(SEO·AEO·GEO)</li>
<li><b>휴대폰에서 빠른 화면</b>모바일 손님을 기준으로 가볍게 만들었어요</li>
<li><b>문의로 이어지는 구성</b>견적 폼과 원터치 전화로 새 손님이 들어오고 광고비는 줄어요</li>
</ul>
<div class="anchor"><span>시중 평균 제작비 <s>${won(PRO_LIST)}원</s> · 런칭 프로모션 할인가</span><b>개발비 0원 · 월 ${won(PRO_BASE.monthly)}원</b></div></div>
${loginBox}${lock ? '' : cmp}
<p class="note">작업자가 실시간으로 개발 작업을 하고 있어 전화 상담은 어려워요. 남겨 주신 번호로 문자로 답해 드리고, 신청 순서대로(선착순) 작업해 결과물을 보내 드려요.</p>
<form id="f" novalidate${lock ? ' hidden' : ''}>
<div class="card"><label>어떻게 쓰실래요?</label><div class="pick">
<label class="pk"><span class="t"><input type="radio" name="pick" value="free"${pick0 === 'free' ? ' checked' : ''}>${PRO_BASE.name} 그대로 쓰기<em>월 ${won(PRO_BASE.monthly)}원</em></span><p>개발비 0원. m.bizhelp.kr/${esc(s.slug)} 주소로 열어요. 페이지 ${PRO_BASE.pages}개까지·게시판 ${PRO_BASE.boards}개 포함, 1년 선결제(${VAT_NOTE})</p></label>
<label class="pk"><span class="t"><input type="radio" name="pick" value="dom"${pick0 === 'dom' ? ' checked' : ''}>${PRO_BASE.name} + 회사 도메인 연결<em>추가 0원</em></span><p>맞춤 도메인 연결은 ${PRO_BASE.name}에 들어 있어요. 보안 접속(SSL)도 월 이용료에 포함돼요</p></label>
<label class="pk"><span class="t"><input type="radio" name="pick" value="pro"${pick0 === 'pro' ? ' checked' : ''}>${PRO_BASE.name} + 추가 개발<span class="badge">추천</span><em>필요한 것만</em></span><p>페이지·게시판 더하기, 회원가입·로그인, 회원관리, 예약, 쇼핑몰, 내 도메인을 골라 1회 개발비로 함께 결제해요</p></label>
</div>
<div id="pro"><p class="sub">추가 개발 고르기</p><div class="opts">${adds}</div></div>
<input type="hidden" name="tpl" value="sian-${esc(s.slug)}"></div>
<div class="card">
<div class="f"><label for="name">회사명 또는 이름</label><input type="text" id="name" name="name" autocomplete="organization" value="${esc(s.name)}" required></div>
<div class="f paid"><label for="phone">연락처</label><input type="tel" id="phone" name="phone" autocomplete="tel" inputmode="tel" placeholder="010-0000-0000"></div>
<div class="f" style="margin:0"><label for="email">이메일</label><input type="email" id="email" name="email" autocomplete="email" value="${esc(mem?.email || '')}" required><p class="note">진행 안내를 이 메일로 보내 드려요.</p></div>
</div>
<div class="card paid"><label>결제 방법</label><div class="opts">
${card ? '<label class="opt"><input type="radio" name="method" value="card" checked>카드 결제<small>결제하면 바로 확인</small></label>' : ''}
<label class="opt"><input type="radio" name="method" value="bank"${card ? '' : ' checked'}><span style="white-space:nowrap;flex:none">계좌이체</span><small>${BANK.name} ${BANK.number} (예금주 ${BANK.holder})<br>${popbillReady(env) ? '입금하면 몇 분 안에 자동 확인' : '입금 뒤 영업시간 안에 확인해 드려요'}</small></label>
</div></div>
<div class="card"><div class="sum"><span id="sumL"></span><b><span id="amt"></span>원</b></div><p class="note" id="sumN"></p></div>
<div class="card"><label class="agree"><input type="checkbox" name="agree"><span id="agT"></span></label></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button id="go"></button><p class="err" id="err" role="alert"></p>
<p class="note" style="text-align:center;margin-top:12px">이 시안의 게시를 원치 않으시면 <a href="mailto:psaksg@gmail.com?subject=${encodeURIComponent('[시안 삭제 요청] ' + s.name)}">메일 한 줄</a>만 주세요. 바로 내립니다.</p>
</form>`, `
const f=document.getElementById('f'),err=document.getElementById('err'),go=document.getElementById('go'),$=(i)=>document.getElementById(i),W=(n)=>n.toLocaleString('ko-KR');
const AGT='진행을 위해 이름·연락처·이메일을 수집·이용하는 데 동의합니다(계약 종료 후 1년 보관). ${PRO_BASE.name} 월 이용료는 월 ${won(PRO_BASE.monthly)}원, 1년 선결제예요. 자료를 보내시기 전에 취소하시면 전액 돌려드리고, 오픈 뒤에는 남은 기간 이용료와 1회 비용을 돌려드리지 않아요.';
const BASE=${PRO_BASE.price},DOM=${proUnit('dom')};
const addOf=(p)=>{if(p==='free')return{};if(p==='dom')return{dom:1};const o={};f.querySelectorAll('[name^=add_]').forEach(i=>{const q=i.type==='checkbox'?(i.checked?1:0):Math.max(0,Math.min(+i.max,Math.floor(+i.value||0)));if(q)o[i.name.slice(4)]=q});return o};
const total=(p)=>{let t=BASE;const a=addOf(p);f.querySelectorAll('[name^=add_]').forEach(i=>{t+=(+i.dataset.unit)*(a[i.name.slice(4)]||0)});return t};
const sync=()=>{const p=f.pick.value;$('pro').hidden=p!=='pro';$('agT').textContent=AGT;const t=total(p);
$('sumL').textContent='지금 결제할 금액';$('amt').textContent=W(t);$('sumN').textContent='${PRO_BASE.name} 1년 이용료 '+W(BASE)+'원(월 '+W(BASE/12)+'원 × 12개월)'+(t>BASE?' + 1회 비용 '+W(t-BASE)+'원':'')+'. 개발비는 0원이에요. ${VAT_NOTE}.';go.textContent=W(t)+'원 결제하기'};
f.addEventListener('change',sync);f.addEventListener('input',sync);sync();
f.addEventListener('submit',async e=>{e.preventDefault();err.textContent='';const p=f.pick.value;
if(!f.agree.checked){err.textContent='안내를 확인하고 동의해 주세요.';return}
const label=go.textContent;go.disabled=true;go.textContent='처리 중...';
try{let r,j;
const d={plan:'pro',add:addOf(p),tpl:f.tpl.value,name:f.name.value,phone:f.phone.value,email:f.email.value,method:f.method.value,agree:true,website:f.website.value};
r=await fetch('/api/order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});j=await r.json();
if(!r.ok)throw new Error(j.error||'잠시 뒤 다시 시도해 주세요.');location.href=j.payurl||('/request/'+j.token)}
catch(x){err.textContent=x.message;go.disabled=false;go.textContent=label}});`);
}

// 주문 화면 스크립트. rate: 지금 결제하는 비율(일반 상품 0.5, 시안 1)
const orderScript = (rate) => `
const f=document.getElementById('f'),err=document.getElementById('err'),go=document.getElementById('go');
const sync=()=>{const o=f.querySelector('[name=plan]:checked'),p=+o.dataset.price;document.getElementById('amt').textContent=(p*${rate}).toLocaleString('ko-KR');const fu=document.getElementById('full');if(fu)fu.textContent=p.toLocaleString('ko-KR');const li=document.getElementById('list');if(li)li.textContent=(+o.dataset.list).toLocaleString('ko-KR')+'원'};
f.addEventListener('change',sync);sync();
f.addEventListener('submit',async e=>{e.preventDefault();err.textContent='';
const d={plan:f.plan.value,tpl:f.tpl.value,name:f.name.value,phone:f.phone.value,email:f.email.value,method:f.method.value,agree:f.agree.checked,website:f.website.value};
if(!d.agree){err.textContent='안내를 확인하고 동의해 주세요.';return}
go.disabled=true;go.textContent='처리 중...';
try{const r=await fetch('/api/order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});const j=await r.json();
if(!r.ok)throw new Error(j.error||'잠시 뒤 다시 시도해 주세요.');
location.href=j.payurl||('/request/'+j.token)}catch(x){err.textContent=x.message;go.disabled=false;go.textContent='결제하기'}});`;

function orderPage(env, url, templates, request) {
  if (SIAN_PLANS[url.searchParams.get('plan')]) return sianOrderPage(env, url, request);
  if (url.searchParams.get('plan') === 'gw') return gwOrderPage(env, url);
  if (AI[url.searchParams.get('plan')]) return aiOrderPage(env, url);
  return homeOrderPage(env, url, templates);
}

// 웹사이트 기본형·프리미엄 주문(2026-12-17 개편). /order, /order?plan=landing|pro, 예전 링크(tier=premium, add_*)도 이 화면.
// 1) 상품 고르기(기본형 연 228,000원 / 프리미엄 연 588,000원) 2) 결제 전 입력은 3칸: 고른 템플릿 · 네이버 플레이스 링크 또는 상호 · 휴대폰
// 3) 결제가 확인되면 휴대폰으로 상세 정보 입력 링크(/request/<token>)를 문자로 보낸다(invite → sendFormSms). 업종·사진·소개 문구·수정 요청은 거기서 받는다.
// 추가 개발(프리미엄 옵션, 기본형 내 도메인 연결)은 접어 둔 '선택' 칸에 둔다. 서버(createOrder)가 같은 계산으로 금액을 다시 확인한다.
function homeOrderPage(env, url, templates) {
  const card = payappReady(env), q = url.searchParams;
  const plan = ['landing', 'basic', 'one'].includes(q.get('plan')) ? 'landing' : 'pro';
  const tplSlug = (q.get('tpl') || '').replace(/[^a-z0-9-]/gi, '');
  const tpl = templates.find((t) => t.slug === tplSlug);
  const pre = { ...Object.fromEntries(Object.keys(PRO_ADDONS).map((k) => [k, q.get(`add_${k}`)])), shop: q.get('add_shop') ?? (q.get('plan') === 'shop' ? 1 : 0) };
  const openMore = Object.entries(pre).some(([k, v]) => k !== 'dom' && Number(v) > 0) || (plan === 'landing' && q.get('add_dom'));
  const adds = Object.entries(PRO_ADDONS).map(([k, a]) => {
    const v = Math.max(0, Math.min(a.max, Math.floor(Number(pre[k]) || 0)));
    const u = proUnit(k);
    return a.max > 1
      ? `<label class="opt add"><span class="an"><b>${a.name}</b><small>${a.desc} · 개당 ${won(u)}원</small></span><input type="number" name="add_${k}" data-unit="${u}" min="0" max="${a.max}" value="${v}" inputmode="numeric" aria-label="${a.name} 개수"></label>`
      : `<label class="opt add"><input type="checkbox" name="add_${k}" data-unit="${u}"${v ? ' checked' : ''}><span class="an"><b>${a.name}</b><small>${a.desc} · ${u ? won(u) + '원' : `${PRO_BASE.name}에 포함(0원)`}</small></span></label>`;
  }).join('');
  const byCat = {};
  for (const t of templates) (byCat[t.cat || '기타'] ||= []).push(t);
  const tplOptions = `<option value="">아직 안 골랐어요 (결제 뒤에 골라도 돼요)</option>${Object.entries(byCat).map(([c, list]) => `<optgroup label="${esc(c)}">${list.map((t) => `<option value="${esc(t.slug)}"${t.slug === tplSlug ? ' selected' : ''}>${esc(t.title)} (${esc(t.name)})</option>`).join('')}</optgroup>`).join('')}`;
  const L = LANDING;
  return shell('결제하고 시작하기', `
<h1>홈페이지 바로 시작하기</h1>
<p class="lead">개발비 <b>0원</b> 구독형이에요. 상품을 고르고 <b>3칸만</b> 적으면 결제까지 끝나요. 업종·사진·소개 문구 같은 자세한 내용은 결제 뒤 <b>문자로 보내 드리는 링크</b>에서 넣으시면 돼요.</p>
<form id="f" novalidate>
<div class="card"><label>상품 고르기</label><div class="opts">
<label class="opt add"><input type="radio" name="plan" value="landing" data-price="${L.price}"${plan === 'landing' ? ' checked' : ''}><span class="an"><b>기본형 · 월 ${won(L.monthly)}원 <em style="font-style:normal;color:#ff5a1f">${L.off}% 할인</em></b><small><s>연 ${won(L.list)}원</s> → 연 ${won(L.price)}원 1년 선결제 · 원페이지 · 문의/신청 폼 · 기본 검색 등록 · SSL · GA4</small></span></label>
<label class="opt add"><input type="radio" name="plan" value="pro" data-price="${PRO_BASE.price}"${plan === 'pro' ? ' checked' : ''}><span class="an"><b>프리미엄(추천) · 개발비 0원 + 월 ${won(PRO_BASE.monthly)}원</b><small><s>제작비 ${won(PRO_LIST)}원 + 월 ${won(PRO_BASE.listMonthly)}원</s> → 연 ${won(PRO_BASE.price)}원 1년 선결제 · ${PRO_BASE.pages}페이지까지 · 게시판 · SEO·블로그 관리 · 맞춤 도메인 · 월 2회 수정</small></span></label>
</div>
<details id="more" style="margin-top:12px"${openMore ? ' open' : ''}><summary style="cursor:pointer;font-size:14px;font-weight:600">추가 개발이 필요하면 (선택 · 1회 비용)</summary>
<div class="opts" data-for="pro" style="margin-top:10px">${adds}</div>
<div class="opts" data-for="landing" style="margin-top:10px"><label class="opt add"><input type="checkbox" name="l_dom" data-unit="${PRO_ADDONS.dom.unit}"${q.get('add_dom') ? ' checked' : ''}><span class="an"><b>내 도메인 연결</b><small>${PRO_ADDONS.dom.desc} · ${won(PRO_ADDONS.dom.unit)}원</small></span></label></div>
</details>
<p class="note">시중 평균 대비 낮춘 런칭 프로모션 할인가예요. ${VAT_NOTE}.</p></div>
<div class="card">
<div class="f"><label for="tpl">1. 고른 템플릿</label>${tpl ? `<p class="note" style="margin:0 0 8px">미리보기에서 고른 템플릿: <b>${esc(tpl.title)}</b> (${esc(tpl.name)}) · <a href="/templates/${esc(tpl.slug)}/" target="_blank" rel="noopener">다시 보기</a></p>` : ''}<select id="tpl" name="tpl" style="width:100%;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff">${tplOptions}</select></div>
<div class="f"><label for="place">2. 네이버 플레이스 링크 또는 상호</label><input type="text" id="place" name="place" maxlength="300" autocomplete="organization" placeholder="https://naver.me/... 또는 상호(예: 한결정밀)" required><p class="note">플레이스 링크를 넣으면 주소·영업시간·사진 같은 가게 기본 정보를 참고해서 만들어요.</p></div>
<div class="f" style="margin:0"><label for="phone">3. 휴대폰</label><input type="tel" id="phone" name="phone" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="010-0000-0000" required><p class="note">결제가 끝나면 이 번호로 상세 정보 입력 링크를 문자로 보내 드려요.</p></div>
</div>
<div class="card"><label>결제 방법</label><div class="opts">
${card ? '<label class="opt"><input type="radio" name="method" value="card" checked>카드 결제<small>결제하면 바로 확인</small></label>' : ''}
<label class="opt"><input type="radio" name="method" value="bank"${card ? '' : ' checked'}><span style="white-space:nowrap;flex:none">계좌이체</span><small>${BANK.name} ${BANK.number} (예금주 ${BANK.holder})<br>${popbillReady(env) ? '입금하면 몇 분 안에 자동 확인' : '입금 뒤 영업시간 안에 확인해 드려요'}</small></label>
</div></div>
<div class="card"><div class="sum"><span>지금 결제할 금액</span><b><span id="amt"></span>원</b></div><p class="note" id="sumnote"></p></div>
<div class="card"><label class="agree"><input type="checkbox" name="agree"><span>제작과 안내 문자 발송을 위해 휴대폰 번호와 상호(플레이스 링크)를 수집·이용하는 데 동의합니다(계약 종료 후 1년 보관). 1년 선결제 상품이에요. 자료를 보내시기 전에 취소하시면 전액 돌려드리고, 오픈 뒤에는 남은 기간 이용료와 1회 비용을 돌려드리지 않아요.</span></label></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button id="go">결제하기</button><p class="err" id="err" role="alert"></p>
</form>
<p class="note" style="margin-top:16px">맞춤형 ERP·그룹웨어, AI 업무자동화 시범·본 구축은 상담 뒤 견적을 드려요. <a href="/?plan=gw#contact">ERP·그룹웨어 상담</a> · <a href="/?plan=ai_poc#contact">AI 자동화 상담</a></p>`, homeOrderScript);
}

// 기본형·프리미엄 주문 화면 스크립트: 상품별 금액 + 선택 옵션 → 결제. 서버(createOrder)가 같은 계산(landingOf/proTotal)으로 다시 확인한다
const homeOrderScript = `
const f=document.getElementById('f'),err=document.getElementById('err'),go=document.getElementById('go'),W=n=>n.toLocaleString('ko-KR');
const NM={landing:'기본형',pro:${JSON.stringify(PRO_BASE.name)}},AN=${JSON.stringify(Object.fromEntries(Object.entries(PRO_ADDONS).map(([k, a]) => [k, a.name])))};
const planEl=()=>f.querySelector('[name=plan]:checked');
const addPro=()=>{const o={};f.querySelectorAll('[data-for=pro] [name^=add_]').forEach(i=>{const k=i.name.slice(4),q=i.type==='checkbox'?(i.checked?1:0):Math.max(0,Math.min(+i.max,Math.floor(+i.value||0)));if(q)o[k]=q});return o};
const sync=()=>{const p=planEl().value,base=+planEl().dataset.price;let t=base,lbl=[NM[p]];
f.querySelectorAll('[data-for]').forEach(d=>{d.style.display=d.dataset.for===p?'':'none'});
if(p==='pro'){const a=addPro();f.querySelectorAll('[data-for=pro] [name^=add_]').forEach(i=>{t+=(a[i.name.slice(4)]||0)*(+i.dataset.unit)});Object.entries(a).forEach(([k,q])=>{if(k!=='dom')lbl.push(AN[k]+(q>1?' '+q:''))})}
else if(f.l_dom.checked){t+=+f.l_dom.dataset.unit;lbl.push('내 도메인 연결')}
document.getElementById('amt').textContent=W(t);
document.getElementById('sumnote').textContent=lbl.join(' + ')+' · 1년 이용료 '+W(base)+'원'+(t>base?' + 1회 비용 '+W(t-base)+'원':'')+' · 개발비 0원 · 부가세 별도';
go.textContent=W(t)+'원 결제하기'};
f.addEventListener('input',sync);f.addEventListener('change',sync);sync();
f.addEventListener('submit',async e=>{e.preventDefault();err.textContent='';
const p=planEl().value;
const d={plan:p,tier:'basic',add:p==='pro'?addPro():{dom:f.l_dom.checked?1:0},tpl:f.tpl.value,place:f.place.value.trim(),phone:f.phone.value,method:f.method.value,agree:f.agree.checked,website:f.website.value};
if(!d.place){err.textContent='네이버 플레이스 링크나 상호를 적어 주세요.';f.place.focus();return}
if(!/^01\\d{8,9}$/.test(d.phone.replace(/\\D/g,''))){err.textContent='휴대폰 번호를 정확히 적어 주세요. 이 번호로 상세 정보 입력 링크를 보내 드려요.';f.phone.focus();return}
if(!d.agree){err.textContent='안내를 확인하고 동의해 주세요.';return}
go.disabled=true;go.textContent='처리 중...';
try{const r=await fetch('/api/order',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});const j=await r.json();
if(!r.ok)throw new Error(j.error||'잠시 뒤 다시 시도해 주세요.');
location.href=j.payurl||('/order/'+j.token)}catch(x){err.textContent=x.message;go.disabled=false;sync()}});`;

// 맞춤 그룹웨어(별도 상품)는 정액
function gwOrderPage(env, url) {
  const card = payappReady(env), p = PLANS.gw;
  return shell('결제하고 시작하기', `
<h1>맞춤형 ERP·그룹웨어 시작하기</h1>
<p class="lead">초기 구축비 <b>${won(p.price)}원부터</b>, 유지보수 <b>월 ${won(p.monthly)}원</b>이에요(${VAT_NOTE}). 시중 평균(초기 ${won(GW.list)}원 + 월 ${won(GW.listMonthly)}원) 대비 ${GW.off}% 낮춘 런칭 프로모션 할인가예요. 결제하기를 누르면 입금 안내와 함께 제작 의뢰서가 열리고, 착수금(초기 구축비의 50%) 입금이 확인되면 제작을 시작해요. 기능 범위가 커지면 상담 뒤 견적을 다시 드려요.</p>
<form id="f" novalidate>
<div class="card"><label>상품</label><div class="opts"><label class="opt"><input type="radio" name="plan" value="gw" data-price="${p.price}" checked>${p.name}<small>초기 구축비 ${won(p.price)}원부터 · 유지보수 월 ${won(p.monthly)}원 · 회사 이메일 외부 유료 계정은 실비 별도</small></label></div><input type="hidden" name="tpl" value=""></div>
<div class="card">
<div class="f"><label for="name">이름 또는 상호</label><input type="text" id="name" name="name" autocomplete="organization" required></div>
<div class="f"><label for="phone">연락처</label><input type="tel" id="phone" name="phone" autocomplete="tel" inputmode="tel" placeholder="010-0000-0000" required></div>
<div class="f" style="margin:0"><label for="email">이메일</label><input type="email" id="email" name="email" autocomplete="email" required></div>
</div>
<div class="card"><label>결제 방법</label><div class="opts">
${card ? '<label class="opt"><input type="radio" name="method" value="card" checked>카드 결제<small>결제하면 바로 확인</small></label>' : ''}
<label class="opt"><input type="radio" name="method" value="bank"${card ? '' : ' checked'}><span style="white-space:nowrap;flex:none">계좌이체</span><small>${BANK.name} ${BANK.number} (예금주 ${BANK.holder})<br>${popbillReady(env) ? '입금하면 몇 분 안에 자동 확인' : '입금 뒤 영업시간 안에 확인해 드려요'}</small></label>
</div></div>
<div class="card"><div class="sum"><span>지금 결제할 착수금</span><b><span id="amt"></span>원</b></div>
<p class="note">초기 구축비 <span id="full"></span>원 중 50%예요. 나머지는 오픈 전에 받아요. ${VAT_NOTE}.</p></div>
<div class="card"><label class="agree"><input type="checkbox" name="agree"><span>제작 상담과 진행을 위해 이름·연락처·이메일을 수집·이용하는 데 동의합니다(제작 완료 후 1년 보관). 자료를 보내시기 전에 취소하시면 착수금을 전액 돌려드리고, 제작을 시작한 뒤에는 진행한 만큼을 뺀 금액을 돌려드려요.</span></label></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button id="go">결제하기</button><p class="err" id="err" role="alert"></p>
</form>`, orderScript(0.5));
}

// AI 업무자동화 진단(전액)·시범 PoC(착수금 50%). 결제가 확인되면 같은 제작 의뢰서(/request/<token>)로 업무 내용을 받는다
function aiOrderPage(env, url) {
  const card = payappReady(env), k = url.searchParams.get('plan'), a = AI[k];
  const full = a.rate === 1;
  return shell('결제하고 시작하기', `
<h1>${esc(a.name)} 시작하기</h1>
<p class="lead">${esc(a.desc)} 시중 평균 ${won(a.list)}원${k === 'ai_poc' ? '부터' : ''} 대비 ${a.off}% 낮춘 런칭 프로모션 할인가 <b>${won(a.price)}원${k === 'ai_poc' ? '부터' : ''}</b>예요(${VAT_NOTE}). 외부 AI API 토큰 비용과 서버 실비는 별도예요.</p>
<p class="note">${full ? '결제가 확인되면 업무 내용을 적는 의뢰서가 열려요.' : '착수금(시범 비용의 50%) 입금이 확인되면 시작하고, 나머지는 결과 확인 뒤 받아요.'} 엑셀·메일·DB·사내 툴까지 잇는 본 구축은 ${won(AI_BUILD_FROM)}원부터 상담 뒤 견적을 드려요.</p>
<form id="f" novalidate>
<div class="card"><label>상품</label><div class="opts"><label class="opt"><input type="radio" name="plan" value="${k}" data-price="${a.price}" checked>${esc(a.name)}<small><s>${won(a.list)}원</s> ${won(a.price)}원 · ${a.off}% 할인</small></label></div><input type="hidden" name="tpl" value=""></div>
<div class="card">
<div class="f"><label for="name">이름 또는 상호</label><input type="text" id="name" name="name" autocomplete="organization" required></div>
<div class="f"><label for="phone">연락처</label><input type="tel" id="phone" name="phone" autocomplete="tel" inputmode="tel" placeholder="010-0000-0000" required></div>
<div class="f" style="margin:0"><label for="email">이메일</label><input type="email" id="email" name="email" autocomplete="email" required></div>
</div>
<div class="card"><label>결제 방법</label><div class="opts">
${card ? '<label class="opt"><input type="radio" name="method" value="card" checked>카드 결제<small>결제하면 바로 확인</small></label>' : ''}
<label class="opt"><input type="radio" name="method" value="bank"${card ? '' : ' checked'}><span style="white-space:nowrap;flex:none">계좌이체</span><small>${BANK.name} ${BANK.number} (예금주 ${BANK.holder})<br>${popbillReady(env) ? '입금하면 몇 분 안에 자동 확인' : '입금 뒤 영업시간 안에 확인해 드려요'}</small></label>
</div></div>
<div class="card"><div class="sum"><span>${full ? '지금 결제할 금액' : '지금 결제할 착수금'}</span><b><span id="amt"></span>원</b></div>
<p class="note">${full ? `${VAT_NOTE}. 본 구축으로 이어지면 진단비를 전액 빼 드려요.` : `시범 비용 <span id="full"></span>원 중 50%예요. ${VAT_NOTE}.`}</p></div>
<div class="card"><label class="agree"><input type="checkbox" name="agree"><span>상담과 진행을 위해 이름·연락처·이메일을 수집·이용하는 데 동의합니다(완료 후 1년 보관). 업무 자료를 보내시기 전에 취소하시면 전액 돌려드리고, 시작한 뒤에는 진행한 만큼을 뺀 금액을 돌려드려요.</span></label></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button id="go">결제하기</button><p class="err" id="err" role="alert"></p>
</form>`, orderScript(a.rate));
}

function statusPage(env, o) {
  if (o.status === 'paid') return shell('결제 확인', `<h1>결제가 확인됐어요</h1>${proTplOf(o) ? `<p class="lead">유료 템플릿 <b>${esc(proTplOf(o).name)}</b>을 쓸 수 있어요. 결제할 때 쓴 이메일·휴대폰으로 로그인한 뒤 신청서를 이어서 써 주세요.</p><a class="btn" href="${esc(formLink(env, o))}">신청서 이어서 쓰기</a>` : `<p class="lead">이제 제작 의뢰서를 작성해 주세요. 보내 주신 내용으로 초안을 만들어요.</p><a class="btn" href="${esc(formLink(env, o))}">제작 의뢰서 작성하기</a>`}`);
  if (o.status === 'canceled') return shell('결제 취소', '<h1>결제가 취소됐어요</h1><p class="lead">다시 진행하시려면 <a href="/order">주문 화면</a>에서 새로 신청해 주세요.</p>');
  const bank = o.method === 'bank';
  return shell('결제 확인', `
<h1 id="h">${bank ? '아래 계좌로 입금해 주세요' : '결제를 확인하고 있어요'}</h1>
<p class="lead" id="lead">${bank ? (popbillReady(env) ? '입금이 확인되면 이 화면이 제작 의뢰서로 자동으로 넘어가요. 보통 몇 분 걸려요.' : '입금을 확인하면 이 화면이 제작 의뢰서로 넘어가요. 영업시간 안에 확인해 드려요.') : '결제가 확인되면 제작 의뢰서로 자동으로 넘어가요.'}${smsReady(env) ? ' 상세 정보 입력 링크는 휴대폰 문자로도 보내 드려요.' : ''}</p>
${bank ? `<div class="card">
<div class="row"><span>은행</span><b>${BANK.name}</b></div>
<div class="row"><span>계좌번호</span><b class="acc">${BANK.number}<button type="button" class="copy" data-c="${BANK.number.replace(/-/g, '')}">복사</button></b></div>
<div class="row"><span>예금주</span><b>${BANK.holder}</b></div>
<div class="row"><span>입금액</span><b class="acc">${won(o.amount)}원</b></div>
<div class="row"><span>입금자명</span><b class="acc">${esc(o.depositor)}<button type="button" class="copy" data-c="${esc(o.depositor)}">복사</button></b></div>
</div><p class="note" style="margin:-4px 0 14px">입금자명을 <b>${esc(o.depositor)}</b>로 바꿔서 보내 주셔야 자동으로 확인돼요. 금액도 정확히 맞춰 주세요.</p>` : ''}
<div class="card"><div class="wait" id="w"><span class="dot"></span><span id="wt">${bank ? '입금을 기다리고 있어요' : '결제 결과를 기다리고 있어요'}</span></div></div>
<a class="btn" href="/request/${esc(o.token)}">입금 확인 전에 의뢰서 먼저 쓰기</a>
<p class="note">이 화면을 닫아도 괜찮아요. 이 주소를 다시 열면 이어서 진행돼요.</p>`, `
document.querySelectorAll('.copy').forEach(b=>b.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(b.dataset.c).then(()=>{b.textContent='복사됨';setTimeout(()=>b.textContent='복사',1500)})});
const T=${JSON.stringify(o.token)};let n=0;
(async function t(){try{const j=await (await fetch('/api/order/'+T,{cache:'no-store'})).json();
if(j.status==='paid'){document.getElementById('h').textContent='확인됐어요. 의뢰서로 이동할게요';document.getElementById('wt').textContent='제작 의뢰서를 여는 중...';if(j.formUrl){location.href=j.formUrl}else{document.getElementById('lead').textContent='메일로 보내 드린 의뢰서 링크를 열어 주세요.'}return}
if(j.status==='canceled'){document.getElementById('h').textContent='결제가 취소됐어요';document.getElementById('w').hidden=true;return}}catch(e){}
setTimeout(t,++n<30?5000:20000)})();`);
}

/* ---------- 관리 (주문 목록, 수동 입금 확인) ---------- */
export async function adminToken(env) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`m-bizhelp-admin:${env.ADMIN_PASSWORD}`));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function admin(request, env, url) {
  if (!env.ADMIN_PASSWORD) return html('관리 비밀번호가 설정되지 않았어요.', 503);
  const tk = await adminToken(env);
  const authed = (request.headers.get('cookie') || '').split(/;\s*/).includes(`mba=${tk}`);
  if (url.pathname === '/admin/login' && request.method === 'POST') {
    const f = await request.formData();
    const next = String(f.get('next') || '');
    const dest = /^\/admin(\/[\w\-/]*)?(\?[\w=&%-]*)?$/.test(next) ? next : '/admin'; // 메일 '답하러 가기' 링크로 왔으면 로그인 뒤 그 화면으로
    if (f.get('password') !== env.ADMIN_PASSWORD) return html(`<p>비밀번호가 맞지 않아요. <a href="/admin?next=${encodeURIComponent(dest)}">다시</a></p>`, 401);
    // SameSite=Lax: 메일 앱에서 링크를 눌러 열어도 로그인이 유지된다(POST는 origin 검사로 막음)
    return new Response(null, { status: 303, headers: { location: dest, 'set-cookie': `mba=${tk}; Path=/admin; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000` } });
  }
  if (!authed) return shell('관리', `<form method="post" action="/admin/login" class="card"><input type="hidden" name="next" value="${esc(url.searchParams.get('next') || '')}"><label for="pw">관리 비밀번호</label><input type="password" id="pw" name="password" autocomplete="current-password" style="width:100%;font:inherit;padding:12px;border:1px solid #e4e6ea;border-radius:10px"><br><br><button>들어가기</button></form>`);
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin) return html('forbidden', 403);
    const f = await request.formData();
    const o = await byId(env, Number(f.get('id')));
    if (o && url.pathname === '/admin/paid' && o.status === 'pending') await markPaid(env, o, `manual:${new Date().toISOString()}`);
    if (o && url.pathname === '/admin/invite' && o.status === 'paid') await invite(env, o);
    if (o && url.pathname === '/admin/sms' && o.status === 'paid') await sendFormSms(env, o); // 상세 정보 입력 링크 문자 다시 보내기
    if (o && url.pathname === '/admin/final' && o.status === 'paid' && !o.final_paid_at) { // 잔금 입금 확인 → 파트너 2차 수수료(3일 이내 지급)
      await env.LEADS.prepare("UPDATE orders SET final_paid_at = datetime('now') WHERE id = ? AND final_paid_at IS NULL").bind(o.id).run();
      await addCommission(env, o, 'final');
    }
    return new Response(null, { status: 303, headers: { location: '/admin' } });
  }
  if (url.pathname === '/admin/sms-check') { // 팝빌 문자 발신번호 등록 여부 점검
    const c = await checkSender(env);
    return shell('문자 연결 점검', `<h1>문자 연결 점검</h1><div class="card"><div class="row"><span>발신번호 설정</span><b>${smsReady(env) ? '있음' : '없음'}</b></div><div class="row"><span>팝빌 등록 확인</span><b>${c.ok ? '정상' : esc(c.error || '확인 안 됨')}</b></div></div><p class="note">팝빌 문자: 발신번호를 팝빌에 먼저 등록하고, Worker 설정 SMS_SENDER에 그 번호(숫자만)를 넣어야 해요. 문자 포인트가 있어야 나가요.</p><a class="btn" href="/admin">주문 관리로</a>`);
  }
  const { results } = await env.LEADS.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 300').all();
  const { results: briefRows } = await env.LEADS.prepare('SELECT order_id, created_at FROM briefs').all();
  const bmap = new Map(briefRows.map((b) => [b.order_id, b.created_at]));
  const briefCell = (o) => bmap.has(o.id) ? `<a href="/admin/brief/${o.id}">의뢰서 보기</a><br>${esc(bmap.get(o.id))}${/^드라이브/.test(o.invite_error || '') ? `<br><b style="color:#c0392b">${esc(o.invite_error)}</b>` : ''}` : o.status === 'paid' ? `작성 전 · <a href="/request/${esc(o.token)}">링크</a>${o.invited_at ? `<br>발송 ${esc(o.invited_at)}` : ''}${o.sms_at ? `<br>문자 ${esc(o.sms_at)}` : o.sms_error ? `<br><b style="color:#c0392b">문자 실패: ${esc(o.sms_error)}</b>` : ''}` : esc(o.invite_error || '');
  const rows = results.map((o) => `<tr><td>${o.id}</td><td>${esc(o.created_at)}</td><td>${esc(o.name)}<br><small>${esc(o.phone)}${o.email ? ` · ${esc(o.email)}` : ''}</small>${o.place ? `<br><small>${isUrl(o.place) ? `<a href="${esc(o.place)}" target="_blank" rel="noopener">플레이스 링크</a>` : esc(o.place)}</small>` : ''}${o.partner_code ? `<br><small>애드블스 파트너 ${esc(o.partner_code)}</small>` : ''}</td><td>${esc(o.plan_name)}<br><small>${esc(o.tpl || '')}</small></td><td>${won(o.amount)}</td><td>${o.method === 'bank' ? `계좌 ${esc(o.depositor)}` : '카드'}</td><td><b>${{ pending: '대기', paid: '결제완료', canceled: '취소' }[o.status] || esc(o.status)}</b><br><small>${esc(o.paid_at || '')}</small></td><td><small>${briefCell(o)}</small></td><td>${o.status === 'pending' ? `<form method="post" action="/admin/paid" onsubmit="return confirm('${o.id}번 입금을 확인했나요?')"><input type="hidden" name="id" value="${o.id}"><button style="font-size:13px;padding:6px 10px">입금 확인</button></form>` : o.status === 'paid' ? `<form method="post" action="/admin/invite"><input type="hidden" name="id" value="${o.id}"><button style="font-size:13px;padding:6px 10px;background:#fff;color:#18191b;border:1px solid #ccc">의뢰서 재발송</button></form><form method="post" action="/admin/sms" style="margin-top:6px"><input type="hidden" name="id" value="${o.id}"><button style="font-size:13px;padding:6px 10px;background:#fff;color:#18191b;border:1px solid #ccc">문자 다시 보내기</button></form>${o.final_paid_at ? `<br><small>잔금 ${esc(o.final_paid_at)}</small>` : `<form method="post" action="/admin/final" style="margin-top:6px" onsubmit="return confirm('${o.id}번 잔금 입금을 확인했나요?')"><input type="hidden" name="id" value="${o.id}"><button style="font-size:13px;padding:6px 10px">잔금 확인</button></form>`}` : ''}</td></tr>`).join('');
  return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>주문 관리</title>
<style>body{font:14px/1.5 system-ui,'Malgun Gothic',sans-serif;margin:0;padding:20px;background:#f7f7f8;color:#18191b}table{width:100%;border-collapse:collapse;background:#fff}th,td{padding:8px 10px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}th{background:#18191b;color:#fff;white-space:nowrap}small{color:#666}.wrap{overflow-x:auto}button{background:#18191b;color:#fff;border:0;border-radius:8px;cursor:pointer}</style></head>
<body><p style="float:right"><a href="/admin/prd" style="font-weight:700">홈페이지 신청(PRD) →</a> · <a href="/admin/chat" style="font-weight:700">상담 답하기 →</a> · <a href="/admin/chat/log">상담 기록</a> · <a href="/admin/partners">파트너 관리 →</a></p><h1 style="font-size:20px">주문 관리 · ${results.length}건</h1><p>${popbillReady(env) ? `주문 후 ${BANK_WATCH_DAYS}일 동안 고객의 입금 대기 화면이나 이 관리 화면이 열릴 때, 최대 1분에 한 번 입금을 조회해요.` : '팝빌 운영 연결과 자동 확인 활성화가 완료되지 않아 현재 수동으로 입금을 확인해요.'} 자동 확인이 안 되면 통장을 보고 "입금 확인"을 눌러 주세요. ${smsReady(env) ? '결제가 확인되면 고객 휴대폰으로 상세 정보 입력 링크를 문자로 보내요.' : '문자 발송 준비 전이에요(팝빌 발신번호 등록 + SMS_SENDER 설정 필요). 그동안은 의뢰서 링크를 직접 보내 주세요.'} <a href="/admin/sms-check">문자 연결 점검</a></p>
<div class="wrap"><table><thead><tr><th>번호</th><th>주문 시각(UTC)</th><th>고객</th><th>상품</th><th>금액</th><th>방법</th><th>상태</th><th>의뢰서</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="9">주문이 없어요.</td></tr>'}</tbody></table></div></body></html>`, 200, { 'x-frame-options': 'DENY' });
}

/* ---------- 라우팅 ---------- */
export async function orderRoutes(request, env, url, templates, ctx) {
  const p = url.pathname;
  const br = await briefRoutes(request, env, url, templates, ctx);
  if (br) return br;
  const pr = await partnerRoutes(request, env, url, templates, ctx);
  if (pr) return pr;
  if (p === '/order' || p === '/order/') return orderPage(env, url, templates, request);
  if (p === '/api/order' && request.method === 'POST') return createOrder(request, env, url, ctx);
  if (p === '/api/pay/feedback' && request.method === 'POST') return payappFeedback(request, env);
  let m = p.match(/^\/api\/order\/([0-9a-f-]{36})$/);
  if (m) {
    const o = await byToken(env, m[1]);
    if (!o) return json({ error: 'not found' }, 404);
    if (o.status === 'pending' && o.method === 'bank') ctx.waitUntil(maybeCheckBank(env));
    // amount·plan: 애드블스 파트너 시스템(partner.adbles.com)이 실결제 금액으로 커미션을 계산할 때 쓴다(토큰을 아는 쪽만 볼 수 있는 값)
  return json({ status: o.status, amount: o.amount, plan: o.plan, formUrl: o.status === 'paid' ? formLink(env, o) : undefined });
  }
  m = p.match(/^\/order\/([0-9a-f-]{36})$/);
  if (m) {
    const o = await byToken(env, m[1]);
    return o ? statusPage(env, o) : shell('주문 없음', '<h1>주문을 찾을 수 없어요</h1><p class="lead">주소를 다시 확인해 주세요.</p>', '');
  }
  if (p === '/admin' || p.startsWith('/admin/')) {
    if (request.method === 'GET') ctx.waitUntil(maybeCheckBank(env));
    return admin(request, env, url);
  }
  return null;
}
