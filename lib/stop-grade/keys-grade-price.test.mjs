import assert from 'node:assert/strict';
import test from 'node:test';
import { PARTNER_BOOKING_KEY_ROOT, partnerBookingKeys } from '../partner-booking/keys.ts';
import { STOP_GRADE_KEY_ROOT, isGradePriceKey, isStopGradeKey, stopGradeKeys } from './keys.ts';

// 설계 변경 2: 등급별 단가 목록 키와, 등록·삭제 뒤 다시 읽을 키.
test('등급별 단가 키는 늘 같고 등급표 화면의 다른 키와 종류가 다르다', () => {
  const key = stopGradeKeys.gradePrices();
  assert.deepEqual(stopGradeKeys.gradePrices(), key);
  assert.equal(key[0], STOP_GRADE_KEY_ROOT);
  assert.equal(key.every((part) => typeof part === 'string' || typeof part === 'number'), true, JSON.stringify(key));
  for (const other of [stopGradeKeys.tables(), stopGradeKeys.report('table-1'), stopGradeKeys.managedStops({})]) {
    assert.notEqual(key[1], other[1], JSON.stringify(other));
  }
  assert.equal(isStopGradeKey(key), true);
});

test('단가를 등록하거나 지우면 단가 목록만 다시 읽는다', () => {
  assert.equal(isGradePriceKey(stopGradeKeys.gradePrices()), true);
  for (const key of [
    stopGradeKeys.tables(),
    stopGradeKeys.report('table-1'),
    stopGradeKeys.managedStops({ grade: 'SA' }),
    partnerBookingKeys.list({}),
    partnerBookingKeys.detail('booking-1'),
    [PARTNER_BOOKING_KEY_ROOT, 'grade-prices'],
    STOP_GRADE_KEY_ROOT,
    '',
    null,
    undefined,
    [],
    {},
  ]) {
    assert.equal(isGradePriceKey(key), false, JSON.stringify(key));
  }
});
