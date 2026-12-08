// 시안 첫 화면 강화 (2026-12-08): 내리면 헤더 흰색으로, 회사 사진 슬라이드(첫 사진은 원래대로 바로 뜨고 나머지는 페이지가 다 뜬 뒤 받는다).
(() => {
  const h = document.querySelector('.hero[data-hx]');
  if (!h) return;
  const root = document.documentElement;
  if (h.dataset.hx === 'ov') {
    const on = () => root.classList.toggle('hx-solid', scrollY > 40);
    on();
    addEventListener('scroll', on, { passive: true });
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const list = (h.dataset.slides || '').split(',').map((s) => s.trim()).filter(Boolean);
  const first = h.querySelector(':scope > img');
  if (!first || !list.length) return;
  const D = 6500;
  const start = () => {
    first.classList.add('hx-s', 'hx-0');
    const imgs = [first];
    let at = first;
    list.forEach((src) => {
      const im = new Image();
      im.className = 'hx-s';
      im.alt = '';
      im.setAttribute('aria-hidden', 'true');
      im.decoding = 'async';
      im.src = src;
      at.after(im);
      at = im;
      imgs.push(im);
    });
    const dots = document.createElement('div');
    dots.className = 'hx-dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.style.setProperty('--hxd', D + 'ms');
    dots.innerHTML = `<span class="n">01</span>${imgs.map(() => '<i></i>').join('')}<span>${String(imgs.length).padStart(2, '0')}</span>`;
    h.appendChild(dots);
    const bars = [...dots.querySelectorAll('i')];
    const num = dots.querySelector('.n');
    let k = 0;
    const show = (n) => {
      imgs[k].classList.remove('on', 'hx-0', 'kb');
      k = n;
      const im = imgs[k];
      im.classList.toggle('alt', k % 2 === 1);
      void im.offsetWidth;
      im.classList.add('on');
      bars.forEach((b, i) => { b.classList.remove('on'); b.classList.toggle('done', i < k); });
      void bars[k].offsetWidth;
      bars[k].classList.add('on');
      num.textContent = String(k + 1).padStart(2, '0');
    };
    bars[0].classList.add('on');
    setInterval(() => { if (!document.hidden) show((k + 1) % imgs.length); }, D);
  };
  if (document.readyState === 'complete') setTimeout(start, 600);
  else addEventListener('load', () => setTimeout(start, 600));
})();
