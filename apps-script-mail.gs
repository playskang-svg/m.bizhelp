// 무료 원페이지 주소 메일(action 'mail'). 기존 request-form Apps Script의 doPost 안,
// secret 검사 바로 뒤에 아래 블록을 붙이고 웹 앱을 새 버전으로 다시 배포한다.
// (이 저장소에는 기존 Apps Script 소스가 없어 붙일 자리만 안내한다. 배포 주소 FORM_URL·FORM_SECRET은 그대로 쓴다)
//
//   if (body.action === 'mail') {
//     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.to || '')) return out({ ok: false, error: 'bad to' });
//     MailApp.sendEmail({
//       to: body.to,
//       subject: String(body.subject || '').slice(0, 200),
//       body: String(body.text || ''),
//       htmlBody: String(body.html || ''),
//       name: body.name || '비즈헬프',
//       replyTo: body.replyTo || 'adblesbiz@gmail.com',
//     });
//     return out({ ok: true });
//   }
//
// out(obj)는 기존 코드가 JSON 응답을 만드는 함수 이름에 맞춘다(ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)).
// 보내는 사람은 웹 앱을 "나로 실행"으로 배포한 계정이다. 일반 Gmail 계정은 하루 100통이 한도라 FREE_DAILY_MAX를 80으로 둔다.
