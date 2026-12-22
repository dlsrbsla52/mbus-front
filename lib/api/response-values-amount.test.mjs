import assert from 'node:assert/strict';
import test from 'node:test';
import { requireAmount } from './response-values.ts';

// 설계 변경 2: 확정의 단가와 등급별 단가는 BigDecimal이라 숫자나 숫자 글자로 온다.
const amountOf = (value) => requireAmount(Object.freeze({ amount: value }), 'amount');

test('숫자는 그대로, 숫자 글자는 숫자로 읽는다', () => {
  assert.equal(amountOf(1000000), 1000000);
  assert.equal(amountOf('1000000'), 1000000);
  assert.equal(amountOf('1000000.00'), 1000000);
  assert.equal(amountOf('1000000.50'), 1000000.5);
});

test('0은 그대로 받는다', () => {
  assert.equal(amountOf(0), 0);
  assert.equal(amountOf('0.00'), 0);
});

test('없거나 null이거나 빈 글자이거나 숫자로 읽을 수 없으면 던진다', () => {
  // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
  assert.equal(amountOf('1'), 1);
  assert.throws(() => requireAmount({}, 'amount'), '없음');
  for (const value of [null, undefined, '', '   ', 'abc', '1,000,000', '12abc', Number.NaN, true, false, {}, []]) {
    assert.throws(() => amountOf(value), JSON.stringify(value) ?? String(value));
  }
});
