import assert from 'node:assert/strict';
import test from 'node:test';
import { RESULT_CODES } from './result-codes.ts';

// 설계 변경 8장의 새 코드. 승인·미리 확인·승인 정보 수정의 요청 전체를 거절한다.
test('계약 대상과 승인 묶음의 결과 코드', () => {
  assert.equal(RESULT_CODES.CONTRACT_TARGET_NOT_FOUND, 'R0018');
  assert.equal(RESULT_CODES.CONTRACT_TARGET_INACTIVE, 'R0019');
  assert.equal(RESULT_CODES.BOOKING_AGENCY_MIXED, 'R0021');
});

test('기한 변경이 과거면 오는 코드는 그대로다', () => {
  assert.equal(RESULT_CODES.RESERVATION_HOLD_INVALID_EXPIRY, 'R0011');
});
