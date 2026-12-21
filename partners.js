// 파트너(제휴 마케팅): 가입 → 추천 링크(?ref=코드) → 30일 쿠키 → 주문에 ref_code → 결제 확인 시 수수료(총 제작비의 20%)
// 수수료는 두 번: 착수금 결제 당일 착수금×20%(1차), 잔금 결제 후 3일 이내 잔금×20%(2차). 출금 신청 없이 지급 예정으로 쌓이고
// 운영자가 3.3% 원천징수 후 이체 → 관리 화면 "지급 완료". 환불·취소 건은 수수료 없음(지급 뒤 환불은 다음 지급에서 뺀다).
// 주민번호·계좌는 D1에 두지 않는다. /partner/payout-info가 서명한 링크로 구글 Apps Script 폼을 열고, 거기 시트에만 저장된다.
import { PLANS, planOf, won, esc, json, html, shell, adminToken } from './orders.js';

export const RATE = 20; // %, 파트너별 rate 칸으로 바꿀 수 있다
const FINAL_DAYS = 3; // 잔금 결제 후 2차 지급 기한
const REF_DAYS = 30;
const CODE_RE = /^[a-z0-9]{6}$/;
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const cookieOf = (request, name) => ((request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '=')) || '').slice(name.length + 1);
const mask = (s) => { const t = String(s || ''); return t.length <= 1 ? '*' : t.length === 2 ? t[0] + '*' : t[0] + '*'.repeat(t.length - 2) + t[t.length - 1]; };
const STATUS = { due: '지급 예정', paid: '지급 완료', canceled: '취소(환불)', reclaim: '환불 · 다음 지급에서 차감', reclaimed: '차감 완료' };
const STAGE = { deposit: '1차 · 착수금', final: '2차 · 잔금' };

async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
async function hashPw(pw, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256)); // Workers 상한 10만
}
const sameHex = (a, b) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
const randCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

/* ---------- 세션 ---------- */
async function session(request, env) {
  const [id, exp, sig] = cookieOf(request, 'mbp').split('.');
  if (!id || !exp || !sig || !env.SESSION_SECRET || Number(exp) < Date.now() / 1000) return null;
  if (!sameHex(sig, await hmacHex(env.SESSION_SECRET, `partner:${id}.${exp}`))) return null;
  const p = await env.LEADS.prepare('SELECT * FROM partners WHERE id = ?').bind(Number(id)).first();
  return p && p.status === 'active' ? p : null;
}
async function sessionCookie(env, id) {
  const exp = Math.floor(Date.now() / 1000) + 30 * 86400;
  return `mbp=${id}.${exp}.${await hmacHex(env.SESSION_SECRET, `partner:${id}.${exp}`)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`;
}
const go = (location, cookie) => new Response(null, { status: 303, headers: { location, ...(cookie ? { 'set-cookie': cookie } : {}) } });

/* ---------- 추적: 워커가 페이지를 내줄 때 ?ref= 를 쿠키로 남긴다 ---------- */
export async function withRef(request, env, url, ctx, res) {
  const code = (url.searchParams.get('ref') || '').toLowerCase();
  if (!CODE_RE.test(code) || request.method !== 'GET') return res;
  const out = new Response(res.body, res);
  out.headers.append('set-cookie', `bh_ref=${code}; Path=/; Secure; SameSite=Lax; Max-Age=${REF_DAYS * 86400}`); // 마지막으로 누른 링크가 이긴다
  ctx.waitUntil(env.LEADS.prepare("INSERT INTO partner_clicks (code, day, n) SELECT ?, date('now'), 1 WHERE EXISTS (SELECT 1 FROM partners WHERE code = ? AND status = 'active') ON CONFLICT(code, day) DO UPDATE SET n = n + 1").bind(code, code).run().catch(() => {}));
  return out;
}

// 주문 생성 때: 쿠키의 코드가 살아 있는 파트너이고, 파트너 본인 주문이 아니면 코드를 돌려준다
export async function refFor(request, env, email, phone) {
  const code = cookieOf(request, 'bh_ref').toLowerCase();
  if (!CODE_RE.test(code)) return null;
  const p = await env.LEADS.prepare("SELECT email, phone FROM partners WHERE code = ? AND status = 'active'").bind(code).first();
  if (!p || p.email === email || p.phone === phone) return null;
  return code;
}

// 착수금 결제 확인(markPaid) → stage deposit(당일 지급), 잔금 확인(관리 "잔금 확인") → stage final(3일 이내 지급)
export async function addCommission(env, o, stage = 'deposit') {
  if (!o.ref_code) return;
  const p = await env.LEADS.prepare('SELECT id, rate, name, code, payout_ready FROM partners WHERE code = ?').bind(o.ref_code).first();
  if (!p) return;
  const price = o.plan === 'sian_pro' ? o.amount * 2 : (planOf(o.plan)?.price || o.amount * 2); // sian/sian_dom은 전액 결제(price = amount), sian_pro는 옵션에 따라 총액이 달라 착수금×2
  const base = stage === 'deposit' ? o.amount : price - o.amount;
  const amount = Math.floor((base * p.rate) / 100);
  const due = stage === 'deposit' ? "datetime('now')" : `datetime('now', '+${FINAL_DAYS} days')`;
  const r = await env.LEADS.prepare(`INSERT OR IGNORE INTO commissions (partner_id, order_id, stage, base, rate, amount, due_at) VALUES (?, ?, ?, ?, ?, ?, ${due})`)
    .bind(p.id, o.id, stage, base, p.rate, amount).run();
  if (!r.meta.changes) return;
  await notify(env, null, `파트너 수수료 ${stage === 'deposit' ? '오늘' : `${FINAL_DAYS}일 안에`} 지급: ${p.name} ${won(amount)}원`, [
    `${p.name} (${p.code}) · 주문 ${o.id}번 ${o.plan_name} · ${STAGE[stage]} ${won(base)}원 × ${p.rate}% = ${won(amount)}원`,
    p.payout_ready ? '정산정보 등록됨. 관리 화면에서 이체할 금액을 확인하고 이체 후 "지급 완료"를 눌러 주세요.' : '정산정보 미등록: 파트너가 등록하면 그날 지급해요.',
  ]);
}

// 사업소득 3.3%: 소득세 3%(10원 미만 버림, 1,000원 미만이면 0) + 지방소득세 그 10%
export function tax(gross) {
  let inc = Math.floor((gross * 0.03) / 10) * 10;
  if (inc < 1000) inc = 0;
  const loc = Math.floor((inc * 0.1) / 10) * 10;
  return { inc, loc, net: gross - inc - loc };
}

