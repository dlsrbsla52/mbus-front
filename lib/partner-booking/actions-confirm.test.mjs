import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONFIRM_ADMIN_ACTION_LABEL,
  actionBlockedReason,
  availableActions,
  confirmActionBlockedReason,
  toApproveRequest,
  validateReason,
} from './actions.ts';
import { withoutUnavailable } from './selection.ts';

// 설계 변경 2(확정 단계) 7장: 확정은 가부킹 완료만, 확정 정보 수정과 되돌리기는 확정만 받는다.
// 확정과 확정 정보 수정은 같은 회사끼리, 되돌리기와 승인은 건별이라 회사가 섞여도 된다. 지어낸 값만 쓴다.
const booking = (bookingId, status, agencyId = 'agency-1') => ({
  bookingId,
  bookingGroupId: 'group-1',
  stopId: `stop-${bookingId}`,
  stopName: `테스트 정류장 ${bookingId}`,
  status,
  desiredStartDate: '2030-07-01',
  advertiserName: '테스트병원',
  requesterName: '테스트직원',
  createdAt: '2030-06-01T10:00:00+09:00',
  agencyId,
  agencyName: `테스트파트너 ${agencyId}`,
  requesterId: 'member-1',
  standardStopId: '900000001',
});

const many = (count, status, agencyId = 'agency-1', prefix = 'b') =>
  Array.from({ length: count }, (_, i) => booking(`${prefix}${i + 1}`, status, agencyId));

