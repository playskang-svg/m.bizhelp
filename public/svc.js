// 서비스 소개 페이지(/blog, /detail) 공용 상담 신청 폼. /api/lead로 보낸다.
// 확인할 칸은 data-err(안내 문구), 접수 내용에 실을 칸은 data-m(머리표)로 표시한다. 폼의 data-tag가 서비스 이름.
(function () {
  var f = document.getElementById('f'), btn = document.getElementById('f-btn'), msg = document.getElementById('f-msg');
  var PHONE = /^[0-9+\-\s()]{9,20}$/, MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var need = [].slice.call(f.querySelectorAll('[data-err]'));
  function bad(el) {
    var v = el.value.trim();
    if (el.type === 'checkbox') return !el.checked;
    if (el.name === 'phone') return !(PHONE.test(v) && v.replace(/\D/g, '').length >= 9);
    if (el.name === 'email') return !!v && !MAIL.test(v);
    return v.length < (+el.dataset.min || 1);
  }
  function check(el) {
    var b = bad(el);
    document.getElementById('e-' + el.id).textContent = b ? el.dataset.err : '';
    return !b;
  }
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    msg.textContent = '';
    var wrong = need.filter(function (el) { return !check(el); });
    if (wrong.length) return wrong[0].focus();
    var lines = [].map.call(f.querySelectorAll('[data-m]'), function (el) { return '[' + el.dataset.m + '] ' + el.value.trim(); });
    var message = ['[' + f.dataset.tag + ']'].concat(lines, f.message.value.trim()).join('\n').slice(0, 1000);
    btn.disabled = true;
    btn.textContent = '보내는 중이에요…';
    fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.name.value, phone: f.phone.value, email: f.email.value, message: message, page: 'm.bizhelp.kr' + location.pathname, website: f.website.value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.error) throw new Error(d.error || '접수하지 못했어요.'); }); })
      .then(function () { f.hidden = true; var d = document.getElementById('done'); d.hidden = false; d.focus(); })
      .catch(function (err) { msg.textContent = (err instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : err.message) + ' 잠시 뒤 다시 보내시거나 cosmos0302@kakao.com으로 메일 주세요.'; })
      .finally(function () { btn.disabled = false; btn.textContent = '상담 신청 보내기'; });
  });
})();
