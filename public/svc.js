// 서비스 소개 페이지(/blog, /detail) 공용 상담 신청 폼. /api/lead로 보낸다.
// 확인할 칸은 data-err(안내 문구), 접수 내용에 실을 칸은 data-m(머리표)로 표시한다. 폼의 data-tag가 서비스 이름.
(function () {
  var f = document.getElementById('f'), btn = document.getElementById('f-btn'), msg = document.getElementById('f-msg');
  var MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var need = [].slice.call(f.querySelectorAll('[data-err]'));
  function hyphen(s) {
    var d = s.replace(/\D/g, '').slice(0, 11);
    if (!d.startsWith('0')) return d.length > 4 ? d.slice(0, 4) + '-' + d.slice(4, 8) : d;
    var a = d.startsWith('02') ? 2 : 3;
    if (d.length <= a) return d;
    var r = d.slice(a);
    if (r.length <= 4) return d.slice(0, a) + '-' + r;
    var m = d.startsWith('010') || r.length > 7 ? 4 : 3;
    return d.slice(0, a) + '-' + r.slice(0, m) + '-' + r.slice(m, m + 4);
  }
  if (f.phone) {
    f.phone.addEventListener('input', function () {
      var v = hyphen(f.phone.value);
      if (v !== f.phone.value) f.phone.value = v;
    });
  }
  function errMsg(el) {
    var v = el.value.trim();
    if (el.type === 'checkbox') return el.checked ? '' : el.dataset.err;
    if (el.name === 'phone') {
      if (!v) return el.dataset.err;
      var len = v.replace(/\D/g, '').length;
      return len >= 8 && len <= 11 ? '' : '연락처를 정확히 적어 주세요.';
    }
    if (el.name === 'email') return MAIL.test(v) ? '' : el.dataset.err;
    return v.length >= (+el.dataset.min || 1) ? '' : el.dataset.err;
  }
  function check(el) {
    var e = errMsg(el);
    document.getElementById('e-' + el.id).textContent = e;
    return !e;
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
    fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.name.value, phone: f.phone ? f.phone.value.trim() : '', email: f.email.value, message: message, page: 'm.bizhelp.kr' + location.pathname, website: f.website.value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok || d.error) throw new Error(d.error || '접수하지 못했어요.'); }); })
      .then(function () { f.hidden = true; var d = document.getElementById('done'); d.hidden = false; d.focus(); })
      .catch(function (err) { msg.textContent = (err instanceof TypeError ? '인터넷 연결이 잠시 끊겼어요.' : err.message) + ' 잠시 뒤 다시 보내시거나 playskang@gmail.com으로 메일 주세요.'; })
      .finally(function () { btn.disabled = false; btn.textContent = '상담 신청 보내기'; });
  });
})();
