// 제작 요금(2026-12-09 사용자 지시): 한곳에서만 정한다. orders.js(결제)·prd.js(신청서 검사·PRD 비용)·/api/prd/config(신청서 화면)가 함께 쓴다.
// 기본형(홈페이지): 사이트 제작 개발비 0원, 서버비+유지비 월 29,900원. 연간 결제 시 15% 할인해 연 304,980원(첫 결제). 2026-12-21 확정 가격표
// 기본형에 페이지 5개, 게시판 1개, 템플릿 전부(무료·유료 구분 없음)가 들어간다(2026-12-10 사용자 지시: 5페이지 초과부터 추가).
// 그 밖의 추가 개발(페이지 6개째부터, 게시판 2개째부터, 회원가입·로그인, 회원관리, 온라인 예약, 쇼핑몰)과 내 도메인 연결 기술료는 1회 비용으로 함께 결제한다.
export const MONTHLY = 29900, ANNUAL = 304980, MIN_MONTHS = 12; // 연간 결제는 월 요금×12의 15% 할인
export const PRO_LIST = 1000000; // 비교 표시용 "보통 제작비"(취소선)
export const BASE_PAGES = 5, BASE_BOARDS = 1;
export const FREE_MAX_PAGES = BASE_PAGES; // 예전 이름(호환)
export const PRO_BASE = { name: '기본형', price: ANNUAL, pages: BASE_PAGES, boards: BASE_BOARDS, monthly: MONTHLY, months: MIN_MONTHS, dev: 0 };
// 랜딩페이지(원페이지, 2026-12-10 사용자 지시): 개발비 1회만, 유지비 0원. 정가(list)에 취소선을 긋고 할인가(price)로 판다.
// 기본형 정가 60,000원 → 30,000원 / 고급형(주력 상품) 정가 100,000원 → 80,000원. 내 도메인 연결은 기술료 1회 추가
export const LANDINGS = {
  basic: { key: 'basic', name: '랜딩페이지 기본형', list: 60000, price: 30000, monthly: 0,
    desc: '한 페이지, 문의·신청 폼, 휴대폰 화면 맞춤, HTTPS 보안인증서(SSL), GA4 검색·방문 통계, 기본 주소(m.bizhelp.kr/h/상호), 수정 2회 · 서버유지비 0원' },
  premium: { key: 'premium', name: '랜딩페이지 고급형', list: 100000, price: 80000, monthly: 0,
    desc: '기본형 전부 + 업종 맞춤 디자인(첫 화면 시안 확인), 홍보 문구 대신 작성, 이미지 5장 제작, 검색·AI 답변 노출 설정, 수정 3회 · 서버유지비 0원' },
};
export const LANDING = LANDINGS.basic; // 예전 이름(호환)
export const landingOf = (t) => LANDINGS[t === 'premium' || t === 'landing_pro' ? 'premium' : 'basic'];
export const PRO_ADDONS = {
  page: { name: '페이지 추가', unit: 50000, max: 100, desc: `기본 ${BASE_PAGES}페이지 다음부터 한 페이지당 개발비` },
  board: { name: '게시판 추가', unit: 100000, max: 30, desc: `기본 ${BASE_BOARDS}개 다음부터 하나당 개발비` },
  login: { name: '회원가입·로그인', unit: 100000, max: 1, desc: '가입·로그인·비밀번호 찾기 기능 개발비' },
  member: { name: '회원관리', unit: 100000, max: 1, desc: '회원 목록·등급·탈퇴 처리 관리자 화면 개발비(회원가입·로그인 필요)' },
  booking: { name: '온라인 예약', unit: 100000, max: 1, desc: '날짜·시간 예약 접수와 예약 관리 화면 개발비' },
  shop: { name: '쇼핑몰', unit: 700000, max: 1, desc: '상품 목록·상세·장바구니·주문 관리, 고객님 명의 결제 연결 개발비' },
  dom: { name: '내 도메인 연결', unit: 50000, max: 1, desc: '회사이름.co.kr 같은 내 주소로 여는 연결 작업 기술료(1회)' },
};
const qty = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
// add: { page: 2, board: 1, login: 1, ... } → 총액(1년 유지비 + 1회 비용)·이름
export function proTotal(add = {}) {
  let total = PRO_BASE.price;
  const items = [];
  for (const [k, a] of Object.entries(PRO_ADDONS)) {
    const q = qty(add?.[k], a.max);
    if (!q) continue;
    total += a.unit * q;
    items.push({ k, name: a.name, q, sum: a.unit * q });
  }
  const label = `${PRO_BASE.name}(연간 결제 1년 유지비)${items.length ? ' + ' + items.map((i) => (PRO_ADDONS[i.k].max > 1 ? `${i.name} ${i.q}` : i.name)).join(' + ') : ''}`;
  return { total, once: total - PRO_BASE.price, items, label, add: Object.fromEntries(items.map((i) => [i.k, i.q])) };
}
// 신청서 답(d)에서 페이지 수 세기: 여러 페이지형은 켠 메뉴 수, 나머지(한 페이지·랜딩·쇼핑몰 첫 화면)는 1
export const pageCountOf = (d) => (d?.pageType === 'multi' ? (Array.isArray(d?.menus) ? d.menus.filter((m) => m && m.on).length : 0) || 1 : 1);
// 예전 '무료로 안 되는 점' 검사: 지금은 모든 템플릿·5페이지·게시판 1개가 기본형에 들어가 막는 것이 없다(추가분은 비용으로 더함)
export function freeBlocks() { return []; }