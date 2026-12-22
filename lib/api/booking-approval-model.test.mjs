import assert from 'node:assert/strict';
import test from 'node:test';
import { frozen } from '../../scripts/test/converter-checks.mjs';
import { toBookingSetting } from './booking-approval-model.ts';

// 이름과 날짜는 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

// 설계 변경 2: 승인은 건별이 되고 승인 결과(toBookingApprovalResponse)의 테스트는 확정 결과로 옮겼다(booking-confirm-model.test.mjs).

// ── 기본 유지 기간

test('toBookingSetting: 만료 없음이면 일수 칸이 없다', () => {
  for (const defaultHoldDays of [undefined, null, 7]) {
    const raw = defaultHoldDays === undefined ? { noExpiry: true } : { noExpiry: true, defaultHoldDays };
    assert.deepEqual(toBookingSetting(frozen(raw)), { noExpiry: true }, JSON.stringify(raw));
  }
});

test('toBookingSetting: 일수가 있으면 그대로 옮긴다', () => {
  for (const defaultHoldDays of [1, 7, 365]) {
    assert.deepEqual(toBookingSetting(frozen({ noExpiry: false, defaultHoldDays })), { noExpiry: false, defaultHoldDays });
  }
});

test('toBookingSetting: 계약에 없는 칸은 버린다', () => {
  const raw = { noExpiry: false, defaultHoldDays: 7, updatedBy: uuid(3), updatedAt: '2030-06-15T10:00:00+09:00' };
  assert.deepEqual(toBookingSetting(frozen(raw)), { noExpiry: false, defaultHoldDays: 7 });
});

test('toBookingSetting: 만료 없음 여부가 없거나 참·거짓이 아니면 던진다', () => {
  // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
  assert.deepEqual(toBookingSetting({ noExpiry: false, defaultHoldDays: 7 }), { noExpiry: false, defaultHoldDays: 7 });
  for (const noExpiry of [undefined, null, 'true', 'false', 0, 1]) {
    assert.throws(() => toBookingSetting({ noExpiry, defaultHoldDays: 7 }), `noExpiry=${JSON.stringify(noExpiry)}`);
  }
  for (const raw of [null, undefined, '글자', 1, []]) {
    assert.throws(() => toBookingSetting(raw), `응답 ${JSON.stringify(raw)}`);
  }
});

test('toBookingSetting: 만료가 있는데 일수가 없거나 숫자가 아니면 던진다', () => {
  assert.deepEqual(toBookingSetting({ noExpiry: true }), { noExpiry: true });
  assert.throws(() => toBookingSetting({ noExpiry: false }));
  for (const defaultHoldDays of [null, '7', '']) {
    assert.throws(() => toBookingSetting({ noExpiry: false, defaultHoldDays }), JSON.stringify(defaultHoldDays));
  }
});
