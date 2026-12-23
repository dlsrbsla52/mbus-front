import assert from 'node:assert/strict';
import test from 'node:test';
import { RESULT_CODES } from './result-codes.ts';

// 설계 변경 2: 확정의 단가 없음, 등급별 단가의 결과 코드. 구역 밖(A0057)은 어디에도 없다.
test('확정에서 단가가 정해지지 않은 정류장의 결과 코드', () => {
  assert.equal(RESULT_CODES.BOOKING_UNIT_PRICE_MISSING, 'R0020');
});

test('등급별 단가의 결과 코드', () => {
  assert.equal(RESULT_CODES.GRADE_PRICE_DUPLICATED, 'S0028');
  assert.equal(RESULT_CODES.GRADE_PRICE_ALREADY_STARTED, 'S0029');
  assert.equal(RESULT_CODES.GRADE_PRICE_NOT_FOUND, 'S0030');
});

test('구역 밖 코드(A0057)는 없어졌다', () => {
  assert.equal(Object.values(RESULT_CODES).includes('A0057'), false);
  assert.equal(Object.hasOwn(RESULT_CODES, 'STOP_OUT_OF_SALES_ZONE'), false);
});
