// 홈 상단 검색 진단(SEO·AEO·GEO). /api/seo-check 결과를 창으로 보여 주고, '수정 신청하기'에서
// 고치면 달라지는 점·요금·서비스를 고른 뒤 /api/lead(이메일만)로 접수한다. ?check=<주소> 로 열면 바로 진단한다.
(function () {
  'use strict';
  var form = document.getElementById('seo-check');
  if (!form) return;
  var input = form.querySelector('input[name="url"]');
  var btn = form.querySelector('button');
  var note = form.querySelector('.sc-note');
  var dlg = document.getElementById('sc-dlg');
  var body = document.getElementById('sc-body');
  var R = null; // 마지막 결과

  // 요금·서비스(초안, 한곳에서 고친다)
  var PKGS = [
    { id: 'basic', name: '검색 기본 손질', price: 99000, unit: '1회', covers: ['basic'],
      desc: '지금 홈페이지는 그대로 두고 검색 기본기를 고쳐요.',
      inc: ['제목·검색 설명·H1·공유 미리보기 손질', '사이트맵·robots.txt 만들기', '구글 서치콘솔·네이버 서치어드바이저 등록과 사이트맵 제출', '이미지 설명(alt)·모바일·속도 기본 점검', '작업 전후 진단 결과 보내 드림'] },
    { id: 'plus', name: '검색 + AI 노출 패키지', price: 190000, unit: '1회', covers: ['basic', 'plus'],
      desc: '네이버·구글에 더해 ChatGPT·제미나이 같은 AI 답변에 인용되게 만들어요.',
      inc: ['검색 기본 손질 전부', '업체 정보 구조화 데이터(LocalBusiness·Organization)', '고객 질문 5개 FAQ 작성 + FAQ 구조화', '소제목·목록 구조 정리, 본문 보강(업종·지역)', 'AI 검색로봇 허용, llms.txt 만들기', '네이버 플레이스·블로그·SNS 연결(sameAs)'] },
    { id: 'rebuild', name: '새로 만들기', price: 0, unit: '무료부터', covers: [],
      desc: '블로그·빌더 주소라 손댈 수 있는 곳이 적거나, 화면이 오래돼 고치는 비용이 더 들 때.',
      inc: ['무료 소개 페이지(1장) 0원', '원페이지형 19만원 · 템플릿형 39만원', 'SEO·AEO·GEO 기본 설정이 처음부터 들어감', '지금 주소의 내용·사진 옮겨 드림'] },
  ];
  var CAT = { seo: '검색 기본(SEO)', aeo: '답변 최적화(AEO)', geo: 'AI 노출(GEO)' };
  var CAT_HELP = { seo: '네이버·구글이 페이지를 찾고 이해하는 기본기', aeo: '"얼마예요?" 같은 질문에 우리 답이 뽑혀 나오는 구조', geo: 'ChatGPT·제미나이·퍼플렉시티 답변에 업체가 인용되는 조건' };
  var won = function (n) { return n ? n.toLocaleString('ko-KR') + '원' : '0원'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var grade = function (n) { return n >= 80 ? 'good' : n >= 55 ? 'mid' : 'bad'; };

  function open() { if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); } body.scrollTop = 0; }
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-sc-close]')) dlg.close(); });

  function projected(pkgId) {
    var p = PKGS.filter(function (x) { return x.id === pkgId; })[0];
    var out = {};
    ['seo', 'aeo', 'geo'].forEach(function (cat) {
      var xs = R.checks.filter(function (c) { return c.cat === cat; });
      var tot = 0, got = 0;
      xs.forEach(function (c) {
        tot += c.w;
        var st = p.covers.indexOf(c.pkg) >= 0 ? 'pass' : c.st;
        got += st === 'pass' ? c.w : st === 'warn' ? c.w / 2 : 0;
      });
      out[cat] = Math.min(95, Math.round(got / tot * 100)); // 자동 진단으로 못 보는 것(글 품질·경쟁)이 있어 95를 넘겨 말하지 않는다
    });
    out.total = Math.round((out.seo + out.aeo + out.geo) / 3);
    return out;
  }
  function recommend() {
    var bad = R.checks.filter(function (c) { return c.st !== 'pass'; });
    var jsOnly = R.checks.some(function (c) { return c.label === 'AI가 읽을 수 있는 화면' && c.st === 'fail'; });
    if (R.platform || jsOnly || R.scores.total < 35) return 'rebuild';
    return bad.some(function (c) { return c.pkg === 'plus'; }) ? 'plus' : 'basic';
  }

  function ring(n, label, big) {
    return '<div class="sc-ring ' + grade(n) + (big ? ' big' : '') + '" style="--p:' + n + '"><b>' + n + '</b><span>' + label + '</span></div>';
  }

  // 구글 공식 측정값(PageSpeed Insights, 모바일). 자체 진단을 먼저 보여 주고 15~40초 뒤에 채운다.
  var P = null, Pfor = null, Pbusy = false, Perr = '';
  var GCAT = [['performance', '성능'], ['seo', 'SEO'], ['accessibility', '접근성'], ['best-practices', '권장사항']];
  var LAB = [['largest-contentful-paint', '큰 화면 표시(LCP)'], ['first-contentful-paint', '첫 화면 표시(FCP)'], ['total-blocking-time', '멈춤 시간(TBT)'], ['cumulative-layout-shift', '화면 흔들림(CLS)'], ['speed-index', '속도 지수']];
  var FCAT = { FAST: ['좋음', 'good'], AVERAGE: ['보통', 'mid'], SLOW: ['느림', 'bad'] };
  function psiHtml() {
    var h = '<div class="sc-g-head"><h3 class="sc-h3">구글 공식 측정값 <em>PageSpeed Insights · 모바일</em></h3></div>';
    if (Pbusy) return h + '<p class="sc-g-wait"><span class="sc-spin" aria-hidden="true"></span>구글 서버가 모바일로 페이지를 열어 재고 있어요. 20초 안팎 걸려요.</p>';
    if (!P) return h + '<p class="sc-g-wait">' + esc(Perr || '구글 측정값을 받지 못했어요.') + ' <button type="button" class="sc-link" data-sc="psi">다시 재기</button></p>';
    h += '<div class="sc-scores sc-g-scores">' + GCAT.map(function (c) { var n = P.cats[c[0]]; return n == null ? '' : ring(n, c[1]); }).join('') + '</div>';
    h += '<ul class="sc-lab">' + LAB.map(function (m) {
      var a = P.lab[m[0]]; if (!a) return '';
      var g = a.score == null ? '' : a.score >= 0.9 ? 'good' : a.score >= 0.5 ? 'mid' : 'bad';
      return '<li class="' + g + '"><span>' + m[1] + '</span><b>' + esc(a.value) + '</b></li>';
    }).join('') + '</ul>';
    var f = P.field;
    if (f && (f.lcp || f.inp || f.cls)) {
      var fv = function (k, label, fmt) { var x = f[k]; if (!x) return ''; var c = FCAT[x.cat] || ['-', '']; return '<li class="' + c[1] + '"><span>' + label + '</span><b>' + fmt(x.p75) + ' · ' + c[0] + '</b></li>'; };
      h += '<p class="sc-g-sub">실제 방문자 기록(최근 28일, ' + (f.scope === 'page' ? '이 페이지' : '사이트 전체') + ')</p><ul class="sc-lab">' +
        fv('lcp', '큰 화면 표시(LCP)', function (v) { return (v / 1000).toFixed(1) + '초'; }) +
        fv('inp', '반응 속도(INP)', function (v) { return v + 'ms'; }) +
        fv('cls', '화면 흔들림(CLS)', function (v) { return (v / 100).toFixed(2); }) + '</ul>';
    } else {
      h += '<p class="sc-g-sub">방문자가 아직 적어서 구글 실제 사용자 기록은 없어요. 위 값은 구글이 직접 열어 본 측정값이에요.</p>';
    }
    if (P.issues && P.issues.length) {
      h += '<p class="sc-g-sub">구글이 짚은 개선점</p><ul class="sc-g-issues">' + P.issues.slice(0, 5).map(function (x) {
        return '<li><small>' + (x.cat === 'seo' ? 'SEO' : '속도') + '</small>' + esc(x.title) + (x.value ? ' <em>' + esc(x.value) + '</em>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    h += '<p class="sc-fine">구글 PageSpeed Insights가 ' + new Date(P.fetchedAt).toLocaleString('ko-KR') + '에 측정한 값이에요. 잴 때마다 몇 점씩 달라질 수 있어요. <a href="' + esc(P.report) + '" target="_blank" rel="noopener">구글 리포트 전체 보기 ↗</a></p>';
    return h;
  }
  function paintPsi() { var el = body.querySelector('#sc-g'); if (el) el.innerHTML = psiHtml(); }
  function loadPsi(force) {
    if (!force && Pfor === R.url) return paintPsi();
    Pfor = R.url; P = null; Perr = ''; Pbusy = true; paintPsi();
    var u = R.url, t0 = Date.now();
    fetch('/api/seo-check/psi', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: u }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.error) throw new Error(d.error || '구글 측정값을 받지 못했어요.'); return d; }); })
      .then(function (d) { if (Pfor !== u) return; P = d; if (window.gtag) window.gtag('event', 'seo_check_psi', { perf: d.cats.performance, ms: Date.now() - t0 }); })
      .catch(function (x) { if (Pfor !== u) return; Perr = x instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : x.message; })
      .finally(function () { if (Pfor !== u) return; Pbusy = false; paintPsi(); });
  }

  function showResult() {
    var s = R.scores;
    var todo = R.checks.filter(function (c) { return c.st !== 'pass'; }).sort(function (a, b) { return (a.st === 'fail' ? 0 : 1) - (b.st === 'fail' ? 0 : 1) || b.w - a.w; });
    var ok = R.checks.filter(function (c) { return c.st === 'pass'; });
    var rec = recommend();
    var h = '<div class="sc-head"><p class="sc-eyebrow">검색 진단 결과</p><h2 id="sc-title">' + esc(R.host) + '</h2>' +
      (R.title ? '<p class="sc-sub">' + esc(R.title) + '</p>' : '') + '</div>' +
      '<div class="sc-scores">' + ring(s.total, '종합', true) + ring(s.seo, 'SEO') + ring(s.aeo, 'AEO') + ring(s.geo, 'GEO') + '</div>' +
      '<ul class="sc-legend">' + ['seo', 'aeo', 'geo'].map(function (k) { return '<li><b>' + CAT[k] + '</b> ' + CAT_HELP[k] + '</li>'; }).join('') + '</ul>';
    if (R.platform) h += '<p class="sc-flag">' + esc(R.platform) + ' 주소예요. 이런 플랫폼은 제목·구조화 데이터·사이트맵을 직접 고칠 수 없어서, 내 주소의 홈페이지를 따로 두는 쪽이 빨라요.</p>';
    h += '<h3 class="sc-h3">고쳐야 할 것 <em>' + todo.length + '개</em></h3>';
    h += todo.length ? '<ol class="sc-list">' + todo.map(function (c) {
      return '<li class="' + c.st + '"><span class="sc-st">' + (c.st === 'fail' ? '고침 필요' : '보완') + '</span><div><b>' + esc(c.label) + '</b> <small>' + CAT[c.cat].replace(/\(.*/, '') + '</small>' +
        '<p class="sc-now">지금: ' + esc(c.now) + '</p><p class="sc-fix">이렇게 고쳐요: ' + esc(c.fix) + '</p></div></li>';
    }).join('') + '</ol>' : '<p class="sc-good">자동으로 볼 수 있는 항목은 모두 통과했어요. 다음은 글 내용과 검색어 전략이에요.</p>';
    h += '<section class="sc-g" id="sc-g" aria-live="polite"></section>';
    h += '<details class="sc-pass"><summary>통과한 항목 ' + ok.length + '개</summary><ul>' + ok.map(function (c) { return '<li>' + esc(c.label) + ' · ' + esc(c.now) + '</li>'; }).join('') + '</ul></details>';
    // 수정 신청(지금 사이트 고치기) / 새로 만들기(m.bizhelp.kr 홈페이지 제작으로 이동). 플랫폼 주소면 새로 만들기를 앞에.
    var fixBtn = '<button type="button" class="btn ' + (rec === 'rebuild' ? 'btn-line-dark' : 'btn-primary') + '" data-sc="apply" data-pkg="' + (rec === 'rebuild' ? 'plus' : rec) + '">수정 신청 <span aria-hidden="true">→</span></button>';
    var newBtn = '<a class="btn ' + (rec === 'rebuild' ? 'btn-primary' : 'btn-line-dark') + '" href="https://m.bizhelp.kr/?utm_source=seo_check&amp;utm_medium=result&amp;utm_campaign=rebuild" data-sc-new>새로 만들기 <span aria-hidden="true">→</span></a>';
    h += '<div class="sc-cta">' + (rec === 'rebuild' ? newBtn + fixBtn : fixBtn + newBtn) +
      '<button type="button" class="sc-link sc-again" data-sc="again">다른 주소 진단</button></div>' +
      '<p class="sc-fine">공개된 첫 화면 1장과 robots.txt·사이트맵·llms.txt를 자동으로 읽은 참고 점수예요. 검색 순위나 AI 인용을 보장하지 않아요. ' + new Date(R.checkedAt).toLocaleString('ko-KR') + ' 기준</p>';
    body.innerHTML = h;
    open();
    loadPsi();
  }

  function showApply(pkgId) {
    var rec = recommend();
    pkgId = pkgId || rec;
    var p = PKGS.filter(function (x) { return x.id === pkgId; })[0];
    var fixes = R.checks.filter(function (c) { return c.st !== 'pass' && p.covers.indexOf(c.pkg) >= 0; });
    var after = p.covers.length ? projected(pkgId) : null;
    var h = '<div class="sc-head"><p class="sc-eyebrow">수정 신청 · ' + esc(R.host) + '</p><h2 id="sc-title">이렇게 개선돼요</h2></div>';
    h += '<div class="sc-pkgs" role="radiogroup" aria-label="서비스 고르기">' + PKGS.map(function (x) {
      return '<label class="sc-pkg' + (x.id === pkgId ? ' on' : '') + '"><input type="radio" name="sc-pkg" value="' + x.id + '"' + (x.id === pkgId ? ' checked' : '') + '>' +
        (x.id === rec ? '<span class="sc-badge">이 사이트 추천</span>' : '') +
        '<b>' + x.name + '</b><span class="sc-price">' + (x.price ? won(x.price) : '0원') + ' <small>' + x.unit + (x.price ? ' · VAT 별도' : '') + '</small></span>' +
        '<span class="sc-desc">' + x.desc + '</span><ul>' + x.inc.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul></label>';
    }).join('') + '</div>';
    if (after) {
      h += '<div class="sc-ba"><div><span>지금</span>' + ring(R.scores.total, '종합') + '</div><i aria-hidden="true">→</i><div><span>작업 후(예상 최대)</span>' + ring(after.total, '종합') + '</div>' +
        '<p>SEO ' + R.scores.seo + '→' + after.seo + ' · AEO ' + R.scores.aeo + '→' + after.aeo + ' · GEO ' + R.scores.geo + '→' + after.geo + '</p></div>';
      h += fixes.length ? '<ol class="sc-list sc-fixes">' + fixes.map(function (c) {
        return '<li class="pass"><span class="sc-st">고침</span><div><b>' + esc(c.label) + '</b><p class="sc-fix">' + esc(c.fix) + '</p><p class="sc-gain">좋아지는 점: ' + esc(c.gain) + '</p></div></li>';
      }).join('') + '</ol>' : '<p class="sc-good">이 서비스로 고칠 항목은 이미 통과했어요. 다른 서비스를 골라 보세요.</p>';
      h += '<p class="sc-fine">예상 점수는 이 진단기 기준이에요. 작업 범위는 사이트 관리 방식(관리자 접속 가능 여부)을 보고 메일로 확정해 드려요. 고칠 수 없는 구조면 비용을 받지 않아요.</p>';
    } else {
      h += '<p class="sc-good">새 페이지는 위 진단 항목(제목·설명·사이트맵·구조화 데이터·FAQ·AI 로봇 허용)을 기본으로 갖춰요. 무료 페이지는 바로 만들 수 있어요.</p>' +
        '<div class="sc-cta"><a class="btn btn-primary" href="/free">무료 페이지 만들기 <span aria-hidden="true">→</span></a><a class="btn btn-line-dark" href="#price" data-sc-close>요금표 보기</a></div>' +
        '<p class="sc-fine">유료형(원페이지형 이상)으로 옮기고 싶으면 아래로 신청해 주세요. 지금 주소의 글·사진을 보고 메일로 견적을 드려요.</p>';
    }
    h += '<form class="sc-form" id="sc-apply" novalidate><h3 class="sc-h3">신청서 <small>메일로만 답장드려요</small></h3>' +
      '<div class="sc-row"><label>상호 또는 성함 *<input name="name" maxlength="50" required autocomplete="organization" placeholder="예) 온담 한식당"></label>' +
      '<label>답장 받을 이메일 *<input name="email" type="email" maxlength="100" required autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="name@example.com"></label></div>' +
      '<label>홈페이지 관리 방식<select name="admin"><option>관리자 화면에 접속할 수 있어요(아임웹·카페24·워드프레스 등)</option><option>만든 업체가 관리해요</option><option>잘 모르겠어요</option></select></label>' +
      '<label>더 전할 말<textarea name="memo" rows="3" maxlength="400" placeholder="예) 네이버에서 ○○동 ○○로 찾으면 나오게 하고 싶어요"></textarea></label>' +
      '<input name="website" tabindex="-1" autocomplete="off" class="sc-hp" aria-hidden="true">' +
      '<label class="sc-agree"><input type="checkbox" name="agree" required> 답장을 위해 이름·이메일·진단한 주소를 받는 데 동의해요. <a href="/privacy" target="_blank">개인정보 처리 안내</a></label>' +
      '<p class="sc-err" role="alert"></p>' +
      '<div class="sc-cta"><button class="btn btn-primary" type="submit">' + esc(p.name) + ' 신청하기</button><button type="button" class="btn btn-line-dark" data-sc="back">진단 결과로</button></div></form>';
    body.innerHTML = h;
    body.scrollTop = 0;
    body.querySelector('#sc-apply').addEventListener('submit', function (e) { submit(e, p, fixes, after); });
  }

  function submit(e, p, fixes, after) {
    e.preventDefault();
    var f = e.target, err = f.querySelector('.sc-err'), b = f.querySelector('button[type="submit"]');
    err.textContent = '';
    if (!f.name.value.trim()) { err.textContent = '상호나 성함을 적어 주세요.'; return f.name.focus(); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim())) { err.textContent = '답장 받을 이메일을 정확히 적어 주세요.'; return f.email.focus(); }
    if (!f.agree.checked) { err.textContent = '동의에 체크해 주세요.'; return f.agree.focus(); }
    var s = R.scores;
    var msg = ['[검색 진단 수정 신청] ' + p.name + (p.price ? ' ' + won(p.price) : ''),
      '[주소] ' + R.url,
      '[점수] 종합 ' + s.total + ' · SEO ' + s.seo + ' · AEO ' + s.aeo + ' · GEO ' + s.geo + (after ? ' → 예상 ' + after.total : ''),
      (P ? '[구글 모바일] 성능 ' + P.cats.performance + ' · SEO ' + P.cats.seo + ' · 접근성 ' + P.cats.accessibility + (P.lab['largest-contentful-paint'] ? ' · LCP ' + P.lab['largest-contentful-paint'].value : '') : '[구글 모바일] 측정 전'),
      '[관리] ' + f.admin.value,
      '[고칠 항목] ' + (fixes.length ? fixes.map(function (c) { return c.label; }).join(', ') : R.checks.filter(function (c) { return c.st !== 'pass'; }).map(function (c) { return c.label; }).join(', ')),
      f.memo.value.trim()].join('\n').slice(0, 1000);
    b.disabled = true; b.textContent = '보내는 중이에요…';
    fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: f.name.value, email: f.email.value.trim(), message: msg, page: 'm.bizhelp.kr/#seo-check', website: f.website.value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.error) throw new Error(d.error || '접수하지 못했어요.'); }); })
      .then(function () {
        body.innerHTML = '<div class="sc-done"><div class="sc-check" aria-hidden="true">✓</div><h2 id="sc-title">신청됐어요</h2><p><b>' + esc(f.email.value.trim()) + '</b>로 평일 하루 안에 작업 범위와 일정을 메일로 보내 드릴게요.</p><p class="sc-fine">입금 전에는 작업을 시작하지 않아요. 고칠 수 없는 구조면 비용을 받지 않아요.</p><div class="sc-cta"><button type="button" class="btn btn-line-dark" data-sc-close>닫기</button></div></div>';
        if (window.gtag) window.gtag('event', 'generate_lead', { method: 'seo_check', value: p.price, currency: 'KRW' });
      })
      .catch(function (x) { err.textContent = (x instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : x.message) + ' 잠시 뒤 다시 보내 주세요.'; b.disabled = false; b.textContent = p.name + ' 신청하기'; });
  }

  body.addEventListener('click', function (e) {
    if (e.target.closest('[data-sc-new]') && window.gtag) window.gtag('event', 'seo_check_new', { score: R && R.scores.total });
    var t = e.target.closest('[data-sc]');
    if (!t) return;
    if (t.dataset.sc === 'apply') showApply(t.dataset.pkg);
    if (t.dataset.sc === 'back') showResult();
    if (t.dataset.sc === 'psi') loadPsi(true);
    if (t.dataset.sc === 'again') { dlg.close(); input.select(); input.focus(); }
  });
  body.addEventListener('change', function (e) { if (e.target.name === 'sc-pkg') showApply(e.target.value); });

  function run(url) {
    note.textContent = '';
    btn.disabled = true; btn.classList.add('is-busy');
    var t0 = Date.now(), steps = ['페이지 읽는 중…', 'robots.txt·사이트맵 확인 중…', 'AI 노출 조건 보는 중…'], i = 0;
    note.textContent = steps[0];
    var tick = setInterval(function () { i = Math.min(i + 1, steps.length - 1); note.textContent = steps[i]; }, 2200);
    fetch('/api/seo-check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: url }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.error) throw new Error(d.error || '진단하지 못했어요.'); return d; }); })
      .then(function (d) { R = d; note.textContent = ''; showResult(); if (window.gtag) window.gtag('event', 'seo_check', { score: d.scores.total, ms: Date.now() - t0 }); })
      .catch(function (x) { note.textContent = x instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : x.message; })
      .finally(function () { clearInterval(tick); btn.disabled = false; btn.classList.remove('is-busy'); });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = input.value.trim();
    if (!v || !/\./.test(v)) { note.textContent = '홈페이지 주소를 적어 주세요. 예) mysite.co.kr'; return input.focus(); }
    run(v);
  });
  var q = new URLSearchParams(location.search).get('check');
  if (q) { input.value = q; run(q); }
})();
