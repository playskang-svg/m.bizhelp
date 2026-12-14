(() => {
  window.APP_OK = true;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 휴대폰 목업 속 공사 과정 영상: 움직임 줄이기·데이터 절약이면 멈춘 첫 장면만
  if (reduce || (navigator.connection && navigator.connection.saveData)) document.querySelectorAll('.ph-vid video').forEach((v) => { v.removeAttribute('autoplay'); v.preload = 'none'; v.pause(); });
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const wide = matchMedia('(min-width: 960px)');
  const narrow = matchMedia('(max-width: 759px)');
  const root = document.documentElement;
  const px = (n) => `${Math.round(n * 10) / 10}px`;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // 사진은 다 받아진 뒤에 서서히 나타나고, 못 받으면 상자(배경)만 남긴다
  const markImg = (img) => {
    const ok = () => img.classList.add('is-loaded');
    const bad = () => img.classList.add('is-loaded', 'is-broken');
    if (img.complete) { if (img.naturalWidth) ok(); else bad(); return; }
    img.addEventListener('load', ok, { once: true });
    img.addEventListener('error', bad, { once: true });
  };
  $$('img[loading="lazy"]').forEach(markImg);

  // 히어로 영상: 모든 화면에서 재생을 시도하고, 실제로 재생될 때만 사진 위로 서서히 올린다. 움직임 줄이기·데이터 절약·재생 거부(iOS 저전력)면 사진만.
  const hero = $('.hero');
  const video = $('.hero-video');
  const tryPlay = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };
  if (video) {
    if (reduce || (navigator.connection && navigator.connection.saveData)) { video.removeAttribute('autoplay'); video.preload = 'none'; video.pause(); }
    else {
      video.addEventListener('playing', () => hero.classList.add('is-playing'), { once: true });
      tryPlay();
      addEventListener('load', tryPlay, { once: true });
    }
  }

  // 히어로 앞쪽 물체(휴대폰·칩)는 마우스 위치를 따라 살짝 기울어진다 (8° 이하)
  const heroFloat = $('#hero-float');
  if (fine.matches && !reduce) {
    hero.addEventListener('pointermove', (e) => {
      heroFloat.style.setProperty('--rx', `${((0.5 - e.clientY / innerHeight) * 6).toFixed(2)}deg`);
      heroFloat.style.setProperty('--ry', `${((e.clientX / innerWidth - 0.5) * 8).toFixed(2)}deg`);
    });
    hero.addEventListener('pointerleave', () => { heroFloat.style.setProperty('--rx', '0deg'); heroFloat.style.setProperty('--ry', '0deg'); });
  }

  // '기본 포함' 빛 영상: 칸이 화면에 들어올 때만 받아서 재생하고, 벗어나면 멈춘다
  const light = $('.bt-video');
  let lightIn = false;
  const lightRun = () => { if (lightIn && !root.classList.contains('is-still')) light.play().catch(() => {}); else light.pause(); };
  if (light && !reduce && 'IntersectionObserver' in window) {
    light.addEventListener('playing', () => light.classList.add('is-on'), { once: true });
    new IntersectionObserver(([en]) => { lightIn = en.isIntersecting; lightRun(); }, { rootMargin: '150px 0px' }).observe(light);
  }

  // 히어로 제목: 카피 몇 개를 단어 단위로 번갈아 보여 준다. 첫 카피는 HTML에 있고(검색·JS 없음 대비), 나머지는 여기서 붙인다.
  const h1 = $('#h1');
  const ROT = [
    '광고는 멈춰도, <br class="br-d"><em>홈페이지는</em> 계속 일해요',
    '검색하면 나오는 회사, <br class="br-d">시작은 <em>무료로</em>',
    '사진 몇 장이면 <br class="br-d">우리 회사 <em>홈페이지 완성</em>',
    '한 번 잘 세팅한 홈페이지가 <br class="br-d"><em>좋은 고객을</em> 꾸준히 데려옵니다',
  ];
  if (h1 && !reduce) {
    const wrapWords = (html) => {
      const box = document.createElement('span');
      box.className = 'rot-i';
      const src = document.createElement('div');
      src.innerHTML = html;
      let n = 0;
      const word = (node) => { const w = document.createElement('span'); w.className = 'w'; w.style.setProperty('--w', n++); w.append(node); return w; };
      src.childNodes.forEach((c) => {
        if (c.nodeType === 3) {
          c.textContent.split(/(\s+)/).forEach((t) => { if (!t) return; if (/^\s+$/.test(t)) box.append(' '); else box.append(word(document.createTextNode(t))); });
        } else if (c.nodeName === 'BR') box.append(c.cloneNode());
        else box.append(word(c.cloneNode(true)));
      });
      return box;
    };
    const rot = document.createElement('span');
    rot.className = 'rot';
    const items = [h1.innerHTML, ...ROT].map(wrapWords);
    items.forEach((it, i) => { if (i) it.setAttribute('aria-hidden', 'true'); rot.append(it); });
    items[0].classList.add('is-on', 'is-first');
    h1.replaceChildren(rot);
    let cur = 0;
    setInterval(() => {
      if (root.classList.contains('is-still') || document.hidden) return;
      const old = items[cur];
      cur = (cur + 1) % items.length;
      const nx = items[cur];
      old.classList.remove('is-on', 'is-first'); old.classList.add('is-out'); old.setAttribute('aria-hidden', 'true');
      nx.classList.remove('is-out'); nx.classList.add('is-on'); nx.removeAttribute('aria-hidden');
      setTimeout(() => old.classList.remove('is-out'), 900);
    }, 4200);
  }
  // 움직이는 화면(띠 슬라이드·히어로 영상·빛 영상) 멈추기/다시 재생
  const motionBtn = $('#motion-btn');
  motionBtn.addEventListener('click', () => {
    const still = root.classList.toggle('is-still');
    motionBtn.setAttribute('aria-pressed', still);
    motionBtn.setAttribute('aria-label', still ? '움직이는 화면 다시 재생' : '움직이는 화면 멈추기');
    if (video && hero.classList.contains('is-playing')) { if (still) video.pause(); else video.play().catch(() => {}); }
    if (light) lightRun();
  });

  // 좁은 화면 메뉴
  const nav = $('#nav');
  const menuBtn = $('#nav-menu');
  const setMenu = (on) => { nav.classList.toggle('is-open', on); menuBtn.setAttribute('aria-expanded', on); };
  menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  $('#nav-links').addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); } });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) setMenu(false); });

  // 지금 보고 있는 섹션의 메뉴를 밝힌다 (화면 가운데 띠에 걸린 섹션)
  const links = $$('#nav-links a');
  if ('IntersectionObserver' in window) {
    const vis = new Map();
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => vis.set(en.target.id, en.isIntersecting));
      const cur = links.find((a) => vis.get(a.hash.slice(1)));
      links.forEach((a) => { if (a === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }, { rootMargin: '-40% 0px -55% 0px' });
    links.forEach((a) => { const s = a.hash && $(a.hash); if (s) io.observe(s); }); // /blog처럼 다른 페이지 링크는 hash가 비어 있다
  }

  // 히어로 숫자 세기 (실제 숫자만)
  if (!reduce) $$('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const t0 = performance.now() + 600;
    const tick = (t) => {
      const p = Math.max(0, Math.min(1, (t - t0) / 1300));
      el.textContent = Math.round(end * (1 - (1 - p) ** 3));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // 업종 고르기 + 키워드 찾기 + 휴대폰에서는 처음 8개만 보여 주고 'N종 모두 보기'
  const FOLD = 8;
  const grid = $('#tpl-grid');
  const chips = $$('.chip');
  const cards = $$('.card');
  const tile = $('#tpl-cta');
  const empty = $('#tpl-empty');
  const more = $('#tpl-more');
  const count = $('#tpl-count');
  const q = $('#tpl-q');
  const qx = $('#tpl-qx');
  const slugOf = (card) => $('.card-dev', card).getAttribute('href').split('/')[2];
  const haystack = new Map(cards.map((c) => [c, [c.dataset.cat, $('.card-name', c).textContent, $('h3', c).textContent, $('.card-desc', c).textContent, slugOf(c)].join(' ').toLowerCase()]));
  let cat = 'all';
  let open = false;
  let query = '';
  cards.forEach((c, i) => c.classList.toggle('is-extra', i >= FOLD));
  const cols = () => getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  // 마지막 줄의 빈칸을 어두운 상담 타일로 채운다
  const fitTile = () => {
    if (tile.hidden) return;
    const n = cols();
    const shown = cards.filter((c) => !c.hidden && getComputedStyle(c).display !== 'none').length;
    const rest = shown % n;
    const span = rest ? n - rest : n;
    tile.style.gridColumn = `span ${span}`;
    tile.classList.toggle('is-wide', span >= 2);
  };
  const folded = () => cat === 'all' && !query && !open;
  const hit = (card) => query.split(' ').every((t) => haystack.get(card).includes(t));
  const filter = (next = cat, animate = true) => {
    cat = next;
    chips.forEach((c) => { const on = c.dataset.cat === cat; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on); });
    grid.classList.toggle('is-folded', folded());
    more.hidden = !folded();
    let n = 0;
    cards.forEach((card) => {
      const show = (cat === 'all' || card.dataset.cat === cat) && hit(card);
      card.hidden = !show;
      if (!show || reduce || !animate) return;
      card.classList.remove('rv', 'in', 'pop');
      card.style.setProperty('--d', n % 6);
      void card.offsetWidth;
      card.classList.add('pop');
      n += 1;
    });
    const shown = cards.filter((c) => !c.hidden).length;
    empty.hidden = shown > 0;
    tile.hidden = shown === 0;
    count.textContent = `${cards.length}종 중 ${shown}종을 보고 있어요`;
    fitTile();
  };
  chips.forEach((b) => b.addEventListener('click', () => filter(b.dataset.cat)));
  more.addEventListener('click', () => {
    open = true;
    filter('all', false);
    cards[FOLD].querySelector('.pill').focus({ preventScroll: true });
  });
  let qt;
  const setQuery = (v) => { query = v.trim().toLowerCase().replace(/\s+/g, ' '); qx.hidden = !v; filter(cat, false); };
  q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => setQuery(q.value), 140); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(qt); setQuery(q.value); }
    if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; setQuery(''); }
  });
  qx.addEventListener('click', () => { q.value = ''; setQuery(''); q.focus(); });
  if (!narrow.matches) q.placeholder = '업종을 검색해 보세요. 예: 치과, 학원, 인테리어'; // 좁은 화면은 HTML의 짧은 안내문 그대로
  filter('all', false);
  addEventListener('resize', fitTile);

  // 긴 화면(전체 페이지 캡처)이 카드 안에서 위에서 아래로 6초 동안 흐른다. 마우스: 올렸을 때. 터치: 카드가 60% 이상 보이면 한 장씩, 또는 꾹 누르고 있을 때
  const longs = new Map(); // card -> long <img> (처음 필요할 때만 받는다)
  const glide = (card, on) => {
    const bw = $('.bw', card);
    if (!on) { bw.classList.remove('is-glide'); return; }
    const box = $('.bw-img', card);
    const run = (img) => { if (!card.dataset.want) return; bw.style.setProperty('--dy', px(Math.min(0, box.clientHeight - img.offsetHeight))); bw.classList.add('is-glide'); };
    card.dataset.want = '1';
    const had = longs.get(card);
    if (had) { if (had.naturalWidth) run(had); return; }
    const img = new Image();
    img.className = 'bw-long';
    img.alt = '';
    img.decoding = 'async';
    img.addEventListener('load', () => { img.classList.add('is-loaded'); run(img); });
    img.addEventListener('error', () => { img.remove(); longs.delete(card); });
    img.src = $('img', box).getAttribute('src').replace('-d.webp', '-long.webp');
    longs.set(card, img);
    box.appendChild(img);
  };
  const stopGlide = (card) => { delete card.dataset.want; glide(card, false); };
  if (!reduce && fine.matches) cards.forEach((card) => {
    const dev = $('.card-dev', card);
    dev.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') glide(card, true); });
    dev.addEventListener('pointerleave', () => stopGlide(card));
  });
  if (!reduce && !fine.matches && 'IntersectionObserver' in window) {
    let active = null;
    let timer = 0;
    const rest = new WeakSet(); // 한 번 흐른 카드는 화면 밖으로 나갔다 와야 다시 흐른다
    const io = new IntersectionObserver((ents) => ents.forEach((en) => {
      const card = en.target;
      if (!en.isIntersecting) { rest.delete(card); if (active === card) { clearTimeout(timer); stopGlide(card); active = null; } return; }
      if (en.intersectionRatio >= 0.6 && !active && !rest.has(card)) {
        active = card;
        rest.add(card);
        glide(card, true);
        timer = setTimeout(() => { stopGlide(card); active = null; }, 6600);
      }
    }), { threshold: [0, 0.6] });
    cards.forEach((card) => {
      io.observe(card);
      const dev = $('.card-dev', card);
      dev.addEventListener('pointerdown', () => glide(card, true));
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => dev.addEventListener(t, () => { if (active !== card) stopGlide(card); }));
    });
  }

  // 가격 카드와 템플릿 카드의 입체감. 마우스: 위치를 따라 기울어진다 (6° 이하). 터치: 화면에 들어오며 스크롤에 따라 살짝 기울었다 펴진다
  const tiltEls = [...$$('.plan'), ...cards.map((c) => $('.bw', c))];
  const tilt = (hover, target, max = 6) => {
    hover.addEventListener('pointermove', (e) => {
      const r = hover.getBoundingClientRect();
      const rx = ((0.5 - (e.clientY - r.top) / r.height) * max).toFixed(2);
      const ry = (((e.clientX - r.left) / r.width - 0.5) * max).toFixed(2);
      target.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(calc(var(--lift, 0px) - 6px))`;
    });
    hover.addEventListener('pointerleave', () => { target.style.transform = ''; });
  };
  const tiltVis = new Set(); // 터치: 지금 화면에 있는 카드만 스크롤마다 계산한다
  if (!reduce && fine.matches) { $$('.plan').forEach((p) => tilt(p, p)); cards.forEach((c) => tilt($('.card-dev', c), $('.bw', c))); }
  else if (!reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => { if (en.isIntersecting) tiltVis.add(en.target); else { tiltVis.delete(en.target); en.target.style.transform = ''; } });
      kick(); // 새로 들어온 카드도 스크롤이 멈춘 뒤 바로 자기 각도를 받는다
    });
    tiltEls.forEach((el) => io.observe(el));
  }

  // 쇼케이스: 내려가면 노트북·휴대폰 화면이 업종별로 바뀐다
  const chapters = $$('.chapter');
  const chaptersEl = $('.chapters');
  const stage = $('#stage');
  const scr = [$$('.laptop .scr'), $$('.phone .scr')];
  const chapterSlug = (i) => scr[0][i].getAttribute('src').match(/shots\/(.+?)-d\./)[1];
  let cur = 0;
  const setShow = (i) => {
    if (i === cur) return;
    cur = i;
    chapters.forEach((c, k) => c.classList.toggle('is-on', k === i));
    scr.forEach((list) => list.forEach((s, k) => s.classList.toggle('is-on', k === i)));
    $('#stage-num').textContent = String(i + 1).padStart(2, '0');
    $('#stage-name').textContent = chapters[i].dataset.name;
    $('#stage-prog').style.transform = `scaleX(${(i + 1) / chapters.length})`;
  };
  // '기업형 5종 보기': 갤러리를 그 업종으로 걸러 두고, 대표 템플릿부터 미리보기로 넘겨 본다
  $$('.ch-go').forEach((b, i) => b.addEventListener('click', () => {
    filter(b.dataset.go, false);
    openViewer(cards.find((c) => slugOf(c) === chapterSlug(i)), b);
  }));

  // 첫 결제 총액 계산 (상품 + 추가 기능 1회 비용, 개발비 0원)
  const addonBoxes = $$('.calc-addons input[type="checkbox"]');
  const addonTotal = () => addonBoxes.filter((b) => b.checked).reduce((sum, b) => sum + Number(b.value), 0);
  const won = (n) => `${n.toLocaleString('ko-KR')}원`;
  const tabs = $$('.seg [role="tab"]');
  const out = $('#calc-out');
  const pickPlan = (b, focus) => {
    tabs.forEach((t) => { const on = t === b; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    out.setAttribute('aria-labelledby', b.id);
    const price = Number(b.dataset.price);
    const addons = addonTotal();
    $('#c-name').textContent = b.dataset.name;
    [['#c-price', price], ['#c-addons', addons], ['#c-total', price + addons]].forEach(([s, v]) => {
      const el = $(s);
      if (!el) return;
      el.textContent = won(v);
      if (!reduce) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
    });
    const consult = $('#calc-consult');
    if (consult) consult.href = `/?plan=${b.dataset.plan}#consult`;
    try {
      const picked = addonBoxes.filter((x) => x.checked).map((x) => x.dataset.addon);
      sessionStorage.setItem('bizhelpCalc', JSON.stringify({ product: b.dataset.plan, addons: picked, total: price + addons }));
    } catch (e) { /* storage unavailable */ }
    document.dispatchEvent(new CustomEvent('bizhelp:calc', { detail: { product: b.dataset.plan, total: price + addons } }));
    if (focus) b.focus();
  };
  addonBoxes.forEach((box) => box.addEventListener('change', () => pickPlan(tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0])));
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => pickPlan(b));
    b.addEventListener('keydown', (e) => {
      const k = { ArrowRight: 1, ArrowLeft: -1, Home: -i, End: tabs.length - 1 - i }[e.key];
      if (k === undefined) return;
      e.preventDefault();
      pickPlan(tabs[(i + k + tabs.length) % tabs.length], true);
    });
  });

  // 주소에 담긴 상품·템플릿을 폼에 미리 넣기 (?plan= / ?tpl=)
  const form = $('#lead-form');
  const f = form.elements;
  const PLAN = { 'landing-basic': 'landing-basic', 'landing-premium': 'landing-premium', 'homepage-basic': 'homepage-basic', one: '원페이지형', tpl: '템플릿형', biz: '기업형', shop: '쇼핑몰형', gw: '맞춤 그룹웨어', etc: '기타 상담(게시판,유지보수 등)', other: '기타 상담(게시판,유지보수 등)' };
  const applyParams = (qs) => {
    const p = qs.get('plan');
    if (PLAN[p]) f.plan.value = PLAN[p];
    else if (p && [...f.plan.options].some((o) => o.value === p)) f.plan.value = p;
    const t = qs.get('tpl');
    if (t && [...f.tpl.options].some((o) => o.value === t)) f.tpl.value = t;
    return Boolean(PLAN[p] || (p && f.plan.value === p) || t);
  };
  applyParams(new URLSearchParams(location.search));
  // 같은 페이지 안에서는 새로고침 없이 폼으로 이동한다
  const goContact = (u) => {
    applyParams(u.searchParams);
    history.replaceState(null, '', location.pathname + u.search + u.hash);
    // 1열 화면에서는 고른 값이 보이도록 신청서로 바로 간다
    (matchMedia('(max-width: 1023px)').matches ? $('#form-card') : $('#consult')).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    [f.plan, f.tpl].forEach((el) => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/?"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const u = new URL(a.href);
    if (u.hash !== '#contact') return;
    e.preventDefault();
    goContact(u);
  });

  // 템플릿 미리보기 창: 카드·'미리보기'·쇼케이스에서 열고, PC/휴대폰 틀로 바꿔 본다. 주소는 #preview=<slug>, 뒤로 가기로 닫힌다
  const vw = $('#viewer');
  const panel = $('#vw-panel');
  const vwStage = $('#vw-stage');
  const fit = $('#vw-fit');
  const frame = $('#vw-frame');
  const screen = $('#vw-screen');
  const vwGo = $('#vw-go');
  const modeBtns = $$('.vw-mode button');
  let vwList = [];
  let vwIdx = 0;
  let vwMode = 'pc';
  let opener = null;
  let pushed = false;
  let pendingGo = null;
  let iframe = null;
  const previewHash = () => (location.hash.match(/^#preview=([\w-]+)$/) || [])[1];
  const sizeViewer = () => {
    if (vw.hidden) return;
    if (narrow.matches) { fit.style.cssText = frame.style.cssText = screen.style.cssText = ''; return; }
    const pc = vwMode === 'pc';
    const fw = pc ? 1100 : 414;          // phone frame = 390 screen + 12px bezel each side
    const chrome = pc ? 40 : 24;
    const k = Math.min(1, (vwStage.clientWidth - 152) / fw);
    let fh = (vwStage.clientHeight - 40) / k - chrome;
    if (!pc) fh = Math.min(fh, 844);
    fit.style.width = px(fw * k);
    fit.style.height = px((fh + chrome) * k);
    frame.style.width = px(fw);
    frame.style.transform = `scale(${k})`;
    screen.style.height = px(fh);
  };
  const loadCard = (card) => {
    const slug = slugOf(card);
    const url = `/templates/${slug}/`;
    $('#vw-title').textContent = $('h3', card).textContent;
    $('#vw-biz').textContent = $('.card-name', card).textContent;
    $('#vw-url').textContent = `m.bizhelp.kr/templates/${slug}`;
    $('#vw-new').href = url;
    vwGo.href = `/?tpl=${slug}#contact`;
    $('#vw-count').textContent = `${vwIdx + 1} / ${vwList.length}`;
    screen.classList.add('is-loading');
    // 매번 새 iframe: 첫 이동은 방문 기록을 남기지 않아서 뒤로 가기가 그대로 '창 닫기'가 된다
    if (iframe) iframe.remove();
    iframe = document.createElement('iframe');
    iframe.title = `${$('h3', card).textContent} 템플릿 미리보기`;
    iframe.addEventListener('load', () => {
      screen.classList.remove('is-loading');
      // 같은 출처라서 틀 안에 포커스가 있어도 Esc·화살표가 통한다
      try { iframe.contentDocument.addEventListener('keydown', onViewerKey); } catch (e) { /* cross-origin: keys work from the frame chrome only */ }
    });
    iframe.src = url;
    screen.appendChild(iframe);
    if (pushed) history.replaceState({ vw: slug }, '', `#preview=${slug}`);
  };
  const showIdx = (i) => { vwIdx = (i + vwList.length) % vwList.length; loadCard(vwList[vwIdx]); };
  function openViewer(card, by) {
    if (!card) return;
    vwList = cards.filter((c) => !c.hidden);
    if (!vwList.includes(card)) vwList = [card];
    vwIdx = vwList.indexOf(card);
    if (vw.hidden) {
      opener = by || document.activeElement;
      vw.hidden = false;
      root.classList.add('vw-open');
      $$('body > :not(#viewer):not(script)').forEach((el) => el.setAttribute('inert', ''));
      if (!pushed) { history.pushState({ vw: slugOf(card) }, '', `#preview=${slugOf(card)}`); pushed = true; }
      panel.focus();
    }
    loadCard(card);
    sizeViewer();
  }
  const finishClose = () => {
    if (vw.hidden) return;
    vw.hidden = true;
    root.classList.remove('vw-open');
    $$('[inert]').forEach((el) => el.removeAttribute('inert'));
    if (iframe) { iframe.remove(); iframe = null; }
    pushed = false;
    const go = pendingGo;
    pendingGo = null;
    if (go) goContact(go); else if (opener) opener.focus({ preventScroll: true });
  };
  const closeViewer = () => { if (pushed) history.back(); else finishClose(); };
  addEventListener('popstate', () => {
    const slug = previewHash();
    const card = slug && cards.find((c) => slugOf(c) === slug);
    if (card) { pushed = true; openViewer(card); } else finishClose();
  });
  grid.addEventListener('click', (e) => {
    const a = e.target.closest('.card-dev, .lk');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const card = a.closest('.card');
    openViewer(card, $('.card-dev', card));
  });
  $('#vw-close').addEventListener('click', closeViewer);
  $('#vw-back').addEventListener('click', closeViewer);
  $('#vw-prev').addEventListener('click', () => showIdx(vwIdx - 1));
  $('#vw-next').addEventListener('click', () => showIdx(vwIdx + 1));
  modeBtns.forEach((b) => b.addEventListener('click', () => {
    vwMode = b.dataset.mode;
    modeBtns.forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
    frame.dataset.mode = vwMode;
    sizeViewer();
  }));
  // '이 디자인으로 상담': 창을 닫은 다음(뒤로 가기가 끝난 뒤) 템플릿을 골라 신청서로 간다
  vwGo.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    pendingGo = new URL(vwGo.href);
    closeViewer();
  });
  function onViewerKey(e) {
    if (vw.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeViewer(); return; }
    if (e.key === 'ArrowRight') showIdx(vwIdx + 1);
    if (e.key === 'ArrowLeft') showIdx(vwIdx - 1);
    if (e.key !== 'Tab' || e.currentTarget !== document) return;
    // 포커스는 창 안에서만 돈다 (바깥은 inert)
    const els = $$('button, a[href], iframe', panel).filter((el) => el.offsetParent !== null);
    const first = els[0];
    const last = els[els.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', onViewerKey);
  addEventListener('resize', sizeViewer);
  // 공유된 주소(#preview=slug)로 들어오면 바로 열어 준다. 창을 닫으면 깨끗한 주소로 돌아간다
  {
    const slug = previewHash();
    const card = slug && cards.find((c) => slugOf(c) === slug);
    if (card) { history.replaceState(null, '', location.pathname + location.search); openViewer(card, $('.card-dev', card)); }
  }

  // 상담 신청
  const msg = $('#form-msg');
  const done = $('#form-done');
  const RULES = {
    name: () => (f.name.value.trim() ? '' : '상호나 성함을 적어 주세요.'),
    industry: () => (f.industry && f.industry.value.trim() ? '' : '업종을 적어 주세요.'),
    phone: () => (f.phone && f.phone.value.replace(/\D/g, '').length >= 9 ? '' : '연락처를 확인해 주세요.'),
    email: () => (!f.email.value.trim() ? '답장 받을 이메일을 적어 주세요.' : f.email.validity.valid ? '' : '이메일 주소 형식을 확인해 주세요.'),
    agree: () => (f.agree.checked ? '' : '이메일 수집 동의에 체크해 주세요.'),
  };
  const complete = { email: () => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.value) };
  const check = (k) => {
    const m = RULES[k]();
    $(`#e-${k}`).textContent = m;
    f[k].setAttribute('aria-invalid', m ? 'true' : 'false');
    if (complete[k]) f[k].classList.toggle('is-ok', !m && complete[k]());
    return !m;
  };
  let tried = false;
  // 입력 중에는 다 적었을 때(또는 이미 오류가 떠 있을 때)만 바로 알려 준다
  const live = (k) => { if (tried || $(`#e-${k}`).textContent || complete[k]()) check(k); else f[k].classList.remove('is-ok'); };
  // 010-0000-0000 / 02-000-0000 / 1588-0000 꼴로 하이픈을 넣어 준다
  const hyphen = (s) => {
    const d = s.replace(/\D/g, '').slice(0, 11);
    if (!d.startsWith('0')) return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4, 8)}` : d;
    const a = d.startsWith('02') ? 2 : 3;
    if (d.length <= a) return d;
    const r = d.slice(a);
    if (r.length <= 4) return `${d.slice(0, a)}-${r}`;
    const m = d.startsWith('010') || r.length > 7 ? 4 : 3;
    return `${d.slice(0, a)}-${r.slice(0, m)}-${r.slice(m, m + 4)}`;
  };
  f.email.addEventListener('input', () => live('email'));
  Object.keys(RULES).forEach((k) => {
    if (k === 'name' || k === 'industry' || k === 'phone' || k === 'agree') f[k].addEventListener(k === 'agree' ? 'change' : 'input', () => { if (tried) check(k); });
    // 칸을 떠날 때 바로 알려 준다 (비어 있는 첫 방문은 건너뜀)
    if (k !== 'agree') f[k].addEventListener('blur', () => { if (tried || f[k].value) check(k); });
  });
  const btn = $('#lead-submit');
  const btnText = $('.btn-t', btn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    tried = true;
    msg.className = 'form-msg';
    msg.textContent = '';
    const bad = Object.keys(RULES).filter((k) => !check(k));
    if (bad.length) return f[bad[0]].focus();
    const tplName = f.tpl.selectedOptions[0]?.textContent || '';
    let calcNote = '';
    try { const c = JSON.parse(sessionStorage.getItem('bizhelpCalc') || 'null'); if (c && c.product === f.plan.value) calcNote = `\n[계산기] 추가 기능 ${c.addons.length ? c.addons.join(', ') : '없음'} · 첫 결제 합계 ${c.total.toLocaleString('ko-KR')}원`; } catch (e) { /* ignore */ }
    const message = `[상품] ${f.plan.value}\n[업종] ${f.industry ? f.industry.value.trim() : ''}\n[연락처] ${f.phone ? f.phone.value.trim() : ''}\n[템플릿] ${f.tpl.value ? tplName : '미정'}${calcNote}\n${f.message.value.trim()}`.slice(0, 1000);
    btn.disabled = true;
    btn.classList.add('is-busy');
    btnText.textContent = '보내는 중이에요…';
    try {
      const r = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: f.name.value, email: f.email.value, message, page: `m.bizhelp.kr${location.pathname}`, website: f.website.value }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || data.error) throw new Error(data.error || '접수하지 못했어요.');
      document.dispatchEvent(new CustomEvent('bizhelp:consult-submit', { detail: { product: f.plan.value, template: f.tpl.value } }));
      form.reset();
      f.email.classList.remove('is-ok');
      tried = false;
      msg.textContent = '';
      form.hidden = true;
      done.hidden = false;
      done.focus();
    } catch (err) {
      // fetch 자체가 실패하면(TypeError) 브라우저의 영어 문구 대신 한국어로 알린다
      const why = err instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : err.message;
      msg.textContent = `${why} 잠시 뒤 다시 보내시거나 playskang@gmail.com으로 메일 주세요.`;
      msg.classList.add('is-err');
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-busy');
      btnText.textContent = '상담 신청 보내기';
    }
  });
  $('#form-again').addEventListener('click', () => { done.hidden = true; form.hidden = false; f.name.focus(); });

  // 섹션이 들어올 때 차례로 나타나기
  if ('IntersectionObserver' in window && !reduce) {
    $$('.card, .card-cta, .plan').forEach((el) => el.classList.add('rv'));
    const els = $$('.rv');
    els.forEach((el) => {
      const sib = [...el.parentElement.children].filter((c) => c.classList.contains('rv'));
      el.style.setProperty('--d', sib.indexOf(el) % 6);
    });
    const io = new IntersectionObserver((ents) => ents.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target;
      io.unobserve(el);
      el.classList.add('in');
      // 다 나타나면 reveal 클래스를 걷어 hover 효과가 지연 없이 동작하게 한다
      const end = (ev) => { if (ev.target !== el) return; el.removeEventListener('transitionend', end); el.classList.remove('rv', 'in'); el.style.removeProperty('--d'); };
      el.addEventListener('transitionend', end);
    }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((el) => io.observe(el));
  } else root.classList.remove('js');

  // 휴대폰 상담 바: 히어로를 지나면 나타나고, 상담 신청 영역이 보이는 동안은 숨는다
  const mbar = $('#mbar');
  const contact = $('#consult');
  let contactIn = false;
  if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { contactIn = en.isIntersecting; onScroll(); }).observe(contact);

  // 스크롤 한 번에 처리: 상단 바(배경·진행선), 쇼케이스, 휴대폰 상담 바, 맨 위로, 깊이감(히어로·쇼케이스·사진 띠·상담 사진)
  const prog = $('#nav-prog');
  const totop = $('#totop');
  const statsEl = $('.stats');
  const laptop = $('.laptop');
  const phoneEl = $('.phone');
  const band = $('#band');
  const bandImg = $('#band-img');
  const ctImg = $('.ct-media img');
  let ticking = false;
  function onScroll() {
    ticking = false;
    const vh = innerHeight;
    const y = scrollY;
    nav.classList.toggle('is-solid', y > hero.offsetHeight - 72);
    prog.style.setProperty('--p', clamp(y / Math.max(1, root.scrollHeight - vh), 0, 1).toFixed(4));
    totop.classList.toggle('is-on', y > vh * 1.5);
    const past = y > hero.offsetHeight * 0.7;
    const inContact = contactIn || (!('IntersectionObserver' in window) && contact.getBoundingClientRect().top < vh);
    const barOn = past && !inContact;
    mbar.classList.toggle('is-on', barOn);
    nav.classList.toggle('has-bar', barOn); // 아래 상담 바가 떠 있으면 위쪽 '상담 신청'은 숨긴다 (CSS는 960px 미만만)
    root.classList.toggle('has-bar', barOn); // '맨 위로' 버튼은 상담 바 위로 올라간다
    const sb = stage.getBoundingClientRect().bottom;
    const line = wide.matches ? vh * 0.5 : sb + (vh - sb) * 0.4;
    let i = 0;
    chapters.forEach((c, k) => { if (c.getBoundingClientRect().top < line) i = k; });
    setShow(i);
    if (reduce) return;
    // 깊이감 (모든 화면). 읽기(getBoundingClientRect)를 먼저 모으고 쓰기는 뒤에 몰아서 레이아웃을 다시 계산하지 않게 한다
    const cr = chaptersEl.getBoundingClientRect();
    const br = band.getBoundingClientRect();
    const tr = ctImg.getBoundingClientRect();
    const tilts = [...tiltVis].map((el) => [el, el.getBoundingClientRect()]);
    // 히어로: 사진은 천천히(0.35), 빛은 조금(0.18), 앞쪽 물체와 숫자 카드는 반대로 빠르게 지나간다
    if (y < hero.offsetHeight) {
      hero.style.setProperty('--py', px(y * 0.35));
      hero.style.setProperty('--my', px(y * 0.18));
      hero.style.setProperty('--fy', px(-y * 0.12));
      statsEl.style.setProperty('--sy', px(-y * 0.06));
    }
    const cp = clamp((vh - cr.top) / (vh + cr.height), 0, 1) - 0.5;
    laptop.style.setProperty('--ly', px(cp * -20));
    phoneEl.style.setProperty('--phy', px(cp * -64));
    if (br.bottom > 0 && br.top < vh) bandImg.style.setProperty('--by', px(((br.top + br.height / 2 - vh / 2) / (vh + br.height)) * -100));
    if (tr.bottom > 0 && tr.top < vh) ctImg.style.setProperty('--cy', px(clamp((tr.top + tr.height / 2 - vh / 2) / vh, -0.5, 0.5) * -24));
    // 터치: 아래에서 올라오는 카드는 살짝 뒤로 누웠다가 가운데에서 펴진다 (8° 이하)
    tilts.forEach(([el, r]) => { el.style.transform = `perspective(900px) rotateX(${(clamp((r.top + r.height / 2 - vh / 2) / vh, -0.5, 0.5) * 8).toFixed(2)}deg)`; });
  }
  function kick() { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
})();

(function () {
  const s = document.getElementById('demo-screen'); if (!s) return;
  const f = s.querySelector('iframe');
  function fit() { const k = s.clientWidth / 375; f.style.transform = `scale(${k})`; f.style.height = `${s.clientHeight / k}px`; }
  fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(s);
})();

/* 고객 전환 개편: 업종 칩, 카드 배지·가격, 업체명 미리보기, 분석 이벤트 */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const track = (name, params = {}) => {
    if (typeof window.gtag === 'function') window.gtag('event', name, params);
    if (Array.isArray(window.dataLayer)) window.dataLayer.push({ event: name, ...params });
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-event]');
    if (!el) return;
    track(el.dataset.event, {
      cta_label: el.dataset.ctaLabel || el.textContent.trim().slice(0, 60),
      destination: el.dataset.destination || el.getAttribute('href') || '',
      source_section: el.dataset.sourceSection || '',
      product: el.dataset.product || '',
      template_slug: el.dataset.templateSlug || '',
      industry: el.dataset.industry || '',
    });
  });

  const cards = $$('#tpl-grid .card');
  $$('[data-template-count]').forEach((el) => { el.textContent = cards.length; });
  const slugOf = (card) => ($('.card-dev', card)?.getAttribute('href') || '').split('/')[2] || '';
  cards.forEach((card) => {
    const slug = slugOf(card);
    const title = $('h3', card)?.textContent.trim() || '';
    const cat = card.dataset.cat || '';
    const isShop = cat === '쇼핑몰' || slug.startsWith('shop-');
    const isLanding = slug.includes('landing') || title.includes('랜딩');
    const form = isShop ? '쇼핑몰' : isLanding ? '랜딩' : '한 페이지';
    const price = isShop ? '상담 후 견적' : isLanding ? '랜딩 30,000원부터' : '홈페이지 월 29,900원';
    const product = isLanding ? 'landing-basic' : 'homepage-basic';
    card.dataset.slug = slug;
    card.dataset.product = product;
    $$('img', card).forEach((img) => { if (!img.alt) img.alt = `${title} 홈페이지 디자인 예시`; img.loading = 'lazy'; img.decoding = 'async'; });
    if (!$('.card-meta', card)) {
      const meta = document.createElement('p');
      meta.className = 'card-meta';
      meta.innerHTML = `<span class="card-badge">${form}</span><span class="card-price">${price}</span>`;
      $('.card-act', card)?.before(meta);
    }
    const cta = $('.pill', card);
    if (cta) {
      cta.textContent = '이 디자인으로 시작하기';
      cta.href = `/?plan=${product}&tpl=${slug}#consult`;
      cta.dataset.event = 'template_start_click';
      cta.dataset.templateSlug = slug;
      cta.dataset.industry = cat;
      cta.dataset.product = product;
    }
    $('.card-dev', card)?.addEventListener('click', () => track('template_preview_open', { template_slug: slug, industry: cat }));
  });

  const industryBtns = $$('.industry-chips button');
  const queryMap = { interior: '인테리어', 'manufacturing-logistics': '제조' };
  industryBtns.forEach((btn) => btn.addEventListener('click', () => {
    industryBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    track('industry_filter_select', { industry: btn.dataset.industry });
    const chip = $(`.chip[data-cat="${btn.dataset.filterCat}"]`);
    if (chip) chip.click();
    const q = $('#tpl-q');
    if (q) {
      q.value = queryMap[btn.dataset.industry] || '';
      q.dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth' });
  }));

  const bizForm = $('#biz-preview-form');
  const applyBiz = (name) => {
    if (!name) return;
    try { sessionStorage.setItem('bizhelpBizName', name); } catch (e) { /* ignore */ }
    const note = $('#biz-preview-note');
    if (note) note.textContent = `${name}에 맞게 색·사진·문구를 바꿔 드립니다. 아래 디자인에서 마음에 드는 화면을 골라 보세요.`;
    $$('.biz-applied').forEach((el) => el.remove());
    const first = cards.find((c) => !c.hidden) || cards[0];
    if (first) {
      const badge = document.createElement('p');
      badge.className = 'biz-applied';
      badge.textContent = `${name} 맞춤 예시`;
      $('.card-body', first)?.prepend(badge);
    }
    const nameInput = document.getElementById('f-name');
    if (nameInput && !nameInput.value) nameInput.value = name;
  };
  bizForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('biz-name')?.value.trim();
    if (!name) { document.getElementById('biz-name')?.focus(); return; }
    applyBiz(name);
    document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth' });
  });
  try { applyBiz(sessionStorage.getItem('bizhelpBizName') || ''); } catch (e) { /* ignore */ }

  // 사례 구분 배지: 제안 시안 vs 운영 중
  $$('#cases .sian-body').forEach((body) => {
    if ($('.case-badge', body)) return;
    const b = document.createElement('p');
    b.className = 'case-badge is-sian';
    b.textContent = '제안 시안 · 공개 자료 기반 예시';
    body.prepend(b);
    const act = $('.pill', body);
    if (act) act.textContent = '비슷하게 만들기';
  });
  $$('#sites a[href^="http"], #sites a[href^="/"]').forEach((a) => {
    if (a.textContent.includes('사이트 보기')) a.dataset.event = 'case_site_click';
  });
  $$('#sites li, #sites article, #sites .site-card').forEach((card) => {
    if ($('.case-badge', card)) return;
    const b = document.createElement('p');
    b.className = 'case-badge is-live';
    b.textContent = '운영 중';
    card.prepend(b);
  });

  document.addEventListener('bizhelp:calc', (e) => track('pricing_calculator_change', { product: e.detail.product, total_first_payment: e.detail.total }));
  document.addEventListener('bizhelp:consult-submit', (e) => track('consult_submit', { product: e.detail.product, template_slug: e.detail.template }));
  const form = document.getElementById('lead-form');
  let consultStarted = false;
  form?.addEventListener('focusin', () => {
    if (consultStarted) return;
    consultStarted = true;
    track('consult_start', { product: form.elements.plan?.value || '', template_slug: form.elements.tpl?.value || '' });
  });
  const phone = document.getElementById('f-phone');
  phone?.addEventListener('input', () => {
    const d = phone.value.replace(/\D/g, '').slice(0, 11);
    phone.value = d.length > 7 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
  });
})();
