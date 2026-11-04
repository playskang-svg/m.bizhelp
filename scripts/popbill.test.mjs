import test from 'node:test';
import assert from 'node:assert/strict';
import { popbillConfigured, popbillReady, recentDeposits } from '../popbill.js';
import { matchDeposits } from '../orders.js';

// 공개 API 형식에 맞춘 가상 데이터만 사용한다. 실제 인증/입금 연동 테스트는 별도다.
const env = { POPBILL_LINK_ID: 'fixture', POPBILL_SECRET_KEY: btoa('synthetic-test-key'), POPBILL_CORP_NUM: '1234567890', POPBILL_ACCOUNT: '123456789', POPBILL_TEST: 'true', POPBILL_USER_ID: 'fixture-user' };
const order = { id: 1, amount: 195000, name: '테스트', depositor: '테스트1234', created_at: '2026-11-04 01:00:00' };
const deposit = { tid: 'fixture-transaction', amount: 195000, text: '테스트 1234 전자이체', at: '20261104100100' };

test('운영 자동확인은 완전한 운영 설정과 명시적 활성화가 필요하다', () => {
  assert.equal(popbillConfigured(env), true);
  assert.equal(popbillReady(env), false);
  assert.equal(popbillReady({ ...env, POPBILL_AUTO_CONFIRM: 'true' }), false);
  assert.equal(popbillReady({ ...env, POPBILL_TEST: 'false' }), false);
  assert.equal(popbillReady({ ...env, POPBILL_TEST: 'false', POPBILL_AUTO_CONFIRM: 'true' }), true);
  assert.equal(popbillReady({ ...env, POPBILL_TEST: 'false', POPBILL_AUTO_CONFIRM: 'true', POPBILL_ACCOUNT: '' }), false);
  assert.equal(popbillConfigured({ ...env, POPBILL_CORP_NUM: '123-45-67890' }), false);
});

test('금액·전체 입금자명·주문 후 입금이 유일하면 대조한다', () => {
  assert.deepEqual(matchDeposits([order], [deposit]), [[order, deposit]]);
});

test('숫자 코드만 같거나 코드 없이 이름만 같으면 수동 확인으로 남긴다', () => {
  assert.deepEqual(matchDeposits([order], [{ ...deposit, text: '다른이름1234' }]), []);
  assert.deepEqual(matchDeposits([order], [{ ...deposit, text: '테스트' }]), []);
});

test('주문 이전 입금과 시각을 알 수 없는 입금은 확정하지 않는다', () => {
  assert.deepEqual(matchDeposits([order], [{ ...deposit, at: '20261104095959' }]), []);
  assert.deepEqual(matchDeposits([order], [{ ...deposit, at: '' }]), []);
  assert.deepEqual(matchDeposits([{ ...order, created_at: '' }], [deposit]), []);
});

test('같은 입금이 여러 주문에 맞거나 여러 입금이 한 주문에 맞으면 확정하지 않는다', () => {
  assert.deepEqual(matchDeposits([order, { ...order, id: 2 }], [deposit]), []);
  assert.deepEqual(matchDeposits([order], [deposit, { ...deposit, tid: 'second' }]), []);
});

test('한 거래를 재사용하지 않고 유효한 다른 주문은 계속 대조한다', () => {
  const secondOrder = { ...order, id: 2, depositor: '다른이름5678' };
  const secondDeposit = { ...deposit, tid: 'second', text: '다른이름5678' };
  assert.deepEqual(matchDeposits([order, secondOrder], [deposit, secondDeposit], new Set([deposit.tid])), [[secondOrder, secondDeposit]]);
});

test('중복 거래와 다른 금액은 확정하지 않는다', () => {
  assert.deepEqual(matchDeposits([order], [deposit, deposit]), []);
  assert.deepEqual(matchDeposits([order], [{ ...deposit, amount: 19500 }]), []);
  assert.deepEqual(matchDeposits([order], [{ ...deposit, amount: NaN }]), []);
});

test('공식 API 순서·헤더·페이지 전체 조회와 입금액 검증', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const u = new URL(url);
    calls.push({ u, options });
    let body;
    if (u.hostname === 'auth.linkhub.co.kr') {
      const request = JSON.parse(options.body);
      assert.equal(u.pathname, '/POPBILL_TEST/Token');
      assert.equal(request.access_id, env.POPBILL_CORP_NUM);
      assert.deepEqual(request.scope, ['member', '180']);
      body = { session_token: 'synthetic-token' };
    } else {
      assert.equal(u.hostname, 'popbill-test.linkhub.co.kr');
      assert.equal(options.headers['X-PB-UserID'], env.POPBILL_USER_ID);
      if (u.pathname.endsWith('/BankAccount')) {
        assert.equal(options.method, 'POST');
        assert.equal(u.searchParams.get('BankCode'), '0081');
        assert.equal(u.searchParams.get('AccountNumber'), env.POPBILL_ACCOUNT);
        body = { jobID: '026110400000000001' };
      } else if (u.pathname.endsWith('/State')) body = { jobState: 3, errorCode: 1 };
      else {
        assert.equal(u.searchParams.get('TradeType'), 'I');
        const page = Number(u.searchParams.get('Page'));
        body = { code: 1, pageCount: 2, list: page === 1
          ? [{ tid: 'first', accIn: '195,000', trdt: deposit.at, remark1: '테스트', remark2: '1234' }]
          : [{ tid: 'second', accIn: '390000', trdt: deposit.at, remark1: '다른입금자' }, { tid: 'invalid', accIn: '19.5' }] };
      }
    }
    return Response.json(body);
  };
  try {
    const results = await recentDeposits(env);
    assert.equal(calls.length, 5);
    assert.deepEqual(results.map((r) => r.amount), [195000, 390000]);
    assert.equal(results[0].text, '테스트 1234');
  } finally { globalThis.fetch = originalFetch; }
});

test('실제 인증 없이도 누락 계좌·잘못된 조회 기간을 거부한다', async () => {
  await assert.rejects(recentDeposits({ ...env, POPBILL_ACCOUNT: '' }), /계좌번호/);
  await assert.rejects(recentDeposits(env, { days: 31 }), /조회 기간/);
});
