// 템플릿 미리보기 하단 띠: <script src="/assets/preview-bar.js" data-slug="corp-tech" data-name="IT·AI 솔루션 기업" defer></script>
(() => {
  const me = document.currentScript;
  const slug = me?.dataset.slug || '';
  const name = me?.dataset.name || '템플릿';
  const bar = document.createElement('div');
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '템플릿 미리보기 안내');
  bar.innerHTML = `
    <span class="pb-t"><b>미리보기</b> ${name.replace(/[<>&]/g, '')}</span>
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
    .pb-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px}
    @media (max-width:420px){.pb-bar .pb-t{display:none}.pb-bar{padding:6px}}
    body{padding-bottom:72px}`;
  bar.className = 'pb-bar';
  document.head.appendChild(css);
  const mount = () => document.body.appendChild(bar);
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
})();
