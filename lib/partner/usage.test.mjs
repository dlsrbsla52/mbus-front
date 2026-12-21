import assert from 'node:assert/strict';
import test from 'node:test';
import { bookingUsage } from './usage.ts';

const usage = (bookingLimit, bookingCount) => bookingUsage(Object.freeze({ bookingLimit, bookingCount }));

test('한도에서 사용 수를 뺀 만큼 더 신청할 수 있다', () => {
  assert.deepEqual(usage(200, 0), { count: 0, limit: 200, remaining: 200, full: false });
  assert.deepEqual(usage(200, 12), { count: 12, limit: 200, remaining: 188, full: false });
});

test('한도 바로 앞은 한 곳이 남고, 한도와 같으면 찼다', () => {
  assert.deepEqual(usage(200, 199), { count: 199, limit: 200, remaining: 1, full: false });
  assert.deepEqual(usage(200, 200), { count: 200, limit: 200, remaining: 0, full: true });
});

test('사용 수가 한도를 넘어도 남은 수는 0보다 작아지지 않는다', () => {
  assert.deepEqual(usage(200, 201), { count: 201, limit: 200, remaining: 0, full: true });
});

test('한도가 0이면 하나도 신청할 수 없다', () => {
  assert.deepEqual(usage(0, 0), { count: 0, limit: 0, remaining: 0, full: true });
});
