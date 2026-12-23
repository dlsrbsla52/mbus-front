import assert from 'node:assert/strict';
import test from 'node:test';
import { toHoldChangeRequest, validateHoldChange } from './hold.ts';

// 설계 변경 4·8장: 기한 연장은 기한 변경이 된다. 앞당기기·미루기·만료 없음, 과거는 거절. 지어낸 ID만 쓴다.
const at = (value) => new Date(value);
const NOW = at('2030-06-10T09:00:20+09:00');
const ids = (...values) => values.map((bookingId) => ({ bookingId }));
const form = (overrides = {}) => ({ noExpiry: false, holdExpiresAt: '2030-06-20T18:00', ...overrides });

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

// ─── 검사 ────────────────────────────────────────────────────────────────────

test('지금보다 뒤면 앞당기기든 미루기든 된다', () => {
  // 고른 부킹의 만료 일시를 받지 않는다. 지금과만 비교한다.
  for (const holdExpiresAt of ['2030-06-10T09:01', '2030-06-12T00:00', '2031-06-10T09:00']) {
    assert.equal(validateHoldChange(form({ holdExpiresAt }), NOW), null, holdExpiresAt);
  }
});

test('지금 이하이면 오류다(과거 거절)', () => {
  // 지금은 09:00:20이라 09:00:00은 과거다.
  for (const holdExpiresAt of ['2030-06-10T09:00', '2030-06-10T08:59', '2030-06-09T23:59', '2029-12-31T00:00']) {
    assertMessage(validateHoldChange(form({ holdExpiresAt }), NOW), holdExpiresAt);
  }
});

test('한국 시간으로 비교한다', () => {
  // 지금은 UTC로 6월 10일 00:30, 한국 시간으로 09:30이다.
  const now = at('2030-06-10T00:30:00Z');
  inEachTimeZone((zone) => {
    assertMessage(validateHoldChange(form({ holdExpiresAt: '2030-06-10T09:30' }), now), `${zone} 같음`);
    assert.equal(validateHoldChange(form({ holdExpiresAt: '2030-06-10T09:31' }), now), null, `${zone} 뒤`);
  });
});

test('일시 칸이 비었거나 달력에 없는 날짜면 오류다', () => {
  for (const holdExpiresAt of ['', '2030-02-30T10:00', '2030-13-01T10:00', 'abc']) {
    assertMessage(validateHoldChange(form({ holdExpiresAt }), NOW), JSON.stringify(holdExpiresAt));
  }
});

test('만료 없음이면 일시 칸을 보지 않는다', () => {
  for (const holdExpiresAt of ['', 'abc', '2020-01-01T00:00', '2030-06-20T18:00']) {
    assert.equal(validateHoldChange(form({ noExpiry: true, holdExpiresAt }), NOW), null, JSON.stringify(holdExpiresAt));
  }
});

// ─── 요청 본문 ───────────────────────────────────────────────────────────────

test('일시를 고르면 만료 없음을 끄고 한국 시간 일시를 보낸다', () => {
  inEachTimeZone((zone) => {
    assert.deepEqual(
      toHoldChangeRequest(ids('b2', 'b1', 'b3'), form({ holdExpiresAt: '2030-06-20T18:05' })),
      { bookingIds: ['b2', 'b1', 'b3'], noExpiry: false, holdExpiresAt: '2030-06-20T18:05:00+09:00' },
      zone,
    );
  });
});

test('만료 없음이면 일시 칸을 만들지 않는다', () => {
  for (const holdExpiresAt of ['', '2030-06-20T18:05']) {
    const request = toHoldChangeRequest(ids('b1', 'b2'), form({ noExpiry: true, holdExpiresAt }));
    assert.deepEqual(request, { bookingIds: ['b1', 'b2'], noExpiry: true });
    assert.equal(Object.hasOwn(request, 'holdExpiresAt'), false);
  }
});

test('만료 없음이 아닌데 일시가 비었거나 날짜가 아니면 보내지 않고 던진다', () => {
  // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
  assert.equal(toHoldChangeRequest(ids('b1'), form()).holdExpiresAt, '2030-06-20T18:00:00+09:00');
  for (const holdExpiresAt of ['', '2030-02-30T10:00', 'abc']) {
    assert.throws(() => toHoldChangeRequest(ids('b1'), form({ holdExpiresAt })), JSON.stringify(holdExpiresAt));
  }
});

test('요청을 만들어도 받은 값은 바뀌지 않는다', () => {
  const bookings = Object.freeze(ids('b1', 'b2').map(Object.freeze));
  const values = Object.freeze(form());
  toHoldChangeRequest(bookings, values);
  assert.deepEqual(bookings, ids('b1', 'b2'));
  assert.deepEqual(values, form());
});
