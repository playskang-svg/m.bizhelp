// 템플릿 상담 팝업: 카드·미리보기의 '이 디자인으로 상담'을 누르면 회원가입·로그인 없이 바로 입력하는 양식이 열린다.
// 선택한 템플릿 코드·이름·카테고리는 자동으로 채워지고, 제출하면 /api/template-lead 로 보내 PRD 형태 메일이 간다.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const FIELDS = [
    { k: 'company', label: '회사/가게명', req: true, ph: '예) 온담 한식당', ac: 'organization', max: 80 },
    { k: 'manager', label: '담당자', req: true, ph: '성함', ac: 'name', max: 50 },
    { k: 'phone', label: '문의받을 휴대전화', req: true, ph: '010-0000-0000', type: 'tel', ac: 'tel', max: 20, hint: '문자로 답드릴 번호예요' },
    { k: 'email', label: '문의받을 이메일', req: true, ph: 'name@example.com', type: 'email', ac: 'email', max: 100 },
    { k: 'industry', label: '업종', ph: '예) 음식점, 학원, 제조업', max: 60 },
    { k: 'region', label: '지역', ph: '예) 천안시 서북구', max: 60 },
    { k: 'domain', label: '원하는 도메인', ph: '예) ondam.co.kr (없으면 비워 두세요)', max: 100 },
    { k: 'pages', label: '필요한 페이지', ph: '예) 소개, 메뉴, 오시는 길, 예약', max: 200 },
    { k: 'assets', label: '문구·사진 보유 여부', type: 'select', opts: ['', '문구·사진 모두 있어요', '문구만 있어요', '사진만 있어요', '아직 없어요'] },
    { k: 'refSite', label: '참고 사이트', ph: '마음에 드는 사이트 주소', type: 'url', max: 200 },
    { k: 'features', label: '원하는 기능', ph: '예) 온라인 예약, 게시판, 쇼핑몰', max: 200 },
    { k: 'schedule', label: '일정', type: 'select', opts: ['', '최대한 빨리', '1개월 안', '2~3개월 안', '아직 미정'] },
    { k: 'budget', label: '예산 범위', type: 'select', opts: ['', '월 유지비만으로 시작', '초기 비용 50만원 안', '초기 비용 100만원 안', '상담 후 결정'] },
    { k: 'etc', label: '기타 요청', type: 'textarea', ph: '그 밖에 알려 주실 내용을 적어 주세요', max: 1000 },
  ];

  let dlg = null;
  let tpl = { code: '', name: '', cat: '' };
  let opener = null;

  const fieldHtml = (f) => {
    const id = `tl-${f.k}`;
    const req = f.req ? ' <span class="tl-req" aria-hidden="true">*</span>' : '';
    const hint = f.hint ? ` <small>${esc(f.hint)}</small>` : '';
    let input;
    if (f.type === 'select') {
      input = `<select id="${id}" name="${f.k}">${f.opts.map((o) => `<option value="${esc(o)}">${esc(o || '선택해 주세요')}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea id="${id}" name="${f.k}" rows="3" maxlength="${f.max}" placeholder="${esc(f.ph || '')}"></textarea>`;
    } else {
      input = `<input id="${id}" name="${f.k}" type="${f.type || 'text'}" ${f.type === 'tel' ? 'inputmode="tel"' : ''} ${f.type === 'email' ? 'inputmode="email" autocapitalize="off" spellcheck="false"' : ''} autocomplete="${f.ac || 'off'}" maxlength="${f.max || 100}" placeholder="${esc(f.ph || '')}" ${f.req ? 'required' : ''} aria-describedby="tl-e-${f.k}">`;
    }
    return `<div class="tl-field${f.type === 'textarea' ? ' tl-wide' : ''}"><label for="${id}">${esc(f.label)}${req}${hint}</label>${input}<p class="tl-err" id="tl-e-${f.k}" aria-live="polite"></p></div>`;
  };

  const build = () => {
    dlg = document.createElement('div');
    dlg.className = 'tl-backdrop';
    dlg.hidden = true;
    dlg.innerHTML = `
    <div class="tl-panel" role="dialog" aria-modal="true" aria-labelledby="tl-title">
      <button type="button" class="tl-close" aria-label="상담 양식 닫기">×</button>
      <div class="tl-form-wrap">
        <h2 id="tl-title">이 디자인으로 상담하기</h2>
        <p class="tl-sub">회원가입 없이 바로 적어 주세요. <span class="tl-req" aria-hidden="true">*</span> 표시는 꼭 필요해요.</p>
        <p class="tl-tpl" id="tl-tpl"></p>
        <form id="tl-form" novalidate>
          <div class="tl-grid">${FIELDS.map(fieldHtml).join('')}</div>
          <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="tl-honey">
          <label class="tl-agree"><input type="checkbox" name="agree" required aria-describedby="tl-e-agree"><span>상담 회신을 위해 회사명·담당자·연락처·이메일과 적어 주신 내용을 수집·이용하는 데 동의해요. <a href="/privacy" target="_blank" rel="noopener">개인정보 처리 안내</a></span></label>
          <p class="tl-err" id="tl-e-agree" aria-live="polite"></p>
          <p class="tl-msg" id="tl-msg" role="status"></p>
          <button type="submit" class="tl-submit" id="tl-submit">상담 신청 보내기</button>
        </form>
      </div>
      <div class="tl-done" hidden tabindex="-1">
        <h2>접수했어요</h2>
        <p>적어 주신 내용을 확인하고 휴대전화와 이메일로 연락드릴게요.</p>
        <ol class="tl-steps">
          <li><b>검토 후 연락</b><span>내용을 보고 견적과 일정을 안내해요</span></li>
          <li><b>계약</b><span>범위와 비용을 정하고 계약해요</span></li>
          <li><b>입금</b><span>계약 내용대로 입금해 주세요</span></li>
          <li><b>작업</b><span>디자인·문구를 넣어 홈페이지를 만들어요</span></li>
        </ol>
        <button type="button" class="tl-submit tl-done-close">닫기</button>
      </div>
    </div>`;
    document.body.appendChild(dlg);

    const form = $('#tl-form', dlg);
    const f = form.elements;
    const RULES = {
      company: () => (f.company.value.trim() ? '' : '회사/가게명을 적어 주세요.'),
      manager: () => (f.manager.value.trim() ? '' : '담당자 성함을 적어 주세요.'),
      phone: () => {
        const raw = f.phone.value.trim();
        if (!raw) return '문의받을 휴대전화를 적어 주세요.';
        const len = raw.replace(/\D/g, '').length;
        return len >= 10 && len <= 11 && raw.replace(/\D/g, '').startsWith('01') ? '' : '휴대전화 번호를 정확히 적어 주세요.';
      },
      email: () => (!f.email.value.trim() ? '문의받을 이메일을 적어 주세요.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim()) ? '' : '이메일 주소 형식을 확인해 주세요.'),
      agree: () => (f.agree.checked ? '' : '개인정보 수집·이용 동의에 체크해 주세요.'),
    };
    const check = (k) => {
      const m = RULES[k]();
      $(`#tl-e-${k}`, dlg).textContent = m;
      if (f[k].setAttribute) f[k].setAttribute('aria-invalid', m ? 'true' : 'false');
      return !m;
    };
    let tried = false;
    Object.keys(RULES).forEach((k) => {
      f[k].addEventListener(k === 'agree' ? 'change' : 'input', () => { if (tried) check(k); });
      if (k !== 'agree') f[k].addEventListener('blur', () => { if (tried || f[k].value) check(k); });
    });
    // 010-0000-0000 꼴로 하이픈을 넣어 준다
    f.phone.addEventListener('input', () => {
      const d = f.phone.value.replace(/\D/g, '').slice(0, 11);
      const v = d.length <= 3 ? d : d.length <= 7 ? `${d.slice(0, 3)}-${d.slice(3)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
      if (v !== f.phone.value) f.phone.value = v;
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      tried = true;
      const msg = $('#tl-msg', dlg);
      msg.textContent = '';
      const bad = Object.keys(RULES).filter((k) => !check(k));
      if (bad.length) return f[bad[0]].focus();
      const btn = $('#tl-submit', dlg);
      btn.disabled = true;
      btn.textContent = '보내는 중이에요…';
      const body = { tplCode: tpl.code, tplName: tpl.name, tplCat: tpl.cat, page: `${location.hostname}${location.pathname}`, website: f.website.value };
      FIELDS.forEach(({ k }) => { body[k] = f[k].value.trim(); });
      try {
        const r = await fetch('/api/template-lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || data.error) throw new Error(data.error || '접수하지 못했어요.');
        $('.tl-form-wrap', dlg).hidden = true;
        const done = $('.tl-done', dlg);
        done.hidden = false;
        done.focus();
        form.reset();
        tried = false;
      } catch (err) {
        const why = err instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : err.message;
        msg.textContent = `${why} 잠시 뒤 다시 보내 주세요.`;
      } finally {
        btn.disabled = false;
        btn.textContent = '상담 신청 보내기';
      }
    });

    const close = () => {
      dlg.hidden = true;
      document.documentElement.classList.remove('tl-open');
      if (opener) opener.focus({ preventScroll: true });
    };
    $('.tl-close', dlg).addEventListener('click', close);
    $('.tl-done-close', dlg).addEventListener('click', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    document.addEventListener('keydown', (e) => { if (!dlg.hidden && e.key === 'Escape') close(); });
    dlg._close = close;
  };

  const open = (t, by) => {
    if (!dlg) build();
    tpl = t;
    opener = by || document.activeElement;
    $('#tl-tpl', dlg).textContent = t.name ? `선택한 템플릿: ${t.name}${t.cat ? ` · ${t.cat}` : ''} (${t.code})` : '';
    $('.tl-form-wrap', dlg).hidden = false;
    $('.tl-done', dlg).hidden = true;
    $('#tl-msg', dlg).textContent = '';
    dlg.hidden = false;
    document.documentElement.classList.add('tl-open');
    const first = $('#tl-company', dlg);
    if (first) first.focus({ preventScroll: true });
  };

  const cardTpl = (card) => {
    const a = card.querySelector('a[href*="tpl="], a.card-dev');
    const slug = (a?.getAttribute('href') || '').match(/(?:tpl=|\/templates\/)([\w-]+)/)?.[1] || '';
    return { code: slug, name: card.querySelector('h3')?.textContent.trim() || '', cat: card.dataset.cat || '' };
  };

  document.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    const pill = e.target.closest('.card .pill[href*="tpl="]');
    if (pill) {
      e.preventDefault();
      open(cardTpl(pill.closest('.card')), pill);
      return;
    }
    const go = e.target.closest('#vw-go');
    if (go) {
      const slug = (go.getAttribute('href') || '').match(/tpl=([\w-]+)/)?.[1] || '';
      const card = [...document.querySelectorAll('.card')].find((c) => cardTpl(c).code === slug);
      e.preventDefault();
      e.stopPropagation();
      // 미리보기 창이 닫힌 뒤(뒤로 가기 처리 후) 팝업을 연다
      const viewer = $('#viewer');
      if (viewer && !viewer.hidden) {
        $('#vw-close')?.click();
        setTimeout(() => open(card ? cardTpl(card) : { code: slug, name: $('#vw-title')?.textContent.trim() || '', cat: '' }, go), 350);
      } else {
        open(card ? cardTpl(card) : { code: slug, name: '', cat: '' }, go);
      }
    }
  }, true);

  // 공유 주소 #consult=<slug> 로 들어오면 해당 템플릿 팝업을 바로 연다
  const m = location.hash.match(/^#consult=([\w-]+)$/);
  if (m) {
    const card = [...document.querySelectorAll('.card')].find((c) => cardTpl(c).code === m[1]);
    if (card) open(cardTpl(card), null);
  }
})();
