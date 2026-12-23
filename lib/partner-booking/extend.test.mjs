import assert from 'node:assert/strict';
import test from 'node:test';
import { holdExpiresAtFromInput, latestHoldExpiresAt, minExtendInput, validateExtendAt } from './extend.ts';

const holds = (...values) => values.map((holdExpiresAt) => (holdExpiresAt === undefined ? {} : { holdExpiresAt }));
const at = (value) => new Date(value);

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

/** 브라우저 시간대를 바꿔 가며 확인한다. */
const inEachTimeZone = (run) => {
  const before = process.env.TZ;
  try {
    for (const zone of ['Asia/Seoul', 'UTC', 'America/New_York']) {
      process.env.TZ = zone;
      run(zone);
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
};

// ─── 가장 늦은 만료 일시 ─────────────────────────────────────────────────────

test('가장 늦은 만료 일시를 받은 글자 그대로 돌려준다', () => {
  assert.equal(
    latestHoldExpiresAt(holds('2030-06-15T14:00:00+09:00', '2030-06-17T09:00:00+09:00', '2030-06-16T23:59:59+09:00')),
    '2030-06-17T09:00:00+09:00',
  );
});

test('시간대 표기가 섞여 있으면 글자가 아니라 시각으로 비교한다', () => {
  // 05:30Z는 한국 시간 14:30이라 14:00보다 늦지만, 글자로는 앞선다.
  assert.equal(
    latestHoldExpiresAt(holds('2030-06-15T14:00:00+09:00', '2030-06-15T05:30:00Z')),
    '2030-06-15T05:30:00Z',
  );
  // 23:00Z(15일)는 한국 시간 16일 08:00이라 16일 09:00보다 이르다.
  assert.equal(
    latestHoldExpiresAt(holds('2030-06-15T23:00:00Z', '2030-06-16T09:00:00+09:00')),
    '2030-06-16T09:00:00+09:00',
  );
});

test('만료 일시가 없는 부킹은 건너뛰고, 하나도 없으면 null이다', () => {
  assert.equal(latestHoldExpiresAt(holds(undefined, '2030-06-15T14:00:00+09:00', undefined)), '2030-06-15T14:00:00+09:00');
  assert.equal(latestHoldExpiresAt(holds(undefined, undefined)), null);
  assert.equal(latestHoldExpiresAt([]), null);
});

// ─── 칸의 값 ─────────────────────────────────────────────────────────────────

test('칸의 값을 한국 시간 일시로 바꾼다', () => {
  inEachTimeZone((zone) => {
    assert.equal(holdExpiresAtFromInput('2030-06-20T14:05'), '2030-06-20T14:05:00+09:00', zone);
    assert.equal(holdExpiresAtFromInput('2030-12-31T23:59'), '2030-12-31T23:59:00+09:00', zone);
    assert.equal(holdExpiresAtFromInput('2030-01-01T00:00'), '2030-01-01T00:00:00+09:00', zone);
  });
});

test('비었거나 달력에 없는 날짜면 null이다', () => {
  assert.equal(holdExpiresAtFromInput('2032-02-29T10:00'), '2032-02-29T10:00:00+09:00');
  for (const value of ['', '2031-02-29T10:00', '2030-02-30T10:00', '2030-04-31T10:00', '2030-13-01T10:00', 'abc']) {
    assert.equal(holdExpiresAtFromInput(value), null, JSON.stringify(value));
  }
});

// ─── 고를 수 있는 가장 이른 값 ───────────────────────────────────────────────

test('만료 일시가 지금보다 뒤여도 지금의 다음 분부터 고를 수 있다(앞당기기)', () => {
  const later = holds('2030-06-15T14:05:00+09:00');
  inEachTimeZone((zone) => {
    assert.equal(minExtendInput(later, at('2030-06-10T09:00:00+09:00')), '2030-06-10T09:01', zone);
    assert.equal(minExtendInput(later, at('2030-06-10T09:00:30+09:00')), '2030-06-10T09:01', zone);
    assert.equal(minExtendInput(later, at('2030-06-10T09:00:59.999+09:00')), '2030-06-10T09:01', zone);
    assert.equal(
      minExtendInput(
        holds('2030-06-15T14:05:00+09:00', '2030-06-15T05:30:00Z', undefined),
        at('2030-06-10T09:00:00+09:00'),
      ),
      '2030-06-10T09:01',
      zone,
    );
  });
});

test('만료 일시가 지났거나 없으면 지금의 다음 분부터 고를 수 있다', () => {
  // 한국 시간 6월 15일 08:30:10. UTC로는 아직 14일이다.
  const now = at('2030-06-14T23:30:10Z');
  inEachTimeZone((zone) => {
    assert.equal(minExtendInput(holds('2030-06-15T08:00:00+09:00'), now), '2030-06-15T08:31', zone);
    assert.equal(minExtendInput(holds(undefined), now), '2030-06-15T08:31', zone);
    assert.equal(minExtendInput([], now), '2030-06-15T08:31', zone);
  });
});

test('다음 분이 자정이면 다음 날 00:00이다', () => {
  const later = holds('2031-03-01T09:00:00+09:00');
  inEachTimeZone((zone) => {
    assert.equal(minExtendInput(later, at('2030-06-30T23:59:00+09:00')), '2030-07-01T00:00', zone);
    assert.equal(minExtendInput(later, at('2030-12-31T23:59:59+09:00')), '2031-01-01T00:00', zone);
    assert.equal(minExtendInput(later, at('2030-06-15T00:00:00+09:00')), '2030-06-15T00:01', zone);
  });
});

// ─── 연장 일시 오류 ──────────────────────────────────────────────────────────

test('기한은 지금 만료 일시보다 앞(앞당기기), 같음, 뒤(미루기) 모두 고를 수 있다', () => {
  const now = at('2030-06-10T09:00:00+09:00');
  const bookings = holds('2030-06-15T14:05:00+09:00');
  assert.equal(validateExtendAt(bookings, '2030-06-10T09:00:01+09:00', now), null, '지금 바로 뒤');
  assert.equal(validateExtendAt(bookings, '2030-06-15T14:04:59+09:00', now), null, '앞');
  assert.equal(validateExtendAt(bookings, '2030-06-15T14:05:00+09:00', now), null, '같음');
  assert.equal(validateExtendAt(bookings, '2030-06-15T14:05:01+09:00', now), null, '뒤');
});

test('여러 건이면 만료 일시가 서로 달라도 지금보다 뒤면 된다', () => {
  const now = at('2030-06-10T09:00:00+09:00');
  const bookings = holds('2030-06-15T14:00:00+09:00', undefined, '2030-06-18T14:00:00+09:00', '2030-06-16T14:00:00+09:00');
  for (const value of ['2030-06-10T09:01:00+09:00', '2030-06-17T14:00:00+09:00', '2030-06-18T14:00:00+09:00', '2030-06-18T14:01:00+09:00']) {
    assert.equal(validateExtendAt(bookings, value, now), null, value);
  }
});

test('시간대 표기가 달라도 지금과 시각으로 비교한다', () => {
  // 지금은 05:30Z = 한국 시간 14:30. 만료 일시는 그보다 한참 뒤다.
  const now = at('2030-06-15T05:30:00Z');
  const bookings = holds('2030-06-20T10:00:00+09:00');
  assertMessage(validateExtendAt(bookings, '2030-06-15T14:00:00+09:00', now), '앞');
  assertMessage(validateExtendAt(bookings, '2030-06-15T14:30:00+09:00', now), '같음');
  assert.equal(validateExtendAt(bookings, '2030-06-15T14:31:00+09:00', now), null, '뒤');
});

test('만료 일시가 이미 지났어도 연장 일시는 지금보다 뒤여야 한다', () => {
  const now = at('2030-06-15T14:05:00+09:00');
  for (const bookings of [holds('2030-06-15T10:00:00+09:00'), holds(undefined)]) {
    assertMessage(validateExtendAt(bookings, '2030-06-15T14:04:59+09:00', now), '앞');
    assertMessage(validateExtendAt(bookings, '2030-06-15T14:05:00+09:00', now), '같음');
    assert.equal(validateExtendAt(bookings, '2030-06-15T14:05:01+09:00', now), null, '뒤');
  }
});

test('날짜가 아니면 오류다', () => {
  const now = at('2030-06-10T09:00:00+09:00');
  for (const value of ['', 'abc']) {
    assertMessage(validateExtendAt(holds('2030-06-15T14:05:00+09:00'), value, now), JSON.stringify(value));
  }
});

test('칸에서 고를 수 있는 가장 이른 값은 연장 일시 검사를 통과한다', () => {
  const now = at('2030-06-10T09:00:20+09:00');
  for (const bookings of [holds('2030-06-15T14:05:00+09:00'), holds('2030-06-15T05:05:40Z'), holds('2030-06-01T00:00:00+09:00'), []]) {
    const earliest = holdExpiresAtFromInput(minExtendInput(bookings, now));
    assert.equal(validateExtendAt(bookings, earliest, now), null, JSON.stringify(bookings));
  }
});
