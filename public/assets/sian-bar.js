// 업체별 시안 하단 띠: <script src="/assets/sian-bar.js" data-sian-bar data-slug="dongyoung" data-name="㈜동영티엘에스" defer></script>
// 결제 후 m.bizhelp.kr/<슬러그>/ 로 열리면 워커(HTMLRewriter)가 이 스크립트 태그를 지운다.
(() => {
  const me = document.currentScript;
  const slug = (me?.dataset.slug || '').replace(/[^a-z0-9-]/gi, '');
  const name = (me?.dataset.name || '').replace(/[<>&"]/g, '');
  const bar = document.createElement('div');
  bar.className = 'sb-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '홈페이지 시안 안내');
  bar.innerHTML = `
    <span class="sb-t"><b>홈페이지 시안</b>${name} · 비즈헬프 제작</span>
    <span class="sb-p"><s>390,000원</s><b>190,000원</b></span>
    <a class="sb-l" href="/#sians">다른 시안</a>
    <a class="sb-c" href="/order?plan=sian&amp;sian=${encodeURIComponent(slug)}">이 홈페이지 열기</a>`;
  const css = document.createElement('style');
  css.textContent = `
    .sb-bar{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:8px;
      max-width:calc(100vw - 24px);padding:6px 6px 6px 16px;border-radius:999px;background:#18191b;color:#fff;
      font:500 13px/1.2 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;box-shadow:0 10px 34px rgba(0,0,0,.3)}
    .sb-bar .sb-t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;color:#cfd3dc}
    .sb-bar .sb-t b{color:#fff;margin-right:6px}
    .sb-bar .sb-p{white-space:nowrap;display:flex;gap:6px;align-items:baseline}
    .sb-bar .sb-p s{color:#8a8f98;font-size:12px}.sb-bar .sb-p b{color:#ffd24a}
    .sb-bar a{flex:none;white-space:nowrap;text-decoration:none;border-radius:999px;padding:10px 14px;color:#fff}
    .sb-bar .sb-l{background:rgba(255,255,255,.1)}
    .sb-bar .sb-c{background:#ff4a1f;color:#18191b;font-weight:700}
    .sb-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px}
    @media (max-width:640px){.sb-bar .sb-t,.sb-bar .sb-l{display:none}.sb-bar{padding:6px 6px 6px 14px}}
    body{padding-bottom:76px}`;
  document.head.appendChild(css);
  const mount = () => document.body.appendChild(bar);
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
})();
