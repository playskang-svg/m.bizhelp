// 홈페이지 PRD 마법사(/free). 12단계: 업종 → 목적 → 기본 정보 → 메뉴 → 메뉴별 내용 → 디자인 → 문의 연결 → 사업자 정보 → 검색 → 도메인 → 신청자 → 확인·신청.
// 상태는 이 기기(localStorage)에 늘 저장하고, 로그인한 회원은 서버(/api/prd/draft)에도 저장한다.
(() => {
  const D = window.PRD_DATA;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const LS = 'bh-prd-v1';
  const AI_MAX = 3;
  const PHONE_RE = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const PREV = {}; // 파일 아이디 → 미리보기(dataURL)

  const blank = () => ({
    v: 1, step: 1, cat: null, sub: null, subOther: '', catOther: '', goals: [],
    basic: { name: '', tagline: '', region1: '', region2: '', customers: [], years: '', links: [''], sns: {}, about: '' },
    menus: [], menusFor: '', pageType: 'one', content: {},
    design: { template: '', mood: '', color: '', logo: '', logoMode: '올리기', refUrl: '' },
    contact: { channels: [], phone: '', kakao: '', booking: '', email: '', formFields: [], notify: '', widgets: null },
    biz: { name: '', ceo: '', bizno: '', addr: '', tel: '', email: '', isShop: null, mailorder: '', privacy: '', showAddr: true },
    seo: { keywords: [], registered: [], competitors: '' },
    domain: { type: '', slug: '', slugOk: false, slugAuto: true, domain: '', registrar: '', dns: '' },
    applicant: { email: '', phone: '', name: '', time: '', agree: false, note: '', files: [], auto: {}, provider: '' },
    mode: '', freeCat: 'etc', done: null, add: {},
  });
  let S = blank();
  try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && s.v === 1) S = Object.assign(blank(), s); } catch {}
  // 연락처·이메일은 7단계에서 한 번만 받는다(contact.phone·contact.email). 사업자 정보·신청자·알림은 여기서 따라 채운다
  function migrate() {
    const c = S.contact, a = S.applicant, z = S.biz;
    if (!c.phone) c.phone = a.phone || z.tel || ''; if (!c.email) c.email = a.email || z.email || '';
    if (!S.basic.sns || typeof S.basic.sns !== 'object') S.basic.sns = {};
    if (!S.basic.sns.site && S.basic.links?.[0]) S.basic.sns.site = S.basic.links[0];
  }
  function sync() { const c = S.contact, a = S.applicant, z = S.biz; a.phone = z.tel = c.phone || ''; a.email = z.email = c.email || ''; c.notify = c.email || c.phone || ''; }
  migrate(); sync();
  let CFG = { providers: [], templates: [], member: null, pending: null, domainFee: 50000 };

  /* ---------- 경로로 읽고 쓰기 ---------- */
  const get = (p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), S);
  const KIND_L = { one: '한 페이지', multi: '여러 페이지', shop: '쇼핑몰', landing: '랜딩' };
  const proOk = () => true; // 2026-12-09~ 템플릿 잠금 없음: 모든 템플릿을 기본형에서 고른다
  const isPro = (slug) => CFG.templates.find((t) => t.slug === slug)?.tier === 'pro';
  // 요금(서버 pricing.js 를 /api/prd/config 로 받음). 무료: 4페이지까지·게시판·로그인·쇼핑몰 없음 / 유료: 기본 + 옵션
  const PRICE = () => CFG.price || { freeMax: 10, base: { name: '프리미엄', price: 588000, pages: 10, boards: 1, monthly: 49000, months: 12, dev: 0 }, addons: {} };
  const isLandM = (m) => m === 'landing' || m === 'landing_pro';
  // 2026-12-17~ 웹사이트 기본형(원페이지) 하나. 예전 랜딩 고급형(landing_pro)도 기본형으로 본다
  const LANDP = () => (PRICE().landings || {}).basic || { name: '웹사이트 기본형', list: 600000, price: 228000, monthly: 19000, months: 12 };
  const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
  const AD = () => (S.add && typeof S.add === 'object' ? S.add : (S.add = {}));
  const pageCount = () => (S.pageType === 'multi' ? S.menus.filter((m) => m.on).length || 1 : 1);
  const freeBlocks = () => []; // 기본형 하나로 바뀌어 막는 것이 없다(추가분은 비용으로 더함)
  const proCalc = () => { const P = PRICE(), a = AD(), n = pageCount(), minPage = Math.max(0, n - P.base.pages);
    const q = { page: Math.max(+a.page || 0, minPage), board: Math.max(0, +a.board || 0), login: a.login ? 1 : 0, member: a.member ? 1 : 0, booking: a.booking ? 1 : 0, shop: S.pageType === 'shop' ? 1 : 0, dom: S.domain.type && S.domain.type !== 'free' ? 1 : 0 };
    let total = P.base.price; const items = [];
    for (const [k, ad] of Object.entries(P.addons)) { const v = Math.min(ad.max, q[k] || 0); if (v) { total += v * ad.unit; items.push([k, ad, v]); } }
    return { total, items, q, minPage, n }; };
  const set = (p, v) => { const ks = p.split('.'); let o = S; ks.slice(0, -1).forEach((k) => { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }); o[ks.at(-1)] = v; save(); };
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  let saveT = 0, srvT = 0;
  function save() {
    clearTimeout(saveT);
    sync();
    saveT = setTimeout(() => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch {} progress(); document.dispatchEvent(new Event('wz:input')); }, 150);
    if (CFG.member) { clearTimeout(srvT); srvT = setTimeout(() => fetch('/api/prd/draft', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: S }) }).catch(() => {}), 1500); }
  }
  const toast = (() => { let el, t; return (msg) => { if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); } el.textContent = msg; el.classList.add('on'); clearTimeout(t); t = setTimeout(() => el.classList.remove('on'), 2600); }; })();

  /* ---------- 업종·메뉴 ---------- */
  const ind = () => D.IND.find((i) => i.key === S.cat?.key);
  const facts = () => {
    const sub = S.cat?.key === 'etc' ? S.catOther || '우리 업종' : S.sub?.label === '기타' ? S.subOther || S.cat?.label : S.sub?.label || S.cat?.label || '우리 업종';
    return { name: S.basic.name || '[상호]', sub, region: [S.basic.region1, S.basic.region2].filter((x) => x && x !== '전국·온라인').join(' '), region2: S.basic.region2, years: S.basic.years, cust: S.basic.customers.slice(0, 2).join('·') };
  };
  function ensureMenus() {
    const i = ind();
    if (!i || S.menusFor === i.key) return;
    S.menus = [...i.menus.map((m) => ({ ...m, on: true })), ...i.extra.map((m) => ({ ...m, on: false }))];
    S.menusFor = i.key;
  }
  const C = (key) => {
    if (!S.content[key]) S.content[key] = { text: '', photoMode: 'upload', photos: [], items: [], priceMode: '', hours: {}, faqs: [], source: '', park: '', transit: '' };
    return S.content[key];
  };
  const onMenus = () => S.menus.filter((m) => m.on);
  window.WZ = { state: () => S, menus: () => onMenus() }; // guide.js(위치 안내)가 읽는다
  const aiCount = () => onMenus().filter((m) => C(m.key).photoMode === 'ai').length;

  /* ---------- 공용 조각 ---------- */
  const Q = (label, type, body, { req, note } = {}) => `<div class="q"><div class="ql"><i>${type}</i><span>${label}</span>${req ? '<span class="req">필수</span>' : ''}</div>${body}${note ? `<p class="note">${note}</p>` : ''}</div>`;
  const chips = (path, list, { multi = true, add = false } = {}) => {
    const cur = get(path);
    return `<div class="chips">${list.map((v) => `<button type="button" class="chip" data-act="${multi ? 'tog' : 'pick'}" data-k="${path}" data-v="${esc(v)}" aria-pressed="${multi ? cur.includes(v) : cur === v}">${esc(v)}</button>`).join('')}${add ? `<button type="button" class="chip add" data-act="addchip" data-k="${path}">+ 직접 입력</button>` : ''}</div>`;
  };
  const inp = (path, { type = 'text', ph = '', max = 100, ac = 'off', mode = '', auto } = {}) =>
    `<input type="${type}" id="i-${path.replace(/\./g, '-')}" data-k="${path}" value="${esc(get(path))}" maxlength="${max}" placeholder="${esc(ph)}" autocomplete="${ac}"${mode ? ` inputmode="${mode}"` : ''}${auto ? ' class="auto"' : ''}>`;
  const area = (path, { ph = '', max = 1500, rows = 5 } = {}) => `<textarea id="i-${path.replace(/\./g, '-')}" data-k="${path}" maxlength="${max}" rows="${rows}" placeholder="${esc(ph)}">${esc(get(path))}</textarea>`;
  const sugBtn = (path, kind, m = '') => `<button type="button" class="sug-b" data-act="sug" data-k="${path}" data-kind="${kind}" data-m="${m}">추천 문구 받기</button><div class="sug" data-sug-for="${path}"></div>`;
  const F = (label, body, note = '') => `<div class="f"><label>${label}</label>${body}${note ? `<p class="note">${note}</p>` : ''}</div>`;
  // 추천 문구 고르기(콤보박스). 고르면 바로 칸에 들어가고, 고쳐 써도 된다
  const sugSel = (path, list, label = '추천 문구에서 고르기') => `<select class="sug-sel" data-sug="${path}" aria-label="${label}"><option value="">✦ ${label} (${list.length}개)</option>${list.map((t) => `<option${get(path) === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const sel = (path, opts, ph = '선택') => `<select data-k="${path}" aria-label="${esc(ph)}"><option value="">${esc(ph)}</option>${opts.map((o) => `<option${get(path) === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const ICON = {
    insta: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".5" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig)"/><circle cx="12" cy="12" r="4.3" fill="none" stroke="#fff" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.3" fill="#fff"/></svg>',
    blog: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="6" fill="#03c75a"/><text x="12" y="16.5" text-anchor="middle" font-size="11" font-weight="900" fill="#fff" font-family="Arial">blog</text></svg>',
    youtube: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="1.5" y="4.5" width="21" height="15" rx="4.5" fill="#ff0000"/><path d="M10 8.6v6.8l5.8-3.4z" fill="#fff"/></svg>',
    site: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#5b6573"/><path d="M2 12h20M12 2c3 3.2 3 16.8 0 20M12 2c-3 3.2-3 16.8 0 20" fill="none" stroke="#fff" stroke-width="1.4"/></svg>',
  };
  const snsUrl = (k, v) => { v = String(v || '').trim(); if (!v) return ''; if (/^https?:\/\//i.test(v)) return v; if (k === 'insta') return 'https://instagram.com/' + v.replace(/^@/, '').replace(/^(www\.)?instagram\.com\//i, ''); if (k === 'youtube' && v.startsWith('@')) return 'https://youtube.com/' + v; return 'https://' + v.replace(/^\/+/, ''); };

  /* ---------- 단계 ---------- */
  const STEPS = [
    { n: '업종', r: stepCat }, { n: '홈페이지 목적', r: stepGoal }, { n: '기본 정보', r: stepBasic }, { n: '메뉴 구성', r: stepMenus },
    { n: '메뉴별 내용', r: stepContent }, { n: '디자인', r: stepDesign }, { n: '문의 연결', r: stepContact }, { n: '사업자 정보', r: stepBiz },
    { n: '검색 노출', r: stepSeo }, { n: '도메인', r: stepDomain }, { n: '신청자 정보', r: stepApplicant }, { n: '확인 · 신청', r: stepReview },
  ];
  const head = (small, title, desc) => `<h2 class="st-h"><small>${small}</small>${title}</h2>${desc ? `<p class="st-d">${desc}</p>` : ''}`;

  function stepCat() {
    const i = ind();
    return `<div class="card">${head('1단계', '어떤 일을 하시나요?', '고르시면 업종에 맞는 메뉴와 문구를 추천해 드려요.')}
${Q('업종', '선택', `<div class="cards">${D.IND.map((x) => `<button type="button" class="opt" data-act="cat" data-v="${x.key}" aria-pressed="${S.cat?.key === x.key}"><b>${esc(x.label)}</b><span>${esc(x.desc)}</span></button>`).join('')}</div>`, { req: true })}
${i?.other ? Q('어떤 일을 하시나요?', '단답', inp('catOther', { ph: '예: 세차장, 포토스튜디오, 공방', max: 30 }), { req: true, note: '적어 주신 업종에 맞춰 메뉴와 문구를 다듬어 드려요.' }) : ''}
${i && !i.other ? Q('세부 업종', '선택', `<div class="chips">${i.subs.map((s) => { const [l] = Array.isArray(s) ? s : [s]; return `<button type="button" class="chip" data-act="sub" data-v="${esc(l)}" aria-pressed="${S.sub?.label === l}">${esc(l)}</button>`; }).join('')}<button type="button" class="chip" data-act="sub" data-v="기타" aria-pressed="${S.sub?.label === '기타'}">기타</button></div>
${S.sub?.label === '기타' ? `<div class="f">${inp('subOther', { ph: '하시는 일을 짧게 적어 주세요', max: 30 })}<p class="note">적어 주신 업종에 맞춰 제작 담당이 메뉴를 다듬어요.</p></div>` : ''}`) : ''}
</div>`;
  }
  function stepGoal() {
    return `<div class="card">${head('2단계', '손님이 홈페이지에서 무엇을 하길 바라세요?', '여러 개 골라도 돼요. 고른 것에 맞춰 첫 화면의 큰 버튼과 문의 방법이 정해져요.')}
${Q('목적', '선택 · 복수', chips('goals', D.GOALS))}</div>`;
  }
  function stepBasic() {
    const f = facts();
    return `<div class="card">${head('3단계', '기본 정보', '')}
${Q('상호(업체명)', '단답', inp('basic.name', { ph: '간판에 쓰는 이름 그대로', max: 60, ac: 'organization' }), { req: true })}
${Q('한 줄 소개', '선택', `${sugSel('basic.tagline', D.tagList(S.cat?.key))}${inp('basic.tagline', { ph: '고르면 여기 들어와요. 고쳐 써도 돼요', max: 60 })}`, { note: '업종에 맞는 문구를 골라 두었어요.' })}
${Q('영업 지역', '선택', `<div class="row2 stack"><select data-k="basic.region1" aria-label="시·도"><option value="">시·도 선택</option>${Object.keys(D.REGIONS).map((r) => `<option${S.basic.region1 === r ? ' selected' : ''}>${r}</option>`).join('')}</select>${inp('basic.region2', { ph: '시·군·구', max: 30 })}</div>`)}
${Q('주요 고객', '선택 · 복수', chips('basic.customers', D.CUSTOMERS))}
${Q('업력', '선택', chips('basic.years', D.YEARS, { multi: false }))}
${Q('SNS·쓰고 있는 주소', '있는 것만', `<div class="sns">${D.SNS.map(([k, l, ph]) => `<label class="sns-r"><span class="sns-i" title="${esc(l)}">${ICON[k]}</span><span class="sns-l">${esc(l)}</span>${inp(`basic.sns.${k}`, { type: 'text', ph, max: 200 })}</label>`).join('')}</div>`, { note: '넣어 주신 계정은 홈페이지에 아이콘 버튼으로 연결해 드려요. 빈칸은 넣지 않아요.' })}
</div>`;
  }
  function stepMenus() {
    ensureMenus();
    if (!ind()) return `<div class="card">${head('4단계', '메뉴 구성', '')}<p>먼저 1단계에서 업종을 골라 주세요.</p><button type="button" class="ghost" data-act="go" data-v="1">업종 고르러 가기</button></div>`;
    return `<div class="card">${head('4단계', '어떤 메뉴를 넣을까요?', `${esc(S.cat.label)} 업종에 맞는 메뉴를 미리 골라 두었어요. 빼거나 더하고, 화살표로 순서를 바꾸세요.`)}
${Q('메뉴', '선택', `<div class="menus">${S.menus.map((m, n) => `<div class="mi${m.on ? '' : ' off'}"><input type="checkbox" id="mn-${n}" data-act="mon" data-v="${n}"${m.on ? ' checked' : ''}><label class="ml" for="mn-${n}">${esc(m.label)}</label>${m.custom ? `<button type="button" class="ghost" style="padding:4px 10px" data-act="mdel" data-v="${n}">삭제</button>` : ''}<span class="mv"><button type="button" data-act="mup" data-v="${n}" aria-label="위로"${n ? '' : ' disabled'}>↑</button><button type="button" data-act="mdown" data-v="${n}" aria-label="아래로"${n < S.menus.length - 1 ? '' : ' disabled'}>↓</button></span></div>`).join('')}</div>
<div class="f" style="display:flex;gap:6px"><input type="text" id="m-new" maxlength="20" placeholder="메뉴 이름 직접 추가"><button type="button" class="ghost" data-act="madd">추가</button></div>`)}
${Q('페이지 구조', '선택', `<div class="cards"><button type="button" class="opt" data-act="pick" data-k="pageType" data-v="one" aria-pressed="${S.pageType === 'one'}"><b>한 페이지 스크롤형</b><span>기본형 · 메뉴가 한 화면에 차례로</span></button><button type="button" class="opt" data-act="pick" data-k="pageType" data-v="multi" aria-pressed="${S.pageType === 'multi'}"><b>메뉴별 여러 페이지</b><span>기본 ${PRICE().base.pages}페이지까지 · 메뉴마다 한 페이지</span></button><button type="button" class="opt" data-act="pick" data-k="pageType" data-v="shop" aria-pressed="${S.pageType === 'shop'}"><b>쇼핑몰형</b><span>추가 개발 · 상품 목록·상세·주문까지</span></button><button type="button" class="opt" data-act="pick" data-k="pageType" data-v="landing" aria-pressed="${S.pageType === 'landing'}"><b>랜딩(신청 한 화면)</b><span>기본형 · 이벤트·상담 신청에 집중</span></button></div>${S.pageType === 'multi' ? `<p class="note">켠 메뉴 하나가 한 페이지예요. 지금 <b>${pageCount()}페이지</b>${pageCount() > PRICE().base.pages ? ` · 기본 ${PRICE().base.pages}페이지를 넘는 ${pageCount() - PRICE().base.pages}페이지는 추가 개발비가 붙어요` : ' · 기본형에 들어가요'}.</p>` : S.pageType === 'shop' ? '<p class="note">쇼핑몰은 추가 개발(1회 비용)로 진행돼요.</p>' : ''}`)}
</div>`;
  }

  const PM = [['upload', '사진 올리기'], ['ai', 'AI로 만들기'], ['stock', '무료 이미지로'], ['later', '나중에 보내기']];
  function photoBlock(m) {
    const c = C(m.key);
    const aiFull = c.photoMode !== 'ai' && aiCount() >= AI_MAX;
    return `<div class="f"><label>사진</label><div class="pm">${PM.map(([v, l]) => {
      const dis = v === 'ai' && (m.real || aiFull);
      return `<button type="button" class="chip" data-act="pmode" data-m="${m.key}" data-v="${v}" aria-pressed="${c.photoMode === v}"${dis ? ' disabled' : ''}>${l}</button>`;
    }).join('')}</div>
${m.real ? '<p class="note">이 메뉴는 실제 모습을 보여 줘야 해서 AI 이미지를 쓰지 않아요. 실제 사진을 올리거나 나중에 보내 주세요.</p>' : aiFull ? `<p class="note">AI 이미지는 메뉴 ${AI_MAX}곳까지 요청할 수 있어요. 더 필요하면 메일로 알려 주세요.</p>` : ''}
${c.photoMode === 'upload' ? `<div class="thumbs">${c.photos.map((id) => `<div class="th"><img src="${PREV[id] || `/api/prd/file/${id}`}" alt=""><button type="button" data-act="phdel" data-m="${m.key}" data-v="${id}" aria-label="사진 빼기">×</button></div>`).join('')}${c.photos.length < 6 ? `<label class="drop">+ 사진<br>(최대 6장)<input type="file" accept="image/*" multiple hidden data-up="${m.key}"></label>` : ''}</div>` : ''}
${c.photoMode === 'ai' ? `<div class="ai-box">제작할 때 <b>${esc(m.label)}</b>에 어울리는 AI 예시 이미지를 만들어 넣어요. 실제 사진이 아니라는 표시를 붙여요.${F('원하는 장면 (선택)', inp(`content.${m.key}.aiPrompt`, { ph: '넣고 싶은 장면을 짧게 (분위기·색·대상)', max: 120 }))}</div>` : ''}
${c.photoMode === 'stock' ? '<p class="note">저작권 걱정 없는 무료 이미지 중에서 제작 담당이 골라 넣어요.</p>' : ''}
${c.photoMode === 'later' ? '<p class="note">신청 뒤 받은 메일에 답장으로 사진을 보내 주시면 돼요.</p>' : ''}</div>`;
  }
  function typeBlock(m) {
    const c = C(m.key), k = `content.${m.key}`;
    if (m.type === 'list' || m.type === 'price') {
      if (!c.items.length) c.items = [{ name: '', desc: '', price: '' }];
      return `${m.type === 'price' ? `<div class="f"><label>가격 공개 방식</label>${chips(`${k}.priceMode`, ['가격 공개', '문의 후 안내', '시작가만'], { multi: false })}</div>` : ''}
<div class="f"><label>${m.type === 'price' ? '가격 항목' : '항목'} <small style="font-weight:400;color:var(--muted)">이름 · 설명 · 가격</small></label><div class="items">${c.items.map((it, n) => `<div class="it">${inp(`${k}.items.${n}.name`, { ph: '이름', max: 30 })}<span class="d">${inp(`${k}.items.${n}.desc`, { ph: '설명', max: 100 })}</span>${inp(`${k}.items.${n}.price`, { ph: '가격', max: 20 })}<button type="button" class="x" data-act="itdel" data-m="${m.key}" data-v="${n}" aria-label="항목 빼기">×</button></div>`).join('')}</div>${c.items.length < 12 ? `<button type="button" class="addb" data-act="itadd" data-m="${m.key}">+ 항목 추가</button>` : ''}</div>`;
    }
    if (m.type === 'hours') {
      const days = ['월', '화', '수', '목', '금', '토', '일'];
      return `<div class="f"><label>요일별 시간 <small style="font-weight:400;color:var(--muted)">여는 시간 · 닫는 시간</small></label><div class="hours">${days.map((d) => { const h = c.hours[d] || {}; return `<div class="hr"><b>${d}</b>${sel(`${k}.hours.${d}.o`, D.HOURS_T, '여는 시간')}${sel(`${k}.hours.${d}.c`, D.HOURS_T, '닫는 시간')}<label><input type="checkbox" data-act="hoff" data-m="${m.key}" data-v="${d}"${h.off ? ' checked' : ''}>휴무</label></div>`; }).join('')}</div></div>${F('휴무일·공휴일 안내', sel(`${k}.holiday`, D.HOLIDAYS, '휴무 방식 고르기'))}`;
    }
    if (m.type === 'faq') {
      if (!c.faqs.length) c.faqs = [...new Set([...(ind()?.faq || []), ...D.COMMON_FAQ])].slice(0, 7).map((q, n) => ({ q, on: n < 5, a: '' }));
      return `<div class="f"><label>자주 묻는 질문 <small style="font-weight:400;color:var(--muted)">넣을 질문을 체크하고 답을 적어 주세요</small></label><div class="faqs">${c.faqs.map((f, n) => `<div class="fq"><label class="fq-q"><input type="checkbox" data-act="fqon" data-m="${m.key}" data-v="${n}"${f.on ? ' checked' : ''}>${esc(f.q)}</label>${f.on ? area(`${k}.faqs.${n}.a`, { ph: '답변', max: 300, rows: 2 }) : ''}</div>`).join('')}</div></div>`;
    }
    if (m.type === 'review') return `<div class="f"><label>후기 출처</label>${chips(`${k}.source`, ['네이버 리뷰', '카카오맵', '구글 리뷰', '직접 받은 후기'], { multi: false })}<p class="note">실제 받은 후기만 실어요. 지어낸 후기는 넣지 않아요.</p></div>`;
    if (m.type === 'location') {
      if (c.map === undefined) c.map = '네이버 지도';
      return `${F('주소', inp('biz.addr', { ph: '도로명 주소', max: 100, ac: 'street-address' }), '8단계 사업자 정보의 주소와 같이 쓰여요.')}
${F('지도 넣기 <span class="free-tag">기본 포함</span>', `${chips(`${k}.map`, ['네이버 지도', '카카오맵', '지도 없이'], { multi: false })}${c.map && c.map !== '지도 없이' ? inp(`${k}.mapUrl`, { type: 'url', ph: c.map === '카카오맵' ? '카카오맵 공유 링크 (선택)' : '네이버 지도 공유 링크 naver.me/... (선택)', max: 200 }) : ''}`, '링크가 없어도 주소로 찾아 지도와 길찾기 버튼을 넣어 드려요.')}
${F('주차', chips(`${k}.park`, ['주차 가능', '주변 유료주차', '주차 불가'], { multi: false }))}${F('대중교통', inp(`${k}.transit`, { ph: '가까운 역·정류장에서 오는 길', max: 80 }))}`;
    }
    if (S.cat?.key === 'estate' && (m.key === 'listings' || m.key === 'agent')) return '<div class="warn">매물을 광고할 때는 중개사무소 이름·주소·연락처·등록번호와 대표 중개사 이름을 함께 적어야 해요(공인중개사법). 사업자 정보 단계에 적어 주시면 제작 때 넣어 드려요.</div>';
    if (S.cat?.key === 'care' && (m.key === 'apply' || m.key === 'program')) return '<div class="warn">본인부담금 면제·할인이나 선물 제공으로 이용자를 모으는 표현은 쓸 수 없어요(노인장기요양보험법). 비용은 등급·이용 시간별 기준으로 안내해 드려요.</div>';
    if (S.cat?.key === 'staff' && m.key === 'fee') return '<div class="warn">유료 직업소개소는 등록번호와 정해진 수수료 기준을 함께 적는 것이 좋아요. 제작 때 확인해서 넣어 드려요.</div>';
    if (S.cat?.key === 'clinic' || S.cat?.key === 'beauty') return m.type === 'cases' || m.key === 'price' ? '<div class="warn">의료·미용 광고는 과장 표현(최고·유일·100%)과 치료 전후 사진 사용이 제한될 수 있어요. 제작 때 규정에 맞게 다듬어 드려요.</div>' : '';
    return '';
  }
  function stepContent() {
    ensureMenus();
    const ms = onMenus();
    if (!ms.length) return `<div class="card">${head('5단계', '메뉴별 내용', '')}<p>4단계에서 메뉴를 먼저 골라 주세요.</p></div>`;
    return `<div class="card">${head('5단계', '메뉴마다 내용을 채워요', '‘추천 문구 받기’를 누르면 업종과 상호에 맞는 초안이 나와요. 그대로 써도, 고쳐 써도 돼요. 비워 두면 신청서에 ‘추후 확인’으로 남아요.')}
${ms.map((m, n) => { const c = C(m.key); const filled = c.text || c.photos.length || c.photoMode !== 'upload' || c.items.some((i) => i.name); return `<details class="mc"${n === 0 || S.openMenu === m.key ? ' open' : ''} data-mc="${m.key}"><summary><span class="dot${filled ? ' on' : ''}"></span>${esc(m.label)}</summary><div class="mc-b">
${F('글', `${sugSel(`content.${m.key}.text`, D.phrases(S.cat?.key, m.type))}${area(`content.${m.key}.text`, { ph: `위에서 고르면 여기 들어와요. ${m.label} 내용을 고쳐 써도 돼요`, max: 1500 })}`, '[ ] 부분은 실제 내용으로 바꿔 주세요. 비워 두면 제작 담당이 채워요.')}
${typeBlock(m)}${m.type !== 'contact' ? photoBlock(m) : ''}</div></details>`; }).join('')}
</div>`;
  }
  function stepDesign() {
    const i = ind();
    const want = S.sub?.tpl || i?.tpl || [];
    let list = CFG.templates.filter((t) => want.includes(t.slug) || want.includes(t.cat) || (t.inds || []).includes(i?.key));
    if (!list.length) list = CFG.templates;
    const pt = S.pageType || 'one';
    // 고른 홈페이지 종류(여러 페이지·쇼핑몰·랜딩)가 이 업종에 없으면 다른 업종의 같은 종류 템플릿도 보여 준다
    for (const k of ['free', 'pro']) if (!list.some((t) => (t.kind || 'one') === pt && (t.tier === 'pro') === (k === 'pro'))) list = list.concat(CFG.templates.filter((t) => (t.kind || 'one') === pt && (t.tier === 'pro') === (k === 'pro') && !list.includes(t)));
    list = [...list].sort((a, b) => (b.kind === pt) - (a.kind === pt));
    // 무료·유료를 한 줄에 번갈아 섞는다(옆으로 넘기며 고르기). 유료는 결제 전이면 누르는 즉시 결제 화면으로 간다
    const free = list.filter((t) => t.tier !== 'pro'), pro = list.filter((t) => t.tier === 'pro');
    const mixed = []; for (let a = 0, b = 0; a < free.length || b < pro.length;) { if (a < free.length) mixed.push(free[a++]); if (b < pro.length) mixed.push(pro[b++]); }
    const card = (t) => { const isP = t.tier === 'pro', lock = isP && !proOk(); return `<div class="tpw${isP ? ' pro' : ''}"><button type="button" class="tp${lock ? ' locked' : ''}" data-act="${lock ? 'paypro' : 'pick'}" data-k="design.template" data-v="${t.slug}" aria-pressed="${S.design.template === t.slug}" aria-label="${esc(t.name)} 템플릿${lock ? ' · 결제 후 선택 가능' : ''}"><img src="/img/shots/${t.slug}-m.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'">${lock ? `<span class="tpl-lock" aria-hidden="true"><svg viewBox="0 0 16 16" width="15" height="15"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></span>` : ''}<div><b>${esc(t.name)}</b>${esc(t.title)}<em class="tpk">${KIND_L[t.kind] || '한 페이지'}</em></div></button><a class="tpv" href="/templates/${t.slug}/" target="_blank" rel="noopener">미리보기</a></div>`; };
    const chosen = CFG.templates.find((t) => t.slug === S.design.template);
    return `<div class="card">${head('6단계', '디자인', '옆으로 넘기며 마음에 드는 템플릿을 고르세요. 색·글꼴·사진·섹션 순서는 업체에 맞게 바꿔 드려요.')}
${Q('템플릿', '선택', `${chosen ? `<p class="tpl-pick">고른 템플릿 <b>${esc(chosen.name)}</b></p>` : ''}<div class="tpstrip"><button type="button" class="tps-b prev" data-act="tpscroll" data-v="-1" aria-label="앞 템플릿">‹</button><div class="tpls" id="tpls">${mixed.map(card).join('')}</div><button type="button" class="tps-b next" data-act="tpscroll" data-v="1" aria-label="다음 템플릿">›</button></div><p class="note">모든 템플릿을 기본형에서 고를 수 있어요.</p>`, { note: '골라 두지 않으면 제작 담당이 업종에 맞는 것을 추천해 드려요.' })}${Q('분위기', '선택', chips('design.mood', D.MOODS, { multi: false }))}
${Q('대표색', '선택', `<div class="colors">${D.COLORS.map((c) => `<button type="button" class="sw" style="background:${c}" data-act="pick" data-k="design.color" data-v="${c}" aria-pressed="${S.design.color === c}" aria-label="색 ${c}"></button>`).join('')}<input type="color" data-k="design.color" value="${S.design.color || '#1f3a5f'}" aria-label="직접 고르기"><span class="note" style="margin:0">로고 색에 맞추고 싶으면 로고를 올려 주세요.</span></div>`)}
${Q('로고', '업로드', `${chips('design.logoMode', ['올리기', '상호 글자로 만들어 주세요'].map((x) => x), { multi: false })}${S.design.logoMode !== '상호 글자로 만들어 주세요' ? `<div class="thumbs">${S.design.logo ? `<div class="th"><img src="${PREV[S.design.logo] || `/api/prd/file/${S.design.logo}`}" alt=""><button type="button" data-act="logodel" aria-label="로고 빼기">×</button></div>` : '<label class="drop">+ 로고<input type="file" accept="image/*" hidden data-up="__logo"></label>'}</div>` : ''}`)}
${Q('참고하고 싶은 사이트', '단답', inp('design.refUrl', { type: 'url', ph: 'https://', max: 200 }))}
</div>`;
  }
  function stepContact() {
    const ch = S.contact.channels;
    if (!S.contact.formFields.length && !S.contact._init) { S.contact.formFields = ['이름', '연락처', '내용']; S.contact._init = 1; }
    const has = (k) => ch.includes(k);
    if (!Array.isArray(S.contact.widgets)) S.contact.widgets = ['네이버 지도', '전화 바로 걸기 버튼'];
    const au = S.applicant.auto || {};
    return `<div class="card">${head('7단계', '연락처와 문의 방법', '휴대폰과 이메일은 여기서 한 번만 적으면 돼요.')}
${Q('연락처', '한 번만 입력', `<div class="row2 stack">${F(`휴대폰 *${au.phone ? '<span class="auto-tag">자동 입력됨</span>' : ''}`, inp('contact.phone', { type: 'tel', ph: '010-0000-0000', max: 13, ac: 'tel', mode: 'tel', auto: au.phone }))}${F(`이메일 *${au.email ? '<span class="auto-tag">자동 입력됨</span>' : ''}`, inp('contact.email', { type: 'email', ph: 'name@example.com', max: 100, ac: 'email', mode: 'email', auto: au.email }))}</div>${!CFG.member ? '<button type="button" class="ghost wide" data-act="join" style="margin:4px 0 0">카카오·네이버·Google로 가입하고 자동 입력</button>' : ''}`, { req: true, note: '홈페이지 대표 연락처, 맨 아래 사업자 정보, 신청자 연락처, 문의 알림에 모두 이 값이 들어가요.' })}
${Q('손님이 연락할 방법', '선택 · 복수', `<div class="chips">${D.CHANNELS.map(([k, l]) => `<button type="button" class="chip" data-act="tog" data-k="contact.channels" data-v="${k}" aria-pressed="${has(k)}">${l}</button>`).join('')}</div>`)}
${Q('홈페이지에 넣을 기능 <span class="free-tag">기본 포함</span>', '선택 · 복수', chips('contact.widgets', D.WIDGETS), { note: '기본형에 들어가요. 네이버 지도는 사업장 주소로 넣어 드려요.' })}
${has('kakao') ? F('카카오톡 채널 주소', inp('contact.kakao', { type: 'url', ph: 'https://pf.kakao.com/...', max: 200 })) : ''}
${has('booking') ? F('네이버 예약 주소', inp('contact.booking', { type: 'url', ph: 'https://booking.naver.com/...', max: 200 })) : ''}
${has('form') ? Q('문의폼 항목', '선택 · 복수', chips('contact.formFields', D.FORM_FIELDS)) : ''}
</div>`;
  }
  function stepBiz() {
    if (S.biz.isShop === null) S.biz.isShop = !!ind()?.shop;
    if (!S.biz.name && S.basic.name) S.biz.name = S.basic.name;
    return `<div class="card">${head('8단계', '사업자 정보 (홈페이지 맨 아래)', '법으로 표기해야 하는 정보예요. 모르는 칸은 비워 두셔도 돼요.')}
<div class="row2 stack">${F('상호', inp('biz.name', { max: 60 }))}${F('대표자', inp('biz.ceo', { max: 30 }))}</div>
${F('사업자등록번호', inp('biz.bizno', { ph: '000-00-00000', max: 12, mode: 'numeric' }))}
${F('사업장 주소', inp('biz.addr', { ph: '도로명 주소', max: 100, ac: 'street-address' }))}
<p class="note">대표전화·이메일은 7단계에서 적은 <b>${esc(S.contact.phone || '휴대폰')}</b> · <b>${esc(S.contact.email || '이메일')}</b>을 그대로 써요. <button type="button" class="sug-b" data-act="go" data-v="7" style="padding:0">바꾸기</button></p>
${Q('온라인 판매(쇼핑몰)를 하시나요?', '선택', `<div class="chips"><button type="button" class="chip" data-act="shop" data-v="1" aria-pressed="${S.biz.isShop === true}">네, 판매해요</button><button type="button" class="chip" data-act="shop" data-v="0" aria-pressed="${S.biz.isShop === false}">아니요</button></div>`)}
${S.biz.isShop ? `<div class="row2 stack">${F('통신판매업 신고번호 *', inp('biz.mailorder', { ph: '신고증에 적힌 번호', max: 40 }))}${F('개인정보 보호책임자 *', inp('biz.privacy', { ph: '이름', max: 30 }))}</div><p class="note">쇼핑몰은 두 항목을 꼭 표기해야 해요.</p>` : ''}
<label class="agree"><input type="checkbox" data-act="showaddr"${S.biz.showAddr ? ' checked' : ''}><span>홈페이지 아래쪽에 주소·전화를 공개할게요.</span></label>
</div>`;
  }
  function stepSeo() {
    const sug = D.keywords(facts()).filter((k) => !S.seo.keywords.includes(k));
    return `<div class="card">${head('9단계', '손님이 어떤 말로 찾을까요?', '검색창에 칠 것 같은 말을 3개쯤 골라 주세요. 제목·설명·구조화 데이터에 넣어요.')}
${Q('검색어', '단답', `<div class="chips">${S.seo.keywords.map((k) => `<button type="button" class="chip" data-act="kwdel" data-v="${esc(k)}" aria-pressed="true">${esc(k)} ×</button>`).join('')}</div>
<div class="f" style="display:flex;gap:6px"><input type="text" id="kw-new" maxlength="30" placeholder="지역 + 하는 일"><button type="button" class="ghost" data-act="kwadd">추가</button></div>
${sug.length ? `<p class="note">추천: 누르면 들어가요</p><div class="chips">${sug.map((k) => `<button type="button" class="chip add" data-act="kwpick" data-v="${esc(k)}">+ ${esc(k)}</button>`).join('')}</div>` : ''}`)}
${Q('이미 등록한 곳', '선택 · 복수', chips('seo.registered', D.REGISTERED))}
${Q('경쟁·참고 업체', '단답', inp('seo.competitors', { ph: '업체명이나 주소', max: 200 }))}
<p class="note">검색 노출은 돕는 작업이며 상위 노출을 보장하지 않아요.</p></div>`;
  }
  function stepDomain() {
    const d = S.domain, fee = CFG.domainFee.toLocaleString('ko-KR');
    return `<div class="card">${head('10단계', '홈페이지 주소는 어떻게 할까요?', '')}
${Q('도메인', '선택', `<div class="cards">
<button type="button" class="opt" data-act="dom" data-v="free" aria-pressed="${d.type === 'free'}"><b>무료 주소 사용</b><span>m.bizhelp.kr/h/상호 · 0원</span></button>
<button type="button" class="opt" data-act="dom" data-v="connect" aria-pressed="${d.type === 'connect'}"><b>가진 도메인 연결</b><span>작업비 ${fee}원</span></button>
<button type="button" class="opt" data-act="dom" data-v="buy" aria-pressed="${d.type === 'buy'}"><b>새로 사고 싶어요</b><span>구매 실비 + 연결 ${fee}원 · 상담</span></button></div>`, { req: true })}
${d.type === 'free' ? F('원하는 주소', `<div class="slug"><span>m.bizhelp.kr/h/</span><input type="text" id="i-slug" data-k="domain.slug" value="${esc(d.slug)}" maxlength="30" autocapitalize="off" spellcheck="false" placeholder="영문 주소"></div><p class="note" id="slug-st" aria-live="polite">${d.slug ? (d.slugOk ? `<span class="st-ok">쓸 수 있어요 · https://m.bizhelp.kr/h/${esc(d.slug)}</span>` : '확인 중…') : '영문 소문자·숫자·하이픈으로 4~30자. 상호를 적으셨다면 자동으로 채워져요.'}</p><div class="alts" id="slug-alts"></div>`) : ''}
${d.type === 'connect' ? `${F('도메인 주소', inp('domain.domain', { ph: 'mycompany.co.kr', max: 100 }))}
${Q('도메인 구매처', '선택', chips('domain.registrar', ['가비아', '카페24', '후이즈', '호스팅KR', '기타', '모름'], { multi: false }))}
${Q('DNS 설정', '선택', chips('domain.dns', ['직접 할 수 있어요', '원격으로 도와주세요'], { multi: false }))}
<div class="warn">연결 작업비 ${fee}원이 추가돼요. 도메인 연장 비용은 사장님 부담이에요.</div>` : ''}
${d.type === 'buy' ? `${F('원하는 도메인 (있으면)', inp('domain.domain', { ph: '원하는 주소', max: 100 }))}<div class="warn">구매 비용은 실비, 연결 작업비 ${fee}원이 추가돼요. 담당자가 사용 가능한 주소를 찾아 연락드려요.</div>` : ''}
</div>`;
  }
  function stepApplicant() {
    const a = S.applicant, au = a.auto || {};
    const tag = (k) => (au[k] ? '<span class="auto-tag">자동 입력됨</span>' : '');
    return `<div class="card">${head('11단계', '신청자 정보', CFG.member ? `${esc(CFG.member.name)}님 계정 정보로 채웠어요. 고쳐도 돼요.` : '완성된 주소와 신청서 사본은 7단계에서 적은 연락처로 보내 드려요.')}
<div class="me-box"><span>연락받을 곳</span><b>${esc(S.contact.phone || '휴대폰 미입력')}</b><b>${esc(S.contact.email || '이메일 미입력')}</b><button type="button" class="sug-b" data-act="go" data-v="7" style="padding:0">${S.contact.phone && S.contact.email ? '바꾸기' : '입력하러 가기'}</button></div>
${F(`담당자 이름${tag('name')}`, inp('applicant.name', { ph: '홍길동', max: 50, ac: 'name', auto: au.name }))}
${Q('연락 받기 편한 시간', '선택', chips('applicant.time', D.TIMES, { multi: false }))}
<label class="agree"><input type="checkbox" data-act="agree"${a.agree ? ' checked' : ''}><span><b>[필수]</b> 신청 처리를 위한 <a href="/privacy" target="_blank">개인정보 수집·이용</a>에 동의해요.</span></label>
${Q('개발자에게 전할 말', '서술', `${area('applicant.note', { ph: '앞에서 못 적은 요청, 꼭 넣고 싶은 기능, 피하고 싶은 디자인, 마감 일정 등을 자유롭게 적어 주세요.', max: 2000, rows: 7 })}<div class="cnt"><span id="note-n">${a.note.length}</span> / 2,000자</div>
<div class="thumbs">${a.files.map((f) => `<div class="th" style="width:auto;padding:8px 34px 8px 10px;height:auto;font-size:13px">${esc(f.name)}<button type="button" data-act="docdel" data-v="${f.id}" aria-label="첨부 빼기">×</button></div>`).join('')}${a.files.length < 3 ? '<label class="drop" style="width:auto;padding:0 14px">+ 참고 파일 첨부<br>(회사소개서 등, 1MB·3개까지)<input type="file" hidden data-up="__doc" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.hwp,.png,.jpg,.jpeg"></label>' : ''}</div>`)}
</div>`;
  }

  /* ---------- 신청서(PRD) 만들기 ---------- */
  const PM_L = Object.fromEntries(PM);
  const val = (v) => (Array.isArray(v) ? v.filter(Boolean) : String(v ?? '').trim());
  function buildPrd() {
    const b = S.basic, d = S.design, ct = S.contact, z = S.biz, dm = S.domain, a = S.applicant;
    const tpl = CFG.templates.find((t) => t.slug === d.template);
    const chL = Object.fromEntries(D.CHANNELS);
    const fee = CFG.domainFee;
    const extra = dm.type && dm.type !== 'free' ? fee : 0;
    const content = onMenus().flatMap((m) => {
      const c = C(m.key), rows = [[`${m.label} · 글`, val(c.text)]];
      if (c.items?.some((i) => i.name)) rows.push([`${m.label} · 항목`, c.items.filter((i) => i.name).map((i) => `${i.name}${i.desc ? ' — ' + i.desc : ''}${i.price ? ' (' + i.price + ')' : ''}`)]);
      if (c.priceMode) rows.push([`${m.label} · 가격 공개`, c.priceMode]);
      if (m.type === 'hours') rows.push([`${m.label} · 시간`, ['월', '화', '수', '목', '금', '토', '일'].map((x) => { const h = c.hours[x] || {}; return h.off ? `${x} 휴무` : h.o || h.c ? `${x} ${h.o || '?'}~${h.c || '?'}` : ''; }).filter(Boolean).concat(c.holiday ? [c.holiday] : [])]);
      if (m.type === 'faq') rows.push([`${m.label} · 질문`, c.faqs.filter((f) => f.on).map((f) => `Q. ${f.q} / A. ${f.a || '추후 확인'}`)]);
      if (c.source) rows.push([`${m.label} · 후기 출처`, c.source]);
      if (c.park || c.transit) rows.push([`${m.label} · 교통`, [c.park, c.transit].filter(Boolean)]);
      if (m.type !== 'contact') rows.push([`${m.label} · 사진`, { files: c.photoMode === 'upload' ? c.photos : [], note: c.photoMode === 'upload' ? (c.photos.length ? '' : '사진 없음') : `${PM_L[c.photoMode]}${c.photoMode === 'ai' ? ' (AI 예시 표시)' + (c.aiPrompt ? ' · ' + c.aiPrompt : '') : ''}` }]);
      return rows;
    });
    const modeL = { free: `${PRICE().base.name}으로 신청`, pro: `${PRICE().base.name}으로 신청`, landing: '웹사이트 기본형', landing_pro: '웹사이트 기본형', sian: '시안 먼저 받기' }[S.mode] || '';
    const LD = LANDP(S.mode);
    const domL = { free: '무료 주소', connect: '가진 도메인 연결', buy: '도메인 새로 구매 상담' }[dm.type] || '';
    const prd = [
      { h: '1. 개요', rows: [['상호', b.name], ['업종', S.cat?.key === 'etc' ? `기타 / ${S.catOther || '미입력'}` : [S.cat?.label, S.sub?.label === '기타' ? S.subOther : S.sub?.label].filter(Boolean).join(' / ')], ['홈페이지 목적', S.goals], ['한 줄 소개', b.tagline], ['영업 지역', [b.region1, b.region2].filter(Boolean).join(' ')], ['주요 고객', b.customers], ['업력', b.years], ['SNS·쓰고 있는 주소', D.SNS.map(([k, l]) => (b.sns?.[k] ? `${l}: ${snsUrl(k, b.sns[k])}` : '')).filter(Boolean)]] },
      { h: '2. 정보 구조', rows: [['페이지 구조', { one: '한 페이지 스크롤형', multi: '메뉴별 여러 페이지', shop: '쇼핑몰형', landing: '랜딩(신청 한 화면)' }[S.pageType] || '한 페이지 스크롤형'], ['메뉴(순서대로)', onMenus().map((m) => m.label)]] },
      { h: '3. 메뉴별 콘텐츠', rows: content },
      { h: '4. 디자인', rows: [['템플릿', tpl ? `${tpl.name} (${tpl.title}) · /templates/${tpl.slug}/` : ''], ['분위기', d.mood], ['대표색', d.color], ['로고', d.logoMode === '상호 글자로 만들어 주세요' ? '상호 글자로 만들어 주세요' : { files: d.logo ? [d.logo] : [], note: d.logo ? '' : '없음' }], ['참고 사이트', d.refUrl]] },
      { h: '5. 문의 연결', rows: [['연결 수단', ct.channels.map((k) => chL[k])], ['대표 전화', ct.phone], ['카카오톡 채널', ct.kakao], ['네이버 예약', ct.booking], ['문의 이메일', ct.email], ['문의폼 항목', ct.channels.includes('form') ? ct.formFields : []], ['홈페이지 기능(기본 포함)', ct.widgets || ['네이버 지도', '전화 바로 걸기 버튼']], ['지도', onMenus().filter((m) => m.type === 'location').map((m) => { const c = C(m.key); return `${c.map || '네이버 지도'}${c.mapUrl ? ' · ' + c.mapUrl : ''}`; })], ['알림 받을 곳', ct.notify]] },
      { h: '6. 사업자 정보(푸터)', rows: [['상호', z.name], ['대표자', z.ceo], ['사업자등록번호', z.bizno], ['사업장 주소', z.addr], ['대표전화', z.tel], ['이메일', z.email], ['온라인 판매', z.isShop ? '예' : '아니요'], ...(z.isShop ? [['통신판매업 신고번호', z.mailorder], ['개인정보 보호책임자', z.privacy]] : []), ['주소·전화 공개', z.showAddr ? '공개' : '비공개']] },
      { h: '7. 검색 노출', rows: [['검색어', S.seo.keywords], ['이미 등록한 곳', S.seo.registered], ['경쟁·참고 업체', S.seo.competitors]] },
      { h: '8. 도메인', rows: [['방식', domL], ['주소', dm.type === 'free' ? (dm.slug ? `https://m.bizhelp.kr/h/${dm.slug}` : '') : dm.domain], ...(dm.type === 'connect' ? [['구매처', dm.registrar], ['DNS 설정', dm.dns]] : []), ['추가 비용', extra ? `${extra.toLocaleString('ko-KR')}원` : '0원']] },
      { h: '9. 신청자', rows: [['이름', a.name], ['이메일', a.email], ['연락처', a.phone], ['연락 받기 편한 시간', a.time], ['가입 경로', a.provider ? { kakao: '카카오', naver: '네이버', google: 'Google', apple: 'Apple', email: '이메일' }[a.provider] || a.provider : '비회원'], ['자동 입력', Object.keys(a.auto || {}).filter((k) => a.auto[k]).map((k) => ({ email: '이메일', phone: '연락처', name: '이름' })[k])]] },
      { h: '10. 개발자에게 전할 말', rows: [['메모', a.note], ['첨부', { files: a.files.map((f) => f.id), note: a.files.length ? a.files.map((f) => f.name).join(', ') : '없음' }]] },
      { h: '11. 진행 방식·비용', rows: [['진행 방식', modeL], ...(isLandM(S.mode) ? [['비용', `개발비 0원 · 월 ${won(LD.monthly || 19000)} × ${LD.months || 12}개월 = ${won(LD.price)}${extra ? ` + 도메인 연결 ${won(extra)}` : ''} (1년 선결제, 부가세 별도)`]] : S.mode === 'pro' ? (() => { const c = proCalc(); return [[PRICE().base.name, `개발비 0원 · 월 이용료 ${won(PRICE().base.monthly)} × ${PRICE().base.months}개월 = ${won(PRICE().base.price)} (${PRICE().base.pages}페이지·게시판 ${PRICE().base.boards}개 포함)`], ['추가 개발·도메인(1회)', c.items.map(([, ad, v]) => `${ad.name}${ad.max > 1 ? ` ${v}개` : ''} ${won(ad.unit * v)}`)], ['비용', `총 ${won(c.total)} (결제 후 제작)`]]; })() : [['비용', ['0원', extra ? `도메인 ${extra.toLocaleString('ko-KR')}원` : ''].filter(Boolean).join(' + ')]])] },
    ];
    const missing = prd.flatMap((s) => s.rows.filter(([, v]) => (Array.isArray(v) ? !v.length : typeof v === 'string' ? !v : false)).map(([k]) => `${s.h.replace(/^\d+\.\s*/, '')} · ${k}`));
    prd.push({ h: '12. 추후 확인할 항목', rows: [['목록', missing.slice(0, 40)]] });
    return { prd, extra };
  }
  const STEP_OF_SECTION = [3, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12, 12];
  function required() {
    const a = S.applicant, d = S.domain, miss = [];
    if (!S.cat) miss.push(['업종', 1]);
    if (!S.basic.name.trim()) miss.push(['상호', 3]);
    if (S.cat?.key === 'etc' && !S.catOther.trim()) miss.push(['업종(기타) 이름', 1]);
    if (!EMAIL_RE.test(a.email.trim())) miss.push(['이메일', 7]);
    if (!PHONE_RE.test(a.phone.replace(/\s/g, ''))) miss.push(['휴대폰', 7]);
    if (!a.agree) miss.push(['개인정보 동의', 11]);
    if (!d.type) miss.push(['도메인 선택', 10]);
    else if (d.type === 'free' && !d.slugOk) miss.push(['무료 주소 확인', 10]);
    else if (d.type === 'connect' && !/\.[a-z]{2,}$/i.test(d.domain.trim())) miss.push(['연결할 도메인', 10]);
    if (!S.mode) miss.push(['진행 방식', 12]);
    return miss;
  }
  function dd(v) {
    if (Array.isArray(v)) return v.length ? `<dd>${v.map(esc).join('<br>')}</dd>` : '<dd class="nil">추후 확인</dd>';
    if (v && typeof v === 'object') return v.files.length ? `<dd><div class="mini">${v.files.map((id) => `<img src="${PREV[id] || `/api/prd/file/${id}`}" alt="" onerror="this.replaceWith('첨부')">`).join('')}</div>${v.note ? esc(v.note) : ''}</dd>` : `<dd${v.note === '사진 없음' || v.note === '없음' ? ' class="nil"' : ''}>${esc(v.note || '없음')}</dd>`;
    return v ? `<dd>${esc(v).replace(/\n/g, '<br>')}</dd>` : '<dd class="nil">추후 확인</dd>';
  }
  function addView() {
    const P = PRICE(), c = proCalc(), ads = P.addons;
    const stp = (k, v, min) => `<span class="stp"><button type="button" data-act="addq" data-k="${k}" data-v="-1" aria-label="${esc(ads[k].name)} 줄이기"${v <= min ? ' disabled' : ''}>−</button><output>${v}</output><button type="button" data-act="addq" data-k="${k}" data-v="1" aria-label="${esc(ads[k].name)} 늘리기">+</button></span>`;
    const row = (k, ctl, note) => ads[k] ? `<div class="ad"><div><b>${esc(ads[k].name)}</b><small>${esc(note || ads[k].desc)} · ${ads[k].max > 1 ? '개당 ' : ''}${won(ads[k].unit)}</small></div>${ctl}</div>` : '';
    return `<div class="adds"><p class="adds-h">추가 개발 더하기 <small>기본 ${P.base.pages}페이지·게시판 ${P.base.boards}개는 포함, 그 밖에 필요한 것만 1회 비용으로</small></p>
${row('page', stp('page', c.q.page, c.minPage), c.minPage ? `지금 ${c.n}페이지라 ${c.minPage}페이지는 자동으로 더했어요` : '')}
${row('board', stp('board', c.q.board, 0))}
${['login', 'member', 'booking'].map((k) => row(k, `<button type="button" class="tg" data-act="addtog" data-k="${k}" aria-pressed="${!!c.q[k]}">${c.q[k] ? '넣음' : '넣기'}</button>`)).join('')}
${row('shop', S.pageType === 'shop' ? '<span class="auto">포함</span>' : '<button type="button" class="tg" data-act="go" data-v="4">쇼핑몰형 고르기</button>', S.pageType === 'shop' ? '쇼핑몰형을 골라 포함됐어요' : '')}
${row('dom', c.q.dom ? '<span class="auto">포함</span>' : '<button type="button" class="tg" data-act="go" data-v="10">주소 고르기</button>', c.q.dom ? `10단계에서 내 도메인을 골랐어요. ${P.base.name}에는 맞춤 도메인 연결이 들어 있어요` : `무료 주소(m.bizhelp.kr/h/상호)나 내 도메인 모두 ${P.base.name}에서는 연결비가 들지 않아요`)}
</div>`;
  }
  function stepReview() {
    const { prd, extra } = buildPrd();
    const miss = required();
    const fee = (n) => `${n.toLocaleString('ko-KR')}원`;
    return `<div class="card">${head('12단계', '확인하고 신청하세요', '아래가 제작 담당에게 그대로 전달되는 신청서(PRD)예요. ‘고치기’를 누르면 그 단계로 바로 가요.')}
${Q('진행 방식', '선택', `<div class="cards">
<button type="button" class="opt" data-act="pick" data-k="mode" data-v="pro" aria-pressed="${S.mode === 'pro'}"><b>${esc(PRICE().base.name)}으로 신청 · 추천</b><span>개발비 0원 · 월 ${won(PRICE().base.monthly)}(1년 선결제) · ${PRICE().base.pages}페이지까지·게시판 ${PRICE().base.boards}개·맞춤 도메인 포함</span></button>
${['one', 'landing'].includes(S.pageType) ? ['landing'].map((m) => { const L = LANDP(m); return `<button type="button" class="opt" data-act="pick" data-k="mode" data-v="${m}" aria-pressed="${isLandM(S.mode)}"><b>${esc(L.name)}</b><span>한 페이지 · 개발비 0원 · 월 ${won(L.monthly || 19000)}(1년 선결제 ${won(L.price)}, 정가 <s>연 ${won(L.list)}</s>)</span></button>`; }).join('') : ''}
<button type="button" class="opt" data-act="pick" data-k="mode" data-v="sian" aria-pressed="${S.mode === 'sian'}"><b>시안만 먼저 받기</b><span>첫 화면을 보고 결정</span></button></div>`, { req: true })}
${S.mode === 'pro' ? addView() : ''}
<div class="cost">${isLandM(S.mode) ? `<div><span>개발비</span><b>0원</b></div><div><span>${esc(LANDP(S.mode).name)} 1년 이용료(월 ${won(LANDP(S.mode).monthly || 19000)} × 12) <s>연 ${won(LANDP(S.mode).list)}</s></span><b>${won(LANDP(S.mode).price)}</b></div>${extra ? `<div><span>도메인 연결 기술료</span><b>+ ${fee(extra)}</b></div>` : ''}<div class="sum"><span>신청 뒤 결제 금액</span><span>${won(LANDP(S.mode).price + extra)}</span></div>` : S.mode === 'pro' ? (() => { const c = proCalc(); return `<div><span>개발비</span><b>0원</b></div><div><span>${esc(PRICE().base.name)} 월 이용료 ${won(PRICE().base.monthly)} × ${PRICE().base.months}개월</span><b>${won(PRICE().base.price)}</b></div>${c.items.map(([, ad, v]) => `<div><span>${esc(ad.name)}${ad.max > 1 ? ` ${v}개` : ''}</span><b>+ ${won(ad.unit * v)}</b></div>`).join('')}<div class="sum"><span>신청 뒤 결제 금액</span><span>${won(c.total)}</span></div>`; })()
  : `<div><span>시안</span><b>0원</b></div>${extra ? `<div><span>도메인 연결</span><b>+ ${fee(extra)}</b></div>` : ''}<div class="sum"><span>지금 확정 금액</span><span>${fee(extra)}</span></div>`}</div>
${miss.length ? `<div class="miss"><b>신청하려면 ${miss.length}가지가 더 필요해요:</b> ${miss.map(([l, s]) => `<button type="button" data-act="go" data-v="${s}">${l}</button>`).join(', ')}</div>` : ''}
${S.applicant.auto?.phone || S.applicant.auto?.email ? `<p class="note">가입한 계정에서 가져온 연락처예요: <b>${esc(S.applicant.phone)}</b> · ${esc(S.applicant.email)}. 이 연락처로 연락드려요.</p>` : ''}
<div class="prd">${prd.map((s, n) => `<h3>${esc(s.h)}${STEP_OF_SECTION[n] && n < 10 ? `<button type="button" data-act="go" data-v="${n === 0 ? 3 : STEP_OF_SECTION[n]}">고치기</button>` : ''}</h3><dl>${s.rows.map(([k, v]) => `<dt>${esc(k)}</dt>${dd(v)}`).join('')}</dl>`).join('')}</div>
<p class="err" id="sub-err" role="alert"></p></div>`;
  }
  function doneView() {
    const r = S.done;
    return `<div class="card done"><div class="ck">✓</div><h2 class="st-h">신청이 접수됐어요</h2>
<p>${esc(r.email)} 로 접수 확인과 신청서 사본을 보냈어요.<br>${false ? '담당자가 신청서대로 홈페이지를 만들어, 완성되면 주소를 메일로 보내 드려요.' : r.mode === 'sian' ? '담당자가 첫 화면 시안을 만들어 메일로 보내 드려요.' : '결제가 확인되면 바로 만들기 시작하고, 궁금한 점은 메일로 연락드려요.'}</p>
${r.pay ? `<p>결제 금액은 <b>${won(r.total)}</b>이에요(${isLandM(r.mode) ? '웹사이트 기본형 1년 이용료, 개발비 0원, 부가세 별도' : `개발비 0원, ${PRICE().base.name} 1년 이용료${r.total > PRICE().base.price ? ' + 추가 개발·도메인 1회 비용' : ''}`}). 결제하시면 바로 만들기 시작해요.</p><p><a class="btn" href="${esc(r.pay)}">결제하기</a></p>` : ''}
<p><a class="${r.pay ? 'ghost' : 'btn'}" href="${esc(r.view)}" target="_blank">신청서 보기 · PDF 저장</a></p>
${!CFG.member ? `<p class="note">이 신청을 내 계정에 연결하려면 <button type="button" class="sug-b" data-act="join" style="padding:0">간편가입</button> 하세요. 다음 신청 때 연락처가 자동으로 들어가요.</p>` : ''}
<p><button type="button" class="ghost" data-act="restart">새 신청서 쓰기</button></p></div>`;
  }

  /* ---------- 그리기 ---------- */
  function render(scroll = true) {
    const st = $('#step');
    if (S.done) {
      st.innerHTML = doneView();
      $('.foot').hidden = true; $('#intro').hidden = true;
      progress(); document.dispatchEvent(new Event('wz:render')); return;
    }
    $('.foot').hidden = false;
    $('#intro').hidden = S.step > 1;
    st.innerHTML = STEPS[S.step - 1].r();
    $('#prev').disabled = S.step === 1;
    $('#skip').hidden = S.step === 1 || S.step >= 11;
    const nx = $('#next');
    nx.textContent = S.step === 12 ? '신청하기' : '다음';
    nx.classList.toggle('submit', S.step === 12);
    nx.disabled = (S.step === 1 && !S.cat) || (S.step === 12 && required().length > 0);
    progress();
    if (S.step === 10 && S.domain.type === 'free') { if (S.domain.slugAuto !== false) slugSuggest(); else if (S.domain.slug) checkSlug(S.domain.slug, false); }
    if (scroll) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    document.dispatchEvent(new Event('wz:render'));
  }
  function progress() {
    if (S.done) { $('#p-step').textContent = '완료'; $('#p-name').textContent = '신청 접수'; $('#p-pct').textContent = 'PRD 100%'; $('#p-bar').style.width = '100%'; return; }
    $('#p-step').textContent = `${S.step}/12`;
    $('#p-name').textContent = STEPS[S.step - 1].n;
    const ms = onMenus();
    const checks = [S.cat, S.sub, S.goals.length, S.basic.name, S.basic.tagline, S.basic.region1, S.basic.customers.length, ms.length,
      ms.length && ms.filter((m) => C(m.key).text).length >= Math.ceil(ms.length / 2), ms.length && ms.some((m) => C(m.key).photos.length || C(m.key).photoMode !== 'upload'),
      S.design.template, S.design.color, S.contact.channels.length, S.biz.ceo, S.biz.bizno, S.biz.addr, S.seo.keywords.length, S.domain.type,
      S.applicant.email, S.applicant.phone, S.applicant.agree, S.mode];
    const pct = Math.round((checks.filter(Boolean).length / checks.length) * 100);
    $('#p-pct').textContent = `PRD 완성도 ${pct}%`;
    $('#p-bar').style.width = `${Math.max(pct, (S.step / 12) * 30)}%`;
    if (S.step === 12) $('#next').disabled = required().length > 0;
  }
  const go = (n) => { S.step = Math.min(12, Math.max(1, n)); save(); render(); };

  /* ---------- 사진·파일 올리기 ---------- */
  async function toJpeg(file, max = 1280, q = 0.82) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      let d = c.toDataURL('image/jpeg', q);
      if (d.length > 430_000 && max > 900) return toJpeg(file, 960, 0.75);
      return d;
    } finally { URL.revokeObjectURL(url); }
  }
  const readUrl = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
  async function post(kind, name, data) {
    const r = await fetch('/api/prd/file', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, name, data }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id) throw new Error(j.error || '올리지 못했어요. 다시 시도해 주세요.');
    return j.id;
  }
  async function upload(input) {
    const key = input.dataset.up, files = [...input.files];
    input.value = '';
    if (!files.length) return;
    if (key === '__doc') {
      const f = files[0];
      if (f.size > 1_000_000) return toast('첨부는 1MB 이하로 올려 주세요.');
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const mime = f.type || { hwp: 'application/x-hwp' }[ext] || 'application/octet-stream';
      try { const d = await readUrl(f); const id = await post('doc', f.name, d.replace(/^data:[^;]*;/, `data:${mime};`)); S.applicant.files.push({ id, name: f.name }); save(); render(false); toast('첨부했어요.'); } catch (e) { toast(e.message); }
      return;
    }
    for (const f of files) {
      if (!f.type.startsWith('image/')) { toast('사진 파일만 올릴 수 있어요.'); continue; }
      try {
        const d = await toJpeg(f, key === '__logo' ? 800 : 1280);
        const id = await post('img', f.name, d);
        PREV[id] = d;
        if (key === '__logo') S.design.logo = id; else { const c = C(key); if (c.photos.length < 6) c.photos.push(id); S.openMenu = key; }
        save(); render(false);
      } catch (e) { toast(e.message || '사진을 읽지 못했어요.'); }
    }
  }

  /* ---------- 주소 확인 ---------- */
  let slT = 0, slN = 0;
  // 상호를 소리 나는 대로 영문 주소로(겹치면 서버가 뒤에 2, 3, 4…를 붙여 줌). 직접 고치면 자동 끔.
  let sgN = 0, sgT;
  function slugSuggest() {
    const name = (S.basic.name || '').trim(), k = ++sgN;
    const st = () => $('#slug-st');
    if (!name) { if (st()) st().textContent = '2단계에서 상호를 적으면 자동으로 채워져요.'; return; }
    if (st()) st().textContent = '상호로 주소 만드는 중…';
    fetch('/api/prd/slug?name=1&s=' + encodeURIComponent(name)).then((r) => r.json()).then((j) => {
      if (k !== sgN || S.domain.slugAuto === false) return;
      S.domain.slug = j.slug || ''; S.domain.slugOk = !!j.ok; save();
      const inp = $('#i-slug'); if (inp) inp.value = S.domain.slug;
      if (st()) st().innerHTML = j.ok ? `<span class="st-ok">상호로 자동 생성 · https://m.bizhelp.kr/h/${esc(j.slug)}</span> <span class="muted">(바꾸려면 직접 고치세요)</span>` : `<span class="st-bad">${esc(j.error || '주소를 직접 적어 주세요.')}</span>`;
      progress();
    }).catch(() => {});
  }
  function checkSlug(v, debounce = true) {
    const k = ++slN;
    clearTimeout(slT);
    S.domain.slugOk = false;
    const run = () => fetch('/api/prd/slug?s=' + encodeURIComponent(v)).then((r) => r.json()).then((j) => {
      if (k !== slN) return;
      const st = $('#slug-st'), al = $('#slug-alts');
      if (!st) return;
      if (j.ok) {
        S.domain.slugOk = true;
        if (j.slug !== v) { S.domain.slug = j.slug; const i = $('#i-slug'); if (i && document.activeElement !== i) i.value = j.slug; }
        st.innerHTML = `<span class="st-ok">쓸 수 있어요 · https://m.bizhelp.kr/h/${esc(j.slug)}</span>`;
        al.innerHTML = '';
      } else {
        st.innerHTML = `<span class="st-bad">${esc(j.error)}</span>`;
        al.innerHTML = (j.alts || []).map((a) => `<button type="button" class="chip" data-act="alt" data-v="${esc(a)}">${esc(a)}</button>`).join('');
      }
      save(); progress();
    }).catch(() => {});
    debounce ? (slT = setTimeout(run, 350)) : run();
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('input', (e) => {
    const t = e.target, k = t.dataset?.k;
    if (!k) return;
    let v = t.value;
    if (k === 'applicant.phone' || k === 'contact.phone') { const n = v.replace(/\D/g, '').slice(0, 11); v = n.length < 4 ? n : n.length < 8 ? `${n.slice(0, 3)}-${n.slice(3)}` : `${n.slice(0, 3)}-${n.slice(3, n.length - 4)}-${n.slice(-4)}`; if (t.value !== v) t.value = v; }
    if (k === 'biz.bizno') { const n = v.replace(/\D/g, '').slice(0, 10); v = n.length <= 3 ? n : n.length <= 5 ? `${n.slice(0, 3)}-${n.slice(3)}` : `${n.slice(0, 3)}-${n.slice(3, 5)}-${n.slice(5)}`; if (t.value !== v) t.value = v; }
    if (k === 'domain.slug') { v = v.toLowerCase().replace(/[^a-z0-9-]/g, ''); if (t.value !== v) t.value = v; set(k, v); S.domain.slugAuto = !v; if (v) checkSlug(v); else slugSuggest(); return; }
    if ((k.startsWith('applicant.') || k === 'contact.phone' || k === 'contact.email') && S.applicant.auto) { const f = k.split('.')[1]; if (S.applicant.auto[f]) { S.applicant.auto[f] = false; t.classList.remove('auto'); } }
    set(k, v);
    if (k === 'basic.name' && S.domain.slugAuto !== false) { S.domain.slugOk = false; clearTimeout(sgT); sgT = setTimeout(slugSuggest, 500); }
    if (k === 'applicant.note') { const n = $('#note-n'); if (n) n.textContent = v.length; }
    if (k === 'design.color') $$('.sw').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('input[type=file][data-up]')) return upload(t);
    if (t.matches('select[data-sug]')) { if (!t.value) return; const k = t.dataset.sug; set(k, t.value); const i = document.getElementById('i-' + k.replace(/\./g, '-')); if (i) i.value = t.value; return; }
    if (t.matches('select[data-k]')) { set(t.dataset.k, t.value); if (S.step === 3) render(false); }
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-noact]')) return;
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, k = b.dataset.k, v = b.dataset.v, m = b.dataset.m;
    const rr = () => { save(); render(false); };
    switch (a) {
      case 'addq': { const c = proCalc(), cur = c.q[k] || 0; AD()[k] = Math.max(k === 'page' ? c.minPage : 0, Math.min(PRICE().addons[k]?.max || 99, cur + Number(v))); rr(); break; }
      case 'addtog': AD()[k] = AD()[k] ? 0 : 1; rr(); break;
      case 'cat': { const i = D.IND.find((x) => x.key === v); S.cat = { key: i.key, label: i.label }; S.sub = null; S.freeCat = i.freeCat; rr(); break; }
      case 'sub': { const i = ind(); const s = i.subs.map((x) => (Array.isArray(x) ? x : [x, i.freeCat])).find(([l]) => l === v); S.sub = { label: v, tpl: s?.[2] || null }; S.freeCat = s ? s[1] : i.freeCat; rr(); break; }
      case 'tog': set(k, toggle(get(k), v)); render(false); break;
      case 'pick': set(k, get(k) === v && k !== 'mode' && k !== 'pageType' ? '' : v);
        render(false); break;
      case 'paypro': { const t = CFG.templates.find((x) => x.slug === v); S.payTpl = v; save(); toast(`${t?.name || '이 템플릿'}은 결제 후 선택할 수 있어요. 결제 화면으로 이동해요.`); setTimeout(() => { location.href = `/order?plan=tpl&tpl=${encodeURIComponent(v)}&from=free`; }, 700); break; }
      case 'tpscroll': { const el = $('#tpls'); if (el) el.scrollBy({ left: Number(v) * el.clientWidth * 0.85, behavior: 'smooth' }); break; }
      case 'addchip': { const x = prompt('직접 입력'); if (x && x.trim()) { set(k, [...get(k), x.trim().slice(0, 20)]); render(false); } break; }
      case 'usesug': { set(k, v); const i = document.getElementById('i-' + k.replace(/\./g, '-')); if (i) i.value = v; break; }
      case 'sug': {
        const box = $(`[data-sug-for="${k}"]`);
        const menu = S.menus.find((x) => x.key === m) || { label: '', type: b.dataset.kind };
        const list = (D.T[b.dataset.kind] || D.T.text)(facts(), menu);
        box.innerHTML = list.map((t) => `<button type="button" data-act="usesug" data-k="${k}" data-v="${esc(t)}">${esc(t)}</button>`).join('') + '<p class="note" style="margin:0">[ ] 부분은 실제 내용으로 바꿔 주세요. 사실이 아닌 숫자·수상·후기는 넣지 않아요.</p>';
        break;
      }
      case 'addlink': S.basic.links.push(''); rr(); break;
      case 'rmlink': S.basic.links.splice(+v, 1); rr(); break;
      case 'mon': S.menus[+v].on = b.checked; save(); b.closest('.mi').classList.toggle('off', !b.checked); progress(); break;
      case 'mup': case 'mdown': { const n = +v, j = a === 'mup' ? n - 1 : n + 1; [S.menus[n], S.menus[j]] = [S.menus[j], S.menus[n]]; rr(); break; }
      case 'madd': { const x = $('#m-new').value.trim(); if (!x) return; S.menus.push({ key: 'c' + Date.now().toString(36), label: x.slice(0, 20), type: 'text', on: true, custom: true }); rr(); break; }
      case 'mdel': S.menus.splice(+v, 1); rr(); break;
      case 'pmode': if (b.disabled) return; C(m).photoMode = v; S.openMenu = m; rr(); break;
      case 'phdel': C(m).photos = C(m).photos.filter((x) => x !== v); S.openMenu = m; rr(); break;
      case 'itadd': C(m).items.push({ name: '', desc: '', price: '' }); S.openMenu = m; rr(); break;
      case 'itdel': C(m).items.splice(+v, 1); S.openMenu = m; rr(); break;
      case 'hoff': { const h = C(m).hours; h[v] = { ...(h[v] || {}), off: b.checked }; save(); break; }
      case 'fqon': C(m).faqs[+v].on = b.checked; S.openMenu = m; rr(); break;
      case 'logodel': S.design.logo = ''; rr(); break;
      case 'shop': S.biz.isShop = v === '1'; rr(); break;
      case 'showaddr': S.biz.showAddr = b.checked; save(); break;
      case 'kwadd': { const x = $('#kw-new').value.trim(); if (x && !S.seo.keywords.includes(x) && S.seo.keywords.length < 10) S.seo.keywords.push(x.slice(0, 30)); rr(); break; }
      case 'kwpick': if (S.seo.keywords.length < 10) S.seo.keywords.push(v); rr(); break;
      case 'kwdel': S.seo.keywords = S.seo.keywords.filter((x) => x !== v); rr(); break;
      case 'dom': S.domain.type = v; rr(); break;
      case 'alt': S.domain.slugAuto = false; S.domain.slug = v; $('#i-slug').value = v; checkSlug(v, false); break;
      case 'agree': S.applicant.agree = b.checked; save(); break;
      case 'docdel': S.applicant.files = S.applicant.files.filter((f) => f.id !== v); rr(); break;
      case 'go': go(+v); break;
      case 'join': openJoin(); break;
      case 'restart': S = blank(); save(); render(); break;
    }
  });
  document.addEventListener('toggle', (e) => { const d = e.target; if (d.matches?.('details.mc') && d.open) S.openMenu = d.dataset.mc; }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    if (e.target.id === 'm-new') { e.preventDefault(); $('[data-act="madd"]').click(); }
    else if (e.target.id === 'kw-new') { e.preventDefault(); $('[data-act="kwadd"]').click(); }
    else e.preventDefault();
  });
  $('#prev').onclick = () => go(S.step - 1);
  $('#skip').onclick = () => go(S.step + 1);
  $('#next').onclick = () => (S.step === 12 ? submit() : go(S.step + 1));

  /* ---------- 신청 ---------- */
  let sending = false;
  async function submit() {
    if (sending) return;
    const miss = required();
    if (miss.length) { go(miss[0][1]); toast(`${miss[0][0]}을(를) 확인해 주세요.`); return; }
    const nx = $('#next');
    sending = true; nx.disabled = true; nx.textContent = '접수 중…';
    const { prd } = buildPrd();
    S.applicant.provider = CFG.member ? S.applicant.provider || 'member' : '';
    try {
      const r = await fetch('/api/prd', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: S, prd, website: $('#website').value }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) {
        if (j.pay) { S.payTpl = S.design.template; save(); setTimeout(() => { location.href = j.pay; }, 1500); } if (j.step) { if (j.field === 'slug') S.domain.slugOk = false; go(j.step); }
        toast(j.error || '접수하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
        const er = $('#sub-err'); if (er) er.textContent = j.error || '';
        return;
      }
      S.done = { view: j.view, email: S.applicant.email, mode: S.mode, pay: j.pay || '', total: j.total || 0 };
      save(); render();
    } catch { toast('연결이 끊겼어요. 다시 눌러 주세요.'); }
    finally { sending = false; if (!S.done) { nx.disabled = false; nx.textContent = '신청하기'; } }
  }

  /* ---------- 가입·로그인 ---------- */
  function openJoin() {
    const soc = $('#soc');
    soc.innerHTML = CFG.providers.map((p) => `<a class="${p.key}" href="/auth/${p.key}/start">${esc(p.label)}로 시작하기</a>`).join('');
    $('#soc-none').hidden = !!CFG.providers.length;
    $('#dlg-join').showModal();
  }
  $('#btn-join').onclick = openJoin;
  $('#btn-me').onclick = () => { const mm = $('#me-m'); mm.hidden = !mm.hidden; $('#btn-me').setAttribute('aria-expanded', !mm.hidden); };
  $('#me-m [data-close]').onclick = () => { $('#me-m').hidden = true; };
  $('#btn-logout').onclick = async () => { await fetch('/api/free/logout', { method: 'POST' }).catch(() => {}); CFG.member = null; S.applicant.auto = {}; save(); whoUI(); render(false); toast('로그아웃했어요.'); };
  $('#go-home').onclick = (e) => {
    if (S.step === 1 && !S.cat) return;
    e.preventDefault();
    const d = $('#dlg-home'); d.returnValue = ''; d.showModal();
    d.onclose = () => { if (d.returnValue === 'go') location.href = '/'; };
  };
  function whoUI() {
    $('#btn-join').hidden = !!CFG.member;
    $('#me').hidden = !CFG.member;
    if (CFG.member) $('#me-name').textContent = CFG.member.name || '회원';
  }
  // 가입하면 11단계 연락처 자동 채움. 이미 직접 적은 값은 덮어쓰지 않는다
  function autofill(m, provider) {
    const a = S.applicant; a.auto = a.auto || {};
    const fill = (k, v) => { const o = k === 'name' ? a : S.contact; if (v && !String(o[k] || '').trim()) { o[k] = k === 'email' ? v.toLowerCase() : v; a.auto[k] = true; } };
    fill('email', m.email); fill('phone', m.phone); fill('name', m.name);
    if (provider) a.provider = provider;
    save();
  }
  $('#consent').onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#c-err'); err.textContent = '';
    if (!$('#c-terms').checked) { err.textContent = '필수 약관에 동의해 주세요.'; return; }
    const r = await fetch('/api/free/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ social: true, name: $('#c-name').value, email: $('#c-email').value, terms: true, marketing: $('#c-mkt').checked }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok || !j.ok) { err.textContent = j.error || '가입하지 못했어요. 다시 시도해 주세요.'; if (j.relogin) setTimeout(() => $('#dlg-consent').close(), 1500); return; }
    const prov = CFG.pending?.provider;
    CFG.member = j.member; CFG.pending = null;
    $('#dlg-consent').close();
    autofill(j.member, prov); whoUI(); render(false);
    toast(j.member.phone ? '가입됐어요. 이메일·연락처를 신청서에 넣었어요.' : '가입됐어요. 이메일을 넣었어요. 연락처만 입력해 주세요.');
  };
  $('#c-cancel').onclick = () => $('#dlg-consent').close();

  async function boot() {
    const qs = new URLSearchParams(location.search);
    try { CFG = { ...CFG, ...(await (await fetch('/api/prd/config', { cache: 'no-store' })).json()) }; } catch {}
  // 결제 뒤 돌아오면(?paid=<slug> 또는 저장된 payTpl) 그 유료 템플릿을 골라 둔다. 결제 확인 전이면 유료 선택을 풀어 둔다
  { const back = new URLSearchParams(location.search).get('paid') || S.payTpl; if (CFG.paid && back && isPro(back)) { S.design.template = back; S.payTpl = ''; save(); } if (S.mode === 'free') { S.mode = 'pro'; save(); } }
    if (CFG.member) {
      // 다른 기기에서 쓰던 내용: 이 기기에 쓴 게 없으면 서버 것을 가져온다
      const empty = !S.cat && !S.basic.name;
      if (empty) { try { const j = await (await fetch('/api/prd/draft')).json(); if (j.ok && j.data && j.data.v === 1 && !j.data.done) S = Object.assign(blank(), j.data); } catch {} }
      autofill(CFG.member, S.applicant.provider || 'member');
    }
    const login = qs.get('login');
    if (login || qs.get('join')) history.replaceState(null, '', '/free');
    if (login === 'ok') toast('로그인됐어요. 신청서에 연락처를 넣었어요.');
    else if (login === 'cancel') toast('로그인을 취소했어요.');
    else if (login && login !== 'ok') toast('로그인하지 못했어요. 다시 시도하거나 가입 없이 신청해 주세요.');
    if (qs.get('join') && CFG.pending) {
      const p = CFG.pending;
      $('#c-prov').textContent = p.label;
      $('#c-name').value = p.name || ''; $('#c-email').value = p.email || '';
      $('#c-email').readOnly = !!p.fixed;
      $('#dlg-consent').showModal();
    }
    whoUI(); render(false);
  }
  render(false);
  boot();
})();