/* ---------- 정산 정보(구글) ---------- */
async function payoutLink(env, p) {
  const exp = Math.floor(Date.now() / 1000) + 30 * 60;
  const sig = await hmacHex(env.FORM_SECRET, `payout:${p.id}.${exp}`);
  return `${env.FORM_URL}?act=payout&p=${p.id}&exp=${exp}&sig=${sig}&n=${encodeURIComponent(p.name)}`;
}
async function syncPayout(env, p, ctx) {
  if (!env.FORM_URL || !env.FORM_SECRET) return;
  try {
    const r = await fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'payoutStatus', id: String(p.id) }) });
    const j = await r.json();
    if (!j.ok || !j.info) return;
    const hint = `${j.info.bank} ****${j.info.last4}`.slice(0, 60);
    await env.LEADS.prepare('UPDATE partners SET payout_ready = 1, payout_hint = ? WHERE id = ?').bind(hint, p.id).run();
    if (hint === p.payout_hint) return;
    const owed = await env.LEADS.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM commissions WHERE partner_id = ? AND status = 'due'").bind(p.id).first();
    notify(env, ctx, `파트너 정산정보 ${p.payout_ready ? '변경' : '등록'}: ${p.name}`, [`${p.name} (${p.code}) · ${hint}`, '실명·주민번호·계좌는 구글 시트 "비즈헬프 파트너 정산정보"에 있어요.', ...(owed.n ? [`밀린 지급 예정 수수료 ${won(owed.n)}원: 오늘 지급해 주세요.`] : [])]);
  } catch { /* 다음에 다시 */ }
}

// 운영자 Gmail 알림(Apps Script notify). ctx가 있으면 응답 뒤에 보내고, 없으면 돌려준 promise를 기다린다
function notify(env, ctx, subject, lines) {
  if (!env.FORM_URL || !env.FORM_SECRET) return;
  const send = fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'notify', subject, body: [...lines, '', '관리: https://m.bizhelp.kr/admin/partners'].join('\n') }) }).catch(() => {});
  if (ctx) ctx.waitUntil(send);
  return send;
}

/* ---------- 화면 ---------- */
const CSS = `<style>.tbl{width:100%;border-collapse:collapse;font-size:14px}.tbl th,.tbl td{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.tbl th{color:var(--sub);font-weight:600}
.stat{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.stat div{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px}.stat b{display:block;font-size:20px}.stat span{font-size:13px;color:var(--sub)}
.link{display:flex;gap:8px}.link input{flex:1;font:inherit;font-size:14px;padding:10px;border:1px solid var(--line);border-radius:10px}.link button{width:auto;font-size:14px;padding:10px 14px}
select,input[type=password]{width:100%;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff}.sub{font-size:14px;color:var(--sub)}.btn2{background:#fff;color:var(--ink);border:1px solid var(--ink)}
.ok{color:#0a7a3d;font-weight:600}.tag{font-size:12px;padding:2px 8px;border-radius:999px;background:#f0f1f3;white-space:nowrap}
h2{font-size:19px;letter-spacing:-.02em;margin:26px 0 10px}.ul{margin:0;padding-left:18px}.ul li{margin:4px 0}
.intro{display:block;position:relative;border-radius:14px;overflow:hidden;border:1px solid var(--line);text-decoration:none;margin-bottom:6px}.intro img{display:block;width:100%;height:auto}
.intro span{position:absolute;right:10px;bottom:10px;background:var(--ink);color:#fff;font-size:14px;font-weight:700;padding:8px 12px;border-radius:999px}
.shots{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:10px}.shots a{display:block;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden;text-decoration:none}
.shots img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:top}.shots span{display:block;padding:7px 10px;font-size:14px;font-weight:600}
.plans{display:grid;gap:10px;margin-bottom:10px}.plan{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}.ph{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}.ph b{font-size:17px}.ph span{font-size:14px;color:var(--sub)}
.plan .sub{margin:4px 0 6px}.plan ul{margin:0;padding-left:18px;font-size:14px}.fee{margin:10px 0 0;padding-top:10px;border-top:1px solid var(--line);font-size:15px}.fee b{color:var(--accent);font-size:18px}
.ban{border-color:#f3c2b8;background:#fff8f6}
.kg{font-size:13px;color:var(--sub);margin:10px 0 6px}.chips{display:flex;flex-wrap:wrap;gap:6px}.chips span{font-size:14px;padding:5px 10px;border-radius:999px;background:#f0f1f3}
details.card .card{border:0;padding:0;margin:0}
.flow{list-style:none;margin:0;padding:0;position:relative}.flow:before{content:"";position:absolute;left:15px;top:8px;bottom:8px;width:2px;background:var(--line)}
.flow li{position:relative;padding:0 0 16px 44px}.flow li:last-child{padding-bottom:0}.flow .n{position:absolute;left:0;top:0;width:32px;height:32px;border-radius:50%;background:#fff;border:2px solid var(--line);display:grid;place-items:center;font-size:14px;font-weight:700}
.flow .pay .n{background:var(--accent);border-color:var(--accent);color:#fff}.flow b{display:block;font-size:16px}.flow small{display:block;color:var(--sub);font-size:13px;margin-top:2px}
.flow .when{display:inline-block;margin-top:6px;font-size:13px;font-weight:700;color:var(--accent);background:#fff1ec;padding:3px 10px;border-radius:999px}
.ex{display:grid;grid-template-columns:1fr auto;gap:4px 12px;font-size:14px;margin-top:6px}.ex span{color:var(--sub)}.ex b{text-align:right;font-variant-numeric:tabular-nums}.ex .t{border-top:1px solid var(--line);padding-top:6px;font-weight:700;color:var(--ink)}
.notice{margin-top:12px;padding:10px 12px;border-radius:10px;background:#fff8f6;border:1px solid #f3c2b8;font-size:14px}
.vol{font-size:12px;color:var(--sub);margin-left:4px;font-style:normal}
.tg{padding:0 0 14px;margin:0 0 14px;border-bottom:1px solid var(--line)}.tg-h{display:flex;gap:8px;align-items:center;font-weight:700;font-size:16px;margin:0 0 6px}
.tg-h span{width:24px;height:24px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font-size:13px;flex:none}
.tg-p{margin:8px 0 2px;font-size:14px}.tg-p b{color:var(--accent)}.tg-s{margin:0;font-size:14px;background:#f5f6f8;border-radius:10px;padding:8px 10px}</style>`;
const page = (t, body, script = '', opt) => shell(t, CSS + body, script, opt);
const ex = (plan) => won(Math.floor((PLANS[plan].price * RATE) / 100));

