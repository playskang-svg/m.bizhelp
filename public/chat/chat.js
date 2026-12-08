// 떠 있는 상담 버튼. AI 상담(/api/chat/ai) → '담당자와 대화하기'(/api/chat/start) → 담당자 대화(2.5초마다 새 메시지 확인).
// 대화는 이 기기(localStorage)에 남아 다시 와도 이어진다. 메일 링크 ?chat=<id>.<key> 로 열면 그 대화로 바로 들어간다.
(() => {
  if (window.__bhChat) return; window.__bhChat = 1;
  const LS = 'bh-chat-v1';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const link = (s) => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  let S = { ai: [], live: null, lastId: 0, lmsgs: [], unread: 0, email: '', name: '' };
  try { const v = JSON.parse(localStorage.getItem(LS) || 'null'); if (v) S = Object.assign(S, v); } catch {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify({ ...S, ai: S.ai.slice(-20), lmsgs: S.lmsgs.slice(-80) })); } catch {} };
  const q = new URLSearchParams(location.search).get('chat');
  if (q && /^[a-z0-9]{20}\.[a-z0-9]{20}$/.test(q)) { const [id, k] = q.split('.'); if (S.live?.id !== id) { S.live = { id, k }; S.lastId = 0; S.lmsgs = []; } save(); }

  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/chat/chat.css?v=1'; document.head.append(css);
  const root = document.createElement('div');
  root.className = 'bhc';
  root.innerHTML = `<button type="button" class="bhc-fab" aria-label="상담하기" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 016.5 3h11A2.5 2.5 0 0120 5.5v8a2.5 2.5 0 01-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 014 13.5z"/></svg><span class="bhc-fl">상담하기</span><i class="bhc-badge" hidden></i></button>
<section class="bhc-panel" role="dialog" aria-label="비즈헬프 상담" hidden>
  <header class="bhc-head"><div class="bhc-av" aria-hidden="true">B</div><div class="bhc-ht"><b>비즈헬프 상담</b><span class="bhc-st"></span></div>
    <button type="button" class="bhc-new" title="새 상담">새 상담</button><button type="button" class="bhc-x" aria-label="닫기">×</button></header>
  <div class="bhc-body" aria-live="polite"></div>
  <form class="bhc-in" novalidate><textarea rows="1" maxlength="600" placeholder="궁금한 점을 적어 주세요" aria-label="메시지"></textarea><button type="submit" aria-label="보내기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4l17.4-7.5a1 1 0 000-1.8L3.4 3.6a.9.9 0 00-1.3 1l1.9 6.2 9 1.2-9 1.2-1.9 6.2a.9.9 0 001.3 1z"/></svg></button></form>
</section>`;
  document.body.append(root);
  const fab = $('.bhc-fab', root), panel = $('.bhc-panel', root), body = $('.bhc-body', root), form = $('.bhc-in', root), ta = $('textarea', root), st = $('.bhc-st', root), badge = $('.bhc-badge', root);
  // 아래 고정 바(신청서 이전/다음 등)가 있으면 그 위로, 신청서 화면은 왼쪽에 둔다(오른쪽엔 위치 안내 미리보기)
  const place = () => {
    const foot = document.querySelector('nav.foot:not([hidden]), .m-cta, .mcta');
    const h = foot && getComputedStyle(foot).position === 'fixed' ? foot.getBoundingClientRect().height : 0;
    root.style.setProperty('--bhc-b', `${h + 14}px`);
    root.classList.toggle('left', !!document.querySelector('#wz'));
  };
  place(); addEventListener('resize', place); setInterval(place, 2000);

  let open = false, online = false, busy = false, mode = S.live ? 'live' : 'ai', poll;
  const CHIPS = ['비용이 얼마예요?', '무료로 만들 수 있나요?', '얼마나 걸려요?', '도메인·서버비는요?', '수정·유지관리는요?'];

  function bubble(who, html, extra = '') { return `<div class="bhc-m ${who}${extra}"><div>${html}</div></div>`; }
  function draw() {
    let h = '';
    if (mode === 'ai' || mode === 'form') {
      h += bubble('bot', '안녕하세요, 비즈헬프예요. 홈페이지 비용, 기간, 무료 주소처럼 궁금한 걸 물어보세요. AI가 먼저 답하고, 필요하면 담당자와 바로 대화할 수 있어요.');
      if (!S.ai.length) h += `<div class="bhc-chips">${CHIPS.map((c) => `<button type="button" data-q="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
      for (const m of S.ai) h += bubble(m.role === 'user' ? 'me' : 'bot', link(m.content));
      if (busy) h += bubble('bot', '<span class="bhc-dots"><i></i><i></i><i></i></span>');
      if (mode === 'form') h += formHtml();
      else if (S.ai.length && !busy) h += `<div class="bhc-hand"><button type="button" class="bhc-go">담당자와 대화하기</button><a href="/free">신청서 쓰기</a></div>`;
    } else {
      h += bubble('sys', online ? '담당자가 대기 중이에요. 이 창에서 바로 대화하세요.' : '담당자가 잠시 자리를 비웠어요. 남겨 주시면 확인하는 대로 이 창과 메일로 답드려요.');
      for (const m of S.lmsgs) {
        if (m.who === 'bot') continue;
        h += bubble(m.who === 'user' ? 'me' : 'staff', link(m.text), '') ;
      }
    }
    body.innerHTML = h;
    body.scrollTop = body.scrollHeight;
    st.textContent = mode === 'live' ? (online ? '담당자 대기 중' : '담당자 자리 비움 · 메일로 답변') : 'AI 상담 · 담당자 연결 가능';
    st.classList.toggle('on', mode === 'live' ? online : true);
    form.hidden = mode === 'form';
    ta.placeholder = mode === 'live' ? '담당자에게 보낼 메시지' : '궁금한 점을 적어 주세요';
  }
  function formHtml() {
    const lastQ = [...S.ai].reverse().find((m) => m.role === 'user')?.content || '';
    return `<form class="bhc-f" novalidate>
<p class="bhc-fh">${online ? '담당자가 대기 중이에요. 메일만 남기면 바로 연결돼요.' : '지금은 담당자가 자리를 비웠어요. 남겨 주시면 메일로 답드려요.'}</p>
<label>답 받을 이메일 *<input type="email" name="email" maxlength="100" autocomplete="email" value="${esc(S.email)}" required></label>
<label>이름 또는 상호<input name="name" maxlength="40" autocomplete="name" value="${esc(S.name)}"></label>
<label>담당자에게 물어볼 내용 *<textarea name="text" rows="3" maxlength="1000">${esc(lastQ)}</textarea></label>
<label class="bhc-ag"><input type="checkbox" name="agree"> 상담 답변을 위해 이메일·이름을 받는 데 동의해요 (<a href="/privacy" target="_blank">개인정보처리방침</a>)</label>
<input name="website" class="bhc-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="bhc-err" role="alert"></p>
<div class="bhc-fb"><button type="button" class="bhc-back">취소</button><button type="submit">담당자 연결</button></div></form>`;
  }

  async function status() { try { const j = await (await fetch('/api/chat/status')).json(); online = !!j.online; } catch {} }
  async function askAI(text) {
    S.ai.push({ role: 'user', content: text }); busy = true; draw(); save();
    let reply = '', handoff = false;
    try {
      const r = await fetch('/api/chat/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: S.ai.slice(-20).map(({ role, content }) => ({ role, content })), page: location.pathname }) });
      const j = await r.json(); reply = j.reply || j.error || '잠시 뒤 다시 물어봐 주세요.'; handoff = !!j.handoff;
    } catch { reply = '연결이 끊겼어요. 잠시 뒤 다시 물어봐 주세요.'; }
    if (S.ai.length && S.ai.at(-1).role === 'user') S.ai.push({ role: 'assistant', content: reply });
    if (S.ai.length > 20) S.ai = S.ai.slice(-18); // 짝 맞춤(user부터)
    while (S.ai.length && S.ai[0].role !== 'user') S.ai.shift();
    busy = false; save();
    if (handoff) { await status(); mode = 'form'; }
    draw();
  }
  async function livePoll() {
    if (!S.live) return;
    try {
      const r = await fetch(`/api/chat/t/${S.live.id}?k=${S.live.k}&after=${S.lastId}`);
      if (r.status === 404) { S.live = null; mode = 'ai'; save(); draw(); return; }
      const j = await r.json();
      const was = online; online = !!j.online;
      if (j.msgs?.length) {
        for (const m of j.msgs) { if (!S.lmsgs.some((x) => x.id === m.id)) S.lmsgs.push(m); S.lastId = Math.max(S.lastId, m.id); if (m.who === 'admin' && !open) S.unread++; }
        save(); if (mode === 'live') draw();
      } else if (was !== online && mode === 'live') draw();
      badge.hidden = !S.unread; badge.textContent = S.unread || '';
    } catch {}
  }
  function schedule() { clearTimeout(poll); if (!S.live) return; poll = setTimeout(async () => { await livePoll(); schedule(); }, open ? 2500 : 15000); }
  async function sendLive(text) {
    const tmp = { id: -Date.now(), who: 'user', text }; S.lmsgs.push(tmp); draw();
    try {
      const r = await fetch(`/api/chat/t/${S.live.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k: S.live.k, text }) });
      const j = await r.json(); if (!j.ok) throw new Error(j.error || '보내지 못했어요');
      S.lmsgs = S.lmsgs.filter((x) => x !== tmp); await livePoll();
    } catch (e) { S.lmsgs = S.lmsgs.filter((x) => x !== tmp); draw(); alert(e.message || '보내지 못했어요. 다시 시도해 주세요.'); }
  }

  function setOpen(v) {
    open = v; panel.hidden = !v; fab.setAttribute('aria-expanded', String(v)); root.classList.toggle('open', v);
    if (v) { S.unread = 0; badge.hidden = true; save(); status().then(draw); draw(); if (S.live) livePoll(); setTimeout(() => ta.focus(), 50); }
    schedule();
  }
  fab.addEventListener('click', () => setOpen(!open));
  $('.bhc-x', root).addEventListener('click', () => setOpen(false));
  $('.bhc-new', root).addEventListener('click', () => { if ((S.ai.length || S.live) && !confirm('지금 대화를 닫고 새로 시작할까요?')) return; S.ai = []; S.live = null; S.lmsgs = []; S.lastId = 0; mode = 'ai'; save(); draw(); schedule(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = ta.value.trim(); if (!t || busy) return;
    ta.value = ''; ta.style.height = '';
    mode === 'live' ? sendLive(t) : askAI(t);
  });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  ta.addEventListener('input', () => { ta.style.height = ''; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; });
  body.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-q]'); if (c) return askAI(c.dataset.q);
    if (e.target.closest('.bhc-go')) { await status(); mode = 'form'; draw(); $('.bhc-f input[name=email]', body)?.focus(); return; }
    if (e.target.closest('.bhc-back')) { mode = 'ai'; draw(); }
  });
  body.addEventListener('submit', async (e) => {
    const f = e.target.closest('.bhc-f'); if (!f) return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)), err = $('.bhc-err', f);
    if (!EMAIL_RE.test(d.email || '')) { err.textContent = '답을 받을 이메일을 적어 주세요.'; return; }
    if (!String(d.text || '').trim()) { err.textContent = '물어볼 내용을 적어 주세요.'; return; }
    if (!d.agree) { err.textContent = '개인정보 수집·이용에 동의해 주세요.'; return; }
    const btn = $('button[type=submit]', f); btn.disabled = true; btn.textContent = '연결 중…';
    try {
      const r = await fetch('/api/chat/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: d.email, name: d.name, text: d.text, agree: true, website: d.website, page: location.pathname, history: S.ai }) });
      const j = await r.json(); if (!j.ok) throw new Error(j.error);
      S.email = d.email; S.name = d.name || ''; S.live = { id: j.id, k: j.k }; S.lastId = 0; S.lmsgs = []; online = !!j.online; mode = 'live'; save();
      await livePoll(); draw(); schedule();
    } catch (x) { err.textContent = x.message || '연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.'; btn.disabled = false; btn.textContent = '담당자 연결'; }
  });

  draw();
  if (q) setOpen(true); else schedule();
})();
