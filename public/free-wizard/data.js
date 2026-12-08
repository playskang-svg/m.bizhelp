// 홈페이지 PRD 마법사 데이터: 업종·세부 업종·추천 메뉴·추천 문구 재료.
// 추천 문구는 고객이 적은 사실(상호·지역·업력·고객층)만 엮는다. 수상·인증·숫자·후기는 지어내지 않고 [ ] 자리로 남긴다.
window.PRD_DATA = (() => {
  // 메뉴 유형: intro(소개) list(서비스·상품 목록) price(가격표) hours(영업시간) faq review(후기) location(오시는 길)
  //          gallery(사진 모음) cases(사례·실적, 실제 사진만) team(사람 소개, 실제 사진만) history(연혁) text(자유 글) contact(문의)
  const M = (key, label, type, opt = {}) => ({ key, label, type, ...opt });
  const COMMON_FAQ = ['상담이나 견적은 무료인가요?', '연락은 언제 받을 수 있나요?', '진행 기간은 얼마나 걸리나요?', '결제는 어떻게 하나요?', '방문이나 출장이 가능한가요?'];
  const IND = [
    { key: 'logi', label: '물류·운수', desc: '화물운송, 창고, 탁송, 이사', freeCat: 'etc', tpl: ['logi-transport', '기업형'],
      subs: ['화물운송', '창고·3PL', '차량 탁송', '이사·용달', '퀵·택배'],
      menus: [M('intro', '회사소개', 'intro'), M('service', '서비스(운송·보관·탁송)', 'list'), M('fleet', '보유차량·센터', 'gallery', { real: true }), M('process', '운송 절차', 'text'), M('cases', '거래 실적', 'cases', { real: true }), M('contact', '견적 문의', 'contact')],
      extra: [M('cert', '인증·보험', 'text'), M('recruit', '채용', 'text'), M('notice', '공지', 'text')],
      faq: ['운송 견적은 어떻게 받나요?', '보험 처리가 되나요?', '긴급 배차가 가능한가요?', '정기 계약도 하나요?', '운송 지역은 어디까지인가요?'] },
    { key: 'corp', label: '기업형', desc: '제조, IT, 협회, 컨설팅', freeCat: 'etc', tpl: ['기업형'],
      subs: ['제조·정밀가공', 'IT·소프트웨어', '세무·회계·컨설팅', '협회·단체', '무역·유통'],
      menus: [M('intro', '회사소개', 'intro'), M('biz', '사업분야', 'list'), M('history', '연혁', 'history'), M('cert', '인증·특허', 'cases', { real: true }), M('clients', '고객사', 'text'), M('contact', '문의', 'contact')],
      extra: [M('recruit', '채용', 'text'), M('news', '뉴스', 'text'), M('docs', '자료실', 'text')],
      faq: ['도입 상담은 어떻게 하나요?', '견적서를 받을 수 있나요?', '납기는 얼마나 걸리나요?', '시범 적용이 가능한가요?', '계약 후 지원은 어떻게 되나요?'] },
    { key: 'shop', label: '쇼핑몰', desc: '의류, 농산물, 리빙, 뷰티', freeCat: 'shop', tpl: ['쇼핑몰'], shop: true,
      subs: ['패션·의류', '농산물·특산품', '리빙·소품', '화장품·뷰티', '식품·간식'],
      menus: [M('main', '메인상품', 'list'), M('category', '카테고리', 'text'), M('story', '브랜드 이야기', 'intro'), M('delivery', '배송·교환 안내', 'text')],
      extra: [M('event', '이벤트', 'text'), M('review', '리뷰', 'review'), M('sub', '정기구독', 'text')],
      faq: ['배송은 며칠 걸리나요?', '교환·반품은 어떻게 하나요?', '단체 주문이 가능한가요?', '선물 포장이 되나요?', '무통장 입금이 되나요?'] },
    { key: 'clinic', label: '병원·의원', desc: '치과, 한의원, 의원', freeCat: 'clinic', tpl: ['clinic-dental', 'clinic-oriental'], medical: true,
      subs: ['치과', '한의원', '피부과', '정형외과·통증', '동물병원'],
      menus: [M('intro', '소개·의료진', 'team', { real: true }), M('treat', '진료 과목', 'list'), M('price', '비급여 가격', 'price'), M('hours', '진료시간', 'hours'), M('reserve', '예약', 'contact'), M('location', '오시는 길', 'location')],
      extra: [M('faq', '자주 묻는 질문', 'faq'), M('equip', '장비·시설', 'gallery', { real: true })],
      faq: ['예약 없이 방문해도 되나요?', '주차가 가능한가요?', '야간·주말 진료를 하나요?', '처음 방문하면 무엇을 준비하나요?', '실손보험 서류를 받을 수 있나요?'] },
    { key: 'beauty', label: '뷰티·운동', desc: '헤어, 네일, 피부, 필라테스', freeCat: 'beauty', tpl: ['beauty-salon', 'life-fitness'],
      subs: ['헤어', '네일·속눈썹', '피부관리', '필라테스·PT', '요가·댄스'],
      menus: [M('intro', '소개', 'intro'), M('menu', '시술·프로그램 메뉴', 'list'), M('price', '가격', 'price'), M('team', '디자이너·강사', 'team', { real: true }), M('reserve', '예약', 'contact'), M('location', '오시는 길', 'location')],
      extra: [M('gallery', '스타일 갤러리', 'cases', { real: true }), M('review', '후기', 'review'), M('faq', '자주 묻는 질문', 'faq')],
      faq: ['예약은 어떻게 하나요?', '처음 방문하면 상담을 해 주나요?', '주차가 되나요?', '체험 수업이 있나요?', '예약 변경은 언제까지 되나요?'] },
    { key: 'edu', label: '교육', desc: '학원, 공부방, 온라인 강의', freeCat: 'edu', tpl: ['교육'],
      subs: ['입시·보습 학원', '예체능 학원', '어학원', '공부방·교습소', '온라인 강의·코칭'],
      menus: [M('intro', '소개', 'intro'), M('course', '과정·커리큘럼', 'list'), M('teacher', '강사 소개', 'team', { real: true }), M('time', '시간표', 'hours'), M('fee', '수강료', 'price'), M('consult', '상담신청', 'contact')],
      extra: [M('review', '수강 후기', 'review'), M('notice', '공지', 'text'), M('faq', '자주 묻는 질문', 'faq')],
      faq: ['레벨 테스트가 있나요?', '보강은 어떻게 하나요?', '차량 운행을 하나요?', '중간에 등록할 수 있나요?', '상담은 어떻게 신청하나요?'] },
    { key: 'food', label: '음식·숙박', desc: '식당, 카페, 펜션', freeCat: 'food', tpl: ['음식·숙박'],
      subs: ['식당', '카페·베이커리', '술집·바', '펜션·숙박', '케이터링·도시락'],
      menus: [M('intro', '소개', 'intro'), M('menu', '메뉴·객실', 'list'), M('price', '가격', 'price'), M('space', '공간 사진', 'gallery', { real: true }), M('reserve', '예약', 'contact'), M('location', '오시는 길', 'location')],
      extra: [M('event', '이벤트', 'text'), M('group', '단체·대관', 'text'), M('hours', '영업시간', 'hours')],
      faq: ['예약이 필요한가요?', '주차가 되나요?', '단체석이 있나요?', '포장·배달이 되나요?', '반려동물 동반이 되나요?'] },
    { key: 'pro', label: '전문직·서비스', desc: '법률, 세무, 보험, 컨설팅', freeCat: 'pro', tpl: ['전문직·서비스'],
      subs: ['법률·노무·행정사', '세무·회계', '보험·재무', '컨설팅·교육', '부동산 중개'],
      menus: [M('intro', '소개', 'intro'), M('area', '업무분야', 'list'), M('expert', '전문가 소개', 'team', { real: true }), M('fee', '비용 안내', 'price'), M('consult', '상담신청', 'contact')],
      extra: [M('cases', '사례', 'cases'), M('column', '칼럼', 'text'), M('faq', '자주 묻는 질문', 'faq')],
      faq: ['첫 상담 비용이 있나요?', '방문 없이 상담할 수 있나요?', '진행 기간은 얼마나 걸리나요?', '필요한 서류는 무엇인가요?', '상담 내용은 비밀이 보장되나요?'] },
    { key: 'estate', label: '부동산', desc: '공인중개사, 분양, 임대관리', freeCat: 'estate', tpl: ['pro-realestate'], estate: true,
      subs: ['공인중개사무소', '상가·사무실 전문', '분양 상담', '임대·건물 관리', '토지·공장 중개'],
      menus: [M('intro', '중개사무소 소개', 'intro'), M('listings', '추천 매물', 'list'), M('area', '지역 정보', 'text'), M('agent', '대표 중개사', 'team', { real: true }), M('location', '오시는 길', 'location'), M('consult', '매물 상담', 'contact')],
      extra: [M('cases', '거래 사례', 'cases', { real: true }), M('faq', '자주 묻는 질문', 'faq'), M('hours', '영업시간', 'hours')],
      faq: ['매물을 직접 보러 갈 수 있나요?', '중개보수는 얼마인가요?', '대출·세금도 상담해 주나요?', '원하는 조건의 매물을 찾아 주나요?', '주말에도 상담할 수 있나요?'] },
    { key: 'staff', label: '인력·용역', desc: '인력사무소, 직업소개, 파견·용역', freeCat: 'staff', tpl: ['기업형'], staff: true,
      subs: ['인력사무소(일용직)', '유료 직업소개소', '파견·도급 용역', '청소·경비 용역', '간병·가사 인력'],
      menus: [M('intro', '회사소개', 'intro'), M('service', '인력 분야', 'list'), M('process', '이용 절차', 'text'), M('worker', '구직자 등록 안내', 'text'), M('location', '사무실 위치', 'location'), M('contact', '인력 요청·구직 문의', 'contact')],
      extra: [M('fee', '이용 요금', 'price'), M('cases', '거래처·현장', 'cases', { real: true }), M('faq', '자주 묻는 질문', 'faq')],
      faq: ['당일 인력 요청이 가능한가요?', '몇 명까지 보내 줄 수 있나요?', '구직자 등록은 어떻게 하나요?', '일당은 언제 지급되나요?', '산재·보험 처리는 어떻게 되나요?'] },
    { key: 'care', label: '사회복지·돌봄', desc: '주간보호, 노인복지, 실버인지교육, 돌봄센터', freeCat: 'care', tpl: ['org-association', '기업형'], care: true,
      subs: ['주간보호센터', '노인복지센터·복지관', '실버인지교육센터', '방문요양·재가복지', '요양원·요양시설', '지역아동센터·돌봄센터', '장애인 복지시설'],
      menus: [M('intro', '기관 소개', 'intro'), M('program', '프로그램', 'list'), M('day', '하루 일과', 'hours'), M('apply', '이용 안내(대상·절차)', 'text'), M('gallery', '시설·활동 사진', 'gallery', { real: true }), M('location', '오시는 길', 'location'), M('consult', '상담 신청', 'contact')],
      extra: [M('team', '선생님 소개', 'team', { real: true }), M('notice', '공지·소식', 'text'), M('meal', '식단표', 'text'), M('car', '송영(차량) 안내', 'text'), M('faq', '자주 묻는 질문', 'faq')],
      faq: ['이용 대상은 누구인가요?', '장기요양등급이 없어도 이용할 수 있나요?', '비용은 얼마인가요?', '차량으로 모시러 와 주나요?', '견학이나 상담은 어떻게 하나요?'] },
    { key: 'store', label: '매장·수리', desc: '휴대폰매장, 인테리어, 카센터', freeCat: 'interior', tpl: ['pro-interior', 'interior-y', 'auto-repair'],
      subs: [['휴대폰매장', 'shop', ['쇼핑몰', 'landing-event']], ['인테리어·시공', 'interior', ['pro-interior', 'interior-y']], ['카센터·정비', 'auto', ['auto-repair']], ['가전·컴퓨터 수리', 'interior', ['auto-repair', 'pro-interior']], ['꽃집·소품가게', 'shop', ['쇼핑몰', 'food-cafe']]],
      menus: [M('intro', '소개', 'intro'), M('items', '취급 품목·서비스', 'list'), M('price', '가격표', 'price'), M('cases', '사례·매장 사진', 'cases', { real: true }), M('location', '오시는 길', 'location'), M('contact', '문의', 'contact')],
      extra: [M('event', '이벤트', 'text'), M('review', '후기', 'review'), M('as', 'A/S 안내', 'text'), M('hours', '영업시간', 'hours')],
      faq: ['방문 전에 예약해야 하나요?', '견적은 어떻게 받나요?', 'A/S는 어떻게 되나요?', '출장도 가능한가요?', '주차가 되나요?'] },
    { key: 'portfolio', label: '포트폴리오', desc: '프리랜서, 작가, 개인', freeCat: 'etc', tpl: ['포트폴리오'],
      subs: ['디자이너', '사진·영상', '작가·일러스트', '개발자', '강연자·코치'],
      menus: [M('intro', '소개', 'intro'), M('works', '작업물', 'cases', { real: true }), M('career', '경력', 'history'), M('contact', '연락', 'contact')],
      extra: [M('blog', '블로그', 'text'), M('download', '다운로드', 'text')],
      faq: ['작업 의뢰는 어떻게 하나요?', '작업 기간은 얼마나 걸리나요?', '수정은 몇 번까지 되나요?', '견적은 어떻게 정하나요?', '원본 파일도 받을 수 있나요?'] },
  ];
  const GOALS = ['전화 문의', '카톡 상담', '방문 예약', '견적 요청', '오시는 길 확인', '온라인 구매', '회사 신뢰 확인(입찰·거래처)'];
  const CUSTOMERS = ['개인', '기업·기관', '가족', '2030', '4060', '시니어', '외국인'];
  const YEARS = ['1년 미만', '1~5년', '5~10년', '10년 이상'];
  const MOODS = ['깔끔', '따뜻', '고급', '활기', '신뢰'];
  const COLORS = ['#1f3a5f', '#0b6b5d', '#b3360e', '#7a3bb0', '#373a40', '#2a4fa8'];
  const CHANNELS = [['phone', '전화'], ['sms', '문자'], ['kakao', '카카오톡 채널'], ['booking', '네이버 예약'], ['form', '문의폼'], ['email', '이메일']];
  const FORM_FIELDS = ['이름', '연락처', '희망일', '지역', '예산', '사진첨부', '내용'];
  const REGISTERED = ['네이버 스마트플레이스', '카카오맵', '구글 비즈니스 프로필', '없음'];
  const TIMES = ['오전', '오후', '저녁', '언제든'];
  const REGIONS = { 서울: [], 부산: [], 대구: [], 인천: [], 광주: [], 대전: [], 울산: [], 세종: [], 경기: [], 강원: [], 충북: [], 충남: [], 전북: [], 전남: [], 경북: [], 경남: [], 제주: [], '전국·온라인': [] };

  // 받침 따라 조사: j('천안폰마켓', '은', '는') → '천안폰마켓은'
  const j = (w, a, b) => {
    const last = String(w || '').trim().slice(-1), c = last.charCodeAt(0) - 0xac00;
    if (/\d/.test(last)) return w + ('013678'.includes(last) ? a : b); // 영·일·삼·육·칠·팔은 받침
    return w + (c >= 0 && c <= 11171 ? (c % 28 ? a : b) : `${a}(${b})`);
  };
  const since = (y) => ({ '1년 미만': '새로 문을 열고', '1~5년': '몇 해째', '5~10년': '5년 넘게', '10년 이상': '10년 넘게' })[y] || '';
  // 추천 문구: [안] 두 개. f = { name, sub, region, years, cust }
  const T = {
    intro: (f) => [
      `${f.region ? f.region + '에서 ' : ''}${since(f.years) ? since(f.years) + ' ' : ''}${f.sub} 일을 하고 있는 ${f.name}입니다. ${f.cust ? f.cust + ' 고객' : '고객'}이 믿고 맡길 수 있도록 상담부터 마무리까지 직접 챙겨요.`,
      `${j(f.name, '은', '는')} ${f.sub} 전문입니다. 처음 연락 주시면 필요한 내용을 먼저 듣고, 진행 방법과 비용을 미리 알려 드려요. [대표 강점 한 가지를 적어 주세요]`,
    ],
    list: (f) => [`${f.name}에서 하는 일을 한눈에 정리했어요. 항목마다 진행 방법과 기준을 확인하시고 편하게 문의해 주세요.`, `${f.sub} 관련 서비스를 아래와 같이 안내해 드려요. 상황에 맞는 방법을 상담으로 정해 드려요.`],
    price: (f) => [`가격은 항목별로 안내해 드려요. 현장이나 상황에 따라 달라질 수 있어 정확한 금액은 상담 후 확정해요.`, `아래는 기본 가격이에요. 추가 비용이 생기면 진행 전에 먼저 알려 드려요.`],
    hours: () => ['방문 전에 영업시간과 휴무일을 확인해 주세요. 공휴일 운영은 공지로 알려 드려요.', '시간 외 문의는 남겨 주시면 다음 영업일에 바로 연락드려요.'],
    faq: () => ['자주 묻는 질문을 모았어요. 여기 없는 내용은 편하게 문의해 주세요.', '처음 문의하시는 분들이 많이 궁금해하시는 내용이에요.'],
    review: () => ['실제 이용하신 고객님의 후기예요. [후기 출처를 적어 주세요]', '고객님이 남겨 주신 이야기를 그대로 옮겼어요.'],
    location: (f) => [`${j(f.name, '은', '는')} ${f.region || '[지역]'}에 있어요. 오시기 전에 전화 주시면 주차와 길을 안내해 드려요.`, '대중교통과 주차 안내를 확인하고 오세요.'],
    gallery: (f) => [`${f.name}의 실제 모습이에요.`, '직접 찍은 사진으로 보여 드려요.'],
    cases: (f) => [`${j(f.name, '이', '가')} 직접 진행한 사례예요. [사례 수·기간 등 실제 숫자를 적어 주세요]`, '실제 작업 사진과 함께 진행 내용을 정리했어요.'],
    team: (f) => [`${j(f.name, '을', '를')} 이끄는 사람들을 소개해요. [이름·경력을 적어 주세요]`, '직접 상담하고 끝까지 책임지는 담당자예요.'],
    history: () => ['[연도] [있었던 일] 순서로 적어 주세요.', '처음 시작한 해부터 지금까지 걸어온 길이에요.'],
    text: (f, m) => [`${m.label} 내용을 적어 주세요. ${f.name}에 맞게 다듬어 드려요.`, `${m.label} 안내입니다.`],
    contact: (f) => [`궁금한 점을 남겨 주시면 ${j(f.name, '이', '가')} 빠르게 연락드려요.`, '전화·문자·카톡 중 편한 방법으로 문의해 주세요.'],
  };
  const taglines = (f) => [
    `${f.region ? f.region + ' ' : ''}${f.sub}, ${f.name}`,
    `${f.sub}${f.years && f.years !== '1년 미만' ? ' ' + f.years + ' 경험' : ''}, 상담부터 꼼꼼하게`,
    `${j(f.cust || '고객', '이', '가')} 다시 찾는 ${f.sub}`,
  ];
  const keywords = (f) => {
    const r = (f.region2 || f.region || '').trim(), s = f.sub;
    return [r && `${r} ${s}`, r && `${r} ${s} 추천`, `${s} 견적`, r && `${r} ${f.name}`, `${s} 가격`].filter(Boolean).slice(0, 5);
  };
  return { IND, GOALS, CUSTOMERS, YEARS, MOODS, COLORS, CHANNELS, FORM_FIELDS, REGISTERED, TIMES, REGIONS, COMMON_FAQ, T, taglines, keywords };
})();