// 상품 설명은 홈(public/index.html) 가격 영역과 같게 유지한다. 홈 가격·구성이 바뀌면 여기도 고친다
const PLAN_INFO = {
  one: { what: '업체 소개·이벤트·개인 프로필을 한 장에', days: '제작 1주', items: ['섹션 8개까지', '문의 폼 하나', '휴대폰 화면 맞춤'] },
  tpl: { what: '업종별 템플릿 28종 중 하나를 업체 내용으로', days: '제작 1주', items: ['메뉴 5개, 공지 게시판 하나', '지도와 문의 폼', '가장 많이 고르는 상품'] },
  biz: { what: '메뉴가 많고 직접 글을 올리는 회사', days: '제작 2~3주', items: ['메뉴 12개, 게시판 3개까지', '공지·글 올리는 관리자 화면', '영문 페이지는 따로 견적'] },
  shop: { what: '상품을 팔고 주문을 받는 온라인 매장', days: '제작 3~4주', items: ['상품 50개 등록', '장바구니·주문 관리·회원 기능', '결제는 고객 명의 PG 연결'] },
  gw: { what: '업무게시판·사내톡·사내레터·회사 메일을 한곳에', days: '제작 4~6주 · 월 관리비 100,000원(연간 결제 연 1,020,000원)', items: ['회사에 맞춘 업무게시판', '사내톡·사내레터(쪽지)', '회사 도메인 이메일 내장'] },
};
const SHOTS = [['clinic-dental', '치과'], ['food-cafe', '카페'], ['corp-tech', 'IT 회사'], ['shop-fashion', '패션 쇼핑몰']];
// 파트너 글감. 숫자는 월 검색량(PC+모바일, 마피아넷 조회). 큰 키워드는 경쟁이 세서 지역·업종을 붙인 롱테일 제목을 권한다
const KW_DATE = '2026-11-04';
const KEYWORDS = {
  '큰 키워드(제목 뒤쪽에)': [['홈페이지 제작', 14080], ['홈페이지 제작 업체', 2980], ['홈페이지 만들기', 2590], ['쇼핑몰 제작', 1310], ['홈페이지 제작 비용', 1040], ['반응형 홈페이지', 640], ['무료 홈페이지 만들기', 460]],
  '업종(제목 앞쪽에)': [['병원 홈페이지 제작', 2070], ['회사 홈페이지 제작', 290], ['인테리어 홈페이지 제작', 160], ['치과 홈페이지 제작', 120], ['중소기업 홈페이지 제작', 120], ['소상공인 홈페이지', 90], ['한의원 홈페이지', 50], ['카페 홈페이지', 50], ['미용실 홈페이지', 40]],
  '고민·비용(경쟁 적은 편)': [['홈페이지 리뉴얼', 240], ['홈페이지 유지보수', 190], ['쇼핑몰 제작 비용', 160], ['ㅇㅇ(지역) 홈페이지 제작', 0], ['홈페이지 제작 견적', 120], ['홈페이지 템플릿', 80], ['홈페이지 호스팅 비용', 70]],
};
const COMBOS = [
  ['지역 + 업종 + 제작', 'ㅇㅇ 치과 홈페이지 제작, ㅇㅇ 미용실 홈페이지 만들기 (ㅇㅇ에 동네 이름)'],
  ['업종 + 비용', '병원 홈페이지 제작 비용 얼마? 29만원부터 3년 총비용 정리'],
  ['고민 + 해결', '홈페이지 호스팅 비용, 매년 서버비 안 내는 방법'],
  ['비교', '홈페이지 직접 만들기 vs 맡기기, 시간과 비용 비교'],
  ['체크리스트', '병원 홈페이지에 꼭 들어가야 할 7가지(진료시간·예약·오시는 길)'],
  ['템플릿 소개', '한의원 홈페이지 템플릿 미리보기, 이런 화면으로 1주일 만에'],
];
function keywordBlock() {
  const chips = Object.entries(KEYWORDS).map(([g, ks]) => `<p class="kg">${g}</p><div class="chips">${ks.map(([k, n]) => `<span>${k}${n ? `<em class="vol">${won(n)}</em>` : ""}</span>`).join('')}</div>`).join('');
  return `<div class="card"><label>추천 키워드 ${Object.values(KEYWORDS).flat().length}개 <small class="sub">· 숫자는 월 검색량(${KW_DATE} 조회)</small></label>${chips}
<label style="margin-top:16px">이렇게 조합해서 글을 써 보세요</label>${COMBOS.map(([t, e]) => `<div class="row"><span>${t}</span><b>${e}</b></div>`).join('')}
<ul class="ul sub" style="margin-top:10px"><li>제목 앞쪽에 <b>지역+업종+홈페이지</b>를 넣고, 본문에 키워드를 2~3번 자연스럽게 써 주세요.</li>
<li>한 글에 한 업종만 다루면 검색에 더 잘 걸려요. 업종별 템플릿 링크(파트너 화면에서 만들 수 있어요)를 함께 넣어 주세요.</li>
<li>가격·기간은 이 화면에 적힌 사실만 쓰고, 써 보지 않은 후기를 지어내지 마세요.</li></ul></div>`;
}

// 소개할 손님 찾는 법: 검색으로 찾기 쉬운 세 유형. 상품 추천은 홈 가격 영역 기준
const TARGETS = [
  ['오래된 홈페이지를 쓰는 업체', [
    '네이버에서 "ㅇㅇ 치과", "ㅇㅇ 인테리어"처럼 지역+업종으로 검색해 홈페이지를 열어 보세요.',
    '휴대폰에서 글씨가 작게 보이거나 화면이 잘리는 곳, 주소창에 "주의 요함"이 뜨는 곳(https 아님)',
    '맨 아래 저작권 연도가 몇 년 전이거나, 공지·사진이 오래 그대로인 곳',
  ], '템플릿형·기업형', '"휴대폰에서 보기 편하게 새로 바꾸면 서버비 없이 29만원부터예요."'],
  ['블로그·플레이스는 있는데 홈페이지가 없는 곳', [
    '네이버 플레이스의 "홈페이지" 칸이 비었거나 블로그 주소만 걸린 가게·병원·공방',
    '인스타그램 프로필 링크가 없거나 링크트리만 있는 곳',
    '블로그 글은 꾸준한데 예약·문의를 댓글이나 전화로만 받는 곳',
  ], '원페이지형·템플릿형', '"블로그 글은 그대로 두고, 검색에 걸리는 내 홈페이지를 하나 두면 믿음이 달라져요."'],
  ['보험설계사·영업직 개인 소개 페이지', [
    '보험·자동차·부동산·렌탈처럼 사람을 보고 계약하는 영업직',
    '명함·문자에 넣을 내 소개 링크(경력, 자격, 상담 분야, 후기, 상담 신청)가 필요한 분',
    '카카오톡 프로필이나 블로그 대신 깔끔한 한 장짜리 소개가 필요한 분',
  ], '원페이지형(29만원)', '"명함에 QR 하나 넣으면 고객이 상담 전에 나를 먼저 알고 와요."'],
];
function targetsBlock() {
  return `<div class="card">${TARGETS.map(([t, how, plan, say], i) => `<div class="tg"><p class="tg-h"><span>${i + 1}</span>${t}</p>
<ul class="ul sub">${how.map((h) => `<li>${h}</li>`).join('')}</ul>
<p class="tg-p">추천 상품 <b>${plan}</b></p><p class="tg-s">${say}</p></div>`).join('')}
<p class="note">보험설계사 소개 페이지는 자기소개·상담 안내 중심으로 만들어요. 보험 상품을 광고하는 문구는 소속 회사·협회 광고 심의를 거쳐야 해서 넣지 않아요.</p>
<p class="note">찾은 업체에 직접 연락할 때는 한 번만, 정중하게. 같은 곳에 반복 연락하거나 도배하면 금지 행위예요.</p></div>`;
}

