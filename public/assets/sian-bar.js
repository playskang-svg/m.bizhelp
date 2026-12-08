// 업체별 시안 하단 띠 + 제작 의뢰 창: <script src="/assets/sian-bar.js" data-sian-bar data-slug="dongyoung" data-name="㈜동영티엘에스" defer></script>
// 결제 후 m.bizhelp.kr/<슬러그>/ 로 열리면 워커(HTMLRewriter)가 이 스크립트 태그를 지운다.
// 고르는 길 3개(2026-12-08): ① 이 페이지 무료로 계속 이용 ② 내 도메인 연결 작업비 5만원(서버·SSL 평생 무료) ③ 고급 수정·제작 의뢰(유료, 원페이지형 29만원부터 + 옵션)
// 접수는 /api/lead(이메일만 받음). 주소에 ?req=1 이 있으면 창을 바로 연다.
(() => {
  const me = document.currentScript;
  const slug = (me?.dataset.slug || '').replace(/[^a-z0-9-]/gi, '');
  const name = (me?.dataset.name || '').replace(/[<>&"]/g, '');
  const won = (n) => n.toLocaleString('ko-KR') + '원';
  const PICKS = {
    free: { t: '이 페이지 무료로 계속 이용', p: '0원', d: `m.bizhelp.kr/${slug} 주소로 계속 열어 두어요. 서버비·보안인증서(SSL) 비용 없음.` },
    dom: { t: '지금 쓰시는 주소(도메인)에 연결', p: '작업비 50,000원 (1회)', d: '회사 도메인으로 이 페이지를 열어요. 이후 서버·SSL은 평생 무료, 인증서는 자동 갱신돼 만료 걱정이 없어요.' },
    pro: { t: '고급 수정·제작 의뢰 (유료)', p: '290,000원부터', d: '' },
  };
  const PRO = [['원페이지형', 290000], ['템플릿형', 390000], ['기업형', 690000], ['쇼핑몰형', 990000]];
  const ADD = [['회원가입·로그인', 100000, ''], ['게시판 추가', 100000, '개당'], ['페이지 추가', 50000, '쪽당'], ['내 도메인 연결', 50000, '']];

  const bar = document.createElement('div');
  bar.className = 'sb-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '홈페이지 시안 안내');
  bar.innerHTML = `
    <span class="sb-t"><b>홈페이지 시안</b>${name} · 비즈헬프 제작</span>
    <span class="sb-p"><b>기본 무료</b><small>확장 유료</small></span>
    <a class="sb-l" href="/#sians">다른 시안</a>
    <button type="button" class="sb-c">제작 의뢰</button>`;

  const dlg = document.createElement('dialog');
  dlg.className = 'sb-dlg';
  dlg.setAttribute('aria-labelledby', 'sb-h');
  dlg.innerHTML = `
    <form class="sb-f" novalidate>
      <button type="button" class="sb-x" aria-label="닫기">×</button>
      <h2 id="sb-h">${name} 홈페이지, 이렇게 쓰실 수 있어요</h2>
      <p class="sb-lead">마음에 드시면 고르고 이메일만 남겨 주세요. 평일 하루 안에 메일로 안내드려요.</p>
      <div class="sb-opts">
        ${Object.entries(PICKS).map(([k, o], i) => `<label class="sb-o"><input type="radio" name="pick" value="${k}"${i === 0 ? ' checked' : ''}><span><b>${o.t}</b><em>${o.p}</em>${o.d ? `<small>${o.d}</small>` : ''}</span></label>`).join('')}
      </div>
      <div class="sb-pro" hidden>
        <p class="sb-sub">제작 상품</p>
        <div class="sb-grid">${PRO.map(([n, p], i) => `<label class="sb-c2"><input type="radio" name="pro" value="${n}"${i === 0 ? ' checked' : ''}><span>${n}<b>${won(p)}</b></span></label>`).join('')}</div>
        <p class="sb-sub">추가 옵션</p>
        <div class="sb-grid">${ADD.map(([n, p, u]) => `<label class="sb-c2"><input type="checkbox" name="add" value="${n}"><span>${n}<b>${u ? u + ' ' : ''}${won(p)}</b></span></label>`).join('')}</div>
        <p class="sb-sum">예상 금액 <b class="sb-amt"></b><small>게시판·페이지 개수는 상담 때 정해요</small></p>
      </div>
      <label class="sb-in">상호 또는 성함<input name="who" autocomplete="organization" value="${name}"></label>
      <label class="sb-in">답장 받을 이메일<input name="email" type="email" autocomplete="email" inputmode="email" required></label>
      <label class="sb-in">하고 싶은 말 (선택)<textarea name="memo" rows="2" maxlength="300" placeholder="예) 연혁 수정, 사진 교체, 견적 폼 추가"></textarea></label>
      <label class="sb-ag"><input type="checkbox" name="agree"><span>안내 답장을 위해 상호·이메일을 받는 데 동의합니다(1년 보관).</span></label>
      <input class="sb-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="sb-go" type="submit">의뢰 보내기</button>
      <p class="sb-err" role="alert"></p>
      <p class="sb-fine">결제는 안내 메일을 받고 결정하시면 돼요. 이 시안의 게시를 원치 않으시면 <a href="mailto:playskang@gmail.com?subject=${encodeURIComponent('[시안 삭제 요청] ' + name)}">메일 한 줄</a>만 주세요. 바로 내립니다.</p>
    </form>`;

  const css = document.createElement('style');
  css.textContent = `
    .sb-bar{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:8px;
      max-width:calc(100vw - 24px);padding:6px 6px 6px 16px;border-radius:999px;background:#18191b;color:#fff;
      font:500 13px/1.2 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;box-shadow:0 10px 34px rgba(0,0,0,.3)}
    .sb-bar .sb-t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;color:#cfd3dc}
    .sb-bar .sb-t b{color:#fff;margin-right:6px}
    .sb-bar .sb-p{white-space:nowrap;display:flex;gap:6px;align-items:baseline}
    .sb-bar .sb-p b{color:#ffd24a}.sb-bar .sb-p small{color:#8a8f98;font-size:12px}
    .sb-bar a,.sb-bar button{flex:none;white-space:nowrap;text-decoration:none;border:0;border-radius:999px;padding:10px 14px;color:#fff;font:inherit;cursor:pointer}
    .sb-bar .sb-l{background:rgba(255,255,255,.1)}
    .sb-bar .sb-c{background:#ff4a1f;color:#18191b;font-weight:700}
    .sb-bar a:focus-visible,.sb-bar button:focus-visible{outline:2px solid #fff;outline-offset:2px}
    @media (max-width:640px){.sb-bar .sb-t,.sb-bar .sb-l{display:none}.sb-bar{padding:6px 6px 6px 14px}}
    body{padding-bottom:76px}
    .sb-dlg{width:min(520px,calc(100vw - 20px));max-height:calc(100dvh - 20px);padding:0;border:0;border-radius:18px;color:#18191b;
      font:400 14px/1.5 system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.35)}
    .sb-dlg::backdrop{background:rgba(10,12,16,.55)}
    .sb-f{position:relative;padding:22px 20px 18px;display:grid;gap:12px}
    .sb-f h2{margin:0 28px 0 0;font-size:19px;line-height:1.35;letter-spacing:-.01em}
    .sb-lead,.sb-fine{margin:0;color:#5b606b;font-size:13px}.sb-fine a{color:#18191b}
    .sb-x{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;border-radius:50%;background:#f1f2f4;font-size:20px;cursor:pointer}
    .sb-opts{display:grid;gap:8px}
    .sb-o{display:flex;gap:10px;align-items:flex-start;padding:12px;border:1.5px solid #e3e5e9;border-radius:12px;cursor:pointer}
    .sb-o:has(input:checked){border-color:#ff4a1f;background:#fff6f2}
    .sb-o input{margin-top:3px;accent-color:#ff4a1f}
    .sb-o span{display:grid;gap:2px}.sb-o em{font-style:normal;font-weight:700;color:#c2370f}.sb-o small{color:#5b606b}
    .sb-sub{margin:4px 0 0;font-weight:700;font-size:13px}
    .sb-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
    .sb-c2{display:flex;gap:6px;align-items:center;padding:9px 10px;border:1px solid #e3e5e9;border-radius:10px;font-size:13px;cursor:pointer}
    .sb-c2:has(input:checked){border-color:#18191b;background:#f6f7f9}
    .sb-c2 span{display:grid}.sb-c2 b{font-size:12px;color:#5b606b;font-weight:600}
    .sb-sum{margin:0;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.sb-sum b{font-size:18px}.sb-sum small{color:#8a8f98}
    .sb-in{display:grid;gap:4px;font-weight:600;font-size:13px}
    .sb-in input,.sb-in textarea{font:inherit;font-weight:400;padding:11px 12px;border:1px solid #d5d8de;border-radius:10px}
    .sb-ag{display:flex;gap:8px;align-items:flex-start;font-size:12.5px;color:#5b606b}
    .sb-hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
    .sb-go{padding:14px;border:0;border-radius:12px;background:#18191b;color:#fff;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
    .sb-go:disabled{opacity:.6}
    .sb-err{margin:0;color:#c2370f;font-size:13px;min-height:1em}
    @media (max-width:420px){.sb-grid{grid-template-columns:1fr}}`;
  document.head.appendChild(css);

  const f = dlg.querySelector('form');
  const pro = dlg.querySelector('.sb-pro');
  const amt = dlg.querySelector('.sb-amt');
  const sum = () => {
    const base = PRO.find(([n]) => n === f.pro.value)?.[1] || 0;
    const adds = [...f.querySelectorAll('[name=add]:checked')].reduce((a, el) => a + (ADD.find(([n]) => n === el.value)?.[1] || 0), 0);
    amt.textContent = won(base + adds) + '~';
    pro.hidden = f.pick.value !== 'pro';
  };
  f.addEventListener('change', sum);
  const open = () => { sum(); dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', ''); if (window.gtag) window.gtag('event', 'sian_request_open', { sian: slug }); };
  bar.querySelector('.sb-c').addEventListener('click', open);
  dlg.querySelector('.sb-x').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = f.querySelector('.sb-err'), go = f.querySelector('.sb-go');
    err.textContent = '';
    const email = f.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = '답장 받을 이메일을 정확히 적어 주세요.'; return f.email.focus(); }
    if (!f.agree.checked) { err.textContent = '동의에 체크해 주세요.'; return f.agree.focus(); }
    const k = f.pick.value, o = PICKS[k];
    const adds = [...f.querySelectorAll('[name=add]:checked')].map((el) => el.value);
    const msg = [`[시안 제작 의뢰] ${name} (${slug})`, `[선택] ${o.t} · ${o.p}`,
      k === 'pro' ? `[상품] ${f.pro.value} · [옵션] ${adds.join(', ') || '없음'} · 예상 ${amt.textContent}` : '',
      f.memo.value.trim()].filter(Boolean).join('\n').slice(0, 1000);
    go.disabled = true; go.textContent = '보내는 중이에요…';
    try {
      const r = await fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: f.who.value, email, message: msg, page: `m.bizhelp.kr/sian/${slug}/`, website: f.website.value }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) throw new Error(d.error || '접수하지 못했어요.');
      f.innerHTML = `<button type="button" class="sb-x" aria-label="닫기">×</button><h2 id="sb-h">의뢰가 접수됐어요</h2><p class="sb-lead"><b>${email.replace(/[<>&"]/g, '')}</b>로 평일 하루 안에 안내 메일을 드릴게요.</p><button type="button" class="sb-go">닫기</button>`;
      f.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => dlg.close()));
      if (window.gtag) window.gtag('event', 'generate_lead', { method: 'sian_' + k });
    } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = '의뢰 보내기'; }
  });

  const mount = () => { document.body.appendChild(bar); document.body.appendChild(dlg); if (/[?&]req=1/.test(location.search)) open(); };
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);
})();
