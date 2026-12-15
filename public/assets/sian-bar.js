// 업체별 시안 하단 띠 + 미리보기 가림막: <script src="/assets/sian-bar.js" data-sian-bar data-slug="dongyoung" data-name="㈜동영티엘에스" defer></script>
// 결제 후 m.bizhelp.kr/<슬러그>/ 로 열리면 워커(HTMLRewriter)가 이 스크립트 태그를 지운다.
// 2026-12-08: '무료로 신청하기' → 결제 화면(로그인 → 무료/유료 비교·선택). 첫 화면과 다음 구역까지만 또렷하게 보여 주고 점점 흐려지게 한 뒤 '계속 보기' → 결제 화면(/order?plan=sian&sian=<슬러그>).
// 결제 화면에서 ① 무료로 계속 이용 ② 내 도메인 연결 5만원(SSL 10년 무료) ③ 고급 수정·제작 29만원부터(+옵션) 중에 고른다.
// 비교 수치(지금 홈페이지 vs 시안, 구글 PageSpeed 모바일)는 /sian/compare.json. ?full=1 이면 가림막 없이 전체를 본다(내부 확인용).
(() => {
  const me = document.currentScript;
  const slug = (me?.dataset.slug || '').replace(/[^a-z0-9-]/gi, '');
  const name = (me?.dataset.name || '').replace(/[<>&"]/g, '');
  const order = `/order?plan=sian&sian=${encodeURIComponent(slug)}`;
  const full = /[?&]full=1/.test(location.search);
  const track = (ev) => { if (window.gtag) window.gtag('event', ev, { sian: slug }); };

  const bar = document.createElement('div');
  bar.className = 'sb-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '홈페이지 시안 안내');
  bar.innerHTML = `
    <span class="sb-t"><b>홈페이지 시안</b>${name} · 비즈헬프 제작</span>
    <span class="sb-p"><b>기본형</b><small>개발비 0원</small></span>
    <a class="sb-c" href="${order}">이 홈페이지 받기</a>`;

  const gate = document.createElement('section');
  gate.className = 'sb-gate';
  gate.setAttribute('aria-label', '미리보기 안내');
  gate.innerHTML = `
    <div class="sb-fade" aria-hidden="true"></div>
    <div class="sb-card">
      <p class="sb-k">여기까지 미리 보기예요</p>
      <h2>${name}의 새 온라인 건물,<br>나머지 층도 다 지어 두었어요</h2>
      <p class="sb-note">지금 보신 화면은 <b>구조를 보여 드리는 예시</b>예요. 회사의 실제 사진과 영상을 채우면 완성도가 훨씬 올라갑니다.</p>
      <div class="sb-vs" hidden></div>
      <ul class="sb-why">
        <li><b>보안 접속 기본</b>주소창 경고 없이 열리고, 인증서는 자동 갱신돼요</li>
        <li><b>검색·AI가 읽는 구조</b>구글·네이버와 ChatGPT 답변이 회사 정보를 정확히 가져가게 설계(SEO·AEO·GEO)</li>
        <li><b>휴대폰에서 빠른 화면</b>손님 대부분이 보는 모바일을 먼저 맞췄어요</li>
        <li><b>문의로 이어지는 화면</b>견적 폼과 원터치 전화가 첫 화면부터 보여요</li>
      </ul>
      <a class="sb-go" href="${order}&pick=free">신청서 작성하기</a>
      <p class="sb-fine">기본형은 개발비 0원, 서버유지비 월 29,900원 · 회원가입·로그인, 게시판 같은 확장 기능은 1회 비용<br>로그인하면 조건을 비교해 고를 수 있어요</p>
    </div>`;

  const css = document.createElement('style');
  css.textContent = `
    .sb-bar{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:10px;
      max-width:calc(100vw - 24px);padding:6px 6px 6px 16px;border-radius:999px;background:#18191b;color:#fff;
      font:500 13px/1.2 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;box-shadow:0 10px 34px rgba(0,0,0,.3)}
    .sb-bar .sb-t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;color:#cfd3dc}
    .sb-bar .sb-t b{color:#fff;margin-right:6px}
    .sb-bar .sb-p{white-space:nowrap;display:flex;gap:6px;align-items:baseline}
    .sb-bar .sb-p b{color:#ffd24a}.sb-bar .sb-p small{color:#8a8f98;font-size:12px}
    .sb-bar .sb-c{flex:none;white-space:nowrap;text-decoration:none;border-radius:999px;padding:10px 16px;background:#ff4a1f;color:#18191b;font-weight:700}
    .sb-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px}
    @media (max-width:640px){.sb-bar .sb-t{display:none}.sb-bar{padding:6px 6px 6px 14px}}
    body{padding-bottom:76px}
    body.sb-gated{overflow-x:hidden}
    .sb-gate{position:absolute;left:0;right:0;z-index:2147482000;font:400 15px/1.55 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#18191b}
    .sb-fade{height:420px;background:linear-gradient(to bottom,rgba(255,255,255,0) 0%,rgba(255,255,255,.55) 40%,rgba(255,255,255,.92) 75%,#fff 100%);
      -webkit-backdrop-filter:blur(0);backdrop-filter:blur(0)}
    .sb-gate::after{content:"";position:absolute;left:0;right:0;top:420px;bottom:-4000px;background:#fff}
    .sb-card{position:relative;z-index:1;max-width:560px;margin:-150px auto 0;padding:28px 22px 26px;background:#fff;border:1px solid #ececef;border-radius:22px;
      box-shadow:0 24px 70px rgba(16,24,40,.16);text-align:center}
    .sb-k{margin:0 0 6px;font-size:13px;font-weight:700;color:#ff4a1f;letter-spacing:.02em}
    .sb-note{margin:-6px 0 16px;padding:10px 12px;border-radius:10px;background:#fff6ec;color:#6b4a2a;font-size:13.5px;line-height:1.5}.sb-note b{color:#18191b}
    .sb-card h2{margin:0 0 16px;font-size:clamp(21px,5.2vw,27px);line-height:1.3;letter-spacing:-.02em;font-weight:800}
    .sb-vs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 16px;text-align:left}
    .sb-vs div{border-radius:14px;padding:12px 14px}
    .sb-vs .now{background:#fff3f0;border:1px solid #ffd9cf}.sb-vs .new{background:#eefaf1;border:1px solid #c9ecd3}
    .sb-vs small{display:block;font-size:12px;font-weight:700;color:#5b606b;margin-bottom:6px}
    .sb-vs p{margin:0;font-size:13px;line-height:1.5}.sb-vs b{font-size:15px;line-height:1.35;display:block;margin-bottom:4px;word-break:keep-all}
    .sb-vs .now b{color:#c2370f}.sb-vs .new b{color:#13803a}
    .sb-vs .src{grid-column:1/-1;padding:0;font-size:11.5px;color:#8a8f98;text-align:center}
    .sb-why{list-style:none;margin:0 0 20px;padding:0;display:grid;gap:10px;text-align:left}
    .sb-why li{position:relative;padding-left:28px;font-size:14px;color:#3d424b}
    .sb-why li::before{content:"";position:absolute;left:0;top:3px;width:18px;height:18px;border-radius:50%;background:#18191b url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/14px no-repeat}
    .sb-why b{display:block;color:#18191b;font-size:14.5px}
    .sb-go{display:block;padding:16px;border-radius:14px;background:#ff4a1f;color:#fff;text-decoration:none;font-weight:800;font-size:17px;letter-spacing:-.01em;
      box-shadow:0 10px 24px rgba(255,74,31,.35)}
    .sb-go:hover{filter:brightness(1.05)}.sb-go:focus-visible{outline:3px solid #18191b;outline-offset:3px}
    .sb-fine{margin:12px 0 0;font-size:12.5px;color:#6b7079}`;
  document.head.appendChild(css);

  const vs = (d) => {
    const box = gate.querySelector('.sb-vs');
    if (!d?.ssl) return;
    const e = (x) => String(x).replace(/[<>&"]/g, '');
    const rows = (d.rows || []).map(([l, a, b]) => [e(l), e(a), e(b)]);
    box.innerHTML = `
      <div class="now"><small>지금 홈페이지</small><p><b>${e(d.ssl)}</b></p>${rows.map(([l, a]) => `<p>${l} ${a}</p>`).join('')}</div>
      <div class="new"><small>이 새 홈페이지</small><p><b>보안 접속 정상</b></p>${rows.map(([l, , b]) => `<p>${l} ${b}</p>`).join('')}</div>
      <p class="src">구글 PageSpeed Insights 모바일 측정${d.date ? ` (${e(d.date)})` : ''}</p>`;
    box.hidden = false;
  };

  // 컷 위치: 첫 화면 + 다음 구역의 끝. 너무 짧거나 길면 화면 높이 기준으로 맞춘다.
  const cutY = () => {
    const vh = innerHeight;
    const secs = [...document.querySelectorAll('main > section, body > section, main > div > section, header + section, section')]
      .filter((s) => !s.closest('.sb-gate') && s.offsetHeight > 120)
      .map((s) => s.getBoundingClientRect().top + scrollY)
      .sort((a, b) => a - b);
    const third = secs.find((y) => y > vh * 1.25);
    let y = third || vh * 1.9;
    return Math.max(vh * 1.3, Math.min(y, vh * 2.6));
  };
  const place = () => {
    const y = cutY();
    gate.style.top = Math.round(y - 420) + 'px';
    // html에 overflow를 주어야 body의 hidden이 화면 스크롤로 번지지 않는다(번지면 아예 안 내려감)
    document.documentElement.style.overflowY = 'auto';
    const cardH = gate.querySelector('.sb-card').offsetHeight;
    document.body.style.height = Math.round(y + cardH - 150 + 110) + 'px';
    document.body.style.overflow = 'hidden';
  };

  const mount = () => {
    document.body.appendChild(bar);
    if (/[?&]req=1/.test(location.search)) { location.replace(order); return; }
    if (full) return;
    if (getComputedStyle(document.body).position === 'static') document.body.style.position = 'relative';
    document.body.classList.add('sb-gated');
    document.body.appendChild(gate);
    place();
    addEventListener('load', place);
    addEventListener('resize', () => { clearTimeout(place.t); place.t = setTimeout(place, 150); });
    fetch('/sian/compare.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => { vs(j?.[slug] && { ...j[slug], date: j._date }); place(); }).catch(() => {});
    new IntersectionObserver((es, ob) => { if (es.some((e) => e.isIntersecting)) { track('sian_gate_view'); ob.disconnect(); } }).observe(gate.querySelector('.sb-go'));
    gate.querySelector('.sb-go').addEventListener('click', () => track('sian_continue'));
  };
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
})();
