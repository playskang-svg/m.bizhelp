// 제작 주문·결제: 카드(페이앱) 또는 계좌이체(팝빌 계좌조회로 자동 입금 확인).
// 결제가 확인되면 결제 화면이 제작 의뢰서로 자동 이동한다. FORM_URL(구글 Apps Script 폼)이 있으면 그쪽 링크를 메일로 보내고, 없으면 내장 의뢰서(brief.js, /request/<token>)를 쓴다.
import { popbillReady, recentDeposits } from './popbill.js';
import { briefRoutes } from './brief.js';
import { partnerRoutes, refFor, addCommission } from './partners.js';
import sians from './sians.json';

// 결제 금액은 제작비의 절반(착수금). 나머지 절반은 오픈 전에 따로 받는다(FAQ).
export const PLANS = {
  one: { name: '원페이지형', price: 190000 },
  tpl: { name: '템플릿형', price: 390000 },
  biz: { name: '기업형', price: 690000 },
  shop: { name: '쇼핑몰형', price: 990000 },
  gw: { name: '맞춤 그룹웨어', price: 3000000, monthly: 55000 },
};
// 업체별 시안(sians.json, /sian/<슬러그>/): 이미 만들어 둔 페이지라 할인가 전액을 한 번에 받는다. 맞춤 도메인 연결은 작업비 5만원 추가
export const SIAN_PLANS = {
  sian: { name: '시안 홈페이지 열기', price: 190000, list: 390000, addr: 'm.bizhelp.kr/슬러그 주소' },
  sian_dom: { name: '시안 홈페이지 열기 + 내 도메인 연결', price: 240000, list: 440000, addr: '내 도메인(작업비 5만원 포함)' },
};
export const planOf = (k) => PLANS[k] || SIAN_PLANS[k];
const DEPOSIT_RATE = 0.5;
const rateOf = (k) => (SIAN_PLANS[k] ? 1 : DEPOSIT_RATE);
export const BANK = { name: '하나은행', number: '676-910744-19007', holder: '박서희' };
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
const formLink = (env, o) => `/request/${o.token}`;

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
  // 의뢰서를 이미 보냈으면(입금 전 작성) 링크 메일은 보내지 않는다
  if (await env.LEADS.prepare('SELECT 1 FROM briefs WHERE order_id = ?').bind(o.id).first()) {
    await env.LEADS.prepare("UPDATE orders SET invited_at = datetime('now') WHERE id = ?").bind(o.id).run(); // 드라이브 저장 오류 표시는 그대로 둔다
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
      body: JSON.stringify({ secret: env.FORM_SECRET, action: 'invite', lead: String(o.id), tpl: o.tpl || '', name: o.name, email: o.email, link: `https://m.bizhelp.kr/request/${o.token}` }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    await env.LEADS.prepare("UPDATE orders SET invited_at = datetime('now'), invite_error = NULL WHERE id = ?").bind(o.id).run();
  } catch (e) {
    await env.LEADS.prepare('UPDATE orders SET invite_error = ? WHERE id = ?').bind(String(e.message).slice(0, 300), o.id).run();
  }
}

