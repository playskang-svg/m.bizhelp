// 업체별 시안: 카드를 누르면 크게 보기 창을 연다
(() => {
  const dlg = document.getElementById('sian-dlg');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  const body = dlg.querySelector('.sd-body');
  let back = null;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (!b) return;
    const li = b.closest('.sian');
    if (!li) return;
    const slug = li.dataset.slug;
    dlg.querySelector('.sd-name').textContent = li.querySelector('h3').textContent;
    dlg.querySelector('.sd-ind').textContent = li.querySelector('.sian-ind').textContent;
    body.replaceChildren(li.querySelector('template.sian-more').content.cloneNode(true));
    const od = dlg.querySelector('.sd-order'), live = li.dataset.url;
  od.href = live || `/sian/${encodeURIComponent(slug)}/?req=1`;
  if (live) { od.target = '_blank'; od.rel = 'noopener'; } else { od.removeAttribute('target'); }
  od.firstChild.textContent = live ? '사이트 보기 ' : '제작 의뢰';
    back = b;
    dlg.showModal();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('.sd-x')) dlg.close(); });
  dlg.addEventListener('close', () => back && back.focus());
})();