// 지급 규정·일정 도식(모집 화면·파트너 화면 공통)
function payFlow(plan = 'tpl') {
  const v = PLANS[plan];
  const half = Math.round(v.price / 2);
  const c = Math.floor((half * RATE) / 100);
  const t = tax(c);
  return `<div class="card"><ol class="flow">
<li><span class="n">1</span><b>손님이 내 링크로 들어와요</b><small>${REF_DAYS}일 안에 주문하면 내 손님으로 잡혀요</small></li>
<li class="pay"><span class="n">2</span><b>손님이 착수금(제작비 절반)을 결제해요</b><small>1차 수수료 = 착수금 × ${RATE}%</small><span class="when">결제 당일 지급</span></li>
<li><span class="n">3</span><b>홈페이지를 만들어요</b><small>상품에 따라 1~4주</small></li>
<li class="pay"><span class="n">4</span><b>손님이 잔금(나머지 절반)을 결제해요</b><small>2차 수수료 = 잔금 × ${RATE}%</small><span class="when">결제 후 ${FINAL_DAYS}일 이내 지급</span></li>
</ol>
<p style="margin:16px 0 0;font-weight:700">예: ${v.name} ${won(v.price)}원</p>
<div class="ex"><span>1차 착수금 ${won(half)}원 × ${RATE}%</span><b>${won(c)}원</b><span>2차 잔금 ${won(half)}원 × ${RATE}%</span><b>${won(c)}원</b>
<span>원천징수 3.3% (회당 소득세 ${won(t.inc)} + 지방세 ${won(t.loc)})</span><b>−${won((t.inc + t.loc) * 2)}원</b><span class="t">통장에 들어오는 돈</span><b class="t">${won(t.net * 2)}원</b></div>
<ul class="ul sub" style="margin-top:12px"><li>지급 전에 정산 정보(실명·계좌)를 한 번 등록해 주세요. 등록 전이면 등록한 날 지급해요.</li>
<li>본인 명의 계좌로만 보내요. 소득세가 1,000원 미만인 회차는 세금을 떼지 않아요.</li></ul>
<p class="notice"><b>환불·취소된 주문은 수수료를 드리지 않아요.</b> 지급 전이면 그 수수료가 취소되고, 이미 받은 수수료는 다음 지급에서 빼요. 양해 부탁드려요.</p></div>`;
}

const BANNED = ['맘카페·육아 커뮤니티, 지역 맘카페와 아파트·동네 주민 카페', '단톡방·오픈채팅·밴드에 반복 올리기, 댓글·쪽지 도배', '지식인·카페에서 질문과 답변을 혼자 꾸미는 셀프 홍보', '"무료", "100% 보장", "1등" 같은 사실 아닌 표현', '비즈헬프 직원·공식 계정인 척하기', '검색광고에 "비즈헬프" 키워드 입찰'];

function landing(p) {
  const plans = Object.entries(PLANS).filter(([k]) => PLAN_INFO[k]).map(([k, v]) => `<div class="plan"><div class="ph"><b>${v.name}</b><span>${won(v.price)}원 · ${PLAN_INFO[k].days}</span></div>
<p class="sub">${PLAN_INFO[k].what}</p><ul>${PLAN_INFO[k].items.map((i) => `<li>${i}</li>`).join('')}</ul><p class="fee">내 수수료 <b>${ex(k)}원</b></p></div>`).join('');
  const shots = SHOTS.map(([slug, label]) => `<a href="/templates/${slug}/" target="_blank" rel="noopener"><img src="/img/shots/${slug}-d.webp" alt="${label} 템플릿 화면" loading="lazy" width="640" height="400"><span>${label}</span></a>`).join('');
  const cta = p ? '<a class="btn" href="/partner/dashboard">내 파트너 화면</a>' : '<a class="btn" href="/partner/join">링크 발급 받기</a><p style="text-align:center;margin:12px 0 0"><a href="/partner/login">이미 가입했어요 · 로그인</a></p>';
  const topLink = `<p style="margin:0 0 16px;font-weight:700">${p ? '<a href="/partner/dashboard">내 파트너 화면 →</a>' : '<a href="/partner/join" style="color:var(--accent)">링크 발급 받기 →</a> <span style="font-weight:400;color:var(--sub)">· <a href="/partner/login">로그인</a></span>'}</p>`;
  const ogT = '온라인 부업 추천! 비즈헬프 홈페이지 파트너 모집';
  const ogD = `발급받은 내 링크로 들어온 손님이 계약하면 총 제작비의 ${RATE}%를 지급해 드려요.`;
  const head = `<meta property="og:type" content="website"><meta property="og:title" content="${ogT}"><meta property="og:description" content="${ogD}"><meta property="og:image" content="https://m.bizhelp.kr/img/og-partner-croc.png"><meta property="og:url" content="https://partner.bizhelp.kr/"><meta name="twitter:card" content="summary_large_image">`;
  return page('파트너 모집', `
<h1>소개하면 제작비의 ${RATE}%를 드려요</h1>
<p class="lead">블로그·인스타에 비즈헬프 홈페이지 제작을 소개해 주세요. 발급받은 내 링크로 들어온 손님이 계약하면 총 제작비의 ${RATE}%를 지급해 드려요.</p>${topLink}
<a class="intro" href="/" target="_blank" rel="noopener"><img src="/img/og-home.jpg" alt="비즈헬프 홈페이지 제작 사이트 첫 화면: 템플릿 28종 중 고르면 1주일 이내 홈페이지 완성" width="1200" height="630"><span>소개할 사이트 둘러보기 →</span></a>

<h2>어떤 상품인가요</h2>
<div class="card"><p style="margin:0 0 10px">작은 가게, 병원, 회사가 <b>업종별 템플릿 28종</b> 중 하나를 고르면 그 업체 내용으로 바꿔 <b>1~4주 안에</b> 홈페이지를 열어 드리는 서비스예요.</p>
<div class="row"><span>제작비</span><b>29만원부터</b></div>
<div class="row"><span>서버비·보안인증서(SSL)</span><b>해마다 0원</b></div>
<div class="row"><span>기본 포함</span><b>휴대폰 화면 맞춤, 네이버·구글 검색 등록, 문의 폼, 수정 2회</b></div>
<div class="row"><span>도메인</span><b>업체이름.bizhelp.kr 무료 제공 (내 도메인은 연 2만원 안팎 실비)</b></div>
<div class="row"><span>결제</span><b>착수금 절반 → 오픈 전 나머지 절반</b></div></div>
<div class="shots">${shots}</div>
<p class="note" style="margin:-4px 0 14px">템플릿을 누르면 실제 화면을 볼 수 있어요. 업체명·사진은 예시예요.</p>

<h2>상품별 수수료</h2>
<div class="plans">${plans}</div>
<p class="note" style="margin:-4px 0 14px">총 제작비 기준이에요. 착수금 때 절반, 잔금 때 절반을 나눠 드려요. 유지관리 월 요금은 수수료가 없어요.</p>

<h2>이런 분께 소개하면 좋아요</h2>
<div class="card"><ul class="ul">
<li>홈페이지 없이 네이버 플레이스·인스타만 쓰는 동네 가게, 카페, 식당</li>
<li>예약·진료 안내가 필요한 치과, 한의원, 미용실, 필라테스</li>
<li>회사 소개서 대신 홈페이지가 필요한 제조·IT·세무·인테리어 업체</li>
<li>스마트스토어 말고 자기 쇼핑몰을 갖고 싶은 판매자</li></ul>
<p class="note">홍보에 쓰기 좋은 사실: 29만원부터, 템플릿 28종 미리보기, 서버비 0원, 도메인 없으면 bizhelp 무료 주소, 템플릿형 1주일 완성.</p></div>

<h2>검색으로 손님 찾는 법</h2>
${targetsBlock()}

<h2>글 쓸 때 추천 키워드</h2>
${keywordBlock()}

<h2>수수료는 이렇게 받아요</h2>
${payFlow()}

<h2>이런 곳·이런 방식은 금지예요</h2>
<div class="card ban"><ul class="ul">${BANNED.map((b) => `<li>${b}</li>`).join('')}</ul>
<p class="note">걸리면 그 수수료를 취소하고 파트너 이용을 중지해요. 홍보 글 앞부분에는 "제휴 링크로 수수료를 받을 수 있어요"라고 꼭 적어 주세요.</p></div>
${cta}
<p class="note" style="margin-top:16px"><a href="/partner/terms">파트너 약관</a></p>`, '', { brand: '비즈헬프 웹솔루션 파트너 모집', head });
}