/* ---------- 주문 생성 ---------- */
async function createOrder(request, env, url) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const b = await request.json().catch(() => ({}));
  if (b?.website) return json({ ok: true });
  const plan = planOf(b?.plan);
  if (!plan) return json({ error: '상품을 골라 주세요.' }, 400);
  if (SIAN_PLANS[b.plan] && !sians.some((s) => `sian-${s.slug}` === b?.tpl && s.status === 'preview')) return json({ error: '시안을 찾지 못했어요. 시안 화면에서 다시 눌러 주세요.' }, 400);
  const name = clip(b?.name, 30);
  if (!name) return json({ error: '이름이나 상호를 적어 주세요.' }, 400);
  const phone = clip(b?.phone, 20).replace(/[^\d]/g, '');
  if (!/^0\d{8,10}$/.test(phone)) return json({ error: '연락처를 정확히 적어 주세요.' }, 400);
  const email = clip(b?.email, 100).toLowerCase();
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(email)) return json({ error: '제작 의뢰서를 받을 이메일을 확인해 주세요.' }, 400);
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
  const depositor = method === 'bank' ? `${name.replace(/\s/g, '').slice(0, 3)}${String(crypto.getRandomValues(new Uint16Array(1))[0] % 9000 + 1000)}` : null;
  const ref = await refFor(request, env, email, phone);
  const ins = await env.LEADS.prepare(
    "INSERT INTO orders (token, plan, plan_name, amount, tpl, name, phone, email, method, depositor, status, ref_code) VALUES (?,?,?,?,?,?,?,?,?,?, 'pending', ?)",
  ).bind(token, b.plan, plan.name, amount, tpl, name, phone, email, method, depositor, ref).run();
  const id = ins.meta.last_row_id;

  if (method === 'card') {
    const P = payapp(env);
    const r = await fetch(PAYAPP_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' },
      body: new URLSearchParams({
        cmd: 'payrequest', userid: P.userId,
        goodname: SIAN_PLANS[b.plan] ? `홈페이지 시안 오픈 (${plan.name})` : `홈페이지 제작 착수금 (${plan.name})`, price: String(amount), recvphone: phone,
        memo: `비즈헬프 홈페이지 제작 주문 ${id}`, smsuse: 'n',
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
.opt:has(input:checked){border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}.opt small{margin-left:auto;color:var(--sub)}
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

function sianOrderPage(env, url) {
  const s = sians.find((x) => x.slug === (url.searchParams.get('sian') || '').replace(/[^a-z0-9-]/gi, '') && x.status === 'preview');
  if (!s) return shell('시안 없음', '<h1>시안을 찾지 못했어요</h1><p class="lead">이미 열렸거나 내려간 시안이에요. <a href="/#sians">다른 시안 보기</a></p>');
  const plan = url.searchParams.get('plan') === 'sian_dom' ? 'sian_dom' : 'sian';
  const card = payappReady(env);
  const opts = Object.entries(SIAN_PLANS).map(([k, p]) => `<label class="opt"><input type="radio" name="plan" value="${k}" data-price="${p.price}" data-list="${p.list}"${k === plan ? ' checked' : ''}>${k === 'sian' ? `m.bizhelp.kr/${esc(s.slug)} 주소로 열기` : '내 도메인으로 열기 (+5만원)'}<small>${k === 'sian' ? '주소 따로 살 필요 없음' : '가진 도메인 연결 또는 원하는 도메인 새로 연결 · 도메인 구입비는 실비'}</small></label>`).join('');
  return shell('시안 홈페이지 열기', `
<h1>${esc(s.name)} 시안, 이대로 열어 드려요</h1>
<p class="lead">지금 보신 건 첫 화면 시안이에요. 결제가 확인되면 회사 자료로 전체 페이지를 만들어 1주 안에 열어 드려요.</p>
<form id="f" novalidate>
<div class="card"><p class="note" style="margin:0 0 10px">고른 시안: <b>${esc(s.name)}</b> · ${esc(s.industry)} · <a href="/sian/${esc(s.slug)}/" target="_blank" rel="noopener">시안 다시 보기</a></p>
<label>여는 주소</label><div class="opts">${opts}</div>
<input type="hidden" name="tpl" value="sian-${esc(s.slug)}"></div>
<div class="card">
<div class="f"><label for="name">회사명 또는 이름</label><input type="text" id="name" name="name" autocomplete="organization" value="${esc(s.name)}" required></div>
<div class="f"><label for="phone">연락처</label><input type="tel" id="phone" name="phone" autocomplete="tel" inputmode="tel" placeholder="010-0000-0000" required></div>
<div class="f" style="margin:0"><label for="email">이메일</label><input type="email" id="email" name="email" autocomplete="email" required><p class="note">결제 확인과 오픈 안내에 써요.</p></div>
</div>
<div class="card"><label>결제 방법</label><div class="opts">
${card ? '<label class="opt"><input type="radio" name="method" value="card" checked>카드 결제<small>결제하면 바로 확인</small></label>' : ''}
<label class="opt"><input type="radio" name="method" value="bank"${card ? '' : ' checked'}>계좌이체<small>${popbillReady(env) ? '입금하면 몇 분 안에 자동 확인' : '입금 뒤 영업시간 안에 확인해 드려요'}</small></label>
</div></div>
<div class="card"><div class="sum"><span>결제 금액 (할인가)</span><b><s id="list" style="color:#8a8f98;font-weight:500;font-size:.7em;margin-right:6px"></s><span id="amt"></span>원</b></div>
<p class="note">한 번 결제로 끝이에요. 서버비·보안인증서(SSL) 비용은 따로 없어요.</p></div>
<div class="card"><label class="agree"><input type="checkbox" name="agree"><span>오픈 진행을 위해 이름·연락처·이메일을 수집·이용하는 데 동의합니다(오픈 후 1년 보관). 오픈 전에 취소하시면 전액 돌려드려요.</span></label></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button id="go">결제하기</button><p class="err" id="err" role="alert"></p>
</form>`, orderScript(1));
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

function orderPage(env, url, templates) {
  if (SIAN_PLANS[url.searchParams.get('plan')]) return sianOrderPage(env, url);
  const plan = PLANS[url.searchParams.get('plan')] ? url.searchParams.get('plan') : 'tpl';
  const tplSlug = (url.searchParams.get('tpl') || '').replace(/[^a-z0-9-]/gi, '');
  const tpl = templates.find((t) => t.slug === tplSlug);
  const card = payappReady(env);
  const opts = Object.entries(PLANS).map(([k, p]) => `<label class="opt"><input type="radio" name="plan" value="${k}" data-price="${p.price}"${k === plan ? ' checked' : ''}>${p.name}<small>제작비 ${won(p.price)}원${p.monthly ? ` · 월 관리비 ${won(p.monthly)}원` : ''}</small></label>`).join('');
  return shell('결제하고 시작하기', `
<h1>결제하고 바로 시작하기</h1>
<p class="lead">결제하기를 누르면 입금 안내와 함께 제작 의뢰서가 바로 열려요. 착수금(제작비의 절반) 입금이 확인되면 제작을 시작하고, 나머지 절반은 오픈 전에 내시면 돼요.</p>
<form id="f" novalidate>
<div class="card"><label>상품</label><div class="opts">${opts}</div>
${tpl ? `<p class="note">고른 템플릿: <b>${esc(tpl.title)}</b> (${esc(tpl.name)}) · <a href="/templates/${esc(tpl.slug)}/" target="_blank" rel="noopener">미리보기</a></p>` : '<p class="note">템플릿은 의뢰서에서 고르셔도 돼요. <a href="/#templates">템플릿 보기</a></p>'}
<input type="hidden" name="tpl" value="${esc(tpl ? tpl.slug : '')}"></div>
<div class="card">
<div class="f"><label for="name">이름 또는 상호</label><input type="text" id="name" name="name" autocomplete="organization" required></div>
<div class="f"><label for="phone">연락처</label><input type="tel" id="phone" name="phone" autocomplete="tel" inputmode="tel" placeholder="010-0000-0000" required></div>
<div class="f" style="margin:0"><label for="email">이메일</label><input type="email" id="email" name="email" autocomplete="email" required><p class="note">결제 확인과 제작 진행 안내에 써요.</p></div>
</div>
<div class="card"><label>결제 방법</label><div class="opts">
${card ? '<label class="opt"><input type="radio" name="method" value="card" checked>카드 결제<small>결제하면 바로 확인</small></label>' : ''}
<label class="opt"><input type="radio" name="method" value="bank"${card ? '' : ' checked'}>계좌이체<small>${popbillReady(env) ? '입금하면 몇 분 안에 자동 확인' : '입금 뒤 영업시간 안에 확인해 드려요'}</small></label>
</div></div>
<div class="card"><div class="sum"><span>지금 결제할 착수금</span><b><span id="amt"></span>원</b></div>
<p class="note">제작비 <span id="full"></span>원 중 절반이에요. 부가세 별도 표기 없음.</p></div>
<div class="card"><label class="agree"><input type="checkbox" name="agree"><span>제작 상담과 진행을 위해 이름·연락처·이메일을 수집·이용하는 데 동의합니다(제작 완료 후 1년 보관). 자료를 보내시기 전에 취소하시면 착수금을 전액 돌려드리고, 제작을 시작한 뒤에는 진행한 만큼을 뺀 금액을 돌려드려요.</span></label></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button id="go">결제하기</button><p class="err" id="err" role="alert"></p>
</form>`, orderScript(0.5));
}

function statusPage(env, o) {
  if (o.status === 'paid') return shell('결제 확인', `<h1>결제가 확인됐어요</h1><p class="lead">이제 제작 의뢰서를 작성해 주세요. 보내 주신 내용으로 초안을 만들어요.</p><a class="btn" href="${esc(formLink(env, o))}">제작 의뢰서 작성하기</a>`);
  if (o.status === 'canceled') return shell('결제 취소', '<h1>결제가 취소됐어요</h1><p class="lead">다시 진행하시려면 <a href="/order">주문 화면</a>에서 새로 신청해 주세요.</p>');
  const bank = o.method === 'bank';
  return shell('결제 확인', `
<h1 id="h">${bank ? '아래 계좌로 입금해 주세요' : '결제를 확인하고 있어요'}</h1>
<p class="lead" id="lead">${bank ? (popbillReady(env) ? '입금이 확인되면 이 화면이 제작 의뢰서로 자동으로 넘어가요. 보통 몇 분 걸려요.' : '입금을 확인하면 이 화면이 제작 의뢰서로 넘어가요. 영업시간 안에 확인해 드려요.') : '결제가 확인되면 제작 의뢰서로 자동으로 넘어가요.'}</p>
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
    if (o && url.pathname === '/admin/final' && o.status === 'paid' && !o.final_paid_at) { // 잔금 입금 확인 → 파트너 2차 수수료(3일 이내 지급)
      await env.LEADS.prepare("UPDATE orders SET final_paid_at = datetime('now') WHERE id = ? AND final_paid_at IS NULL").bind(o.id).run();
      await addCommission(env, o, 'final');
    }
    return new Response(null, { status: 303, headers: { location: '/admin' } });
  }
  const { results } = await env.LEADS.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 300').all();
  const { results: briefRows } = await env.LEADS.prepare('SELECT order_id, created_at FROM briefs').all();
  const bmap = new Map(briefRows.map((b) => [b.order_id, b.created_at]));
  const briefCell = (o) => bmap.has(o.id) ? `<a href="/admin/brief/${o.id}">의뢰서 보기</a><br>${esc(bmap.get(o.id))}${/^드라이브/.test(o.invite_error || '') ? `<br><b style="color:#c0392b">${esc(o.invite_error)}</b>` : ''}` : o.status === 'paid' ? `작성 전 · <a href="/request/${esc(o.token)}">링크</a>${o.invited_at ? `<br>발송 ${esc(o.invited_at)}` : ''}` : esc(o.invite_error || '');
  const rows = results.map((o) => `<tr><td>${o.id}</td><td>${esc(o.created_at)}</td><td>${esc(o.name)}<br><small>${esc(o.phone)} · ${esc(o.email)}</small></td><td>${esc(o.plan_name)}<br><small>${esc(o.tpl || '')}</small></td><td>${won(o.amount)}</td><td>${o.method === 'bank' ? `계좌 ${esc(o.depositor)}` : '카드'}</td><td><b>${{ pending: '대기', paid: '결제완료', canceled: '취소' }[o.status] || esc(o.status)}</b><br><small>${esc(o.paid_at || '')}</small></td><td><small>${briefCell(o)}</small></td><td>${o.status === 'pending' ? `<form method="post" action="/admin/paid" onsubmit="return confirm('${o.id}번 입금을 확인했나요?')"><input type="hidden" name="id" value="${o.id}"><button style="font-size:13px;padding:6px 10px">입금 확인</button></form>` : o.status === 'paid' ? `<form method="post" action="/admin/invite"><input type="hidden" name="id" value="${o.id}"><button style="font-size:13px;padding:6px 10px;background:#fff;color:#18191b;border:1px solid #ccc">의뢰서 재발송</button></form>${o.final_paid_at ? `<br><small>잔금 ${esc(o.final_paid_at)}</small>` : `<form method="post" action="/admin/final" style="margin-top:6px" onsubmit="return confirm('${o.id}번 잔금 입금을 확인했나요?')"><input type="hidden" name="id" value="${o.id}"><button style="font-size:13px;padding:6px 10px">잔금 확인</button></form>`}` : ''}</td></tr>`).join('');
  return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>주문 관리</title>
<style>body{font:14px/1.5 system-ui,'Malgun Gothic',sans-serif;margin:0;padding:20px;background:#f7f7f8;color:#18191b}table{width:100%;border-collapse:collapse;background:#fff}th,td{padding:8px 10px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}th{background:#18191b;color:#fff;white-space:nowrap}small{color:#666}.wrap{overflow-x:auto}button{background:#18191b;color:#fff;border:0;border-radius:8px;cursor:pointer}</style></head>
<body><p style="float:right"><a href="/admin/chat" style="font-weight:700">상담 답하기 →</a> · <a href="/admin/chat/log">상담 기록</a> · <a href="/admin/partners">파트너 관리 →</a></p><h1 style="font-size:20px">주문 관리 · ${results.length}건</h1><p>${popbillReady(env) ? `주문 후 ${BANK_WATCH_DAYS}일 동안 고객의 입금 대기 화면이나 이 관리 화면이 열릴 때, 최대 1분에 한 번 입금을 조회해요.` : '팝빌 운영 연결과 자동 확인 활성화가 완료되지 않아 현재 수동으로 입금을 확인해요.'} 자동 확인이 안 되면 통장을 보고 "입금 확인"을 눌러 주세요.</p>
<div class="wrap"><table><thead><tr><th>번호</th><th>주문 시각(UTC)</th><th>고객</th><th>상품</th><th>금액</th><th>방법</th><th>상태</th><th>의뢰서</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="9">주문이 없어요.</td></tr>'}</tbody></table></div></body></html>`, 200, { 'x-frame-options': 'DENY' });
}

/* ---------- 라우팅 ---------- */
export async function orderRoutes(request, env, url, templates, ctx) {
  const p = url.pathname;
  const br = await briefRoutes(request, env, url, templates, ctx);
  if (br) return br;
  const pr = await partnerRoutes(request, env, url, templates, ctx);
  if (pr) return pr;
  if (p === '/order' || p === '/order/') return orderPage(env, url, templates);
  if (p === '/api/order' && request.method === 'POST') return createOrder(request, env, url);
  if (p === '/api/pay/feedback' && request.method === 'POST') return payappFeedback(request, env);
  let m = p.match(/^\/api\/order\/([0-9a-f-]{36})$/);
  if (m) {
    const o = await byToken(env, m[1]);
    if (!o) return json({ error: 'not found' }, 404);
    if (o.status === 'pending' && o.method === 'bank') ctx.waitUntil(maybeCheckBank(env));
    return json({ status: o.status, formUrl: o.status === 'paid' ? formLink(env, o) : undefined });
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
