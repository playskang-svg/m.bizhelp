// 제작 요금: 한곳에서만 정한다. orders.js(결제)·prd.js(신청서 검사·PRD 비용)·/api/prd/config(신청서 화면)·chat.js가 함께 쓴다.
// 2026-12-17 사용자 지시(애드블스 3축 가격표, 부가세 별도). 정가(list)는 시중 평균 기준, price는 런칭 프로모션 할인가(실결제).
//  1. 웹사이트 기본형: 정가 연 600,000원(월 50,000원) → 월 19,000원, 개발비 0원, 1년 선결제 228,000원. 원페이지·문의 폼·기본 검색 등록·SSL·GA4
//     프리미엄(추천): 정가 제작비 1,500,000원 + 월 79,000원 → 개발비 0원 + 월 49,000원, 1년 선결제 588,000원. 5~10페이지·게시판·SEO·블로그 관리·맞춤 도메인·월 2회 수정
//  2. 맞춤형 ERP·그룹웨어: 정가 초기 3,000,000원 + 월 150,000원 → 초기 900,000원부터 + 유지보수 월 50,000원(착수금 50% 후 진행). 회사 이메일 외부 유료 계정 실비 별도
//  3. AI 업무자동화 진단: 정가 300,000원 → 99,000원(본 구축 시 전액 차감) / 시범(PoC): 정가 1,000,000원부터 → 490,000원부터(착수금 50%), 본 구축 990,000원부터. 외부 API 토큰·서버 실비 별도
// 예전 키(pro=홈페이지, landing=랜딩)는 그대로 쓰고 값만 바꾼다: pro → 프리미엄, landing → 기본형. 예전 랜딩 고급형(tier=premium) 링크도 기본형으로 받는다.
export const VAT_NOTE = '부가세 별도';
export const MIN_MONTHS = 12;
export const MONTHLY = 49000; // 프리미엄 월 이용료
export const PRO_LIST = 1500000; // 프리미엄 정가 제작비(취소선)
export const PRO_LIST_MONTHLY = 79000; // 프리미엄 정가 월 비용(취소선)
export const BASE_PAGES = 10, BASE_BOARDS = 1; // 프리미엄: 5~10페이지(10개까지 포함), 게시판 1개
export const FREE_MAX_PAGES = BASE_PAGES; // 예전 이름(호환)
export const PRO_BASE = { name: '프리미엄', price: MONTHLY * MIN_MONTHS, pages: BASE_PAGES, boards: BASE_BOARDS, monthly: MONTHLY, months: MIN_MONTHS, dev: 0, list: PRO_LIST, listMonthly: PRO_LIST_MONTHLY };
// 웹사이트 기본형(원페이지). 예전 '랜딩페이지' 자리(plan=landing)를 이어받는다. 내 도메인 연결은 기술료 1회 추가
export const LANDINGS = {
  basic: { key: 'basic', name: '웹사이트 기본형', list: 600000, listMonthly: 50000, price: 19000 * MIN_MONTHS, monthly: 19000, months: MIN_MONTHS, off: 62,
    desc: '원페이지, 문의·신청 폼, 휴대폰 화면 맞춤, 기본 검색 등록(네이버·구글), HTTPS 보안인증서(SSL), GA4 방문 통계, 무료 주소(m.bizhelp.kr/h/상호), 초안 뒤 수정 2회 · 개발비 0원, 1년 선결제' },
};
export const LANDING = LANDINGS.basic; // 예전 이름(호환)
export const landingOf = () => LANDINGS.basic; // 예전 고급형(premium·landing_pro)도 기본형으로
// 맞춤형 ERP·그룹웨어, AI 업무자동화(구축형은 착수금 50%)
export const GW = { name: '맞춤형 ERP·그룹웨어', price: 900000, monthly: 50000, list: 3000000, listMonthly: 150000, off: 70 };
export const AI = {
  ai_diag: { key: 'ai_diag', name: 'AI 업무자동화 진단', price: 99000, list: 300000, off: 67, rate: 1, desc: '반복 업무 진단, 자동화 흐름도, 구축 견적. 본 구축으로 이어지면 진단비 99,000원을 전액 빼 드려요.' },
  ai_poc: { key: 'ai_poc', name: 'AI 업무자동화 시범(PoC)', price: 490000, list: 1000000, off: 50, rate: 0.5, desc: '핵심 업무 1개를 먼저 자동화해 효과를 확인해요. 범위가 크면 상담 뒤 견적을 다시 드려요.' },
};
export const AI_BUILD_FROM = 990000; // 본 구축 시작가(상담 후 견적)
export const PRO_ADDONS = {
  page: { name: '페이지 추가', unit: 50000, max: 100, desc: `기본 ${BASE_PAGES}페이지 다음부터 한 페이지당 개발비` },
  board: { name: '게시판 추가', unit: 100000, max: 30, desc: `기본 ${BASE_BOARDS}개 다음부터 하나당 개발비` },
  login: { name: '회원가입·로그인', unit: 100000, max: 1, desc: '가입·로그인·비밀번호 찾기 기능 개발비' },
  member: { name: '회원관리', unit: 100000, max: 1, desc: '회원 목록·등급·탈퇴 처리 관리자 화면 개발비(회원가입·로그인 필요)' },
  booking: { name: '온라인 예약', unit: 100000, max: 1, desc: '날짜·시간 예약 접수와 예약 관리 화면 개발비' },
  shop: { name: '쇼핑몰', unit: 700000, max: 1, desc: '상품 목록·상세·장바구니·주문 관리, 고객님 명의 결제 연결 개발비' },
  dom: { name: '내 도메인 연결', unit: 50000, max: 1, desc: '회사이름.co.kr 같은 내 주소로 여는 연결 작업 기술료(1회)' },
};
// 프리미엄에는 맞춤 도메인 연결이 들어 있다(기술료 0원). 기본형(원페이지)은 PRO_ADDONS.dom.unit 그대로
export const PRO_INCLUDED = ['dom'];
export const proUnit = (k) => (PRO_INCLUDED.includes(k) ? 0 : PRO_ADDONS[k]?.unit || 0);
const qty = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
// add: { page: 2, board: 1, login: 1, ... } → 총액(1년 이용료 + 1회 비용)·이름
export function proTotal(add = {}) {
  let total = PRO_BASE.price;
  const items = [];
  for (const [k, a] of Object.entries(PRO_ADDONS)) {
    const q = qty(add?.[k], a.max);
    if (!q) continue;
    total += proUnit(k) * q;
    items.push({ k, name: a.name, q, sum: proUnit(k) * q });
  }
  const label = `${PRO_BASE.name}(1년 이용료)${items.length ? ' + ' + items.map((i) => (PRO_ADDONS[i.k].max > 1 ? `${i.name} ${i.q}` : i.name)).join(' + ') : ''}`;
  return { total, once: total - PRO_BASE.price, items, label, add: Object.fromEntries(items.map((i) => [i.k, i.q])) };
}
// 신청서 답(d)에서 페이지 수 세기: 여러 페이지형은 켠 메뉴 수, 나머지(한 페이지·랜딩·쇼핑몰 첫 화면)는 1
export const pageCountOf = (d) => (d?.pageType === 'multi' ? (Array.isArray(d?.menus) ? d.menus.filter((m) => m && m.on).length : 0) || 1 : 1);
// 예전 '무료로 안 되는 점' 검사: 지금은 막는 것이 없다(추가분은 비용으로 더함)
export function freeBlocks() { return []; }
