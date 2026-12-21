(() => {
  window.APP_OK = true;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// iframe 안 템플릿 문서가 그려지기 시작하면 바로(사진·영상 다 받기 전에) 실행
const whenReady = (fr, cb) => { let done = false; const go = () => { if (!done) { done = true; cb(); } }; const t = setInterval(() => { if (!fr.isConnected) return clearInterval(t); try { const d = fr.contentDocument; if (d && d.URL.includes('/templates/') && d.readyState !== 'loading' && d.body) { clearInterval(t); go(); } } catch { clearInterval(t); } }, 150); fr.addEventListener('load', () => { clearInterval(t); go(); }, { once: true }); };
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
  const hero = $('#top');
  const vids = $$('#top .hv-v');
  let video = vids[0] || $('#top video');
  // 영상 여러 개면 차례로 이어 재생(끝나면 다음 영상으로 서서히 바뀜, 마지막 뒤엔 처음으로)
  if (vids.length > 1) vids.forEach((v, i) => v.addEventListener('ended', () => {
    const nx = vids[(i + 1) % vids.length];
    if (nx.preload === 'none') nx.preload = 'auto';
    nx.currentTime = 0;
    const p = nx.play(); if (p && p.catch) p.catch(() => {});
    nx.classList.add('is-on'); v.classList.remove('is-on'); video = nx;
  }));
  if (vids.length > 1) vids[0].addEventListener('timeupdate', function pre() { if (this.duration && this.currentTime > this.duration - 3) { vids[1].preload = 'auto'; vids[1].load(); this.removeEventListener('timeupdate', pre); } });
  if (vids.length === 1) vids[0].loop = true;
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
  if (heroFloat && fine.matches && !reduce) {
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
    '검색하면 나오는 회사, <br class="br-d">개발비 <em>0원</em>으로',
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
  if (motionBtn) motionBtn.addEventListener('click', () => {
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
  const FOLD = matchMedia('(min-width: 760px)').matches ? 12 : 6;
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
  const haystack = new Map(cards.map((c) => [c, [c.dataset.cat, c.dataset.tier === 'pro' ? '유료 영상 프리미엄' : '무료', $('.card-name', c).textContent, $('h3', c).textContent, $('.card-desc', c).textContent, slugOf(c)].join(' ').toLowerCase()]));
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
      const show = (cat === 'all' || card.dataset.cat === cat || (cat === 'pro' && card.dataset.tier === 'pro')) && hit(card);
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
    count.textContent = !query ? `${shown}종을 보고 있어요` : shown ? `'${query}'에 맞는 ${shown}종` : `'${query}'에 맞는 템플릿이 없어요`;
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
  if (!narrow.matches) q.placeholder = '업종이나 키워드로 찾기 (예: 치과, 쇼핑몰, 펜션)'; // 좁은 화면은 HTML의 짧은 안내문 그대로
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

  // 템플릿 카드 실화면: 화면에 보이는 카드에 실제 템플릿을 띄워 영상·연출이 그대로 움직이게 한다.
  // 동시에 PC 6개, 휴대폰 2개까지만. 화면 밖으로 나가면 내려서 가볍게 유지. 데이터 절약·움직임 줄이기면 사진 그대로.
  if (!reduce && !(navigator.connection && navigator.connection.saveData) && 'IntersectionObserver' in window) {
    const MAX = matchMedia('(min-width: 768px)').matches ? 6 : 2;
    const seen = new Set(), off = new Map();
    const unmount = (card) => { const fr = $('iframe.live', card); if (fr) { fr.classList.remove('is-on'); setTimeout(() => fr.remove(), 500); } };
    const mount = (card) => {
      const box = $('.bw-img', card); if (!box || $('iframe.live', box)) return;
      const W = 1280, H = 800, slug = slugOf(card);
      const fr = document.createElement('iframe');
      fr.className = 'live'; fr.tabIndex = -1; fr.title = ''; fr.setAttribute('aria-hidden', 'true');
      fr.style.width = W + 'px'; fr.style.height = H + 'px';
      const fit = () => { fr.style.transform = `scale(${box.clientWidth / W})`; };
      fit(); if ('ResizeObserver' in window) new ResizeObserver(fit).observe(box);
      whenReady(fr, () => {
        try { const st = fr.contentDocument.createElement('style'); st.textContent = 'html{scrollbar-width:none;scroll-behavior:auto!important}html::-webkit-scrollbar{display:none}'; fr.contentDocument.head.append(st); } catch {}
        setTimeout(() => fr.classList.add('is-on'), 200);
        let y = 0, t0 = 0;
        const step = (ts) => {
          if (!fr.isConnected) return;
          const win = fr.contentWindow; if (!win) return;
          if (!t0) t0 = ts;
          if (ts - t0 > 2500) { const max = Math.min(2400, (win.document.documentElement.scrollHeight || 0) - H); y += 1.4; if (y > max) { y = 0; t0 = ts; } win.scrollTo({ top: y, behavior: 'instant' }); }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      fr.src = `/templates/${slug}/?embed=1`;
      box.appendChild(fr);
    };
    const sync = () => {
      const vis = cards.filter((c) => seen.has(c) && !c.hidden && c.offsetParent).slice(0, MAX);
      cards.forEach((c) => { if (vis.includes(c)) { clearTimeout(off.get(c)); mount(c); } else if ($('iframe.live', c)) { if (!off.has(c) || !off.get(c)) off.set(c, setTimeout(() => { off.set(c, 0); if (!vis.includes(c)) unmount(c); }, 800)); } });
    };
    let st = 0; const later = () => { clearTimeout(st); st = setTimeout(sync, 250); };
    const io = new IntersectionObserver((ents) => { ents.forEach((en) => (en.isIntersecting ? seen.add(en.target) : seen.delete(en.target))); later(); }, { threshold: 0.4 });
    cards.forEach((c) => io.observe(c));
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
    queueLive();
  };
  // 실화면: 지금 장의 템플릿을 노트북·휴대폰 안에 실제로 띄워(영상·연출이 그대로 움직임) 천천히 내려 보여 준다.
  // 쇼케이스가 화면에 들어온 뒤에만, 지금 장 하나만 불러온다. 좁은 화면은 휴대폰만. 움직임 줄이기면 사진 그대로.
  const LIVE = [[$('.laptop-glass'), 1280, 800, matchMedia('(min-width: 640px)')], [$('.phone-glass'), 390, 845, null]];
  let liveOn = false, liveT = 0;
  const mountLive = () => {
    if (reduce || !liveOn) return;
    const slug = chapterSlug(cur);
    LIVE.forEach(([box, w, hgt, mq]) => {
      if (!box || (mq && !mq.matches)) return;
      let fr = box.querySelector('iframe.live');
      if (fr && fr.dataset.slug === slug) return;
      if (fr) { fr.classList.remove('is-on'); const old = fr; setTimeout(() => old.remove(), 600); }
      fr = document.createElement('iframe');
      fr.className = 'live'; fr.dataset.slug = slug; fr.tabIndex = -1; fr.title = '';
      fr.setAttribute('aria-hidden', 'true');
      fr.style.width = `${w}px`; fr.style.height = `${hgt}px`;
      const fit = () => { fr.style.transform = `scale(${box.clientWidth / w})`; };
      fit(); if ('ResizeObserver' in window) new ResizeObserver(fit).observe(box);
      whenReady(fr, () => {
        try { const st = fr.contentDocument.createElement('style'); st.textContent = 'html{scrollbar-width:none}html::-webkit-scrollbar{display:none}'; fr.contentDocument.head.append(st); } catch {}
        setTimeout(() => fr.classList.add('is-on'), 250);
        // 첫 화면을 3초 보여 준 뒤 천천히 내려가며 섹션 연출을 보여 주고, 끝나면 맨 위로 돌아간다
        let y = 0, t0 = 0;
        const step = (ts) => {
          if (!fr.isConnected) return;
          const win = fr.contentWindow; if (!win) return;
          if (!t0) t0 = ts;
          if (ts - t0 > 3000) {
            const max = Math.min(2600, (win.document.documentElement.scrollHeight || 0) - hgt);
            y += 1.1; if (y > max) { y = 0; t0 = ts; }
            win.scrollTo({ top: y, behavior: 'instant' });
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      fr.src = `/templates/${slug}/?embed=1`;
      box.appendChild(fr);
    });
  };
  const queueLive = () => { clearTimeout(liveT); liveT = setTimeout(mountLive, 350); };
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !liveOn) { liveOn = true; queueLive(); } }, { rootMargin: '200px 0px' }).observe(stage);

  // '기업형 5종 보기': 갤러리를 그 업종으로 걸러 두고, 대표 템플릿부터 미리보기로 넘겨 본다
  $$('.ch-go').forEach((b, i) => b.addEventListener('click', () => {
    filter(b.dataset.go, false);
    openViewer(cards.find((c) => slugOf(c) === chapterSlug(i)), b);
  }));

  // 금액 계산기: 기본형 연간 결제 1년 유지비 304,980원(월 29,900원, 연간 결제 15% 할인, 개발비 0원) + 추가 개발·도메인 1회 비용 (서버 pricing.js 와 같은 값)
  const won = (n) => `${n.toLocaleString('ko-KR')}원`;
  const calcBox = $('#calc');
  if (calcBox) {
    const BASE = 304980;
    const ins = $$('[data-k]', calcBox);
    const tickEl = (el, v) => { el.textContent = won(v); if (!reduce) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); } };
    const calc = () => {
      let add = 0; const q = [];
      ins.forEach((i) => { const n = i.type === 'checkbox' ? (i.checked ? 1 : 0) : Math.max(0, Math.min(+i.max, Math.floor(+i.value || 0))); add += n * +i.dataset.unit; if (n) q.push(`add_${i.dataset.k}=${n}`); });
      tickEl($('#c-add'), add); tickEl($('#c-total'), BASE + add);
      $('#c-go').href = `/order?plan=pro${q.length ? '&' + q.join('&') : ''}`;
    };
    calcBox.addEventListener('input', calc); calcBox.addEventListener('change', calc); calc();
  }

  // 주소에 담긴 상품·템플릿을 폼에 미리 넣기 (?plan= / ?tpl=)
  const form = $('#lead-form');
  const f = form.elements;
  const PLAN = { landing: '랜딩페이지', landing_pro: '랜딩페이지 고급형', free: '유료 제작', pro: '유료 제작', one: '유료 제작', tpl: '유료 제작', biz: '유료 제작', shop: '쇼핑몰', gw: '맞춤 그룹웨어', b2: '홈페이지 + 24시간 상담봇', b3: '다페이지 + 예약·문의 자동화', etc: '기타 상담(게시판,유지보수 등)', other: '기타 상담(게시판,유지보수 등)' };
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
    (matchMedia('(max-width: 1023px)').matches ? $('#form-card') : $('#contact')).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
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
    phone: () => {
      const raw = f.phone.value.trim();
      if (!raw) return '문자로 답드릴 연락처를 적어 주세요.';
      const len = raw.replace(/\D/g, '').length;
      return len >= 8 && len <= 11 ? '' : '연락처를 정확히 적어 주세요.';
    },
    email: () => (!f.email.value.trim() ? '답장 받을 이메일을 적어 주세요.' : f.email.validity.valid ? '' : '이메일 주소 형식을 확인해 주세요.'),
    agree: () => (f.agree.checked ? '' : '연락처·이메일 수집 동의에 체크해 주세요.'),
  };
  const digits = () => f.phone.value.replace(/\D/g, '').length;
  const complete = { phone: () => { const n = digits(); return n >= 8 && n <= 11; }, email: () => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(f.email.value) };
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
  f.phone.addEventListener('input', () => {
    const v = hyphen(f.phone.value);
    if (v !== f.phone.value) f.phone.value = v;
    live('phone');
  });
  f.email.addEventListener('input', () => live('email'));
  Object.keys(RULES).forEach((k) => {
    if (k === 'name' || k === 'agree') f[k].addEventListener(k === 'agree' ? 'change' : 'input', () => { if (tried) check(k); });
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
    const message = `[상품] ${f.plan.value}\n[템플릿] ${f.tpl.value ? tplName : '미정'}\n${f.message.value.trim()}`.slice(0, 1000);
    btn.disabled = true;
    btn.classList.add('is-busy');
    btnText.textContent = '보내는 중이에요…';
    try {
      const r = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: f.name.value, phone: f.phone.value.trim(), email: f.email.value, message, page: `m.bizhelp.kr${location.pathname}`, website: f.website.value }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || data.error) throw new Error(data.error || '접수하지 못했어요.');
      form.reset();
      [f.phone, f.email].forEach((el) => el.classList.remove('is-ok'));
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
  const contact = $('#contact');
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
    const br = band ? band.getBoundingClientRect() : { top: 0, bottom: 0, height: 0 };
    const tr = ctImg ? ctImg.getBoundingClientRect() : { top: 0, bottom: 0, height: 0 };
    const tilts = [...tiltVis].map((el) => [el, el.getBoundingClientRect()]);
    // 히어로: 사진은 천천히(0.35), 빛은 조금(0.18), 앞쪽 물체와 숫자 카드는 반대로 빠르게 지나간다
    if (y < hero.offsetHeight) {
      hero.style.setProperty('--py', px(y * 0.35));
      hero.style.setProperty('--my', px(y * 0.18));
      hero.style.setProperty('--fy', px(-y * 0.12));
      if (statsEl) statsEl.style.setProperty('--sy', px(-y * 0.06));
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

// PR #1 전환 개편 재적용: data-event 클릭을 GA4(gtag/dataLayer)로 전달
(function () {
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-event]');
    if (!el) return;
    var payload = { event: el.getAttribute('data-event'), source_section: el.getAttribute('data-source-section') || '' };
    if (window.dataLayer) window.dataLayer.push(payload);
    if (typeof window.gtag === 'function') window.gtag('event', payload.event, { source_section: payload.source_section });
  });
})();
