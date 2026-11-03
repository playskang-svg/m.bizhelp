// 팝빌 계좌조회(EasyFinBank) 최소 클라이언트. 공식 Node SDK가 Workers에서 돌지 않아 LinkHub 인증을 직접 구현했다.
// 필요한 값: POPBILL_LINK_ID, POPBILL_SECRET_KEY, POPBILL_CORP_NUM(팝빌 회원 사업자번호), POPBILL_TEST('true'면 테스트 서버)
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

export const popbillReady = (env) => !!(env.POPBILL_LINK_ID && env.POPBILL_SECRET_KEY && env.POPBILL_CORP_NUM);

const service = (env) => (env.POPBILL_TEST === 'true' ? 'POPBILL_TEST' : 'POPBILL');
const apiHost = (env) => (env.POPBILL_TEST === 'true' ? 'https://popbill-test.linkhub.co.kr' : 'https://popbill.linkhub.co.kr');

async function token(env) {
  const sid = service(env);
  const body = JSON.stringify({ access_id: env.POPBILL_CORP_NUM, scope: ['member', '180'] });
  const xDate = new Date().toISOString();
  const bodyDigest = b64(await crypto.subtle.digest('SHA-256', enc.encode(body)));
  // '*' = 요청 IP 제한 없음(Workers는 나가는 IP가 고정되지 않는다)
  const target = `POST\n${bodyDigest}\n${xDate}\n*\n2.0\n/${sid}/Token`;
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(env.POPBILL_SECRET_KEY), (c) => c.charCodeAt(0)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64(await crypto.subtle.sign('HMAC', key, enc.encode(target)));
  const r = await fetch(`https://auth.linkhub.co.kr/${sid}/Token`, {
    method: 'POST',
    headers: { 'x-lh-date': xDate, 'x-lh-version': '2.0', 'x-lh-forwarded': '*', Authorization: `LINKHUB ${env.POPBILL_LINK_ID} ${sig}`, 'content-type': 'application/json' },
    body,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.session_token) throw new Error(`팝빌 인증 실패: ${j.code || r.status} ${j.message || ''}`);
  return j.session_token;
}

async function call(env, tk, method, path) {
  const r = await fetch(apiHost(env) + path, { method, headers: { Authorization: `Bearer ${tk}`, 'content-type': 'application/json;charset=utf-8' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (typeof j.code === 'number' && j.code < 0)) throw new Error(`팝빌 ${path.split('?')[0]} 실패: ${j.code || r.status} ${j.message || ''}`);
  return j;
}

const ymd = (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); // 한국 날짜

// 최근 입금 내역. 수집 요청 → 완료까지 대기 → 입금(I)만 조회
export async function recentDeposits(env, { days = 2, waitMs = 25000 } = {}) {
  const tk = await token(env);
  const now = new Date();
  const q = `BankCode=${env.POPBILL_BANK_CODE || '0081'}&AccountNumber=${env.POPBILL_ACCOUNT}&SDate=${ymd(new Date(now - days * 864e5))}&EDate=${ymd(now)}`;
  const job = await call(env, tk, 'POST', `/EasyFin/Bank/BankAccount?${q}`);
  const until = Date.now() + waitMs;
  for (;;) {
    const st = await call(env, tk, 'GET', `/EasyFin/Bank/${job.jobID}/State`);
    if (String(st.jobState) === '3') {
      if (String(st.errorCode) !== '1') throw new Error(`팝빌 수집 실패: ${st.errorCode} ${st.errorReason || ''}`);
      break;
    }
    if (Date.now() > until) throw new Error('팝빌 수집 대기 시간 초과');
    await new Promise((res) => setTimeout(res, 2000));
  }
  const res = await call(env, tk, 'GET', `/EasyFin/Bank/${job.jobID}?TradeType=I&PerPage=1000&Order=D`);
  return (res.list || []).map((t) => ({
    tid: t.tid,
    at: t.trdt,
    amount: Number(String(t.accIn || '0').replace(/\D/g, '')),
    text: [t.remark1, t.remark2, t.remark3, t.remark4].filter(Boolean).join(' '),
  }));
}

// 연결 확인용(테스트 서버에서 인증이 맞는지)
export async function listAccounts(env) {
  return call(env, await token(env), 'GET', '/EasyFin/Bank/ListBankAccount');
}
