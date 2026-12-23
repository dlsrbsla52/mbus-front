import assert from 'node:assert/strict';
import test from 'node:test';
import { stopsOfPeriod } from './stop-list.ts';

// 설계 변경 2 9장: 정류장 상태는 개월 수에 따라서도 다르다. 다른 기간으로 받은 목록으로 정류장을 고르지 않는다.
const page = Object.freeze({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
const PERIOD = { startDate: '2030-07-01', contractMonths: 6 };

test('같은 희망 시작일과 개월 수로 받은 목록은 그대로 쓴다', () => {
  assert.equal(stopsOfPeriod({ ...PERIOD, page }, { ...PERIOD }), page);
  assert.equal(stopsOfPeriod({ startDate: '2030-07-01', page }, { startDate: '2030-07-01' }), page);
});

test('희망 시작일이나 개월 수가 다른 목록은 쓰지 않는다', () => {
  assert.equal(stopsOfPeriod({ ...PERIOD, page }, { ...PERIOD, startDate: '2030-07-02' }), undefined);
  assert.equal(stopsOfPeriod({ ...PERIOD, page }, { ...PERIOD, contractMonths: 12 }), undefined);
});

test('개월 수가 없는 목록과 있는 목록은 서로 쓰지 않는다', () => {
  assert.equal(stopsOfPeriod({ startDate: '2030-07-01', page }, PERIOD), undefined);
  assert.equal(stopsOfPeriod({ ...PERIOD, page }, { startDate: '2030-07-01' }), undefined);
});

test('아직 받은 목록이 없으면 없다', () => {
  assert.equal(stopsOfPeriod(undefined, PERIOD), undefined);
});
