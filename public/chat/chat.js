// 떠 있는 상담 버튼. web.adbles.com 과 auto.adbles.com 이 같이 쓴다.
//   <script src="https://web.adbles.com/chat/chat.js?v=2" data-site="on" defer></script>
// 1) 이메일이나 휴대폰 번호를 남기면 상담이 열린다(/api/chat/start)  2) AI가 답한다  3) '담당자와 대화하기' 또는 담당자가 답하면 사람끼리 대화.
// 대화는 서버에 남고, 이 기기(localStorage)에 대화 번호만 기억해 다시 와도 이어진다. 메일 링크 ?chat=<id>.<key> 로 열면 그 대화로 바로 들어간다.
(() => {
  if (window.__bhChat) return; window.__bhChat = 1;
  const me = document.currentScript;
  const API = location.hostname === 'auto.adbles.com' ? location.origin : (me?.src ? new URL(me.src).origin : location.origin);
  const SITE = me?.dataset.site === 'on' ? 'on' : 'm';
  const CFG = {
    m: { title: 'Ai애디', av: '', color: '#14837f',
      hello: '안녕하세요, 애드블스 Ai애디예요. 홈페이지 비용, 기간, 템플릿처럼 궁금한 걸 물어보세요. AI가 먼저 답하고, 필요하면 담당자와 바로 대화할 수 있어요.',
      chips: ['비용이 얼마예요?', '무료로 만들 수 있나요?', '얼마나 걸려요?', '도메인·서버비는요?', '수정·유지관리는요?'],
      apply: { href: '/free', label: '신청서 쓰기' }, privacy: '/privacy' },
    on: { title: 'Ai애디', av: '', color: '#14837f',
      hello: '안녕하세요, 애드블스 Ai애디예요. 업무자동화, AI 상담 챗봇, 맞춤 프로그램처럼 궁금한 걸 물어보세요. AI가 먼저 답하고, 필요하면 담당자와 바로 대화할 수 있어요.',
      chips: ['업무자동화는 얼마예요?', 'AI 상담 챗봇 설치는요?', '어떤 업무를 자동화할 수 있나요?', '얼마나 걸려요?', '진단부터 받을 수 있나요?'],
      apply: { href: '/?service=general#apply', label: '문의서 쓰기' }, privacy: '/privacy' },
  }[SITE];
  const LS = 'bh-chat-v2';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const link = (s) => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');
  const okContact = (s) => { s = String(s || '').trim(); if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return true; const d = s.replace(/[\s\-().+]/g, '').replace(/^82(?=1)/, '0'); return /^01[016789]\d{7,8}$/.test(d) || /^0(2|[3-6][1-5]|70)\d{7,8}$/.test(d); };

  let S = { live: null, lastId: 0, msgs: [], unread: 0, contact: '', name: '' };
  try { const v = JSON.parse(localStorage.getItem(LS) || 'null'); if (v) S = Object.assign(S, v); } catch {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify({ ...S, msgs: S.msgs.slice(-80) })); } catch {} };
  const q = new URLSearchParams(location.search).get('chat');
  if (q && /^[a-z0-9]{20}\.[a-z0-9]{20}$/.test(q)) { const [id, k] = q.split('.'); if (S.live?.id !== id) { S.live = { id, k }; S.lastId = 0; S.msgs = []; } save(); }

  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `${me?.src ? new URL(me.src).origin : location.origin}/chat/chat.css?v=5`; document.head.append(css);
  const root = document.createElement('div');
  root.className = `bhc bhc-${SITE}`;
  root.style.setProperty('--bhc-c', CFG.color);
  root.innerHTML = `<button type="button" class="bhc-fab" aria-label="Ai애디 열기" aria-expanded="false"><span class="bhc-face"><img src="https://adbles.com/mascot/addy-wave.svg?v=2" alt="" width="40" height="37"></span><span class="bhc-fl">Ai애디</span><i class="bhc-badge" hidden></i></button>
<section class="bhc-panel" role="dialog" aria-label="${esc(CFG.title)}" hidden>
  <header class="bhc-head"><div class="bhc-av" aria-hidden="true"><img src="https://adbles.com/mascot/addy-wave.svg?v=2" alt="" width="44" height="41"></div><div class="bhc-ht"><b>${esc(CFG.title)}</b><span class="bhc-st"></span></div>
    <button type="button" class="bhc-new" title="새 상담">새 상담</button><button type="button" class="bhc-x" aria-label="닫기">×</button></header>
  <div class="bhc-body" aria-live="polite"></div>
  <form class="bhc-in" novalidate><textarea rows="1" maxlength="1000" placeholder="궁금한 점을 적어 주세요" aria-label="메시지"></textarea><button type="submit" aria-label="보내기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4l17.4-7.5a1 1 0 000-1.8L3.4 3.6a.9.9 0 00-1.3 1l1.9 6.2 9 1.2-9 1.2-1.9 6.2a.9.9 0 001.3 1z"/></svg></button></form>
</section>`;
  document.body.append(root);
  const fab = $('.bhc-fab', root), panel = $('.bhc-panel', root), body = $('.bhc-body', root), form = $('.bhc-in', root), ta = $('textarea', root), st = $('.bhc-st', root), badge = $('.bhc-badge', root);
  // 아래 고정 바가 있으면 그 위로, 신청서 화면(#wz)은 왼쪽에 둔다(오른쪽엔 위치 안내 미리보기)
  const place = () => {
    const foot = document.querySelector('nav.foot:not([hidden]), .m-cta, .mcta, #mbar');
    const h = foot && getComputedStyle(foot).position === 'fixed' ? foot.getBoundingClientRect().height : 0;
    root.style.setProperty('--bhc-b', `${h + 14}px`);
    root.classList.toggle('left', !!document.querySelector('#wz'));
  };
  place(); addEventListener('resize', place); setInterval(place, 2000);

  let open = false, online = false, busy = false, mode = 'ai', via = '', handoffHint = false, poll;
  const api = (path, data) => fetch(`${API}/api/chat${path}`, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : undefined).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));

  function bubble(who, html) { return `<div class="bhc-m ${who}"><div>${html}</div></div>`; }
  function gateHtml() {
    return `<form class="bhc-f" novalidate>
<p class="bhc-fh">상담을 시작할게요</p>
<p class="bhc-fs">답을 받을 이메일이나 휴대폰 번호를 남겨 주세요. AI가 바로 답하고, 필요하면 담당자가 이 창이나 남기신 연락처로 답드려요.</p>
<label>이메일 또는 휴대폰 번호 *<input name="contact" maxlength="100" autocomplete="email" placeholder="name@email.com 또는 010-1234-5678" value="${esc(S.contact)}" required></label>
<label>이름 또는 상호 (선택)<input name="name" maxlength="40" autocomplete="name" value="${esc(S.name)}"></label>
<label class="bhc-ag"><input type="checkbox" name="agree"><span>상담 답변을 위해 연락처·이름·상담 내용을 받아 보관하는 데 동의해요 (<a href="${esc(CFG.privacy)}" target="_blank">개인정보처리방침</a>)</span></label>
<input name="website" class="bhc-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="bhc-err" role="alert"></p>
<button type="submit" class="bhc-start">상담 시작</button></form>`;
  }
  function draw() {
    let h = bubble('bot', esc(CFG.hello));
    if (!S.live) {
      h += gateHtml();
    } else {
      const asked = S.msgs.some((m) => m.who === 'user');
      if (!asked) h += `<div class="bhc-chips">${CFG.chips.map((c) => `<button type="button" data-q="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
      for (const m of S.msgs) h += bubble({ user: 'me', bot: 'bot', admin: 'staff', sys: 'sys' }[m.who] || 'sys', link(m.text));
      if (busy && mode === 'ai') h += bubble('bot', '<span class="bhc-dots"><i></i><i></i><i></i></span>');
      if (mode === 'ai' && asked && !busy) h += `<div class="bhc-hand${handoffHint ? ' hint' : ''}"><button type="button" class="bhc-go">담당자와 대화하기</button><a href="${esc(CFG.apply.href)}">${esc(CFG.apply.label)}</a></div>`;
    }
    body.innerHTML = h;
    body.scrollTop = body.scrollHeight;
    const human = S.live && mode === 'human';
    st.textContent = !S.live ? '연락처를 남기면 바로 시작' : human ? (online ? '담당자 대기 중' : `담당자 자리 비움 · ${via === 'phone' ? '남긴 번호로' : '메일로'} 답변`) : 'AI 상담 · 담당자 연결 가능';
    st.classList.toggle('on', human ? online : !!S.live);
    form.hidden = !S.live;
    ta.placeholder = human ? '담당자에게 보낼 메시지' : '궁금한 점을 적어 주세요';
  }

  async function status() { try { const { j } = await api('/status'); online = !!j.online; } catch {} }
  async function livePoll() {
    if (!S.live) return;
    try {
      const { status: code, j } = await api(`/t/${S.live.id}?k=${S.live.k}&after=${S.lastId}`);
      if (code === 404) { S.live = null; S.msgs = []; S.lastId = 0; save(); draw(); return; }
      if (!j.ok) return;
      const changed = j.mode !== mode || !!j.online !== online;
      mode = j.mode; online = !!j.online; via = j.via;
      let got = false;
      for (const m of j.msgs || []) {
        S.msgs = S.msgs.filter((x) => !(x.id < 0 && x.who === m.who && x.text === m.text)); // 보내는 중 표시를 실제 글로 바꿈
        if (!S.msgs.some((x) => x.id === m.id)) { S.msgs.push(m); got = true; if (m.who === 'admin' && !open) S.unread++; }
        S.lastId = Math.max(S.lastId, m.id);
      }
      if (got) save();
      if (got || changed) draw();
      badge.hidden = !S.unread; badge.textContent = S.unread || '';
    } catch {}
  }
  function schedule() { clearTimeout(poll); if (!S.live) return; poll = setTimeout(async () => { await livePoll(); schedule(); }, open ? 2500 : 15000); }

  async function send(text) {
    if (!S.live || busy) return;
    const tmp = { id: -Date.now(), who: 'user', text };
    S.msgs.push(tmp); busy = true; handoffHint = false; draw();
    try {
      const { status: code, j } = await api(`/t/${S.live.id}`, { k: S.live.k, text });
      if (code === 404) { S.live = null; S.msgs = []; save(); throw new Error('상담이 끝났어요. 연락처를 남기고 새로 시작해 주세요.'); }
      if (!j.ok) throw new Error(j.error || '보내지 못했어요');
      handoffHint = !!j.handoff;
    } catch (e) { S.msgs = S.msgs.filter((x) => x !== tmp); alert(e.message || '보내지 못했어요. 다시 시도해 주세요.'); }
    busy = false;
    await livePoll(); draw(); schedule();
  }
  async function toHuman() {
    if (!S.live) return;
    const { j } = await api(`/t/${S.live.id}/human`, { k: S.live.k }).catch(() => ({ j: {} }));
    if (j.ok) { mode = 'human'; online = !!j.online; }
    await livePoll(); draw(); setTimeout(() => ta.focus(), 30);
  }

  function setOpen(v) {
    open = v; panel.hidden = !v; fab.setAttribute('aria-expanded', String(v)); root.classList.toggle('open', v);
    if (v) {
      S.unread = 0; badge.hidden = true; save(); draw();
      if (S.live) livePoll(); else status();
      setTimeout(() => (S.live ? ta : $('.bhc-f input[name=contact]', body))?.focus(), 50);
    }
    schedule();
  }
  fab.addEventListener('click', () => setOpen(!open));
  $('.bhc-x', root).addEventListener('click', () => setOpen(false));
  $('.bhc-new', root).addEventListener('click', () => {
    if (S.live && S.msgs.length && !confirm('지금 대화를 닫고 새로 시작할까요? 이전 대화는 담당자에게 그대로 남아요.')) return;
    S.live = null; S.msgs = []; S.lastId = 0; mode = 'ai'; handoffHint = false; save(); draw(); schedule();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = ta.value.trim(); if (!t || busy) return;
    ta.value = ''; ta.style.height = '';
    send(t);
  });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  ta.addEventListener('input', () => { ta.style.height = ''; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; });
  body.addEventListener('click', (e) => {
    const c = e.target.closest('[data-q]'); if (c) return send(c.dataset.q);
    if (e.target.closest('.bhc-go')) toHuman();
  });
  body.addEventListener('submit', async (e) => {
    const f = e.target.closest('.bhc-f'); if (!f) return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)), err = $('.bhc-err', f);
    if (!okContact(d.contact)) { err.textContent = '답을 받을 이메일이나 휴대폰 번호를 정확히 적어 주세요.'; $('input[name=contact]', f).focus(); return; }
    if (!d.agree) { err.textContent = '개인정보 수집·이용에 동의해 주세요.'; return; }
    const btn = $('.bhc-start', f); btn.disabled = true; btn.textContent = '여는 중…';
    try {
      const { j } = await api('/start', { contact: d.contact, name: d.name, agree: true, website: d.website, page: location.pathname, site: SITE });
      if (!j.ok) throw new Error(j.error);
      S.contact = d.contact.trim(); S.name = (d.name || '').trim(); S.live = { id: j.id, k: j.k }; S.lastId = 0; S.msgs = []; online = !!j.online; mode = 'ai'; via = j.via; save();
      draw(); schedule(); setTimeout(() => ta.focus(), 30);
      if (pending) { const t = pending; pending = ''; send(t); }
    } catch (x) { err.textContent = x.message || '시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.'; btn.disabled = false; btn.textContent = '상담 시작'; }
  });

  // 페이지 안 질문칸(on.bizhelp 홈 '실시간 문의' 등)에서 보낸 질문: 연락처가 없으면 남긴 뒤 자동으로 보낸다
  let pending = '';
  const ask = (e) => { const t = String(e.detail || '').trim().slice(0, 1000); if (!t) return; setOpen(true); if (S.live) send(t); else { pending = t; const er = $('.bhc-err', body); if (er) er.textContent = '연락처를 남기면 방금 질문이 바로 전달돼요.'; } };
  addEventListener('bh-chat:ask', ask); addEventListener('make-chat:ask', ask);
  addEventListener('bh-chat:open', () => setOpen(true));

  draw();
  if (q) setOpen(true); else schedule();
})();
