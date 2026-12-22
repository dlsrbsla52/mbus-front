import assert from 'node:assert/strict';
import test from 'node:test';
import { stopsOfDate } from './stop-list.ts';

const page = Object.freeze({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });

test('같은 희망 시작일로 받은 목록은 그대로 쓴다', () => {
  assert.equal(stopsOfDate({ startDate: '2030-07-01', page }, '2030-07-01'), page);
});

test('다른 희망 시작일로 받은 목록은 쓰지 않는다', () => {
  assert.equal(stopsOfDate({ startDate: '2030-07-01', page }, '2030-07-02'), undefined);
  assert.equal(stopsOfDate({ startDate: '2030-07-02', page }, '2030-07-01'), undefined);
});

test('아직 받은 목록이 없으면 없다', () => {
  assert.equal(stopsOfDate(undefined, '2030-07-01'), undefined);
});