function terms() {
  return page('파트너 약관', `<h1>파트너 약관</h1><div class="card sub">
<p><b>1. 수수료</b> 파트너 링크로 들어와 ${REF_DAYS}일 안에 주문하고 결제가 확인된 건마다 해당 상품 총 제작비의 ${RATE}%를 드립니다(유지관리 월 요금 제외). 같은 손님이 여러 링크를 눌렀다면 마지막 링크가 인정됩니다.</p>
<p><b>2. 지급 일정</b> 수수료는 두 번 나눠 지급합니다. 손님의 착수금 결제가 확인된 날 착수금의 ${RATE}%(1차)를, 잔금 결제가 확인된 뒤 ${FINAL_DAYS}일 이내에 잔금의 ${RATE}%(2차)를 지급합니다. 정산 정보 등록 전에 생긴 수수료는 등록한 날 지급합니다.</p>
<p><b>3. 지급 방법·환불</b> 사업소득 원천징수(소득세 3%, 지방소득세 0.3%, 소득세 1,000원 미만 회차는 제외)를 뺀 금액을 등록한 본인 명의 계좌로 이체합니다. 환불·취소된 주문에는 수수료를 지급하지 않습니다. 지급 전이면 해당 수수료를 취소하고, 이미 지급했으면 다음 지급액에서 뺍니다. 원천징수 신고를 위해 실명·주민등록번호·계좌를 받으며, 이 정보는 사이트가 아닌 운영자의 구글 계정 비공개 시트에 보관됩니다.</p>
<p><b>4. 광고 표시</b> 홍보 글에는 "수수료를 받는 광고(제휴 링크)"임을 글 앞부분에 분명히 밝혀야 합니다(추천·보증 등에 관한 표시·광고 심사지침).</p>
<p><b>5. 금지</b> 맘카페·육아 커뮤니티, 지역 맘카페와 아파트·동네 주민 카페 홍보, 단톡방·오픈채팅·밴드 반복 게시와 댓글·쪽지 도배, 질문과 답변을 혼자 꾸미는 셀프 홍보, 허위·과장 표현(무료, 100% 보장, 1등 등), 비즈헬프 직원·공식 계정 사칭, 검색광고에 비즈헬프 상표 키워드 입찰, 본인·가족 주문, 다른 사람 명의 가입. 적발 시 해당 수수료를 취소하고 이용을 중지할 수 있습니다.</p>
<p><b>6. 다단계 아님</b> 파트너가 다른 파트너를 모집해서 받는 보상은 없습니다.</p>
<p><b>7. 변경·해지</b> 수수료율과 조건은 7일 전에 이 화면에 알린 뒤 바꿀 수 있으며, 바뀌기 전 결제 건은 이전 조건을 따릅니다. 파트너는 언제든 탈퇴할 수 있고, 이미 생긴 수수료는 지급합니다.</p>
</div><a class="btn btn2" href="/partner">돌아가기</a>`);
}

function joinPage() {
  return page('파트너 가입', `<h1>파트너 가입</h1><p class="lead">가입하면 바로 내 추천 링크가 나와요. 정산 정보(실명·계좌)는 첫 지급 전에 따로 받아요.</p>
<form id="f" class="card" novalidate>
<div class="f"><label for="email">이메일(아이디)</label><input type="email" id="email" name="email" autocomplete="email" required></div>
<div class="f"><label for="pw">비밀번호 <small class="sub">8자 이상</small></label><input type="password" id="pw" name="pw" autocomplete="new-password" required></div>
<div class="f"><label for="name">이름(실명)</label><input type="text" id="name" name="name" autocomplete="name" required></div>
<div class="f"><label for="phone">휴대폰</label><input type="tel" id="phone" name="phone" autocomplete="tel" inputmode="tel" required></div>
<div class="f"><label for="channel">주로 홍보할 곳</label><select id="channel" name="channel"><option>블로그</option><option>인스타그램</option><option>유튜브</option><option>카페·커뮤니티(맘카페 제외)</option><option>스레드</option><option>지인 소개</option><option>기타</option></select></div>
<div class="f"><label for="channelUrl">채널 주소 <small class="sub">선택</small></label><input type="text" id="channelUrl" name="channelUrl" placeholder="https://"></div>
<label class="agree"><input type="checkbox" name="agree"> <span><a href="/partner/terms" target="_blank">파트너 약관</a>(맘카페 등 금지 채널, 환불·취소 건 수수료 없음 포함)과 광고 표시 의무, 개인정보(이메일·이름·휴대폰·채널) 수집·이용에 동의해요. (필수)</span></label>
<label class="agree" style="margin-top:8px"><input type="checkbox" name="marketing"> <span>새 상품·수수료 이벤트 안내를 이메일로 받을게요. (선택)</span></label>
<input class="hp" name="website" tabindex="-1" autocomplete="off">
<p class="err" id="m" role="alert"></p><button id="b">가입하고 링크 받기</button></form>
<p style="text-align:center"><a href="/partner/login">이미 가입했어요 · 로그인</a></p>`,
  `const f=document.getElementById('f'),m=document.getElementById('m'),b=document.getElementById('b');f.addEventListener('submit',async e=>{e.preventDefault();m.textContent='';b.disabled=true;
const d={email:f.email.value,pw:f.pw.value,name:f.name.value,phone:f.phone.value,channel:f.channel.value,channelUrl:f.channelUrl.value,agree:f.agree.checked,marketing:f.marketing.checked,website:f.website.value};
try{const r=await fetch('/api/partner/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'가입하지 못했어요.');location.href='/partner/dashboard'}catch(x){m.textContent=x.message;b.disabled=false}});`);
}

function loginPage() {
  return page('파트너 로그인', `<h1>파트너 로그인</h1>
<form id="f" class="card" novalidate>
<div class="f"><label for="email">이메일</label><input type="email" id="email" name="email" autocomplete="email" required></div>
<div class="f"><label for="pw">비밀번호</label><input type="password" id="pw" name="pw" autocomplete="current-password" required></div>
<p class="err" id="m" role="alert"></p><button id="b">로그인</button></form>
<p class="note" style="text-align:center">비밀번호를 잊었다면 가입한 이메일로 비즈헬프에 알려 주세요. 확인 후 임시 비밀번호를 보내 드려요.</p>
<p style="text-align:center"><a href="/partner/join">처음이에요 · 가입하기</a></p>`,
  `const f=document.getElementById('f'),m=document.getElementById('m'),b=document.getElementById('b');f.addEventListener('submit',async e=>{e.preventDefault();m.textContent='';b.disabled=true;
try{const r=await fetch('/api/partner/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:f.email.value,pw:f.pw.value})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'로그인하지 못했어요.');location.href='/partner/dashboard'}catch(x){m.textContent=x.message;b.disabled=false}});`);
}

