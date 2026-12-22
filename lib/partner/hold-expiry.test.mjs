import assert from 'node:assert/strict';
import test from 'node:test';
import { NO_EXPIRY_LABEL, holdExpiryText } from './hold-expiry.ts';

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

test('만료 없음 이름표', () => {
  assert.equal(NO_EXPIRY_LABEL, '만료 없음');
});

test('만료 일시가 있으면 한국 시간으로 보여 준다', () => {
  inEachTimeZone((zone) => {
    for (const status of ['PENDING', 'APPROVED', 'EXPIRED']) {
      assert.equal(holdExpiryText({ status, holdExpiresAt: '2030-06-22T10:00:00+09:00' }), '2030-06-22 10:00', `${zone} ${status}`);
      assert.equal(holdExpiryText({ status, holdExpiresAt: '2030-06-21T15:30:00Z' }), '2030-06-22 00:30', `${zone} ${status}`);
    }
  });
});

test('가부킹 신청·완료에 만료 일시가 없으면 만료 없음이다', () => {
  for (const status of ['PENDING', 'APPROVED']) {
    assert.equal(holdExpiryText({ status }), NO_EXPIRY_LABEL, status);
    assert.equal(holdExpiryText({ status, holdExpiresAt: undefined }), NO_EXPIRY_LABEL, status);
  }
});

test('끝난 부킹과 모르는 상태에 만료 일시가 없으면 만료 없음이라 하지 않는다', () => {
  for (const status of ['REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'NEW_STATUS']) {
    assert.equal(holdExpiryText({ status }), '—', status);
  }
});

test('만료 일시가 날짜가 아니면 만료 없음으로 보이지 않는다', () => {
  assert.equal(holdExpiryText({ status: 'APPROVED', holdExpiresAt: 'abc' }), '—');
});
