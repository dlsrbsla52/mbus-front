import assert from 'node:assert/strict';
import test from 'node:test';
import { WON_AMOUNT_MAX_DIGITS, parseWonAmount } from './won-amount.ts';

// 설계 변경 2: 확정의 단가와 등급별 단가 칸. 0보다 큰 정수 원, NUMERIC(15,2)라 13자리까지. 금액은 지어낸 값이다.
test('최대 자릿수는 13이다', () => {
  assert.equal(WON_AMOUNT_MAX_DIGITS, 13);
});

test('0보다 큰 정수는 그 수다. 앞뒤 공백과 앞에 붙은 0은 무시한다', () => {
  assert.equal(parseWonAmount('1'), 1);
  assert.equal(parseWonAmount('1000000'), 1000000);
  assert.equal(parseWonAmount('  1000000\n'), 1000000);
  assert.equal(parseWonAmount('0100'), 100);
});

test('13자리까지 받고 14자리는 받지 않는다', () => {
  assert.equal(parseWonAmount('9'.repeat(13)), 9999999999999);
  assert.equal(parseWonAmount('1'.repeat(14)), null);
});

test('빈 값, 0, 음수, 소수, 지수, 부호, 쉼표·공백이 낀 값, 글자는 받지 않는다', () => {
  for (const text of ['', '   ', '0', '000', '-1000', '1000.5', '1000.0', '1e6', '+1000', '1,000', '1 000', '천원', '１０００']) {
    assert.equal(parseWonAmount(text), null, JSON.stringify(text));
  }
});
