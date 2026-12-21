import assert from 'node:assert/strict';
import test from 'node:test';
import { formatKstDateTime } from './date-serializer.ts';

test('일시를 한국 시간으로 분까지 보여 준다', () => {
  assert.equal(formatKstDateTime('2030-06-15T09:05:00+09:00'), '2030-06-15 09:05');
  assert.equal(formatKstDateTime('2030-06-15T23:59:00+09:00'), '2030-06-15 23:59');
  // 초는 올리지 않고 버린다.
  assert.equal(formatKstDateTime('2030-06-15T09:05:59.999+09:00'), '2030-06-15 09:05');
});

test('다른 오프셋으로 와도 한국 시간으로 바꾼다', () => {
  assert.equal(formatKstDateTime('2030-06-15T00:05:00Z'), '2030-06-15 09:05');
  assert.equal(formatKstDateTime('2030-06-14T19:05:00-05:00'), '2030-06-15 09:05');
});

test('자정은 다음 날 00:00이다', () => {
  assert.equal(formatKstDateTime('2030-06-15T14:59:59Z'), '2030-06-15 23:59');
  assert.equal(formatKstDateTime('2030-06-15T15:00:00Z'), '2030-06-16 00:00');
  assert.equal(formatKstDateTime('2030-12-31T15:00:00Z'), '2031-01-01 00:00');
});

test('브라우저 시간대와 상관없다', () => {
  const original = process.env.TZ;
  try {
    for (const zone of ['UTC', 'America/New_York', 'Pacific/Auckland', 'Asia/Seoul']) {
      process.env.TZ = zone;
      assert.equal(formatKstDateTime('2030-06-15T15:00:00Z'), '2030-06-16 00:00', zone);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('없거나 날짜가 아니면 —를 보여 준다', () => {
  for (const value of [null, undefined, '', '   ', '날짜 아님', '2030-13-45T00:00:00+09:00']) {
    assert.equal(formatKstDateTime(value), '—', JSON.stringify(value));
  }
});