const ENDED = ['REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'SOMETHING_NEW'];

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

// ─── 이름표 ──────────────────────────────────────────────────────────────────

test('확정 단계 동작 이름표', () => {
  assert.deepEqual(CONFIRM_ADMIN_ACTION_LABEL, {
    CONFIRM: '확정',
    UPDATE_CONFIRM: '확정 정보 수정',
    REVERT_CONFIRM: '확정 되돌리기',
  });
});

// ─── 상태마다 켜지는 버튼 ────────────────────────────────────────────────────

test('확정은 가부킹 완료에서만, 확정 정보 수정과 되돌리기는 확정에서만 켜진다', () => {
  for (const status of ['PENDING', 'APPROVED', 'CONFIRMED', ...ENDED]) {
    const actions = availableActions(status);
    assert.equal(actions.includes('CONFIRM'), status === 'APPROVED', `${status} 확정`);
    assert.equal(actions.includes('UPDATE_CONFIRM'), status === 'CONFIRMED', `${status} 확정 정보 수정`);
    assert.equal(actions.includes('REVERT_CONFIRM'), status === 'CONFIRMED', `${status} 되돌리기`);
  }
});

test('확정된 부킹은 기한 변경과 가부킹 취소를 할 수 없다', () => {
  assert.equal(availableActions('CONFIRMED').includes('EXTEND'), false);
  assert.equal(availableActions('CONFIRMED').includes('CANCEL_APPROVAL'), false);
  assertMessage(actionBlockedReason('EXTEND', [booking('c1', 'CONFIRMED')]));
  assertMessage(actionBlockedReason('CANCEL_APPROVAL', [booking('c1', 'CONFIRMED')]));
  assertMessage(actionBlockedReason('EXTEND', [...many(2, 'APPROVED'), booking('c1', 'CONFIRMED')]), '섞임');
});

test('확정은 할 수 있는 동작이 있어 고른 것에서 빠지지 않는다', () => {
  const selection = new Map([booking('b1', 'CONFIRMED'), booking('b2', 'EXPIRED'), booking('b3', 'APPROVED')].map((b) => [b.bookingId, b]));
  assert.deepEqual([...withoutUnavailable(selection).keys()], ['b1', 'b3']);
});

// ─── 확정 ────────────────────────────────────────────────────────────────────

test('같은 회사의 가부킹 완료면 몇 건이든 확정할 수 있다', () => {
  assert.equal(confirmActionBlockedReason('CONFIRM', many(1, 'APPROVED')), null);
  assert.equal(confirmActionBlockedReason('CONFIRM', many(100, 'APPROVED', 'agency-2')), null);
});

test('회사가 다른 가부킹 완료를 함께 고르면 확정을 막고 이유를 준다', () => {
  const mixed = [...many(2, 'APPROVED', 'agency-1'), booking('other', 'APPROVED', 'agency-2')];
  assertMessage(confirmActionBlockedReason('CONFIRM', mixed), '맨 뒤');
  assertMessage(confirmActionBlockedReason('CONFIRM', [...mixed].reverse()), '맨 앞');
});

test('가부킹 완료가 아닌 부킹이 한 건이라도 섞이면 확정할 수 없다', () => {
  for (const status of ['PENDING', 'CONFIRMED', ...ENDED]) {
    assertMessage(confirmActionBlockedReason('CONFIRM', [booking('odd', status)]), `${status} 하나`);
    assertMessage(confirmActionBlockedReason('CONFIRM', [booking('odd', status), ...many(3, 'APPROVED')]), `${status} 맨 앞`);
    assertMessage(confirmActionBlockedReason('CONFIRM', [...many(3, 'APPROVED'), booking('odd', status)]), `${status} 맨 뒤`);
  }
});

test('확정은 하나 이상 100건까지다', () => {
  assertMessage(confirmActionBlockedReason('CONFIRM', []));
  assert.equal(confirmActionBlockedReason('CONFIRM', many(100, 'APPROVED')), null);
  assertMessage(confirmActionBlockedReason('CONFIRM', many(101, 'APPROVED')));
});

// ─── 확정 되돌리기 ───────────────────────────────────────────────────────────

test('확정 되돌리기는 회사가 섞여도 된다', () => {
  const mixed = [...many(2, 'CONFIRMED', 'agency-1'), ...many(2, 'CONFIRMED', 'agency-2', 'c')];
  assert.equal(confirmActionBlockedReason('REVERT_CONFIRM', mixed), null);
});

test('확정이 아닌 부킹이 한 건이라도 섞이면 되돌릴 수 없다', () => {
  for (const status of ['PENDING', 'APPROVED', ...ENDED]) {
    assertMessage(confirmActionBlockedReason('REVERT_CONFIRM', [booking('odd', status)]), `${status} 하나`);
    assertMessage(confirmActionBlockedReason('REVERT_CONFIRM', [...many(2, 'CONFIRMED'), booking('odd', status)]), `${status} 섞임`);
  }
});

test('확정 되돌리기는 하나 이상 100건까지다', () => {
  assertMessage(confirmActionBlockedReason('REVERT_CONFIRM', []));
  assert.equal(confirmActionBlockedReason('REVERT_CONFIRM', many(100, 'CONFIRMED')), null);
  assertMessage(confirmActionBlockedReason('REVERT_CONFIRM', many(101, 'CONFIRMED')));
});

// ─── 사유 ────────────────────────────────────────────────────────────────────

test('확정 되돌리기는 사유가 필수이고 앞뒤 공백을 뺀 500자까지다', () => {
  for (const reason of ['', '   ', '\n\t ']) assertMessage(validateReason('REVERT_CONFIRM', reason), JSON.stringify(reason));
  assert.equal(validateReason('REVERT_CONFIRM', '가'), null);
  assert.equal(validateReason('REVERT_CONFIRM', '가'.repeat(500)), null);
  assert.equal(validateReason('REVERT_CONFIRM', `  ${'가'.repeat(500)}\n`), null);
  assertMessage(validateReason('REVERT_CONFIRM', '가'.repeat(501)));
});

test('확정과 확정 정보 수정은 사유를 보지 않는다', () => {
  for (const action of ['CONFIRM', 'UPDATE_CONFIRM']) {
    assert.equal(validateReason(action, ''), null, action);
    assert.equal(validateReason(action, '가'.repeat(501)), null, action);
  }
});

// ─── 승인 요청(건별) ─────────────────────────────────────────────────────────

test('승인 요청: 부킹 순서를 지키고 사유는 앞뒤 공백을 뺀다', () => {
  const bookings = [booking('b3', 'PENDING'), booking('b1', 'PENDING', 'agency-2'), booking('b2', 'PENDING')];
  assert.deepEqual(toApproveRequest(bookings, '  테스트 사유 \n'), { bookingIds: ['b3', 'b1', 'b2'], reason: '테스트 사유' });
});

test('승인 요청: 사유가 비었거나 공백뿐이면 사유 칸을 만들지 않는다', () => {
  for (const reason of ['', '  \n ']) {
    const request = toApproveRequest([booking('b1', 'PENDING')], reason);
    assert.deepEqual(request, { bookingIds: ['b1'] }, JSON.stringify(reason));
    assert.equal(Object.hasOwn(request, 'reason'), false, JSON.stringify(reason));
  }
});

test('승인 요청을 만들어도 받은 목록은 바뀌지 않는다', () => {
  const bookings = Object.freeze([Object.freeze(booking('b1', 'PENDING')), Object.freeze(booking('b2', 'PENDING'))]);
  assert.deepEqual(toApproveRequest(bookings, '').bookingIds, ['b1', 'b2']);
  assert.equal(bookings.length, 2);
});
