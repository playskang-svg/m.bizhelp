(() => {
  window.APP_OK = true;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  // 히어로 영상: 넓은 화면에서만 재생을 시도하고, 실제로 재생될 때만 사진 위로 서서히 올린다. 움직임 줄이기면 사진만.
  const hero = $('.hero');
  const video = $('.hero-video');
  if (video && !reduce && matchMedia('(min-width: 1024px)').matches) {
    video.addEventListener('playing', () => hero.classList.add('is-playing'), { once: true });
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  }

  // '기본 포함' 빛 영상: 칸이 화면에 들어올 때만 받아서 재생하고, 벗어나면 멈춘다
  const light = $('.bt-video');
  let lightIn = false;
  const lightRun = () => { if (lightIn && !root.classList.contains('is-still')) light.play().catch(() => {}); else light.pause(); };
  if (light && !reduce && 'IntersectionObserver' in window) {
    light.addEventListener('playing', () => light.classList.add('is-on'), { once: true });
    new IntersectionObserver(([en]) => { lightIn = en.isIntersecting; lightRun(); }, { rootMargin: '150px 0px' }).observe(light);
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

  // 업종 고르기 + 휴대폰에서는 처음 8개만 보여 주고 '25종 모두 보기'
  const FOLD = 8;
  const grid = $('#tpl-grid');
  const chips = $$('.chip');
  const cards = $$('.card');
  const tile = $('#tpl-cta');
  const more = $('#tpl-more');
  const count = $('#tpl-count');
  let cat = 'all';
  let open = false;
  cards.forEach((c, i) => c.classList.toggle('is-extra', i >= FOLD));
  const cols = () => getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  // 마지막 줄의 빈칸을 어두운 상담 타일로 채운다
  const fitTile = () => {
    const n = cols();
    const shown = cards.filter((c) => !c.hidden && getComputedStyle(c).display !== 'none').length;
    const rest = shown % n;
    const span = rest ? n - rest : n;
    tile.style.gridColumn = `span ${span}`;
    tile.classList.toggle('is-wide', span >= 2);
  };
  const folded = () => cat === 'all' && !open;
  const filter = (next, animate = true) => {
    cat = next;
    chips.forEach((c) => { const on = c.dataset.cat === cat; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on); });
    grid.classList.toggle('is-folded', folded());
    more.hidden = !folded();
    let n = 0;
    cards.forEach((card) => {
      const show = cat === 'all' || card.dataset.cat === cat;
      card.hidden = !show;
      if (!show || reduce || !animate) return;
      card.classList.remove('rv', 'in', 'pop');
      card.style.setProperty('--d', n % 6);
      void card.offsetWidth;
      card.classList.add('pop');
      n += 1;
    });
    count.textContent = `${cards.filter((c) => !c.hidden).length}종을 보고 있어요`;
    fitTile();
  };
  chips.forEach((b) => b.addEventListener('click', () => filter(b.dataset.cat)));
  more.addEventListener('click', () => {
    open = true;
    filter('all', false);
    cards[FOLD].querySelector('.pill').focus({ preventScroll: true });
  });
  filter('all', false);
  addEventListener('resize', fitTile);

  // 쇼케이스: 내려가면 노트북·휴대폰 화면이 업종별로 바뀐다
  const chapters = $$('.chapter');
  const stage = $('#stage');
  const scr = [$$('.laptop .scr'), $$('.phone .scr')];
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
  $$('.ch-go').forEach((b) => b.addEventListener('click', () => {
    filter(b.dataset.go);
    $('#templates').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  // 3년 동안 드는 돈 계산 (도메인 3년 66,000원, 서버·SSL 0원)
  const DOMAIN3 = 66000;
  const won = (n) => `${n.toLocaleString('ko-KR')}원`;
  const tabs = $$('.seg [role="tab"]');
  const out = $('#calc-out');
  const pickPlan = (b, focus) => {
    tabs.forEach((t) => { const on = t === b; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    out.setAttribute('aria-labelledby', b.id);
    const price = Number(b.dataset.price);
    $('#c-name').textContent = b.dataset.name;
    [['#c-price', price], ['#c-total', price + DOMAIN3]].forEach(([s, v]) => {
      const el = $(s);
      el.textContent = won(v);
      if (!reduce) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
    });
    if (focus) b.focus();
  };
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
  const PLAN = { one: '원페이지형', tpl: '템플릿형', biz: '기업형', shop: '쇼핑몰형' };
  const applyParams = (q) => {
    const p = q.get('plan');
    if (PLAN[p]) f.plan.value = PLAN[p];
    const t = q.get('tpl');
    if (t && [...f.tpl.options].some((o) => o.value === t)) f.tpl.value = t;
    return Boolean(PLAN[p] || t);
  };
  applyParams(new URLSearchParams(location.search));
  // 같은 페이지 안에서는 새로고침 없이 폼으로 이동한다
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/?"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const u = new URL(a.href);
    if (u.hash !== '#contact') return;
    e.preventDefault();
    applyParams(u.searchParams);
    history.replaceState(null, '', location.pathname + u.search + u.hash);
    // 1열 화면에서는 고른 값이 보이도록 신청서로 바로 간다
    (matchMedia('(max-width: 1023px)').matches ? $('#form-card') : $('#contact')).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    [f.plan, f.tpl].forEach((el) => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
  });

  // 상담 신청
  const msg = $('#form-msg');
  const done = $('#form-done');
  const RULES = {
    name: () => (f.name.value.trim() ? '' : '상호나 성함을 적어 주세요.'),
    phone: () => (f.phone.value.replace(/\D/g, '').length >= 9 ? '' : '연락처를 정확히 적어 주세요.'),
    email: () => (!f.email.value || f.email.validity.valid ? '' : '이메일 주소 형식을 확인해 주세요.'),
    agree: () => (f.agree.checked ? '' : '연락처 수집 동의에 체크해 주세요.'),
  };
  const check = (k) => {
    const m = RULES[k]();
    $(`#e-${k}`).textContent = m;
    f[k].setAttribute('aria-invalid', m ? 'true' : 'false');
    return !m;
  };
  let tried = false;
  Object.keys(RULES).forEach((k) => {
    f[k].addEventListener(k === 'agree' ? 'change' : 'input', () => { if (tried) check(k); });
    // 칸을 떠날 때 바로 알려 준다 (비어 있는 첫 방문은 건너뜀)
    if (k !== 'agree') f[k].addEventListener('blur', () => { if (tried || f[k].value) check(k); });
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    tried = true;
    msg.className = 'form-msg';
    msg.textContent = '';
    const bad = Object.keys(RULES).filter((k) => !check(k));
    if (bad.length) return f[bad[0]].focus();
    const tplName = f.tpl.selectedOptions[0]?.textContent || '';
    const message = `[상품] ${f.plan.value}\n[템플릿] ${f.tpl.value ? tplName : '미정'}\n${f.message.value.trim()}`.slice(0, 1000);
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    msg.textContent = '보내는 중이에요…';
    try {
      const r = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: f.name.value, phone: f.phone.value, email: f.email.value, message, page: `m.bizhelp.kr${location.pathname}`, website: f.website.value }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || data.error) throw new Error(data.error || '접수하지 못했어요.');
      form.reset();
      tried = false;
      msg.textContent = '';
      form.hidden = true;
      done.hidden = false;
      done.focus();
    } catch (err) {
      // fetch 자체가 실패하면(TypeError) 브라우저의 영어 문구 대신 한국어로 알린다
      const why = err instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : err.message;
      msg.textContent = `${why} 잠시 뒤 다시 보내시거나 cosmos0302@kakao.com으로 메일 주세요.`;
      msg.classList.add('is-err');
    } finally {
      btn.disabled = false;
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

  // 스크롤 한 번에 처리: 상단 바, 쇼케이스, 휴대폰 상담 바
  const wide = matchMedia('(min-width: 960px)');
  let ticking = false;
  function onScroll() {
    ticking = false;
    const vh = innerHeight;
    nav.classList.toggle('is-solid', scrollY > 40);
    const past = scrollY > hero.offsetHeight * 0.7;
    const inContact = contactIn || (!('IntersectionObserver' in window) && contact.getBoundingClientRect().top < vh);
    const barOn = past && !inContact;
    mbar.classList.toggle('is-on', barOn);
    nav.classList.toggle('has-bar', barOn); // 아래 상담 바가 떠 있으면 위쪽 '상담 신청'은 숨긴다 (CSS는 960px 미만만)
    const sb = stage.getBoundingClientRect().bottom;
    const line = wide.matches ? vh * 0.5 : sb + (vh - sb) * 0.4;
    let i = 0;
    chapters.forEach((c, k) => { if (c.getBoundingClientRect().top < line) i = k; });
    setShow(i);
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
})();
