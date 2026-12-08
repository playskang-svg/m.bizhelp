// 제작 요금(2026-12-08 사용자 지시): 한곳에서만 정한다. orders.js(결제)·prd.js(신청서 검사·PRD 비용)·/api/prd/config(신청서 화면)가 함께 쓴다.
// 무료: 4페이지까지(5페이지 미만), 게시판·회원가입·로그인·쇼핑몰 없음, 무료 템플릿(F번호)만.
// 유료: 290,000원부터(5페이지·유료 템플릿 P번호 포함) + 필요한 옵션을 골라 더한다. 페이지·게시판은 개수 제한 없이 늘릴 수 있다.
export const FREE_MAX_PAGES = 4;
export const PRO_BASE = { name: '유료 제작', price: 290000, pages: 5 };
export const PRO_ADDONS = {
  page: { name: '페이지 추가', unit: 50000, max: 100, desc: '기본 5페이지에 더하는 한 페이지당' },
  board: { name: '게시판', unit: 100000, max: 30, desc: '공지·자료실·후기·시공 사례 등 하나당' },
  login: { name: '회원가입·로그인', unit: 100000, max: 1, desc: '가입, 로그인, 회원 목록과 등급 관리' },
  shop: { name: '쇼핑몰', unit: 700000, max: 1, desc: '상품 목록·상세·장바구니·주문 관리, 고객님 명의 결제 연결' },
  dom: { name: '내 도메인 연결', unit: 50000, max: 1, desc: '회사이름.co.kr 같은 내 주소로 열기' },
};
const qty = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
// add: { page: 2, board: 1, login: 1, ... } → 총액·이름
export function proTotal(add = {}) {
  let total = PRO_BASE.price;
  const items = [];
  for (const [k, a] of Object.entries(PRO_ADDONS)) {
    const q = qty(add?.[k], a.max);
    if (!q) continue;
    total += a.unit * q;
    items.push({ k, name: a.name, q, sum: a.unit * q });
  }
  const label = `${PRO_BASE.name}${items.length ? ' + ' + items.map((i) => (PRO_ADDONS[i.k].max > 1 ? `${i.name} ${i.q}` : i.name)).join(' + ') : ''}`;
  return { total, items, label, add: Object.fromEntries(items.map((i) => [i.k, i.q])) };
}
// 신청서 답(d)에서 페이지 수 세기: 여러 페이지형은 켠 메뉴 수, 나머지(한 페이지·랜딩·쇼핑몰 첫 화면)는 1
export const pageCountOf = (d) => (d?.pageType === 'multi' ? (Array.isArray(d?.menus) ? d.menus.filter((m) => m && m.on).length : 0) || 1 : 1);
// 무료로 안 되는 점들(빈 배열이면 무료 가능)
export function freeBlocks(d, tplTier) {
  const out = [];
  const n = pageCountOf(d);
  if (d?.pageType === 'shop') out.push({ k: 'shop', msg: '쇼핑몰은 유료예요.', step: 4 });
  if (n > FREE_MAX_PAGES) out.push({ k: 'page', msg: `무료는 ${FREE_MAX_PAGES}페이지까지예요. 지금 ${n}페이지예요.`, step: 4 });
  if (tplTier === 'pro') out.push({ k: 'tpl', msg: '고른 템플릿이 유료(P번호)예요.', step: 6 });
  return out;
}