async function dashboard(env, url, p, templates) {
  const link = `${url.origin}/?ref=${p.code}`;
  const clicks = await env.LEADS.prepare("SELECT COALESCE(SUM(n),0) AS n FROM partner_clicks WHERE code = ? AND day >= date('now','-30 days')").bind(p.code).first();
  const { results: orders } = await env.LEADS.prepare('SELECT id, created_at, plan_name, status, name, final_paid_at FROM orders WHERE ref_code = ? ORDER BY id DESC LIMIT 200').bind(p.code).all();
  const { results: cs } = await env.LEADS.prepare('SELECT order_id, stage, amount, status, due_at FROM commissions WHERE partner_id = ? ORDER BY id').bind(p.id).all();
  const { results: pays } = await env.LEADS.prepare('SELECT * FROM payouts WHERE partner_id = ? ORDER BY id DESC LIMIT 50').bind(p.id).all();
  const sum = (...st) => cs.filter((c) => st.includes(c.status)).reduce((a, c) => a + c.amount, 0);
  const due = sum('due');
  const payState = (o) => (o.status === 'pending' ? '결제 대기' : o.status === 'canceled' ? '취소' : o.final_paid_at ? '잔금까지 결제' : '착수금 결제');
  const orow = orders.map((o) => {
    const mine = cs.filter((c) => c.order_id === o.id);
    const cell = mine.length ? mine.map((c) => `${STAGE[c.stage]} ${won(c.amount)}원<br><span class="tag">${STATUS[c.status]}${c.status === 'due' ? ` · ${esc(c.due_at.slice(5, 10))}까지` : ''}</span>`).join('<br>') : '-';
    return `<tr><td>${esc(o.created_at.slice(0, 10))}</td><td>${esc(mask(o.name))}<br><small class="sub">${esc(o.plan_name)}</small></td><td>${payState(o)}</td><td>${cell}</td></tr>`;
  }).join('');
  const prow = pays.map((x) => `<tr><td>${esc((x.paid_at || x.requested_at).slice(0, 10))}</td><td>${won(x.gross + (x.deduct || 0))}원${x.deduct ? `<br><small class="sub">환불 차감 −${won(x.deduct)}</small>` : ''}</td><td>−${won(x.tax_income + x.tax_local)}</td><td><b>${won(x.net)}원</b></td></tr>`).join('');
  const opts = templates.map((t2) => `<option value="${esc(t2.slug)}">${esc(t2.title)} · ${esc(t2.name)}</option>`).join('');
  return page('파트너 화면', `
<div class="top" style="margin-top:-8px"><span class="sub">${esc(p.name)} 파트너 · 코드 <b>${esc(p.code)}</b></span><a href="/partner/logout">로그아웃</a></div>
<h1>내 추천 링크</h1>
<div class="card"><div class="link"><input id="lk" value="${esc(link)}" readonly><button type="button" data-c="lk">복사</button></div>
<p class="note">이 링크로 들어온 손님은 ${REF_DAYS}일 동안 내 손님으로 잡혀요. 홍보 글 앞부분에 "제휴 링크로 수수료를 받을 수 있어요"라고 꼭 적어 주세요.</p>
<label for="tp" style="margin-top:14px">특정 템플릿으로 보내는 링크</label><select id="tp"><option value="">홈(전체 템플릿)</option>${opts}</select>
<div class="link" style="margin-top:8px"><input id="lk2" value="${esc(link)}" readonly><button type="button" data-c="lk2">복사</button></div></div>
<div class="stat">
<div><span>최근 30일 클릭</span><b>${won(clicks.n)}</b></div><div><span>접수(주문)</span><b>${orders.length}건</b></div>
<div><span>지급 예정</span><b>${won(due)}원</b></div><div><span>지급 완료</span><b>${won(sum('paid', 'reclaim', 'reclaimed'))}원</b></div></div>
${sum('reclaim') ? `<p class="note">환불로 다음 지급에서 뺄 금액: ${won(sum('reclaim'))}원</p>` : ''}
<div class="card" style="margin-top:14px"><label>정산 계좌</label>
${p.payout_ready ? `<p class="sub">${esc(p.payout_hint || '등록됨')} · <a href="/partner/payout-info">바꾸기</a></p>` : `<p class="sub">${due ? `<b style="color:var(--accent)">지급할 수수료 ${won(due)}원이 있어요.</b> ` : ''}지급받으려면 정산 정보(실명·주민등록번호·계좌)를 한 번 등록해 주세요. 사이트가 아닌 비즈헬프 구글 비공개 시트에만 저장돼요.</p><a class="btn btn2" href="/partner/payout-info">정산 정보 등록</a>`}</div>
<h2>지급 규정·일정</h2>
${payFlow()}
<details class="card"><summary style="font-weight:600;cursor:pointer">검색으로 손님 찾는 법 보기</summary><div style="margin-top:12px">${targetsBlock()}</div></details>
<details class="card"><summary style="font-weight:600;cursor:pointer">글 쓸 때 추천 키워드·조합 보기</summary><div style="margin-top:12px">${keywordBlock()}</div></details>
<div class="card"><label>내 링크로 들어온 접수</label>${orders.length ? `<table class="tbl"><thead><tr><th>날짜</th><th>손님</th><th>결제</th><th>수수료</th></tr></thead><tbody>${orow}</tbody></table>` : '<p class="sub">아직 없어요. 링크를 공유해 보세요.</p>'}</div>
${pays.length ? `<div class="card"><label>지급 내역</label><table class="tbl"><thead><tr><th>지급일</th><th>수수료</th><th>세금</th><th>입금액</th></tr></thead><tbody>${prow}</tbody></table></div>` : ''}
<p class="note"><a href="/partner/terms">파트너 약관</a> · 날짜는 UTC 기준이에요.</p>`,
  `const L=${JSON.stringify(link)},O=${JSON.stringify(url.origin)},C=${JSON.stringify(p.code)};document.getElementById('tp').onchange=e=>{document.getElementById('lk2').value=e.target.value?O+'/templates/'+e.target.value+'/?ref='+C:L};
document.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(document.getElementById(b.dataset.c).value).then(()=>{b.textContent='복사됨';setTimeout(()=>b.textContent='복사',1500)})});`);
}

