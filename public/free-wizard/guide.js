// 위치 안내: 지금 적는 내용이 완성된 홈페이지의 어디에 들어가는지 움직이는 미니 화면(SVG)으로 보여 준다.
// 단계가 바뀌면 그 단계의 자리를, 입력칸을 누르면 그 칸의 자리를 손가락이 가리키고 테두리가 깜빡인다.
// 상호·한 줄 소개·메뉴·대표색·주소는 적는 대로 미니 화면에 바로 반영된다.
(() => {
  const W = window.WZ;
  if (!W) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  // 자리(영역): 미니 화면 좌표(가로 260 기준)와 설명
  const Z = {
    addr: { x: 6, y: 6, w: 248, h: 22, t: '맨 위 주소창 (홈페이지 주소)' },
    nav: { x: 6, y: 32, w: 248, h: 26, t: '맨 위 메뉴 줄 (로고·메뉴)' },
    hero: { x: 6, y: 62, w: 248, h: 104, t: '첫 화면 큰 배너 (상호·한 줄 소개)' },
    cta: { x: 82, y: 136, w: 96, h: 22, t: '첫 화면 버튼 (전화·문의)' },
    sec: { x: 6, y: 172, w: 248, h: 70, t: '메뉴별 본문 (소개 글)' },
    photo: { x: 6, y: 246, w: 248, h: 50, t: '사진 자리 (본문·갤러리)' },
    price: { x: 6, y: 300, w: 248, h: 52, t: '가격·서비스 목록' },
    map: { x: 6, y: 356, w: 248, h: 50, t: '오시는 길·영업시간' },
    form: { x: 6, y: 410, w: 248, h: 62, t: '문의 남기기 칸' },
    footer: { x: 6, y: 476, w: 248, h: 58, t: '맨 아래 사업자 정보 (푸터)' },
    call: { x: 214, y: 426, w: 36, h: 36, t: '화면에 떠 있는 전화 버튼' },
    search: { x: 18, y: 180, w: 224, h: 92, t: '네이버·구글 검색 결과에 보이는 모습' },
    mail: { x: 62, y: 190, w: 136, h: 104, t: '신청서·안내 메일이 가는 곳 (홈페이지엔 안 보여요)' },
    all: { x: 6, y: 6, w: 248, h: 528, t: '홈페이지 전체' },
  };
  // 단계별 기본 자리와 한 줄 설명
  const STEP = {
    1: [['hero', 'sec', 'price'], '업종에 맞춰 첫 화면·메뉴·본문 구성이 정해져요'],
    2: [['cta', 'form'], '목적에 따라 첫 화면 버튼과 문의 받는 방법이 달라져요'],
    3: [['hero', 'nav', 'sec'], '상호와 한 줄 소개는 첫 화면 큰 글씨로 들어가요'],
    4: [['nav'], '고른 메뉴가 맨 위 메뉴 줄과 본문 순서가 돼요'],
    5: [['sec', 'photo', 'price', 'map'], '메뉴마다 적은 글·사진·목록이 본문에 들어가요'],
    6: [['hero', 'nav'], '대표색·로고·템플릿이 화면 전체 분위기를 정해요'],
    7: [['call', 'cta', 'form'], '연락 방법이 전화 버튼·문의 버튼·문의 칸이 돼요'],
    8: [['footer'], '사업자 정보는 맨 아래 작은 글씨(푸터)로 들어가요'],
    9: [['search'], '검색어는 검색 결과 제목·설명에 쓰여요'],
    10: [['addr'], '여기서 정한 주소로 홈페이지가 열려요'],
    11: [['mail'], '신청자 정보는 연락용이라 홈페이지에는 안 보여요'],
    12: [['all'], '지금까지 적은 내용이 이렇게 한 장의 홈페이지가 돼요'],
  };
  const TYPE = { price: 'price', list: 'price', hours: 'map', location: 'map', faq: 'sec', review: 'sec', cases: 'photo', gallery: 'photo' };

  // 입력칸(data-k) → 자리
  function zoneOf(k) {
    if (!k) return null;
    const [g, a, b, c] = k.split('.');
    if (g === 'basic') return a === 'name' || a === 'tagline' ? 'hero' : 'sec';
    if (g === 'content') {
      if (/^(photo|photos|photoMode|aiPrompt|freeImg)/.test(b || '')) return 'photo';
      if (b === 'items' || b === 'priceMode') return 'price';
      if (b === 'hours' || b === 'holiday' || b === 'park' || b === 'transit') return 'map';
      const m = W.menus().find((x) => x.key === a);
      return (m && TYPE[m.type]) || 'sec';
    }
    if (g === 'design') return a === 'logo' || a === 'logoMode' ? 'nav' : 'hero';
    if (g === 'contact') return a === 'phone' ? 'call' : a === 'formFields' || a === 'notify' || a === 'email' ? 'form' : 'cta';
    if (g === 'biz') return a === 'addr' && W.state().step === 5 ? 'map' : 'footer';
    if (g === 'seo') return 'search';
    if (g === 'domain') return 'addr';
    if (g === 'applicant') return 'mail';
    if (g === 'menus' || g === 'pageType') return 'nav';
    if (g === 'mode') return 'all';
    return null;
  }

  const lines = (x, y, w, n, gap = 7, cls = 'ln') => Array.from({ length: n }, (_, i) => `<rect class="${cls}" x="${x}" y="${y + i * gap}" width="${i === n - 1 ? w * 0.6 : w}" height="3" rx="1.5"/>`).join('');
  function svg(mini) {
    const box = (k) => { const z = Z[k]; return `<rect class="zb" data-z="${k}" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="7"/>`; };
    return `<svg class="g-svg${mini ? ' mini' : ''}" viewBox="0 0 260 540" role="img" aria-label="완성될 홈페이지 미니 화면">
<rect class="frame" x="1" y="1" width="258" height="538" rx="14"/>
<g class="pg">
 <g data-g="addr"><rect class="bar" x="10" y="9" width="240" height="16" rx="8"/><circle class="dot" cx="20" cy="17" r="3"/><text class="t-addr" x="28" y="20.5">m.bizhelp.kr/h/</text></g>
 <g data-g="nav"><circle class="logo" cx="20" cy="45" r="7"/><text class="t-logo" x="20" y="48" text-anchor="middle"></text><text class="t-brand" x="32" y="48.5"></text><text class="t-menu" x="250" y="48.5" text-anchor="end"></text></g>
 <g data-g="hero"><rect class="hero" x="10" y="64" width="240" height="100" rx="10"/><text class="t-title" x="130" y="100" text-anchor="middle"></text><text class="t-tag" x="130" y="118" text-anchor="middle"></text><rect class="btn" x="86" y="139" width="88" height="16" rx="8"/><text class="t-btn" x="130" y="150" text-anchor="middle">전화 · 문의하기</text></g>
 <g data-g="sec"><text class="t-h" x="14" y="186">소개</text>${lines(14, 194, 140, 5)}<rect class="img" x="166" y="180" width="80" height="56" rx="6"/></g>
 <g data-g="photo"><rect class="img" x="14" y="250" width="74" height="42" rx="6"/><rect class="img" x="93" y="250" width="74" height="42" rx="6"/><rect class="img" x="172" y="250" width="74" height="42" rx="6"/><path class="mt" d="M24 286l12-14 9 9 6-6 12 11z M107 286l12-14 9 9 6-6 12 11z M186 286l12-14 9 9 6-6 12 11z"/></g>
 <g data-g="price"><text class="t-h" x="14" y="314">가격·서비스</text>${[0, 1, 2].map((i) => `<rect class="ln" x="14" y="${322 + i * 9}" width="90" height="3" rx="1.5"/><rect class="dash" x="110" y="${323 + i * 9}" width="96" height="1" /><rect class="ln b" x="212" y="${321 + i * 9}" width="34" height="5" rx="2"/>`).join('')}</g>
 <g data-g="map"><rect class="map" x="14" y="360" width="104" height="42" rx="6"/><path class="pin" d="M66 372a6 6 0 016 6c0 5-6 11-6 11s-6-6-6-11a6 6 0 016-6z"/><text class="t-h" x="126" y="370">영업시간</text>${lines(126, 377, 120, 3, 8)}</g>
 <g data-g="form"><text class="t-h" x="14" y="424">문의 남기기</text><rect class="inp" x="14" y="430" width="190" height="11" rx="3"/><rect class="inp" x="14" y="444" width="190" height="11" rx="3"/><rect class="btn" x="14" y="458" width="70" height="11" rx="5"/></g>
 <g data-g="footer"><rect class="foot" x="6" y="476" width="248" height="58" rx="0"/><text class="t-foot" x="16" y="494"></text>${lines(16, 502, 200, 3, 8, 'ln f')}</g>
 <g data-g="call"><circle class="call" cx="232" cy="444" r="15"/><path class="callp" d="M226 438c1 6 5 10 11 11l2-3-4-2-2 2c-2-1-3-2-4-4l2-2-2-4z"/></g>
</g>
<g class="ov ov-search"><rect class="card" x="18" y="180" width="224" height="92" rx="10"/><text class="t-sname" x="30" y="200">Google · NAVER 검색</text><text class="t-surl" x="30" y="218"></text><text class="t-stitle" x="30" y="236"></text>${lines(30, 246, 196, 2, 8)}</g>
<g class="ov ov-mail"><rect class="card" x="62" y="190" width="136" height="104" rx="10"/><path class="env" d="M82 214h96v56H82z M82 214l48 32 48-32"/><text class="t-mail" x="130" y="286" text-anchor="middle">신청서 · 안내 메일</text></g>
<g class="zones">${Object.keys(Z).map(box).join('')}</g>
<g class="hand"><circle class="ring" r="11"/><path class="fing" d="M-3 2V-9a3 3 0 016 0v6l7 2a3 3 0 012 3l-2 9H-1l-6-7a2.5 2.5 0 014-3z"/></g>
</svg>`;
  }

  // 화면에 붙이기: 큰 안내(데스크톱 옆 / 모바일 단계 위, 접기 가능) + 모바일 작은 떠 있는 미리보기
  const LSO = 'bh-prd-guide';
  const wrap = document.createElement('aside');
  wrap.className = 'guide';
  wrap.setAttribute('aria-label', '입력 위치 안내');
  wrap.innerHTML = `<button type="button" class="g-head" aria-expanded="true"><span class="g-ic" aria-hidden="true">📍</span><b>어디에 들어가나요?</b><span class="g-tg">접기</span></button>
<div class="g-body">${svg(false)}<p class="g-cap" aria-live="polite"></p></div>`;
  const mini = document.createElement('button');
  mini.type = 'button';
  mini.className = 'g-mini';
  mini.setAttribute('aria-label', '입력 위치 크게 보기');
  mini.innerHTML = `${svg(true)}<span class="g-mcap"></span>`;
  const main = $('#main');
  main.insertBefore(wrap, $('#wz'));
  document.body.appendChild(mini);

  let open = localStorage.getItem(LSO) !== '0';
  const setOpen = (v) => {
    open = v; localStorage.setItem(LSO, v ? '1' : '0');
    wrap.classList.toggle('closed', !v);
    $('.g-head', wrap).setAttribute('aria-expanded', String(v));
    $('.g-tg', wrap).textContent = v ? '접기' : '보기';
  };
  setOpen(open);
  $('.g-head', wrap).addEventListener('click', () => setOpen(!open));
  mini.addEventListener('click', () => { setOpen(true); wrap.scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  // 큰 안내가 화면 밖이면(모바일에서 아래로 내려 적을 때) 작은 미리보기를 띄운다
  let guideVisible = true, focusZone = null;
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { guideVisible = e.isIntersecting; showMini(); }, { threshold: 0.15 }).observe(wrap);
  const wide = matchMedia('(min-width:1120px)');
  function showMini() { mini.classList.toggle('on', !wide.matches && !!focusZone && (!guideVisible || !open) && !W.state().done); }

  // 미니 화면 내용 반영
  function fill() {
    const S = W.state();
    const name = S.basic.name || '상호 이름';
    const ms = W.menus().map((m) => m.label);
    const color = S.design.color || '#1f2937';
    const slug = S.domain.type === 'free' ? (S.domain.slug || 'myshop') : '';
    const addr = S.domain.type === 'connect' || S.domain.type === 'buy' ? (S.domain.domain || 'mycompany.co.kr') : `m.bizhelp.kr/h/${slug}`;
    const kw = (S.seo.keywords || [])[0] || '';
    for (const r of [wrap, mini]) {
      $('.t-addr', r).textContent = cut(addr, 34);
      $('.t-logo', r).textContent = name[0] || '';
      $('.t-brand', r).textContent = cut(name, 9);
      $('.t-menu', r).textContent = cut(ms.slice(0, 3).join('  ') || '소개  서비스  문의', 24);
      $('.t-title', r).textContent = cut(name, 12);
      $('.t-tag', r).textContent = cut(S.basic.tagline || '한 줄 소개가 들어가요', 22);
      $('.t-foot', r).textContent = cut(`${S.biz.name || name} · 대표 ${S.biz.ceo || '○○○'} · 사업자 ${S.biz.bizno || '000-00-00000'}`, 40);
      $('.t-surl', r).textContent = cut(addr, 34);
      $('.t-stitle', r).textContent = cut(`${name}${kw ? ' | ' + kw : ''}`, 24);
      $$('.hero,.logo,.btn,.call', r).forEach((el) => el.style.fill = color);
    }
  }

  // 자리 강조 + 손가락 이동
  function point(zones, cap) {
    const S = W.state();
    const ov = zones.includes('search') ? 'search' : zones.includes('mail') ? 'mail' : '';
    for (const r of [wrap, mini]) {
      const sv = $('svg', r);
      sv.classList.toggle('all', zones.includes('all'));
      sv.classList.toggle('dim', !zones.includes('all'));
      $$('[data-g]', r).forEach((g) => g.classList.toggle('on', zones.includes(g.dataset.g) || (zones.includes('cta') && g.dataset.g === 'hero')));
      $$('.zb', r).forEach((b) => b.classList.toggle('on', zones.includes(b.dataset.z)));
      $$('.ov', r).forEach((o) => o.classList.toggle('on', o.classList.contains('ov-' + ov)));
      const z = Z[zones[0]] || Z.all;
      const hx = zones[0] === 'all' ? 210 : Math.min(z.x + z.w * 0.78, 240), hy = zones[0] === 'all' ? 300 : z.y + z.h * 0.62;
      $('.hand', r).style.transform = `translate(${hx}px, ${hy}px)`;
    }
    $('.g-cap', wrap).innerHTML = cap;
    $('.g-mcap', mini).textContent = Z[zones[0]]?.t || '';
    wrap.hidden = !!S.done;
  }

  function byStep() {
    const S = W.state();
    const [zones, cap] = STEP[S.step] || STEP[1];
    point(zones, `<b>${S.step}단계</b> ${cap}`);
  }
  function byField(k) {
    const z = zoneOf(k);
    if (!z) return byStep();
    focusZone = z;
    point([z], `<b>지금 적는 칸</b> → ${Z[z].t}`);
    showMini();
  }

  document.addEventListener('wz:render', () => { focusZone = null; fill(); byStep(); showMini(); });
  document.addEventListener('wz:input', () => fill());
  document.addEventListener('focusin', (e) => {
    const t = e.target.closest?.('[data-k]');
    if (t && $('#wz').contains(t)) byField(t.dataset.k);
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('#wz [data-k]');
    if (t && t.tagName === 'BUTTON') byField(t.dataset.k);
  });
  document.addEventListener('focusout', (e) => {
    setTimeout(() => { if (!document.activeElement?.closest?.('#wz [data-k]')) { focusZone = null; byStep(); showMini(); } }, 120);
  });
  wide.addEventListener?.('change', showMini);
  fill(); byStep();
})();
