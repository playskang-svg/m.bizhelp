// 제작 의뢰서(내장): 결제가 확인된 주문이 /request/<token>에서 작성 → D1 briefs 저장 → /admin/brief/<주문번호>에서 작업지시서를 복사한다.
// 구글 Apps Script 폼(FORM_URL)을 설정하면 orders.js가 그쪽 링크를 쓰고 이 화면은 쓰이지 않는다. 항목은 C:\Window_DEV\request-form\Code.gs와 같다.

// [섹션, 키, 라벨, 입력형식, 필수('req' | 'cond' | ''), 안내]
export const FIELDS = [
  ['1. 기본정보 · 업체', 'name', '상호(간판 이름)', 'text', 'req', ''],
  ['1. 기본정보 · 업체', 'industry', '업종', 'text', 'req', '예: 치과, 인테리어, 카페'],
  ['1. 기본정보 · 업체', 'address', '방문 주소', 'text', 'req', '도로명 + 건물명·층·호수'],
  ['1. 기본정보 · 업체', 'mapLink', '네이버 플레이스 또는 카카오맵 공유 링크', 'text', '', ''],
  ['1. 기본정보 · 업체', 'hours', '영업시간', 'text', 'req', '예: 평일 09:00~18:00, 토 09:00~13:00'],
  ['1. 기본정보 · 업체', 'lunch', '점심시간', 'text', '', ''],
  ['1. 기본정보 · 업체', 'holiday', '휴무일', 'text', 'req', ''],
  ['1. 기본정보 · 업체', 'transit', '교통 안내', 'text', '', '가까운 역·출구, 버스'],
  ['1. 기본정보 · 업체', 'parking', '주차 안내', 'text', '', '위치, 무료 시간'],

  ['1. 기본정보 · 사업자 정보', 'bizName', '사업자등록증상 상호', 'text', 'req', ''],
  ['1. 기본정보 · 사업자 정보', 'ceo', '대표자명', 'text', 'req', ''],
  ['1. 기본정보 · 사업자 정보', 'bizNo', '사업자등록번호', 'text', 'req', '000-00-00000'],
  ['1. 기본정보 · 사업자 정보', 'bizAddress', '사업장 주소', 'text', 'req', '방문 주소와 같으면 "동일"'],
  ['1. 기본정보 · 사업자 정보', 'ecommerceNo', '통신판매업 신고번호', 'text', 'cond', '온라인 판매·결제가 있으면'],
  ['1. 기본정보 · 사업자 정보', 'privacyOfficer', '개인정보 보호책임자 이름/연락처', 'text', 'req', '상담 폼으로 연락처를 받기 때문에 필요해요'],

  ['1. 기본정보 · 연락처', 'phone', '대표 전화', 'tel', 'req', ''],
  ['1. 기본정보 · 연락처', 'mobile', '휴대폰', 'tel', '', '문자 문의를 받을 경우'],
  ['1. 기본정보 · 연락처', 'email', '이메일', 'email', 'req', ''],
  ['1. 기본정보 · 연락처', 'fax', '팩스', 'text', '', ''],
  ['1. 기본정보 · 연락처', 'kakao', '카카오톡 채널', 'text', '', ''],

  ['1. 기본정보 · SNS·외부 채널', 'blog', '네이버 블로그', 'text', '', ''],
  ['1. 기본정보 · SNS·외부 채널', 'instagram', '인스타그램', 'text', '', ''],
  ['1. 기본정보 · SNS·외부 채널', 'youtube', '유튜브', 'text', '', ''],
  ['1. 기본정보 · SNS·외부 채널', 'otherSns', '페이스북/스레드/틱톡', 'text', '', ''],
  ['1. 기본정보 · SNS·외부 채널', 'otherChannel', '네이버 예약/스마트스토어/기타', 'text', '', ''],
  ['1. 기본정보 · SNS·외부 채널', 'domain', '사용 중인 도메인', 'text', 'req', '없으면 "없음" (업체이름.bizhelp.kr 무료 주소를 드려요)'],

  ['2. 사업설명 · 소개', 'oneLine', '한 줄 소개', 'text', 'req', ''],
  ['2. 사업설명 · 소개', 'target', '주 고객', 'textarea', 'req', '누가, 어떤 고민으로 찾아오는지'],
  ['2. 사업설명 · 소개', 'strength1', '강점 1', 'text', 'req', ''],
  ['2. 사업설명 · 소개', 'strength2', '강점 2', 'text', '', ''],
  ['2. 사업설명 · 소개', 'strength3', '강점 3', 'text', '', ''],
  ['2. 사업설명 · 소개', 'career', '경력/자격/수상/언론 보도', 'textarea', '', ''],

  ['2. 사업설명 · 서비스 1', 's1Name', '이름', 'text', 'req', ''],
  ['2. 사업설명 · 서비스 1', 's1One', '한 줄 설명', 'text', 'req', ''],
  ['2. 사업설명 · 서비스 1', 's1Detail', '자세한 설명', 'textarea', 'req', '과정, 소요 시간, 특징'],
  ['2. 사업설명 · 서비스 1', 's1Price', '가격 공개 여부', 'text', 'req', '공개하면 가격도 적어 주세요'],
  ['2. 사업설명 · 서비스 1', 's1For', '이런 분께 추천', 'text', '', ''],
  ['2. 사업설명 · 서비스 2', 's2Name', '이름', 'text', '', ''],
  ['2. 사업설명 · 서비스 2', 's2One', '한 줄 설명', 'text', '', ''],
  ['2. 사업설명 · 서비스 2', 's2Detail', '자세한 설명', 'textarea', '', ''],
  ['2. 사업설명 · 서비스 2', 's2Price', '가격', 'text', '', ''],
  ['2. 사업설명 · 서비스 3', 's3Name', '이름', 'text', '', ''],
  ['2. 사업설명 · 서비스 3', 's3One', '한 줄 설명', 'text', '', ''],
  ['2. 사업설명 · 서비스 3', 's3Detail', '자세한 설명', 'textarea', '', ''],
  ['2. 사업설명 · 서비스 3', 's3Price', '가격', 'text', '', ''],
  ['2. 사업설명 · 서비스 더 있으면', 'moreServices', '추가 서비스·제품', 'textarea', '', '이름 / 설명 / 가격을 항목마다 적어 주세요'],

  ['2. 사업설명 · 포트폴리오·작업 사례', 'cases', '사례', 'textarea', '', '사례마다: 제목 / 무엇을 어떻게 했는지 / 날짜·지역 / 전후 사진 있음·없음'],
  ['2. 사업설명 · 대표·직원', 'staff', '대표·직원 소개', 'textarea', '', '사람마다: 이름 / 직책 / 경력'],
  ['2. 사업설명 · 기존 블로그 글', 'blogPosts', '블로그 글 주소 → 관련 서비스나 사례', 'textarea', '', '한 줄에 하나. 예) https://blog.naver.com/... → 임플란트'],
  ['2. 사업설명 · 고객 후기', 'reviews', '사이트에 올려도 되는 후기', 'textarea', '', ''],

  ['3. 특이사항', 'forbidden', '사이트에 쓰면 안 되는 표현·정보', 'textarea', '', ''],
  ['3. 특이사항', 'adRules', '업종 광고 규정', 'textarea', '', '알고 계신 제한 사항'],
  ['3. 특이사항', 'changes', '곧 바뀔 정보', 'textarea', '', '이전, 휴무 변경, 새 서비스'],
  ['3. 특이사항', 'confusing', '헷갈리기 쉬운 이름', 'text', '', '비슷한 업체, 지점 구분'],
  ['3. 특이사항', 'photoTerms', '사진 사용 조건', 'text', 'cond', '얼굴·전후 사진을 올리면: 동의 여부, 얼굴 가림 필요'],

  ['4. 요청사항', 'reference', '참고하고 싶은 사이트/템플릿 주소', 'textarea', 'req', ''],
  ['4. 요청사항', 'likes', '마음에 드는 부분', 'textarea', '', ''],
  ['4. 요청사항', 'changesWanted', '바꾸거나 빼고 싶은 부분', 'textarea', '', ''],
  ['4. 요청사항', 'colors', '원하는 색·느낌', 'text', '', ''],
  ['4. 요청사항', 'avoid', '피하고 싶은 느낌', 'text', '', ''],
  ['4. 요청사항', 'formItems', '상담 신청 폼에서 받을 항목', 'text', 'req', '예: 이름, 연락처, 문의 내용'],
  ['4. 요청사항', 'booking', '예약 방식', 'select:사이트에서 직접|네이버 예약|필요 없음', 'req', ''],
  ['4. 요청사항', 'alertTo', '상담 접수 알림 받을 곳', 'text', 'req', '이메일 주소 또는 카카오톡'],
  ['4. 요청사항', 'selfEdit', '오픈 후 직접 고치고 싶은 부분', 'text', '', '예: 공지, 사진, 가격, 사례 추가'],
  ['4. 요청사항', 'openDate', '오픈 희망일', 'date', '', ''],
];
const PHOTO_FOLDERS = '00_로고_자료, 01_외관, 02_입구_데스크, 03_내부전경, 04_상담_작업실, 05_장비_도구, 06_일하는모습, 07_대표_프로필, 08_단체사진, 09_서비스_제품, 10_포트폴리오_사례, 11_후기_인증';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
const clean = (v) => String(v ?? '').trim().slice(0, 5000);
const byToken = (env, token) => env.LEADS.prepare('SELECT * FROM orders WHERE token = ?').bind(token).first();
const briefOf = (env, orderId) => env.LEADS.prepare('SELECT * FROM briefs WHERE order_id = ?').bind(orderId).first();
const fmtPhone = (d) => (d.length === 11 ? d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3') : d.length === 10 ? d.replace(/(\d{2,3})(\d{3,4})(\d{4})/, '$1-$2-$3') : d);

const page = (title, body, script = '') => new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · 비즈헬프 홈페이지</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<style>
:root{--ink:#18191b;--sub:#5f646d;--line:#e4e6ea;--bg:#f7f7f8;--accent:#ff4a1f;--req:#c02a12;--cond:#a15c00}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Pretendard,system-ui,sans-serif;word-break:keep-all}
main{max-width:720px;margin:0 auto;padding:28px 16px 80px}a{color:inherit}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;font-size:14px}.top b{font-size:16px}
h1{font-size:26px;line-height:1.3;margin:0 0 6px;letter-spacing:-.02em}h2{font-size:17px;margin:0 0 14px}.lead{color:var(--sub);margin:0 0 20px}
.guide{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:18px;font-size:14px;color:var(--sub)}.guide b{color:var(--ink)}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:14px}
.field{margin-bottom:14px}.field:last-child{margin-bottom:0}label{display:block;font-weight:600;font-size:15px;margin-bottom:6px}
.tag{display:inline-block;font-size:12px;font-weight:700;border-radius:6px;padding:1px 7px;margin-right:6px;vertical-align:1px}
.tag.req{color:var(--req);background:#fdecec}.tag.cond{color:var(--cond);background:#fdf3e6}.tag.opt{color:var(--sub);background:#eef1f4}
.hint{font-size:13px;color:var(--sub);margin:4px 0 0}
input,textarea,select{width:100%;font:inherit;color:inherit;border:1px solid #9aa0a8;border-radius:10px;padding:11px 12px;background:#fff;min-height:48px}
textarea{min-height:96px;resize:vertical}input:focus,textarea:focus,select:focus{outline:2px solid var(--ink);outline-offset:-1px}
.invalid{border-color:var(--req);box-shadow:0 0 0 2px #fdecec}
.consent{display:flex;gap:10px;align-items:flex-start;font-size:14px;color:var(--sub)}.consent input{width:20px;height:20px;min-height:0;margin-top:3px}
.hp{position:absolute;left:-9999px}
button,.btn{display:block;width:100%;text-align:center;font:inherit;font-weight:700;font-size:17px;padding:15px;border:0;border-radius:12px;background:var(--ink);color:#fff;cursor:pointer;text-decoration:none;margin-top:8px}
.btn.accent{background:var(--accent)}button:disabled{opacity:.6;cursor:wait}.msg{margin-top:12px;font-size:14px;color:var(--req);min-height:1em}
.done{text-align:center;padding:48px 8px}.done h2{font-size:22px;margin-bottom:10px}.done ol{text-align:left;display:inline-block;margin:16px auto 0;padding-left:22px;color:var(--sub)}
.row{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line);font-size:15px}.row:last-child{border:0}.row span{color:var(--sub);flex:none}
.kv{margin:0 0 10px}.kv b{display:block;font-size:13px;color:var(--sub);font-weight:600}.kv p{margin:2px 0 0;white-space:pre-wrap}
pre{white-space:pre-wrap;font:14px/1.55 ui-monospace,Consolas,monospace;background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px;max-height:70vh;overflow:auto}
.copy{width:auto;display:inline-block;font-size:14px;padding:9px 14px;margin:0 0 10px}
footer{font-size:12px;color:var(--sub);margin-top:28px;line-height:1.7}
</style></head><body><main id="app"><div class="top"><b><a href="/" style="text-decoration:none">비즈헬프 홈페이지</a></b><a href="/#faq">자주 묻는 질문</a></div>${body}
<footer>운영 애드블스 · 대표 박서희 · 사업자등록번호 479-93-02093 · cosmos0302@kakao.com<br><a href="/privacy">개인정보 처리 안내</a></footer></main><script>${script}</script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

/* ---------- 작업지시서 본문 (request-form/Code.gs buildBrief_와 같은 구성) ---------- */
export function buildBrief(o, data) {
  const v = (k) => clean(data[k]);
  const ref = v('reference');
  const own = /m\.bizhelp\.kr\/templates\//.test(ref);
  const site = v('name') + (v('domain') && v('domain') !== '없음' ? ' / ' + v('domain') : ' / 도메인 없음(무료 주소 <영문 업체명>.bizhelp.kr 배정, 고객이 원하면 도메인 추천)');
  let last = '';
  const info = [];
  for (const f of FIELDS) {
    const val = v(f[1]);
    if (!val) continue;
    if (f[0] !== last) { info.push('', '[' + f[0] + ']'); last = f[0]; }
    info.push('- ' + f[2] + ': ' + val.replace(/\n/g, '\n  '));
  }
  const booking = v('booking') === '사이트에서 직접' ? '직접 만들기' : v('booking') === '네이버 예약' ? '네이버 예약 링크로 대신' : '필요 없음';
  return [
    ref + ' 을(를) 참고해서 ' + site + ' 을(를) 새로 만들어줘.',
    '',
    '■ 주문',
    `- 주문번호 ${o.id} · ${o.plan_name} · 착수금 ${Number(o.amount).toLocaleString('ko-KR')}원 (${o.paid_at || ''} 확인) · 고객 ${o.name} ${fmtPhone(String(o.phone))} ${o.email}`,
    '',
    '■ 목표',
    '- 디자인·레이아웃·화면 구성·기능을 거의 같은 수준으로 재현한다.',
    own
      ? '- 참고 템플릿은 비즈헬프 자체 템플릿(m.bizhelp.kr)이라 코드를 그대로 가져와 고쳐 써도 된다. 사진과 문구는 이 업체 내용으로 바꾼다.'
      : '- 코드, 사진, 문구, 로고는 하나도 가져오지 않고 전부 새로 만든다.',
    '',
    '■ 사이트 정보 (고객 제공 자료)',
    `- 자료 폴더(사진): 구글 드라이브 고객사이트/${v('name')} — 운영자가 만들어 고객에게 공유(하위 폴더 ${PHOTO_FOLDERS})`,
    '  - 서비스는 09_서비스_제품/서비스이름, 사례는 10_포트폴리오_사례/사례이름 하위 폴더 하나가 카드 하나',
    '  - 글에 적힌 "사진: 폴더경로"대로 짝지어 배치',
  ].concat(info, [
    '',
    '- 지도',
    '  - 방문 주소: ' + (v('address') || '(없음)') + (v('mapLink') ? ' / 지도 링크: ' + v('mapLink') : ''),
    '  - 지도 섹션에 표시하고 길찾기 버튼 연결. 사업자 주소와 다르면 방문 주소 기준',
    '- 기존 블로그 글은 서비스·사례에 "관련 글" 링크, 홈에 최신 글 카드. 본문 복사 금지, 문장은 새로 씀',
    '- 처리 규칙',
    '  - 고객 글을 그대로 옮기고, 추측한 값은 (추정)으로 표시',
    '  - 글은 있는데 사진이 없거나, 사진은 있는데 글이 없으면 목록으로 질문',
    '  - 색이 없으면 템플릿과 비슷한 톤으로 하되 색상값은 새로 정함',
    '  - 사진이 없는 컷은 한국인 모델·한국 장소로 생성하고 보고에 적음',
    '  - 바닥글에 사업자 표기를 넣고, 상담 폼에는 개인정보처리방침과 수집 동의를 넣음',
    '',
    '■ 기술',
    '- GitHub 저장소 + Cloudflare (정적 페이지는 Astro, 관리자가 필요하면 EmDash)',
    '- 폼은 Workers + D1에 저장하고 접수되면 ' + (v('alertTo') || '운영자') + '(으)로 알림',
    '- 예약: ' + booking,
    '',
    '■ 작업 순서',
    '1. ego-browser로 템플릿의 홈과 모든 서브페이지를 PC(1440)와 모바일(360) 폭으로 캡처한다.',
    '2. 섹션별 목록표를 만든다. 순서, 레이아웃, 간격, 글자 크기, 애니메이션, 기능을 적는다.',
    '   → 나한테 보여주고 확인받은 뒤 진행한다.',
    '3. 같은 구조로 새로 구현한다.',
    '   - 사진은 자료 폴더 사진을 먼저 쓰고, 없는 컷만 한국인 모델과 한국 장소로 새로 생성한다.',
    '   - 문구는 이 업체 정보로 새로 쓴다.',
    '4. 템플릿과 새 사이트를 같은 폭으로 나란히 캡처해 비교하고, 다른 부분을 고친다.',
    '5. 모바일 360에서 가로로 넘치는 곳이 없는지 확인한다.',
    '   SEO 태그, 페이지별 OG 이미지, 공유 버튼도 넣는다.',
    '',
    '■ 완료 기준',
    '- 섹션 순서와 구성이 템플릿과 같다.',
    '- 스크롤 효과, 슬라이드, 아코디언, 고정 메뉴가 똑같이 동작한다.',
    '- 폼 접수가 실제로 테스트돼 있다.',
    own ? '- 사진과 문구가 모두 이 업체 내용으로 바뀌어 있다.' : '- 템플릿의 사진, 문구, CSS, 클래스명은 하나도 남아 있지 않다.',
    '- 배포 주소와 비교 캡처를 보고한다.',
  ]).join('\n');
}

/* ---------- 의뢰서 작성 화면 ---------- */
function formPage(o, templates) {
  const tpl = templates.find((t) => t.slug === o.tpl);
  const phone = String(o.phone || '');
  const pre = { email: o.email || '', reference: tpl ? `https://m.bizhelp.kr/templates/${tpl.slug}/` : '' };
  if (phone.startsWith('010')) pre.mobile = fmtPhone(phone); else pre.phone = fmtPhone(phone);
  const TAG = { req: '<span class="tag req">필수*</span>', cond: '<span class="tag cond">해당 시 필수*</span>', '': '<span class="tag opt">선택</span>' };
  let body = '';
  let cur = null;
  for (const [sec, key, label, type, req, hint] of FIELDS) {
    if (sec !== cur) { if (cur) body += '</div>'; body += `<div class="card"><h2>${esc(sec)}</h2>`; cur = sec; }
    const id = `f_${key}`;
    const val = esc(pre[key] || '');
    let input;
    if (type === 'textarea') input = `<textarea id="${id}" name="${key}">${val}</textarea>`;
    else if (type.startsWith('select:')) input = `<select id="${id}" name="${key}"><option value="">선택해 주세요</option>${type.slice(7).split('|').map((x) => `<option>${esc(x)}</option>`).join('')}</select>`;
    else input = `<input id="${id}" name="${key}" type="${type}" value="${val}"${type === 'tel' ? ' inputmode="tel" autocomplete="tel"' : type === 'email' ? ' autocomplete="email"' : ''}>`;
    body += `<div class="field"><label for="${id}">${TAG[req]}${esc(label)}</label>${input}${hint ? `<p class="hint">${esc(hint)}</p>` : ''}</div>`;
  }
  body += '</div>';
  const req = JSON.stringify(FIELDS.filter((f) => f[4] === 'req').map((f) => [f[1], f[2]]));
  return page('제작 의뢰서', `
<h1>홈페이지 제작 의뢰서</h1>
<p class="lead">${esc(o.name)}님, 착수금이 확인됐어요(주문 ${o.id}번 · ${esc(o.plan_name)}). 아래 내용을 채워 보내 주시면 7일 안에 초안을 열어 드려요.</p>
<div class="guide"><b><span class="tag req">필수*</span></b>항목은 꼭 적어 주세요. <b><span class="tag opt">선택</span></b>항목은 없으면 비워 두셔도 돼요. <b><span class="tag cond">해당 시 필수*</span></b>항목은 해당하는 경우에만 적어 주세요.<br>사진은 접수 뒤 안내드리는 구글 드라이브 폴더에 원본으로 올려 주시면 돼요. 쓰다 만 내용은 이 기기에 자동으로 저장돼요.</div>
<form id="f" novalidate>${body}
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<div class="card"><label class="consent"><input type="checkbox" name="consent"><span>홈페이지 제작 상담과 제작을 위해 입력한 정보(상호, 연락처, 사업자 정보 등)를 수집·이용하는 데 동의합니다. 정보는 제작 완료 후 1년간 보관하고 삭제합니다.</span></label></div>
<button type="submit" id="btn">제작 의뢰 보내기</button><p class="msg" id="msg" role="alert"></p></form>`, `
const F=document.getElementById('f'),B=document.getElementById('btn'),M=document.getElementById('msg'),T=${JSON.stringify(o.token)},REQ=${req},K='brief:'+T;
try{const d=JSON.parse(localStorage.getItem(K)||'{}');for(const k in d){const el=F.elements[k];if(el&&!el.value)el.value=d[k]}}catch(e){}
F.addEventListener('input',()=>{try{const s={};[...F.elements].forEach(el=>{if(el.name&&el.type!=='checkbox'&&el.type!=='hidden'&&el.name!=='website')s[el.name]=el.value});localStorage.setItem(K,JSON.stringify(s))}catch(e){}});
F.addEventListener('submit',async e=>{e.preventDefault();M.textContent='';
const d={};[...F.elements].forEach(el=>{if(el.name)d[el.name]=el.type==='checkbox'?el.checked:el.value});
[...F.querySelectorAll('.invalid')].forEach(el=>el.classList.remove('invalid'));
const miss=REQ.filter(([k])=>!String(d[k]||'').trim());
if(miss.length){miss.forEach(([k])=>F.elements[k].classList.add('invalid'));M.textContent='필수 항목을 채워 주세요: '+miss.map(m=>m[1]).join(', ');F.elements[miss[0][0]].focus();return}
if(!d.consent){M.textContent='개인정보 수집·이용에 동의해 주세요.';return}
B.disabled=true;B.textContent='보내는 중...';
try{const r=await fetch('/api/request/'+T,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});const j=await r.json().catch(()=>({}));
if(!r.ok)throw new Error(j.error||'접수하지 못했어요.');try{localStorage.removeItem(K)}catch(e){}
document.getElementById('app').innerHTML='<div class="done"><h2>의뢰서가 접수됐어요</h2><p>보내 주신 내용으로 초안을 준비할게요.</p><ol><li>평일 기준 하루 안에 사진을 올릴 구글 드라이브 폴더 주소를 연락처로 보내 드려요.</li><li>자료를 받은 날부터 7일 안에 실제 주소로 초안을 열어 드려요.</li><li>초안을 보시고 고칠 곳을 알려 주세요. 두 번까지 비용 없이 고쳐요.</li></ol><p style="margin-top:20px"><a class="btn" href="/">홈으로</a></p></div>';scrollTo(0,0)}
catch(x){M.textContent=x.message+' 잠시 뒤 다시 보내시거나 cosmos0302@kakao.com으로 메일 주세요.';B.disabled=false;B.textContent='제작 의뢰 보내기'}});`);
}

async function submit(request, env, url, o, ctx) {
  if (request.headers.get('origin') !== url.origin) return json({ error: '허용되지 않은 요청이에요.' }, 403);
  if (o.status !== 'paid') return json({ error: '착수금이 확인된 뒤에 보낼 수 있어요.' }, 403);
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object') return json({ error: '요청 형식을 확인해 주세요.' }, 400);
  if (b.website) return json({ ok: true }); // 봇용 숨김 칸
  if (b.consent !== true) return json({ error: '개인정보 수집·이용에 동의해 주세요.' }, 400);
  const missing = FIELDS.filter((f) => f[4] === 'req' && !clean(b[f[1]])).map((f) => f[2]);
  if (missing.length) return json({ error: '필수 항목을 채워 주세요: ' + missing.join(', ') }, 400);
  if (env.LEAD_RATE_LIMITER) {
    const { success } = await env.LEAD_RATE_LIMITER.limit({ key: `brief:${request.headers.get('cf-connecting-ip') || 'x'}` });
    if (!success) return json({ error: '잠시 뒤 다시 시도해 주세요.' }, 429);
  }
  const data = Object.fromEntries(FIELDS.map((f) => [f[1], clean(b[f[1]])]));
  const brief = buildBrief(o, data);
  try {
    await env.LEADS.prepare('INSERT INTO briefs (order_id, data, brief) VALUES (?, ?, ?)').bind(o.id, JSON.stringify(data), brief).run();
  } catch (e) {
    if (/UNIQUE/i.test(e.message)) return json({ error: '이 주문의 의뢰서는 이미 접수됐어요. 고칠 내용은 cosmos0302@kakao.com으로 보내 주세요.' }, 409);
    throw e;
  }
  ctx ? ctx.waitUntil(toDrive(env, o, data, brief)) : await toDrive(env, o, data, brief); // 구글 쪽은 10초 넘게 걸려 응답 뒤에 보낸다
  return json({ ok: true });
}

// FORM_URL(Apps Script)이 있으면 구글 시트·드라이브 폴더·운영자 메일까지. 실패해도 접수는 D1에 남고 관리 목록에 오류가 보인다
async function toDrive(env, o, data, brief) {
  if (!env.FORM_URL || !env.FORM_SECRET) return;
  let err = null;
  try {
    const r = await fetch(env.FORM_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.FORM_SECRET, action: 'submit', lead: String(o.id), data, brief }),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) err = j.error || `HTTP ${r.status}`;
  } catch (e) {
    err = e.message;
  }
  if (err) await env.LEADS.prepare('UPDATE orders SET invite_error = ? WHERE id = ?').bind(`드라이브 저장 실패: ${String(err).slice(0, 250)}`, o.id).run();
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
<div class="row"><span>착수금</span><b>${Number(o.amount).toLocaleString('ko-KR')}원 · ${esc(o.paid_at || '')} (${esc(o.pay_ref || '')})</b></div>
<div class="row"><span>의뢰서 접수</span><b>${esc(b.created_at)} (UTC)</b></div></div>
<div class="card"><h2>작업지시서</h2><button type="button" class="copy" id="cp">복사</button><pre id="brief">${esc(b.brief)}</pre></div>`;
  let cur = null;
  for (const [sec, key, label] of FIELDS) {
    const val = data[key];
    if (!val) continue;
    if (sec !== cur) { if (cur) body += '</div>'; body += `<div class="card"><h2>${esc(sec)}</h2>`; cur = sec; }
    body += `<div class="kv"><b>${esc(label)}</b><p>${esc(val)}</p></div>`;
  }
  if (cur) body += '</div>';
  return page(`의뢰서 ${o.id}`, `<p class="top" style="margin:0 0 14px"><a href="/admin">← 주문 관리</a></p><h1>제작 의뢰서</h1>${body}`,
    `document.getElementById('cp').onclick=()=>navigator.clipboard.writeText(document.getElementById('brief').textContent).then(()=>{const b=document.getElementById('cp');b.textContent='복사됨';setTimeout(()=>b.textContent='복사',1500)});`);
}

/* ---------- 라우팅 ---------- */
export async function briefRoutes(request, env, url, templates, ctx) {
  const p = url.pathname;
  let m = p.match(/^\/(request|api\/request)\/([0-9a-f-]{36})$/);
  if (m) {
    const o = await byToken(env, m[2]);
    if (!o) return m[1] === 'request' ? page('주문 없음', '<h1>주문을 찾을 수 없어요</h1><p class="lead">주소를 다시 확인해 주세요.</p>') : json({ error: 'not found' }, 404);
    if (m[1] === 'api/request') return request.method === 'POST' ? submit(request, env, url, o, ctx) : json({ error: '허용되지 않은 요청이에요.' }, 405);
    if (o.status !== 'paid') return page('결제 확인 전', `<h1>결제가 확인되면 열려요</h1><p class="lead">착수금이 확인된 뒤에 의뢰서를 작성할 수 있어요.</p><a class="btn" href="/order/${esc(o.token)}">결제 상태 보기</a>`);
    if (await briefOf(env, o.id)) return page('접수 완료', `<h1>의뢰서가 이미 접수됐어요</h1><p class="lead">보내 주신 내용으로 초안을 준비하고 있어요. 고칠 내용은 cosmos0302@kakao.com으로 보내 주세요.</p><a class="btn" href="/">홈으로</a>`);
    return formPage(o, templates);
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
