// 템플릿 미리보기 하단 띠: <script src="/assets/preview-bar.js" data-slug="corp-tech" data-name="IT·AI 솔루션 기업" defer></script>
(() => {
  if (/[?&]embed=1/.test(location.search)) return; // 홈 쇼케이스 실화면 안에서는 띠 없이
  const me = document.currentScript;
  const slug = me?.dataset.slug || '';
  const name = me?.dataset.name || '템플릿';
  const bar = document.createElement('div');
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '템플릿 미리보기 안내');
  bar.innerHTML = `
    <span class="pb-n" hidden></span><span class="pb-t"><b>미리보기</b> ${name.replace(/[<>&]/g, '')}</span>
    <a class="pb-l" href="/#templates">다른 템플릿</a>
    <a class="pb-c" href="/?tpl=${encodeURIComponent(slug)}#contact">이 디자인으로 상담</a>`;
  const css = document.createElement('style');
  css.textContent = `
    .pb-bar{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:6px;
      max-width:calc(100vw - 24px);padding:6px 6px 6px 14px;border-radius:999px;background:#18191b;color:#fff;
      font:500 13px/1.2 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25)}
    .pb-bar .pb-t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;margin-right:4px;color:#cfd3dc}
    .pb-bar .pb-t b{color:#fff;margin-right:4px}
    .pb-bar a{flex:none;white-space:nowrap;text-decoration:none;border-radius:999px;padding:9px 13px;color:#fff}
    .pb-bar .pb-l{background:rgba(255,255,255,.1)}
    .pb-bar .pb-c{background:#ff4a1f;color:#18191b;font-weight:700}
    .pb-bar .pb-n{flex:none;font:700 12px/1 ui-monospace,Menlo,monospace;border:1px solid #fff;border-radius:4px;padding:4px 6px;margin-right:2px}
    .pb-bar .pb-n.p{background:#ffd24d;color:#18191b;border-color:#ffd24d}
    .pb-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px}
    @media (max-width:420px){.pb-bar .pb-t{display:none}.pb-bar{padding:6px}}
    body{padding-bottom:72px}`;
  bar.className = 'pb-bar';
  document.head.appendChild(css);
  const mount = () => document.body.appendChild(bar);
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
  // 템플릿 번호(F 무료 · P 유료). 유료는 '결제하고 이 디자인 쓰기'로 바로 결제 화면에 간다
  fetch('/templates/codes.json').then((r) => r.json()).then((m) => {
    const c = m[slug]; if (!c) return;
    const n = bar.querySelector('.pb-n'); n.textContent = c.code; n.hidden = false; n.classList.toggle('p', c.tier === 'pro');
    if (c.tier === 'pro') { const a = bar.querySelector('.pb-c'); a.textContent = '결제하고 이 디자인 쓰기'; a.href = `/order?plan=tpl&tpl=${encodeURIComponent(slug)}&from=preview`; }
  }).catch(() => {});
})();
