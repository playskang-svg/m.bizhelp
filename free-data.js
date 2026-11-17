// 무료 원페이지의 순수 데이터·규칙(서버와 화면이 같이 쓴다).


// 업종별 기본 문구. 고객이 소개 글을 비우면 about이 들어가고, 이용 안내 3칸은 항상 붙는다.
// 업체의 사실을 지어내지 않도록 영업시간·가격·수상 같은 구체적인 말은 쓰지 않는다.
const P3 = ['문의 방법', '아래 전화하기 버튼으로 바로 연락하실 수 있어요.'];
export const CATS = {
  food: { label: '음식점·카페', about: '방문 전에 전화로 영업시간과 메뉴를 확인해 주세요.', pts: [['메뉴·가격', '궁금한 메뉴와 가격은 전화로 편하게 물어보세요.'], ['예약·단체', '예약이나 단체 방문은 미리 연락 주시면 준비해 드려요.'], P3] },
  beauty: { label: '미용·뷰티', about: '시술 전에 원하시는 스타일과 상태를 먼저 상담해 드려요.', pts: [['상담', '원하시는 스타일과 고민을 전화로 먼저 말씀해 주세요.'], ['예약', '방문 전에 예약해 주시면 대기 없이 맞춰 드려요.'], P3] },
  clinic: { label: '병원·의원·한의원', about: '진료 전에 증상과 일정을 전화로 문의해 주세요.', pts: [['진료 문의', '진료 과목과 증상은 전화로 먼저 확인하실 수 있어요.'], ['예약', '방문 전 예약 여부와 진료 시간을 문의해 주세요.'], P3] },
  interior: { label: '인테리어·시공·수리', about: '현장 상황을 알려 주시면 방문 일정과 진행 방법을 안내해 드려요.', pts: [['상담', '공사 범위와 현장 상황을 전화로 먼저 말씀해 주세요.'], ['방문 일정', '현장 확인이 필요하면 일정을 조율해 방문해 드려요.'], P3] },
  edu: { label: '학원·교육·코칭', about: '수업 방식과 일정은 상담을 통해 안내해 드려요.', pts: [['수업 상담', '대상과 목표를 알려 주시면 맞는 수업을 안내해 드려요.'], ['등록 문의', '수업 일정과 등록 방법은 전화로 문의해 주세요.'], P3] },
  fitness: { label: '운동·필라테스·스튜디오', about: '체험이나 등록을 원하시면 먼저 문의해 주세요.', pts: [['체험·상담', '운동 목적과 경험을 알려 주시면 맞는 방법을 안내해 드려요.'], ['예약', '이용 시간과 예약 방법은 전화로 확인해 주세요.'], P3] },
  stay: { label: '숙박·펜션', about: '이용 날짜와 인원을 알려 주시면 가능 여부를 안내해 드려요.', pts: [['예약 문의', '원하시는 날짜와 인원을 전화로 문의해 주세요.'], ['이용 안내', '입실·퇴실과 이용 방법은 예약 시 안내해 드려요.'], P3] },
  pro: { label: '법률·세무·부동산 등 전문서비스', about: '사안을 간단히 알려 주시면 상담 방법을 안내해 드려요.', pts: [['상담 신청', '상황을 간단히 말씀해 주시면 상담 방법을 안내해 드려요.'], ['비밀 보호', '문의하신 내용은 상담 목적으로만 쓰입니다.'], P3] },
  auto: { label: '자동차·정비', about: '차량 상태를 알려 주시면 점검 방법과 일정을 안내해 드려요.', pts: [['점검 문의', '차종과 증상을 전화로 먼저 말씀해 주세요.'], ['방문 예약', '방문 전에 연락 주시면 대기 시간을 줄여 드려요.'], P3] },
  shop: { label: '쇼핑몰·판매', about: '상품과 주문 방법은 문의해 주시면 안내해 드려요.', pts: [['상품 문의', '궁금한 상품은 전화로 편하게 물어보세요.'], ['주문 방법', '주문과 배송 방법은 문의 시 안내해 드려요.'], P3] },
  etc: { label: '일반 사업장·개인', about: '궁금한 점은 전화로 편하게 문의해 주세요.', pts: [['문의', '궁금한 점은 전화로 편하게 물어보세요.'], ['상담', '필요한 내용을 알려 주시면 맞춰 안내해 드려요.'], P3] },
};

// 무료로 만들 수 있는 종류. 나머지는 선택 메뉴에 보이되 잠김(유료)이다.
export const FREE_CATS = ['etc'];

// 업종별 대표색. 흰 글씨를 얹어도 대비 4.5:1 이상인 짙은 색만 쓴다.
export const HUE = { food: '#b3360e', beauty: '#a02d5d', clinic: '#0b6b5d', interior: '#3b5272', edu: '#2a4fa8', fitness: '#1f6e3a', stay: '#7a5a14', pro: '#1f3a5f', auto: '#373a40', shop: '#7a3bb0', etc: '#c93d12' };

// 링크는 주소만 붙여 넣게 하고, 어떤 링크인지는 주소를 보고 이름을 붙인다. 위에서부터 먼저 맞는 것을 쓴다.
export const LINK_RULES = [
  [/(^|\.)instagram\.com$/, '인스타그램'],
  [/(^|\.)threads\.(net|com)$/, '스레드'],
  [/^(m\.)?blog\.naver\.com$/, '네이버 블로그'],
  [/^(m\.)?booking\.naver\.com$/, '네이버 예약'],
  [/^(map\.naver\.com|m\.place\.naver\.com|place\.naver\.com)$/, '네이버 지도'],
  [/^naver\.me$/, '네이버 링크'],
  [/^pf\.kakao\.com$/, '카카오톡 채널'],
  [/^open\.kakao\.com$/, '카카오 오픈채팅'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, '유튜브'],
  [/(^|\.)(facebook\.com|fb\.com)$/, '페이스북'],
  [/(^|\.)tistory\.com$/, '티스토리'],
  [/^band\.us$/, '밴드'],
];
export const MAX_LINKS = 4;

// 붙여 넣은 주소를 다듬는다. http(s)가 아니거나 도메인이 아니면 null
export function normUrl(s) {
  let t = String(s ?? '').trim();
  if (!t || t.length > 200 || /\s/.test(t)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t.replace(/^\/\//, '');
  let u;
  try { u = new URL(t); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || u.username || u.password) return null;
  return u.href;
}

export function linkInfo(href) {
  const host = new URL(href).hostname.replace(/^www\./, '');
  const hit = LINK_RULES.find(([re]) => re.test(host));
  return { label: hit ? hit[1] : '홈페이지', host };
}

export const isMobile = (p) => /^01[016789]/.test(String(p).replace(/\D/g, ''));
