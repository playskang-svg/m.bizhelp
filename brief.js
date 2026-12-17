// 제작 의뢰서(내장): 주문하자마자 /request/<token>에서 작성(입금 확인 전에도 가능) → D1 briefs 저장 → Apps Script로 시트·드라이브·Gmail.
// 항목은 상품(원페이지/템플릿/기업/쇼핑몰)마다 다르고 필수는 최소. 사진은 /api/request/<token>/upload로 바로 구글 드라이브 주문 폴더에 올라간다.
// 다시 제출하면 수정본으로 덮어쓴다. /admin/brief/<주문번호>에서 작업지시서를 복사한다.
import { BANK, won, depositNote } from './orders.js';

// [키, 라벨, 입력형식, 필수(true/false), 안내]
const BASIC = (nameLabel) => [
  ['name', nameLabel, 'text', true, ''],
  ['phone', '연락처', 'tel', true, '고객이 사이트에서 보게 될 번호예요'],
  ['email', '이메일', 'email', false, ''],
];
const COMMON_TAIL = [
  ['sns', '블로그·인스타·스토어 주소', 'textarea', false, '한 줄에 하나씩. 글과 사진을 참고해요'],
  ['reference', '참고 템플릿·사이트', 'text', false, ''],
  ['domain', '원하는 주소', 'text', false, '없으면 비워 두세요. 업체이름.bizhelp.kr 무료 주소를 드려요'],
  ['memo', '하고 싶은 말·요청사항', 'textarea', false, '원하는 색·느낌, 꼭 넣을 내용, 오픈 희망일 등'],
];
const SIAN_TAIL = COMMON_TAIL.filter((f) => f[0] !== 'domain');
const SIAN_FIX = [
  ['fixes', '시안에서 고칠 점', 'textarea', false, '틀린 숫자, 빼고 싶은 내용, 바꿔 넣을 사진 등. 없으면 비워 두세요'],
  ['photos', '직접 찍은 사진으로 바꿀까요?', 'select:네, 사진 보낼게요|지금 사진 그대로', false, ''],
];
export const PLAN_FORMS = {
  sian: { title: '시안 홈페이지 열기 · m.bizhelp.kr 주소', sections: [
    ['기본 정보', BASIC('회사명')],
    ['시안 수정', [...SIAN_FIX, ['slugWish', '원하는 주소 뒷부분', 'text', false, '예: dongyoung → m.bizhelp.kr/dongyoung']]],
    ['그 밖에', SIAN_TAIL],
  ] },
  sian_dom: { title: '시안 홈페이지 열기 · 내 도메인 연결', sections: [
    ['기본 정보', BASIC('회사명')],
    ['시안 수정', SIAN_FIX],
    ['도메인', [
      ['domain', '연결할 도메인', 'text', true, '예: dongyoungtls.com (없으면 원하는 이름)'],
      ['domainOwn', '도메인이 있나요?', 'select:있음 · 구입처 알려 드림|없음 · 새로 사 주세요(구입비 실비)|모르겠음', true, ''],
      ['registrar', '도메인 구입처·담당자', 'text', false, '예: 가비아, 후이즈, 코리아나임 / 관리하는 분 연락처'],
    ]],
    ['그 밖에', SIAN_TAIL],
  ] },
  sian_pro: { title: '시안 고급 수정·제작', sections: [
    ['기본 정보', BASIC('회사명')],
    ['시안 수정', SIAN_FIX],
    ['더 넣을 것', [
      ['pages', '추가할 페이지·게시판', 'textarea', false, '예: 시공 사례 게시판, 공지사항, 채용 페이지'],
      ['members', '회원 기능이 필요한 곳', 'textarea', false, '예: 거래처만 보는 자료실, 회원 문의 내역'],
      ['domain', '연결할 도메인', 'text', false, '내 도메인 연결을 고르셨으면 적어 주세요. 예: dongyoungtls.com'],
      ['registrar', '도메인 구입처·담당자', 'text', false, '예: 가비아, 후이즈 / 관리하는 분 연락처'],
    ]],
    ['그 밖에', SIAN_TAIL],
  ] },
  one: { title: '원페이지형 · 소개 한 장', sections: [
    ['기본 정보', BASIC('이름 또는 상호')],
    ['소개', [
      ['oneLine', '하는 일 · 한 줄 소개', 'text', true, '예: 10년 차 보험설계사, 가족 보장 설계 전문'],
      ['career', '경력·자격', 'textarea', false, ''],
      ['services', '상담·서비스 분야', 'textarea', false, '한 줄에 하나씩'],
      ['contactWay', '연락받을 방법', 'select:전화|카카오톡|문의 폼|상관없음', false, ''],
    ]],
    ['그 밖에', COMMON_TAIL],
  ] },
  tpl: { title: '템플릿형 · 가게·병원·서비스', sections: [
    ['기본 정보', BASIC('상호(간판 이름)')],
    ['가게 정보', [
      ['industry', '업종', 'text', true, '예: 치과, 카페, 인테리어'],
      ['address', '주소', 'text', false, ''],
      ['hours', '영업시간·휴무일', 'text', false, '예: 평일 9~18시, 일요일 휴무'],
      ['services', '대표 메뉴·서비스와 가격', 'textarea', false, '한 줄에 하나씩. 가격은 공개할 것만'],
      ['strengths', '자랑하고 싶은 점', 'textarea', false, ''],
      ['booking', '예약 받는 방법', 'select:사이트에서 직접|네이버 예약 연결|전화만|필요 없음', false, ''],
    ]],
    ['그 밖에', [['bizInfo', '사업자 정보', 'textarea', false, '상호·대표자·사업자등록번호. 모르면 나중에 알려 주셔도 돼요'], ...COMMON_TAIL]],
  ] },
  biz: { title: '기업형 · 회사 홈페이지', sections: [
    ['기본 정보', BASIC('회사 이름')],
    ['회사 정보', [
      ['industry', '주력 사업', 'text', true, '예: 정밀 가공 부품 제조'],
      ['about', '회사 소개', 'textarea', false, '인사말, 설립 연도, 비전 등 있는 만큼'],
      ['products', '제품·서비스', 'textarea', false, '한 줄에 하나씩'],
      ['history', '연혁·인증·납품 실적', 'textarea', false, ''],
      ['menus', '원하는 메뉴 구성', 'text', false, '예: 회사소개, 제품, 실적, 고객지원, 오시는 길'],
      ['boards', '필요한 게시판', 'text', false, '예: 공지, 자료실, 채용'],
      ['address', '주소', 'text', false, ''],
      ['english', '영문 페이지', 'select:필요 없음|필요(따로 견적)', false, ''],
    ]],
    ['그 밖에', [['bizInfo', '사업자 정보', 'textarea', false, '상호·대표자·사업자등록번호. 모르면 나중에 알려 주셔도 돼요'], ...COMMON_TAIL]],
  ] },
  gw: { title: '맞춤 그룹웨어 · 사내 업무 시스템', sections: [
    ['기본 정보', BASIC('회사명')],
    ['회사 규모', [
      ['staff', '쓸 직원 수', 'select:10명 이하|10~30명|30~100명|100명 넘음', true, ''],
      ['depts', '부서·팀 구성', 'textarea', false, '예: 영업팀, 운영팀, 관리팀 / 현장 기사 따로'],
    ]],
    ['필요한 기능', [
      ['boards', '업무게시판', 'textarea', true, '예: 공지, 업무 보고, 결재·품의, 자료실, 일정, 차량·배차 일지'],
      ['talk', '사내톡(직원 메신저)', 'select:필요해요|없어도 돼요|모르겠어요', false, ''],
      ['letter', '사내레터·쪽지', 'select:필요해요|없어도 돼요|모르겠어요', false, ''],
      ['mail', '회사 도메인 이메일', 'text', false, '예: 회사도메인.co.kr 로 직원 메일 / 지금 쓰는 메일 서비스'],
      ['nowTools', '지금 쓰는 프로그램', 'text', false, '예: 카톡 단톡방, 엑셀, 네이버웍스'],
    ]],
    ['그 밖에', [['bizInfo', '사업자 정보', 'textarea', false, '상호·대표자·사업자등록번호. 모르면 나중에 알려 주셔도 돼요'], ...COMMON_TAIL]],
  ] },
  shop: { title: '쇼핑몰형 · 온라인 매장', sections: [
    ['기본 정보', BASIC('쇼핑몰 이름')],
    ['판매 정보', [
      ['items', '파는 상품', 'text', true, '예: 수제 반찬, 여성 의류'],
      ['productCount', '처음 올릴 상품 수', 'select:10개 이하|10~30개|30~50개|50개 넘음', false, ''],
      ['categories', '상품 분류', 'text', false, '예: 반찬, 국·찌개, 세트'],
      ['shipping', '배송·교환·환불 안내', 'textarea', false, '배송비, 출고일, 교환 조건'],
      ['pg', '카드 결제(PG) 가입', 'select:가입했어요|아직이에요(도와 드려요)|모르겠어요', false, ''],
    ]],
    ['그 밖에', [['bizInfo', '사업자·통신판매업 정보', 'textarea', false, '사업자등록번호, 통신판매업 신고번호. 모르면 나중에 알려 주셔도 돼요'], ...COMMON_TAIL]],
  ] },
};
const formOf = (plan) => PLAN_FORMS[plan] || PLAN_FORMS.tpl;
const fieldsOf = (plan) => formOf(plan).sections.flatMap(([, fs]) => fs);
const MAX_FILES = 40;
const MAX_UPLOAD = 9 * 1024 * 1024; // 요청 본문(base64) 기준. 사진은 브라우저에서 줄여 보내서 보통 0.5MB 안팎

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
const clean = (v) => String(v ?? '').trim().slice(0, 5000);
const byToken = (env, token) => env.LEADS.prepare('SELECT * FROM orders WHERE token = ?').bind(token).first();
const briefOf = (env, orderId) => env.LEADS.prepare('SELECT * FROM briefs WHERE order_id = ?').bind(orderId).first();
const fmtPhone = (d) => (d.length === 11 ? d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3') : d.length === 10 ? d.replace(/(\d{2,3})(\d{3,4})(\d{4})/, '$1-$2-$3') : d);

const page = (title, body, script = '') => new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · 비즈헬프 웹솔루션</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>
:root{--ink:#18191b;--sub:#5f646d;--line:#e4e6ea;--bg:#f7f7f8;--accent:#ff4a1f;--req:#c02a12;--ok:#0a7a3d}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Pretendard,system-ui,sans-serif;word-break:keep-all}
main{max-width:640px;margin:0 auto;padding:28px 16px 80px}a{color:inherit}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;font-size:14px}.top b{font-size:16px}
h1{font-size:25px;line-height:1.3;margin:0 0 6px;letter-spacing:-.02em}h2{font-size:17px;margin:0 0 14px}.lead{color:var(--sub);margin:0 0 18px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:14px}
.field{margin-bottom:14px}.field:last-child{margin-bottom:0}label{display:block;font-weight:600;font-size:15px;margin-bottom:6px}
.tag{display:inline-block;font-size:12px;font-weight:700;border-radius:6px;padding:1px 7px;margin-left:6px;vertical-align:1px;color:var(--req);background:#fdecec}
.hint{font-size:13px;color:var(--sub);margin:4px 0 0}
input,textarea,select{width:100%;font:inherit;color:inherit;border:1px solid #9aa0a8;border-radius:10px;padding:11px 12px;background:#fff;min-height:48px}
textarea{min-height:84px;resize:vertical}input:focus,textarea:focus,select:focus{outline:2px solid var(--ink);outline-offset:-1px}
.invalid{border-color:var(--req);box-shadow:0 0 0 2px #fdecec}
.consent{display:flex;gap:10px;align-items:flex-start;font-size:14px;color:var(--sub);font-weight:400}.consent input{width:20px;height:20px;min-height:0;margin-top:3px;flex:none}
.hp{position:absolute;left:-9999px}
button,.btn{display:block;width:100%;text-align:center;font:inherit;font-weight:700;font-size:17px;padding:15px;border:0;border-radius:12px;background:var(--ink);color:#fff;cursor:pointer;text-decoration:none;margin-top:8px}
button:disabled{opacity:.6;cursor:wait}.msg{margin-top:12px;font-size:14px;color:var(--req);min-height:1em}
.up{background:#fff;color:var(--ink);border:1.5px dashed #9aa0a8;font-size:16px}.files{list-style:none;margin:10px 0 0;padding:0;font-size:14px}
.files li{display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)}.files img{width:44px;height:44px;object-fit:cover;border-radius:8px;background:#eee;flex:none}
.files .st{margin-left:auto;color:var(--sub);white-space:nowrap}.files .st.ok{color:var(--ok)}.files .st.no{color:var(--req)}
.pay{border-color:#f3c2b8;background:#fff8f6}.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line);font-size:15px}.row:last-child{border:0}.row span{color:var(--sub);flex:none}
.copy{display:inline-block;width:auto;margin:0 0 0 8px;font-size:13px;padding:3px 10px;border:1px solid var(--line);border-radius:999px;background:#fff;color:var(--ink);font-weight:600}
.done{text-align:center;padding:36px 8px}.done h2{font-size:22px;margin-bottom:10px}.done ol{text-align:left;display:inline-block;margin:12px auto 0;padding-left:22px;color:var(--sub)}
.kv{margin:0 0 10px}.kv b{display:block;font-size:13px;color:var(--sub);font-weight:600}.kv p{margin:2px 0 0;white-space:pre-wrap}
pre{white-space:pre-wrap;font:14px/1.55 ui-monospace,Consolas,monospace;background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px;max-height:70vh;overflow:auto}
footer{font-size:12px;color:var(--sub);margin-top:28px;line-height:1.7}
</style></head><body><main id="app"><div class="top"><b><a href="/" style="text-decoration:none">비즈헬프 웹솔루션</a></b><a href="/#faq">자주 묻는 질문</a></div>${body}
<footer>운영 애드블스 · 대표 박서희 · 사업자등록번호 479-93-02093<br><a href="/terms">이용약관</a> · <a href="/privacy">개인정보처리방침</a></footer></main><script>${script}</script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

const payState = (o) => (o.status === 'paid' ? `결제 ${won(o.amount)}원 확인(${o.paid_at || ''})` : `입금 확인 전 · 결제 금액 ${won(o.amount)}원 · 입금자명 ${o.depositor || '-'}`);
const dataLines = (plan, data) => fieldsOf(plan).filter(([k]) => clean(data[k])).map(([k, label]) => `- ${label}: ${clean(data[k]).replace(/\n/g, '\n  ')}`);
const fileLines = (files) => (files || []).map((f) => `- ${f.name}: ${f.url}`);

/* ---------- 작업지시서 본문 ---------- */
export function buildBrief(o, data) {
  const v = (k) => clean(data[k]);
  const ref = v('reference');
  const own = /m\.bizhelp\.kr\/templates\//.test(ref);
  const site = v('name') + (v('domain') ? ' / ' + v('domain') : ' / 무료 주소 <영문 업체명>.bizhelp.kr 배정');
  const files = data.files || [];
  return [
    `${ref || '고른 템플릿(없으면 업종에 맞는 템플릿)'} 을(를) 참고해서 ${site} 을(를) ${formOf(o.plan).title.split(' · ')[0]}으로 새로 만들어줘.`,
    '',
    '■ 주문',
    `- 주문번호 ${o.id} · ${o.plan_name} · ${payState(o)} · 고객 ${o.name} ${fmtPhone(String(o.phone))} ${o.email || ''}`.trim(),
    ...(o.place ? [`- 주문할 때 적은 네이버 플레이스/상호: ${o.place} (링크면 주소·영업시간·사진을 참고)`] : []),
    '',
    '■ 고객이 적은 내용',
    ...dataLines(o.plan, data),
    '',
    '■ 고객이 올린 사진·파일 (구글 드라이브 주문 폴더)',
    ...(files.length ? fileLines(files) : ['- 없음: 업종에 맞게 한국인 모델·한국 장소 사진을 생성하고 보고에 적음']),
    '',
    '■ 목표',
    '- 디자인·레이아웃·화면 구성·기능을 참고 템플릿과 같은 수준으로 만든다.',
    own ? '- 비즈헬프 자체 템플릿이라 코드를 고쳐 써도 된다. 사진과 문구는 이 업체 내용으로 바꾼다.' : '- 다른 사이트를 참고했다면 코드, 사진, 문구, 로고는 가져오지 않고 새로 만든다.',
    '- 비어 있는 항목은 업종에 맞게 채우되 (추정)으로 표시하고, 확인할 것 목록을 고객 질문으로 정리한다.',
    '- 사업자 정보가 있으면 바닥글에 넣고, 문의 폼에는 개인정보 수집 동의를 넣는다.',
    '',
    '■ 기술·완료 기준',
    '- GitHub + Cloudflare(정적은 Astro, 관리자가 필요하면 EmDash). 폼은 Workers + D1 저장, 접수 알림 연결.',
    '- PC 1440·모바일 360에서 템플릿과 나란히 캡처해 비교, 가로 넘침 없음, SEO·OG 이미지·공유 버튼.',
    '- 배포 주소와 비교 캡처를 보고한다.',
  ].join('\n');
}

/* ---------- 의뢰서 작성 화면 ---------- */
function depositCard(o) {
  if (o.status === 'paid' || o.method !== 'bank') return '';
  return `<div class="card pay"><b>${o.plan === 'sian' || o.plan === 'sian_dom' || o.plan === 'pro' || o.plan === 'landing' ? '결제 금액 입금 안내' : '착수금 입금 안내'}</b><p class="hint" style="margin:2px 0 8px">입금 확인 전이어도 의뢰서를 먼저 보내 주세요. 입금이 확인되면 바로 제작을 시작해요.</p>
<div class="row"><span>계좌</span><b>${BANK.name} ${BANK.number}<button type="button" class="copy" data-c="${BANK.number.replace(/-/g, '')}">복사</button></b></div>
<div class="row"><span>예금주</span><b>${BANK.holder}</b></div>
<div class="row"><span>입금액</span><b>${won(o.amount)}원</b></div>
<div class="row"><span>입금자명</span><b>${esc(o.depositor)}<button type="button" class="copy" data-c="${esc(o.depositor)}">복사</button></b></div>
<p class="hint">${depositNote(o)}</p></div>`;
}

function formPage(o, templates, prev, sample = false) {
  const form = formOf(o.plan);
  const tpl = templates.find((t) => t.slug === o.tpl);
  // 결제 전 3칸 주문(2026-12-17~): 플레이스 링크는 블로그·스토어 주소 칸에, 임시 이름(고객+번호 4자리)은 비워 둔다
  const placeUrl = /^https?:\/\//i.test(String(o.place || '')) ? String(o.place) : '';
  const pre = { name: /^고객\d{4}$/.test(o.name || '') ? '' : o.name, phone: fmtPhone(String(o.phone || '')), email: o.email || '', reference: tpl ? `https://m.bizhelp.kr/templates/${tpl.slug}/` : '', ...(placeUrl ? { sns: placeUrl } : {}), ...(prev ? JSON.parse(prev.data) : {}) };
  let body = '';
  for (const [sec, fields] of form.sections) {
    body += `<div class="card"><h2>${esc(sec)}</h2>`;
    for (const [key, label, type, req, hint] of fields) {
      const id = `f_${key}`;
      const val = esc(pre[key] || '');
      let input;
      if (type === 'textarea') input = `<textarea id="${id}" name="${key}">${val}</textarea>`;
      else if (type.startsWith('select:')) input = `<select id="${id}" name="${key}"><option value="">선택 안 함</option>${type.slice(7).split('|').map((x) => `<option${pre[key] === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
      else input = `<input id="${id}" name="${key}" type="${type}" value="${val}"${type === 'tel' ? ' inputmode="tel" autocomplete="tel"' : type === 'email' ? ' autocomplete="email"' : ''}>`;
      body += `<div class="field"><label for="${id}">${esc(label)}${req ? '<span class="tag">필수</span>' : ''}</label>${input}${hint ? `<p class="hint">${esc(hint)}</p>` : ''}</div>`;
    }
    body += '</div>';
  }
  const req = JSON.stringify(fieldsOf(o.plan).filter((f) => f[3]).map((f) => [f[0], f[1]]));
  const files = (prev && JSON.parse(prev.data).files) || [];
  return page('제작 의뢰서', `
<h1>${prev ? '의뢰서 고치기' : '홈페이지 제작 의뢰서'}</h1>
${sample ? `<div class="card pay"><b>미리보기 화면이에요</b><p class="hint" style="margin:2px 0 0">실제 주문하면 이 의뢰서가 열려요. 여기서는 보내기·사진 올리기가 동작하지 않아요. 다른 종류: ${Object.entries(PLAN_FORMS).map(([k, f]) => `<a href="/request/sample/${k}">${esc(f.title.split(' · ')[0])}</a>`).join(' · ')}</p></div>` : ''}
<p class="lead">${sample ? '' : `${esc(o.name)}님, 주문 ${o.id}번 · `}<b>${esc(form.title)}</b>. <span style="color:var(--req)">필수</span> 표시만 채우면 보낼 수 있어요. 나머지는 아는 만큼만 적어 주세요.</p>
${depositCard(o)}
<form id="f" novalidate>${body}
<div class="card"><h2>사진·로고</h2><p class="hint" style="margin:0 0 10px">가게·제품·프로필 사진, 로고를 골라 올리세요. 누르면 바로 올라가요(사진은 자동으로 줄여서 보내요, PDF도 돼요).</p>
<input type="file" id="up" accept="image/*,application/pdf" multiple hidden><button type="button" class="up" id="upb">사진 올리기</button><ul class="files" id="fl"></ul></div>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<div class="card"><label class="consent"><input type="checkbox" name="consent"${prev ? ' checked' : ''}><span>홈페이지 제작을 위해 입력한 정보와 올린 사진을 수집·이용하는 데 동의해요. 제작 완료 후 1년간 보관하고 삭제해요.</span></label></div>
<button type="submit" id="btn"${sample ? ' disabled' : ''}>${sample ? '미리보기에서는 보낼 수 없어요' : prev ? '고친 내용 보내기' : '의뢰서 보내기'}</button><p class="msg" id="msg" role="alert"></p></form>`, `
const F=document.getElementById('f'),B=document.getElementById('btn'),M=document.getElementById('msg'),T=${JSON.stringify(o.token)},REQ=${req},K='brief2:'+T,PAID=${o.status === 'paid'};
let FILES=${JSON.stringify(files)};
document.querySelectorAll('.copy').forEach(b=>b.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(b.dataset.c).then(()=>{b.textContent='복사됨';setTimeout(()=>b.textContent='복사',1500)})});
const save=()=>{try{const s={};[...F.elements].forEach(el=>{if(el.name&&el.type!=='checkbox'&&el.name!=='website')s[el.name]=el.value});s.files=FILES;localStorage.setItem(K,JSON.stringify(s))}catch(e){}};
try{const d=JSON.parse(localStorage.getItem(K)||'{}');for(const k in d){const el=F.elements[k];if(el&&!el.value)el.value=d[k]}if(Array.isArray(d.files)&&d.files.length>FILES.length)FILES=d.files}catch(e){}
const FL=document.getElementById('fl');
const row=(name,thumb)=>{const li=document.createElement('li');li.innerHTML=(thumb?'<img alt="">':'<img alt="" style="visibility:hidden">')+'<span></span><span class="st">올리는 중...</span>';if(thumb)li.querySelector('img').src=thumb;li.children[1].textContent=name;FL.appendChild(li);return li};
FILES.forEach(f=>{const li=row(f.name);li.querySelector('.st').textContent='올림';li.querySelector('.st').className='st ok'});
const shrink=f=>new Promise(res=>{if(!/^image\\/(jpeg|png|webp|heic|heif)$/.test(f.type)){res(f);return}const i=new Image();i.onload=()=>{const m=1600,s=Math.min(1,m/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*s);c.height=Math.round(i.height*s);c.getContext('2d').drawImage(i,0,0,c.width,c.height);c.toBlob(b=>res(b?new File([b],f.name.replace(/\\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}):f),'image/jpeg',.85)};i.onerror=()=>res(f);i.src=URL.createObjectURL(f)});
const b64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(b)});
document.getElementById('upb').onclick=()=>document.getElementById('up').click();
document.getElementById('up').onchange=async e=>{for(const f0 of [...e.target.files]){const li=row(f0.name,/^image\\//.test(f0.type)?URL.createObjectURL(f0):'');const st=li.querySelector('.st');
try{const f=await shrink(f0);if(f.size>6.5*1024*1024)throw new Error('파일이 너무 커요(6MB까지)');
const r=await fetch('/api/request/'+T+'/upload',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:f.name,type:f.type||'application/octet-stream',data:await b64(f)})});
const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'올리지 못했어요');FILES.push({name:j.name||f.name,url:j.url});save();st.textContent='올림';st.className='st ok'}
catch(x){st.textContent=x.message;st.className='st no'}}e.target.value=''};
F.addEventListener('input',save);
F.addEventListener('submit',async e=>{e.preventDefault();M.textContent='';
const d={};[...F.elements].forEach(el=>{if(el.name)d[el.name]=el.type==='checkbox'?el.checked:el.value});d.files=FILES;
[...F.querySelectorAll('.invalid')].forEach(el=>el.classList.remove('invalid'));
const miss=REQ.filter(([k])=>!String(d[k]||'').trim());
if(miss.length){miss.forEach(([k])=>F.elements[k].classList.add('invalid'));M.textContent='필수 항목을 채워 주세요: '+miss.map(m=>m[1]).join(', ');F.elements[miss[0][0]].focus();return}
if(!d.consent){M.textContent='개인정보 수집·이용에 동의해 주세요.';return}
B.disabled=true;B.textContent='보내는 중...';
try{const r=await fetch('/api/request/'+T,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});const j=await r.json().catch(()=>({}));
if(!r.ok)throw new Error(j.error||'보내지 못했어요. 잠시 뒤 다시 눌러 주세요.');try{localStorage.removeItem(K)}catch(e){}
document.getElementById('app').innerHTML='<div class="done"><h2>의뢰서를 받았어요</h2><p>'+(PAID?'보내 주신 내용으로 제작을 시작할게요.':'입금이 확인되면 바로 제작을 시작할게요.')+'</p><ol><li>내용을 확인하고 7일 안에 초안 주소를 보내 드려요.</li><li>사진을 더 보내고 싶으면 이 화면 주소를 다시 열어 고치고 다시 보내 주세요.</li><li>초안을 보시고 고칠 곳을 알려 주시면 두 번까지 비용 없이 고쳐요.</li></ol><p style="margin-top:20px"><a class="btn" href="'+location.pathname+'">내용 다시 보기·고치기</a></p></div>';scrollTo(0,0)}
catch(x){M.textContent=x.message;B.disabled=false;B.textContent='의뢰서 보내기'}});
F.addEventListener('input',()=>{if(M.textContent)M.textContent=''});`);
}

async function submit(request, env, url, o, ctx) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  if (o.status === 'canceled') return json({ error: '취소된 주문이에요.' }, 403);
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object') return json({ error: '요청 형식을 확인해 주세요.' }, 400);
  if (b.website) return json({ ok: true }); // 봇용 숨김 칸
  if (b.consent !== true) return json({ error: '개인정보 수집·이용에 동의해 주세요.' }, 400);
  const fields = fieldsOf(o.plan);
  const missing = fields.filter((f) => f[3] && !clean(b[f[0]])).map((f) => f[1]);
  if (missing.length) return json({ error: '필수 항목을 채워 주세요: ' + missing.join(', ') }, 400);
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `brief:${request.headers.get('cf-connecting-ip') || 'x'}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const data = Object.fromEntries(fields.map((f) => [f[0], clean(b[f[0]])]));
  data.plan = o.plan;
  data.files = (Array.isArray(b.files) ? b.files : []).slice(0, MAX_FILES).map((f) => ({ name: clean(f?.name).slice(0, 120), url: clean(f?.url).slice(0, 300) })).filter((f) => /^https:\/\/drive\.google\.com\//.test(f.url));
  const brief = buildBrief(o, data);
  const prev = await briefOf(env, o.id);
  await env.LEADS.prepare('INSERT INTO briefs (order_id, data, brief) VALUES (?, ?, ?) ON CONFLICT(order_id) DO UPDATE SET data = excluded.data, brief = excluded.brief, created_at = datetime(\'now\')')
    .bind(o.id, JSON.stringify(data), brief).run();
  const job = toDrive(env, o, data, brief, Boolean(prev));
  ctx ? ctx.waitUntil(job) : await job; // 구글 쪽은 10초 넘게 걸려 응답 뒤에 보낸다
  return json({ ok: true });
}

// 사진 1장: Apps Script가 구글 드라이브 주문 폴더에 저장하고 주소를 돌려준다
async function upload(request, env, url, o) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  if (o.status === 'canceled') return json({ error: '취소된 주문이에요.' }, 403);
  if (!env.FORM_URL || !env.FORM_SECRET) return json({ error: '사진 올리기를 준비 중이에요.' }, 503);
  if (Number(request.headers.get('content-length') || 0) > MAX_UPLOAD) return json({ error: '파일이 너무 커요(6MB까지)' }, 413);
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `up:${o.id}` });
    if (!success) return json({ error: '잠시 뒤 다시 올려 주세요.' }, 429);
  }
  const b = await request.json().catch(() => null);
  const type = clean(b?.type);
  if (!b || typeof b.data !== 'string' || b.data.length > MAX_UPLOAD) return json({ error: '파일을 읽지 못했어요.' }, 400);
  if (!/^(image\/(jpeg|png|webp|gif|heic|heif)|application\/pdf)$/.test(type)) return json({ error: '사진이나 PDF만 올릴 수 있어요.' }, 400);
  try {
    const r = await fetch(env.FORM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.FORM_SECRET, action: 'upload', lead: String(o.id), customer: o.name, name: clean(b.name).slice(0, 120) || 'photo', type, data: b.data }) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) return json({ error: j.error === 'too many' ? `사진은 ${MAX_FILES}장까지 올릴 수 있어요.` : '올리지 못했어요. 다시 눌러 주세요.' }, 502);
    return json({ ok: true, name: j.name, url: j.url });
  } catch {
    return json({ error: '올리지 못했어요. 다시 눌러 주세요.' }, 502);
  }
}

// FORM_URL(Apps Script)이 있으면 구글 시트·드라이브 폴더·운영자 Gmail까지. 실패해도 접수는 D1에 남고 관리 목록에 오류가 보인다
async function toDrive(env, o, data, brief, edited) {
  if (!env.FORM_URL || !env.FORM_SECRET) return;
  let err = null;
  try {
    const summary = [`상품: ${o.plan_name}`, `결제: ${payState(o)}`, ...dataLines(o.plan, data), ...(data.files.length ? ['', '[사진·파일]', ...fileLines(data.files)] : [])].join('\n');
    const r = await fetch(env.FORM_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.FORM_SECRET, action: 'submit', lead: String(o.id), plan: o.plan_name, paid: o.status === 'paid', edited, data, summary, brief }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) err = j.error || `HTTP ${r.status}`;
  } catch (e) {
    err = e.message;
  }
  await env.LEADS.prepare('UPDATE orders SET invite_error = ? WHERE id = ?').bind(err ? `드라이브 저장 실패: ${String(err).slice(0, 250)}` : null, o.id).run();
}

async function adminAuthed(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`m-bizhelp-admin:${env.ADMIN_PASSWORD}`));
  const tk = [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return (request.headers.get('cookie') || '').split(/;\s*/).includes(`mba=${tk}`);
}

function adminBriefPage(o, b) {
  const data = JSON.parse(b.data);
  let body = `<div class="card"><h2>주문 ${o.id} · ${esc(o.plan_name)}</h2>
<div class="row"><span>고객</span><b>${esc(o.name)} · ${esc(fmtPhone(String(o.phone)))} · ${esc(o.email)}</b></div>
<div class="row"><span>결제</span><b>${esc(payState(o))}</b></div>
<div class="row"><span>의뢰서</span><b>${esc(b.created_at)} (UTC)</b></div></div>
<div class="card"><h2>작업지시서</h2><button type="button" class="copy" id="cp">복사</button><pre id="brief">${esc(b.brief)}</pre></div>`;
  for (const [sec, fields] of formOf(data.plan || o.plan).sections) {
    const rows = fields.filter(([k]) => data[k]).map(([k, label]) => `<div class="kv"><b>${esc(label)}</b><p>${esc(data[k])}</p></div>`).join('');
    if (rows) body += `<div class="card"><h2>${esc(sec)}</h2>${rows}</div>`;
  }
  if ((data.files || []).length) body += `<div class="card"><h2>사진·파일 ${data.files.length}개</h2>${data.files.map((f) => `<div class="kv"><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a></div>`).join('')}</div>`;
  return page(`의뢰서 ${o.id}`, `<p class="top" style="margin:0 0 14px"><a href="/admin">← 주문 관리</a></p><h1>제작 의뢰서</h1>${body}`,
    `document.getElementById('cp').onclick=()=>navigator.clipboard.writeText(document.getElementById('brief').textContent).then(()=>{const b=document.getElementById('cp');b.textContent='복사됨';setTimeout(()=>b.textContent='복사',1500)});`);
}

/* ---------- 라우팅 ---------- */
export async function briefRoutes(request, env, url, templates, ctx) {
  const p = url.pathname;
  // 주문 없이 의뢰서 4종 미리보기(상담·홍보용). 보내기·업로드는 막힌다
  const sm = p.match(/^\/request\/sample\/(one|tpl|biz|shop|gw)$/);
  if (sm) {
    const plan = sm[1];
    const price = { one: 290000, tpl: 390000, biz: 690000, shop: 990000, gw: 3000000 }[plan];
    return formPage({ id: 0, token: 'sample', plan, plan_name: formOf(plan).title, name: '', phone: '', email: '', status: 'pending', method: 'bank', amount: price / 2, depositor: '홍길동1234' }, templates, null, true);
  }
  let m = p.match(/^\/(request|api\/request)\/([0-9a-f-]{36})(\/upload)?$/);
  if (m) {
    const o = await byToken(env, m[2]);
    if (!o) return m[1] === 'request' ? page('주문 없음', '<h1>주문을 찾을 수 없어요</h1><p class="lead">주소를 다시 확인해 주세요.</p>') : json({ error: 'not found' }, 404);
    if (m[1] === 'api/request') {
      if (request.method !== 'POST') return json({ error: '허용되지 않은 요청이에요.' }, 405);
      return m[3] ? upload(request, env, url, o) : submit(request, env, url, o, ctx);
    }
    if (m[3]) return null;
    if (o.status === 'canceled') return page('주문 취소', `<h1>취소된 주문이에요</h1><p class="lead">다시 진행하시려면 <a href="/order">주문 화면</a>에서 새로 신청해 주세요.</p>`);
    return formPage(o, templates, await briefOf(env, o.id));
  }
  m = p.match(/^\/admin\/brief\/(\d+)$/);
  if (m) {
    if (!(await adminAuthed(request, env))) return new Response(null, { status: 303, headers: { location: '/admin' } });
    const o = await env.LEADS.prepare('SELECT * FROM orders WHERE id = ?').bind(Number(m[1])).first();
    const b = o && await briefOf(env, o.id);
    if (!b) return page('의뢰서 없음', '<h1>아직 접수된 의뢰서가 없어요</h1><p class="lead"><a href="/admin">주문 관리로</a></p>');
    return adminBriefPage(o, b);
  }
  return null;
}
