(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const won = (n) => n.toLocaleString('ko-KR');
  const DOMAIN_3Y = 66000; // 도메인 연 22,000원 × 3년

  // 업종 고르기
  const cats = $$('.cat');
  cats.forEach((b) => b.addEventListener('click', () => {
    cats.forEach((c) => { c.classList.toggle('is-on', c === b); c.setAttribute('aria-pressed', c === b); });
    const cat = b.dataset.cat;
    $$('#tpl-grid .tpl').forEach((t) => { t.hidden = cat !== 'all' && t.dataset.cat !== cat; });
  }));

  // 가격: 고른 상품의 값만 바뀐다
  const PLANS = {
    one: { name: '원페이지형', price: 290000, time: '1주', text: '한 장에 업체 소개, 이벤트, 개인 프로필을 담아요. 섹션 8개까지, 문의 폼 하나, 휴대폰 화면 맞춤이 들어가요.' },
    tpl: { name: '템플릿형', price: 390000, time: '1주', text: '28종 중 하나를 골라 업체 내용으로 바꿔요. 메뉴 5개, 공지 게시판 하나, 지도와 문의 폼까지 들어가요.' },
    biz: { name: '기업형', price: 690000, time: '2~3주', text: '메뉴 12개와 게시판 3개까지 넣고, 공지와 글을 직접 올리는 관리자 화면을 드려요. 영문 페이지는 따로 견적을 내요.' },
    shop: { name: '쇼핑몰형', price: 990000, time: '3~4주', text: '상품 50개 등록, 장바구니와 주문 관리, 회원 기능이 들어가요. 카드 결제는 고객님 명의로 가입한 결제 대행사(PG)를 연결해요.' },
    gw: { name: '맞춤형 ERP·그룹웨어', price: 900000, time: '4~6주', text: '전자결재, 업무게시판, 사내톡, 사내레터, 회사 이메일 연동을 회사에 맞춰 한곳에 만들어요. 초기 900,000원부터, 유지보수 월 50,000원(부가세 별도, 회사 이메일 외부 유료 계정 실비 별도).' },
  };
  const stage = $('#stage');
  const tabs = $$('.plan');
  const show = (key, focus) => {
    const p = PLANS[key];
    if (!p) return;
    tabs.forEach((t) => { const on = t.dataset.plan === key; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
    stage.setAttribute('aria-labelledby', `tab-${key}`);
    const fill = () => {
      $('#p-price').textContent = won(p.price);
      $('#p-time').textContent = p.time;
      $('#p-text').textContent = p.text;
      $('#p-total').textContent = `${won(p.price + DOMAIN_3Y)}원`;
      const cta = $('#p-cta');
      cta.textContent = `${p.name}으로 상담`;
      cta.href = `/?plan=${key}#contact`;
      $("#p-pay").href = `/order?plan=${key}`;
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return fill();
    stage.classList.add('is-swap');
    setTimeout(() => { fill(); stage.classList.remove('is-swap'); }, 200);
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.plan));
    t.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      show(tabs[(i + d + tabs.length) % tabs.length].dataset.plan, true);
    });
  });
  tabs.forEach((t) => { t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1; });

  // 진행 과정 가로 줄
  const row = $('#steps-row');
  const prog = $('#steps-progress');
  if (row && prog) {
    const upd = () => {
      const max = row.scrollWidth - row.clientWidth;
      const vis = row.clientWidth / row.scrollWidth;
      prog.style.width = `${Math.min(100, (vis + (max > 0 ? row.scrollLeft / max : 1) * (1 - vis)) * 100)}%`;
    };
    row.addEventListener('scroll', upd, { passive: true });
    addEventListener('resize', upd);
    upd();
    $$('.sq').forEach((b) => b.addEventListener('click', () => row.scrollBy({ left: Number(b.dataset.dir) * 312, behavior: 'smooth' })));
  }

  // 주소에 담겨 온 상품·템플릿을 폼에 미리 넣기
  const q = new URLSearchParams(location.search);
  const form = $('#lead-form');
  const planKey = q.get('plan');
  if (PLANS[planKey]) { form.elements.plan.value = PLANS[planKey].name; show(planKey); }
  const tpl = q.get('tpl');
  if (tpl && [...form.elements.tpl.options].some((o) => o.value === tpl)) form.elements.tpl.value = tpl;

  // 상담 신청
  const msg = $('#form-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const f = form.elements;
    if (!f.name.value.trim()) { msg.textContent = '상호나 성함을 적어 주세요.'; msg.classList.add('err'); return f.name.focus(); }
    if (f.phone.value.replace(/\D/g, '').length < 9) { msg.textContent = '연락처를 정확히 적어 주세요.'; msg.classList.add('err'); return f.phone.focus(); }
    if (!f.agree.checked) { msg.textContent = '연락처 수집 동의에 체크해 주세요.'; msg.classList.add('err'); return f.agree.focus(); }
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
      if (!r.ok) throw new Error(data.error || '접수하지 못했어요.');
      form.reset();
      msg.textContent = '접수됐어요. 평일 기준 하루 안에 연락드릴게요.';
      msg.classList.add('ok');
    } catch (err) {
      msg.textContent = `${err.message} 잠시 뒤 다시 보내시거나 contact@adbles.com으로 메일 주세요.`;
      msg.classList.add('err');
    } finally {
      btn.disabled = false;
    }
  });

  // 섹션이 들어올 때 제목, 글, 그림 순서로
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const groups = ['.showcase-side > *', '.tpl', '.plans .plan', '.stage > *', '.included h2', '.rows li', '.proof h2', '.names p', '.steps h2', '.row li', '.faq h2', '.answers p', '.contact-text > *', '.form'];
    const els = [];
    groups.forEach((sel) => $$(sel).forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--i', i % 8); els.push(el); }));
    const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((el) => io.observe(el));
  }
})();
