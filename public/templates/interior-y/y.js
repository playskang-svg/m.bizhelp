(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const d = document.body.dataset;
  const pageUrl = location.origin + location.pathname;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let toastTimer;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
  }

  // Hero clip: phones get the tall one. Skipped on data saver and reduced motion, the photo stays
  const heroVideo = $('.hero-video');
  if (heroVideo && !reduced && !navigator.connection?.saveData) {
    const tall = matchMedia('(max-aspect-ratio: 1/1)').matches;
    heroVideo.src = tall ? heroVideo.dataset.tall : heroVideo.dataset.wide;
    heroVideo.addEventListener('playing', () => heroVideo.classList.add('on'), { once: true });
    heroVideo.play().catch(() => {});
  }

  // Entrances, staggered within each section
  const risers = $$('.rise');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    risers.forEach((el, i) => {
      const siblings = risers.filter(x => x.parentElement === el.parentElement);
      el.style.setProperty('--d', Math.min(siblings.indexOf(el), 4) * .07 + 's');
      io.observe(el);
    });
  } else risers.forEach(el => el.classList.add('in'));

  // Before and after
  const ba = $('#ba');
  ba?.querySelector('input').addEventListener('input', e => ba.style.setProperty('--pos', e.target.value + '%'));

  // Renovation clip plays only while on screen
  const film = $('.ba-film video');
  if (film && 'IntersectionObserver' in window && !reduced) {
    new IntersectionObserver(([e]) => { e.isIntersecting ? film.play().catch(() => {}) : film.pause(); }, { threshold: .4 }).observe(film);
  }

  // Steps row
  const row = $('#steps-row'), bar = $('#steps-progress');
  if (row) {
    const update = () => {
      const max = row.scrollWidth - row.clientWidth;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.max(.12, row.scrollLeft / max) : 1) + ')';
    };
    row.addEventListener('scroll', update, { passive: true });
    update();
    const by = dir => row.scrollBy({ left: dir * (row.querySelector('li').offsetWidth + 16), behavior: reduced ? 'auto' : 'smooth' });
    $('#steps-prev').addEventListener('click', () => by(-1));
    $('#steps-next').addEventListener('click', () => by(1));
  }

  // Quote form builds the text message
  const form = $('#quote-form'), preview = $('#quote-preview'), send = $('#quote-send');
  const smsSep = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? '&' : '?';
  function quoteText() {
    const data = new FormData(form);
    const works = data.getAll('work');
    const size = data.get('size').trim(), area = data.get('area').trim();
    const lines = ['안녕하세요, ' + d.name + ' 홈페이지를 보고 연락드립니다.', '공간: ' + data.get('space') + (size ? ' ' + size : '')];
    if (area) lines.push('위치: ' + area);
    lines.push('공사: ' + (works.length ? works.join(', ') : '상담 후 결정'));
    lines.push('견적 상담 부탁드립니다.');
    return lines.join('\n');
  }
  function renderQuote() {
    const text = quoteText();
    preview.textContent = text;
    send.href = 'sms:' + (d.sms || '') + smsSep + 'body=' + encodeURIComponent(text); // 예시 템플릿은 번호 없이 문자 앱만 연다
  }
  if (form) {
    form.addEventListener('input', renderQuote);
    form.addEventListener('submit', e => e.preventDefault());
    renderQuote();
    $$('[data-pick]').forEach(a => a.addEventListener('click', () => {
      const box = form.querySelector('input[name="work"][value="' + a.dataset.pick + '"]');
      if (box) { box.checked = true; renderQuote(); }
    }));
    $('#quote-copy').addEventListener('click', () => copy(quoteText(), '문자 내용을 복사했어요.'));
  }

  async function copy(text, done) {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      prompt('아래 내용을 길게 눌러 복사해 주세요.', text);
    }
  }

  // Share: the phone's own sheet carries KakaoTalk and the rest; desktop falls back to copying
  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title: document.title, text: '인테리어, ' + d.name, url: pageUrl }); } catch {}
    } else copy(pageUrl, '링크를 복사했어요.');
  }
  $('#share-native')?.addEventListener('click', share);
  $('#dock-share')?.addEventListener('click', share);
  $('#share-copy')?.addEventListener('click', () => copy(pageUrl, '링크를 복사했어요.'));

  // Contact file
  $('#save-contact')?.addEventListener('click', () => {
    const esc = s => String(s || '').replace(/[,;\\]/g, m => '\\' + m);
    const vcf = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + esc(d.name), 'ORG:' + esc(d.name), 'TITLE:' + esc(d.title),
      'TEL;TYPE=WORK:' + d.tel, 'TEL;TYPE=CELL:' + d.mobile, 'ADR;TYPE=WORK:;;' + esc(d.addr) + ';;;;', 'URL:' + pageUrl, 'END:VCARD'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([vcf], { type: 'text/vcard;charset=utf-8' }));
    a.download = d.name.replace(/\s/g, '') + '.vcf';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('연락처 파일을 저장했어요. 열면 주소록에 추가됩니다.');
  });

  // Photo viewer
  const box = $('#box');
  if (box?.showModal) {
    const boxImg = new Image(), boxCap = $('#box-cap');
    box.prepend(boxImg);
    let group = [], at = 0, startX = null;
    const show = i => {
      at = (i + group.length) % group.length;
      const img = group[at].querySelector('img');
      boxImg.src = img.currentSrc || img.src; boxImg.alt = img.alt; boxCap.textContent = img.alt;
    };
    $$('[data-gallery]').forEach(g => {
      const shots = $$('.shot', g);
      shots.forEach((s, i) => {
        s.setAttribute('aria-label', s.querySelector('img').alt + ' 크게 보기');
        s.addEventListener('click', () => { group = shots; show(i); box.showModal(); });
      });
    });
    $('#box-close').addEventListener('click', () => box.close());
    $('#box-prev').addEventListener('click', () => show(at - 1));
    $('#box-next').addEventListener('click', () => show(at + 1));
    box.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') show(at - 1);
      if (e.key === 'ArrowRight') show(at + 1);
    });
    box.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', e => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
      startX = null;
    });
    box.addEventListener('click', e => { if (e.target === box) box.close(); });
  }

})();
