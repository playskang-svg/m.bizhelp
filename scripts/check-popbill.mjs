// node --env-file=.popbill.local scripts/check-popbill.mjs
// 읽기 전용: 인증·등록 계좌 상태만 확인하며 주문/입금/계좌 설정을 변경하지 않는다.
import { listAccounts, popbillConfigured, popbillReady } from '../popbill.js';

const env = process.env;
const required = ['POPBILL_LINK_ID', 'POPBILL_SECRET_KEY', 'POPBILL_CORP_NUM'];
const missing = required.filter((key) => !env[key]);
const mode = env.POPBILL_TEST === 'true' ? 'sandbox' : 'production';
if (missing.length || !popbillConfigured(env)) {
  console.error(JSON.stringify({ ok: false, mode, missing, error: 'API 발급값과 숫자 10자리 회원 사업자번호를 설정해 주세요.' }, null, 2));
  process.exitCode = 1;
} else {
  try {
    const accounts = await listAccounts(env);
    if (!Array.isArray(accounts)) throw new Error('계좌 목록 응답 형식을 확인해 주세요.');
    const bank = env.POPBILL_BANK_CODE || '0081';
    const selected = accounts.find((a) => a.bankCode === bank && a.accountNumber === env.POPBILL_ACCOUNT);
    const usable = !!selected && Number(selected.state) === 1 && !selected.useRestrictYN && !selected.unPaidYN;
    console.log(JSON.stringify({
      ok: true,
      mode,
      authentication: 'passed',
      accountCount: accounts.length,
      selectedAccountRegistered: !!selected,
      selectedAccountUsable: usable,
      autoConfirmEnabled: popbillReady(env),
      accounts: accounts.map((a) => ({ bankCode: a.bankCode, accountLast4: String(a.accountNumber).slice(-4), state: a.state, restricted: !!a.useRestrictYN, unpaid: !!a.unPaidYN })),
      next: mode === 'sandbox' ? '테스트 입금 조회 검증 후 팝빌 운영전환 신청이 필요해요.' : usable ? '실제 입금 조회 검증 후 POPBILL_AUTO_CONFIRM을 활성화하세요.' : '은행 빠른조회와 팝빌 운영계좌 등록·서비스 상태를 확인하세요.',
    }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ ok: false, mode, error: error.message }, null, 2));
    process.exitCode = 1;
  }
}