/* ---------- API ---------- */
async function join(request, env, url, ctx) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const b = await request.json().catch(() => ({}));
  if (b?.website) return json({ ok: true });
  const email = clip(b?.email, 100).toLowerCase();
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(email)) return json({ error: '이메일을 확인해 주세요.' }, 400);
  const pw = typeof b?.pw === 'string' ? b.pw : '';
  if (pw.length < 8 || pw.length > 100) return json({ error: '비밀번호는 8자 이상으로 정해 주세요.' }, 400);
  const name = clip(b?.name, 30);
  if (name.length < 2) return json({ error: '이름을 적어 주세요.' }, 400);
  const phone = clip(b?.phone, 20).replace(/\D/g, '');
  if (!/^01\d{8,9}$/.test(phone)) return json({ error: '휴대폰 번호를 확인해 주세요.' }, 400);
  if (b?.agree !== true) return json({ error: '약관과 개인정보 수집에 동의해 주세요.' }, 400);
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `pjoin:${request.headers.get('cf-connecting-ip') || 'x'}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const pwHash = await hashPw(pw, salt);
  for (let i = 0; i < 5; i++) {
    try {
      const code = randCode();
      const r = await env.LEADS.prepare('INSERT INTO partners (code, email, pw_hash, pw_salt, name, phone, channel, channel_url, marketing, rate) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .bind(code, email, pwHash, salt, name, phone, clip(b?.channel, 20) || '기타', clip(b?.channelUrl, 200), b?.marketing === true ? 1 : 0, RATE).run();
      notify(env, ctx, `파트너 가입: ${name} (${clip(b?.channel, 20) || '기타'})`, [`이름 ${name}`, `이메일 ${email}`, `휴대폰 ${phone}`, `채널 ${clip(b?.channel, 20)} ${clip(b?.channelUrl, 200)}`, `코드 ${code}`]);
      return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': await sessionCookie(env, r.meta.last_row_id) } });
    } catch (e) {
      if (/UNIQUE.*email/i.test(e.message)) return json({ error: '이미 가입한 이메일이에요. 로그인해 주세요.' }, 409);
      if (!/UNIQUE/i.test(e.message)) throw e; // 코드가 겹치면 다시
    }
  }
  return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 500);
}

async function login(request, env, url) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  const b = await request.json().catch(() => ({}));
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `plogin:${request.headers.get('cf-connecting-ip') || 'x'}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const p = await env.LEADS.prepare('SELECT * FROM partners WHERE email = ?').bind(clip(b?.email, 100).toLowerCase()).first();
  const ok = p && sameHex(await hashPw(typeof b?.pw === 'string' ? b.pw.slice(0, 100) : '', p.pw_salt), p.pw_hash);
  if (!ok) return json({ error: '이메일이나 비밀번호가 맞지 않아요.' }, 401);
  if (p.status !== 'active') return json({ error: '이용이 중지된 계정이에요.' }, 403);
  await env.LEADS.prepare("UPDATE partners SET last_login = datetime('now') WHERE id = ?").bind(p.id).run();
  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': await sessionCookie(env, p.id) } });
}

/* ---------- 관리 ---------- */
// 수수료 1건 지급: 환불 차감(reclaim)을 이번 금액 안에서 먼저 빼고 3.3% 원천징수 → payouts 기록
async function payCommission(env, id) {
  const c = await env.LEADS.prepare("SELECT c.*, p.payout_ready FROM commissions c JOIN partners p ON p.id = c.partner_id WHERE c.id = ? AND c.status = 'due'").bind(id).first();
  if (!c || !c.payout_ready) return;
  const { results: rec } = await env.LEADS.prepare("SELECT id, amount FROM commissions WHERE partner_id = ? AND status = 'reclaim' ORDER BY id").bind(c.partner_id).all();
  let deduct = 0;
  const used = [];
  for (const r of rec) { if (deduct + r.amount > c.amount) break; deduct += r.amount; used.push(r.id); }
  const gross = c.amount - deduct;
  const t = tax(gross);
  const y = await env.LEADS.prepare("INSERT INTO payouts (partner_id, gross, tax_income, tax_local, net, status, paid_at, deduct, memo) VALUES (?,?,?,?,?, 'paid', datetime('now'), ?, ?)")
    .bind(c.partner_id, gross, t.inc, t.loc, t.net, deduct, `주문 ${c.order_id}번 ${STAGE[c.stage]}`).run();
  await env.LEADS.prepare("UPDATE commissions SET status = 'paid', payout_id = ? WHERE id = ?").bind(y.meta.last_row_id, c.id).run();
  if (used.length) await env.LEADS.prepare(`UPDATE commissions SET status = 'reclaimed', payout_id = ? WHERE id IN (${used.map(() => '?').join(',')})`).bind(y.meta.last_row_id, ...used).run();
}

async function adminPartners(request, env, url) {
  if (!env.ADMIN_PASSWORD || !(cookieOf(request, 'mba') === (await adminToken(env)))) return go('/admin');
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin) return html('forbidden', 403);
    const f = await request.formData();
    const id = Number(f.get('id'));
    const act = f.get('act');
    let msg = '';
    if (act === 'pay') await payCommission(env, id);
    if (act === 'cancel') { // 환불·취소: 지급 전이면 취소, 지급 뒤면 다음 지급에서 차감
      const note = clip(f.get('note') || '환불', 100);
      await env.LEADS.prepare("UPDATE commissions SET status = CASE status WHEN 'due' THEN 'canceled' ELSE 'reclaim' END, note = ? WHERE id = ? AND status IN ('due','paid')").bind(note, id).run();
    }
    if (act === 'block' || act === 'unblock') await env.LEADS.prepare('UPDATE partners SET status = ? WHERE id = ?').bind(act === 'block' ? 'blocked' : 'active', id).run();
    if (act === 'rate') await env.LEADS.prepare('UPDATE partners SET rate = ? WHERE id = ?').bind(Math.max(0, Math.min(50, Number(f.get('rate')) || RATE)), id).run();
    if (act === 'resetpw') {
      const tmp = randCode() + randCode();
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      await env.LEADS.prepare('UPDATE partners SET pw_hash = ?, pw_salt = ? WHERE id = ?').bind(await hashPw(tmp, salt), salt, id).run();
      msg = `?tmp=${id}:${tmp}`;
    }
    return go('/admin/partners' + msg);
  }
  const { results: ps } = await env.LEADS.prepare(`SELECT p.*, (SELECT COUNT(*) FROM orders o WHERE o.ref_code = p.code) AS orders,
    (SELECT COALESCE(SUM(n),0) FROM partner_clicks k WHERE k.code = p.code AND k.day >= date('now','-30 days')) AS clicks,
    (SELECT COALESCE(SUM(amount),0) FROM commissions c WHERE c.partner_id = p.id AND c.status = 'due') AS owed
    FROM partners p ORDER BY p.id DESC LIMIT 300`).all();
  const { results: cs } = await env.LEADS.prepare(`SELECT c.*, p.name AS pname, p.code, p.payout_ready, p.payout_hint, o.name AS oname, o.plan_name,
    (SELECT COALESCE(SUM(amount),0) FROM commissions r WHERE r.partner_id = c.partner_id AND r.status = 'reclaim') AS rec
    FROM commissions c JOIN partners p ON p.id = c.partner_id JOIN orders o ON o.id = c.order_id ORDER BY (c.status = 'due') DESC, c.due_at, c.id DESC LIMIT 300`).all();
  const { results: pays } = await env.LEADS.prepare('SELECT y.*, p.name, p.code FROM payouts y JOIN partners p ON p.id = y.partner_id ORDER BY y.id DESC LIMIT 100').all();
  const btn = (act, id, label, extra = '') => `<form method="post" style="display:inline"><input type="hidden" name="act" value="${act}"><input type="hidden" name="id" value="${id}">${extra}<button style="font-size:12px;padding:4px 8px">${label}</button></form>`;
  const tmp = (url.searchParams.get('tmp') || '').split(':');
  const sheet = 'https://docs.google.com/spreadsheets/u/0/?q=' + encodeURIComponent('비즈헬프 파트너 정산정보');
  const preview = (c) => { const d = Math.min(c.rec, c.amount); const t = tax(c.amount - d); return `${d ? `차감 −${won(d)} · ` : ''}세금 −${won(t.inc + t.loc)} → <b>${won(t.net)}</b>`; };
  const dueRows = cs.filter((c) => c.status === 'due');
  const late = (c) => c.due_at.slice(0, 10) < new Date().toISOString().slice(0, 10);
  return html(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>파트너 관리</title>
<style>body{font:14px/1.5 system-ui,'Malgun Gothic',sans-serif;margin:0;padding:20px;background:#f7f7f8;color:#18191b}table{width:100%;border-collapse:collapse;background:#fff;margin-bottom:24px}th,td{padding:7px 9px;border-bottom:1px solid #eee;text-align:left;vertical-align:top}th{background:#18191b;color:#fff;white-space:nowrap}small{color:#666}.wrap{overflow-x:auto}button{background:#18191b;color:#fff;border:0;border-radius:6px;cursor:pointer}input{font:inherit;padding:3px 6px;width:70px}h2{font-size:16px;margin:18px 0 8px}.late{color:#c0392b;font-weight:700}</style></head>
<body><p><a href="/admin">← 주문 관리</a></p><h1 style="font-size:20px">파트너 관리</h1>
${tmp.length === 2 ? `<p style="background:#fff3cd;padding:10px">${esc(tmp[0])}번 파트너 임시 비밀번호: <b>${esc(tmp[1])}</b> (이 화면을 벗어나면 다시 볼 수 없어요. 파트너에게 전달 후 로그인해서 쓰라고 안내)</p>` : ''}
<h2>지급할 수수료 · ${dueRows.length}건</h2><p>1차(착수금)는 결제 당일, 2차(잔금)는 ${FINAL_DAYS}일 안에 지급. 계좌·주민번호는 구글 시트 <a href="${sheet}" target="_blank" rel="noopener">비즈헬프 파트너 정산정보</a>에서 확인해 이체한 뒤 "지급 완료"를 누르세요. 잔금은 <a href="/admin">주문 관리</a>에서 "잔금 확인"을 눌러야 2차가 생겨요.</p>
<div class="wrap"><table><thead><tr><th>기한</th><th>파트너</th><th>주문</th><th>구분</th><th>수수료</th><th>이체할 금액</th><th></th></tr></thead><tbody>
${dueRows.map((c) => `<tr><td class="${late(c) ? 'late' : ''}">${esc(c.due_at.slice(0, 10))}${late(c) ? '<br>지남' : ''}</td><td>${esc(c.pname)} (${esc(c.code)})<br><small>${c.payout_ready ? esc(c.payout_hint || '') : '정산정보 미등록'}</small></td><td>${c.order_id}번 ${esc(c.oname)}<br><small>${esc(c.plan_name)}</small></td><td>${STAGE[c.stage]}</td><td>${won(c.base)} × ${c.rate}% = ${won(c.amount)}</td><td>${preview(c)}</td><td>${c.payout_ready ? btn('pay', c.id, '지급 완료') : ''} ${btn('cancel', c.id, '취소(환불)', '<input name="note" placeholder="사유">')}</td></tr>`).join('') || '<tr><td colspan="7">없어요.</td></tr>'}</tbody></table></div>
<h2>수수료 전체</h2><div class="wrap"><table><thead><tr><th>번호</th><th>파트너</th><th>주문</th><th>구분</th><th>수수료</th><th>상태</th><th></th></tr></thead><tbody>
${cs.filter((c) => c.status !== 'due').map((c) => `<tr><td>${c.id}</td><td>${esc(c.pname)} (${esc(c.code)})</td><td>${c.order_id}번 ${esc(c.oname)}</td><td>${STAGE[c.stage]}</td><td>${won(c.amount)}</td><td>${STATUS[c.status]}${c.note ? `<br><small>${esc(c.note)}</small>` : ''}</td><td>${c.status === 'paid' ? btn('cancel', c.id, '환불(다음 지급 차감)', '<input name="note" placeholder="사유">') : ''}</td></tr>`).join('') || '<tr><td colspan="7">없어요.</td></tr>'}</tbody></table></div>
<h2>지급 내역</h2><div class="wrap"><table><thead><tr><th>번호</th><th>지급일</th><th>파트너</th><th>내용</th><th>지급 기준</th><th>차감</th><th>소득세/지방세</th><th>이체액</th></tr></thead><tbody>
${pays.map((y) => `<tr><td>${y.id}</td><td>${esc(y.paid_at || '')}</td><td>${esc(y.name)} (${esc(y.code)})</td><td>${esc(y.memo || '')}</td><td>${won(y.gross)}</td><td>${won(y.deduct || 0)}</td><td>${won(y.tax_income)} / ${won(y.tax_local)}</td><td><b>${won(y.net)}</b></td></tr>`).join('') || '<tr><td colspan="8">없어요.</td></tr>'}</tbody></table></div>
<h2>파트너 ${ps.length}명</h2><div class="wrap"><table><thead><tr><th>번호</th><th>가입</th><th>파트너</th><th>채널</th><th>클릭30일/주문</th><th>지급 예정</th><th>정산정보</th><th>율</th><th></th></tr></thead><tbody>
${ps.map((p) => `<tr><td>${p.id}</td><td>${esc(p.created_at)}</td><td>${esc(p.name)} <b>${esc(p.code)}</b><br><small>${esc(p.email)} · ${esc(p.phone)}</small></td><td>${esc(p.channel)}<br><small>${esc(p.channel_url || '')}</small></td><td>${p.clicks} / ${p.orders}</td><td>${won(p.owed)}</td><td>${p.payout_ready ? esc(p.payout_hint || '등록') : '-'}</td><td>${btn('rate', p.id, '저장', `<input name="rate" value="${p.rate}">`)}</td><td>${p.status === 'active' ? btn('block', p.id, '중지') : btn('unblock', p.id, '해제')} ${btn('resetpw', p.id, '임시 비번')}</td></tr>`).join('') || '<tr><td colspan="9">아직 없어요.</td></tr>'}</tbody></table></div>
</body></html>`, 200, { 'x-frame-options': 'DENY' });
}

/* ---------- 라우팅 ---------- */
export async function partnerRoutes(request, env, url, templates, ctx) {
  const path = url.pathname.replace(/\/$/, '') || '/';
  if (path === '/admin/partners') return adminPartners(request, env, url);
  if (!path.startsWith('/partner') && !path.startsWith('/api/partner')) return null;
  if (!env.SESSION_SECRET) return html('파트너 프로그램을 준비 중이에요.', 503);
  if (path === '/partner/terms') return terms();
  if (path === '/api/partner/join' && request.method === 'POST') return join(request, env, url, ctx);
  if (path === '/api/partner/login' && request.method === 'POST') return login(request, env, url);
  const p = await session(request, env);
  if (path === '/partner') return landing(p);
  if (path === '/partner/join') return p ? go('/partner/dashboard') : joinPage();
  if (path === '/partner/login') return p ? go('/partner/dashboard') : loginPage();
  if (path === '/partner/logout') return go('/partner', 'mbp=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
  if (!p) return go('/partner/login');
  if (path === '/partner/dashboard') return dashboard(env, url, p, templates);
  if (path === '/partner/payout-info') {
    if (!env.FORM_URL || !env.FORM_SECRET) return page('준비 중', '<h1>정산 정보 등록을 준비 중이에요</h1><p class="lead">잠시 뒤 다시 시도해 주세요.</p>');
    return go(await payoutLink(env, p));
  }
  if (path === '/partner/sync') { await syncPayout(env, p, ctx); return go('/partner/dashboard'); }
  return null;
}
