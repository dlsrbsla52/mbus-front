import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOOKING_ADMIN_ACTION_LABEL,
  BOOKING_REASON_MAX_LENGTH,
  MAX_PROCESS_BOOKINGS,
  actionBlockedReason,
  addGroupToSelection,
  availableActions,
  failedBookings,
  toggleBooking,
  validateReason,
} from './actions.ts';

// 지어낸 값만 쓴다.
const ACTIONS = ['APPROVE', 'REJECT', 'CANCEL_APPROVAL', 'EXTEND'];

const booking = (bookingId, status = 'PENDING', overrides = {}) => ({
  bookingId,
  bookingGroupId: 'group-1',
  stopId: `stop-${bookingId}`,
  arsNo: '90001',
  stopName: `테스트 정류장 ${bookingId}`,
  status,
  desiredStartDate: '2030-07-01',
  requesterName: '테스트직원',
  createdAt: '2030-06-01T10:00:00+09:00',
  agencyId: 'agency-1',
  agencyName: '테스트파트너',
  requesterId: 'member-1',
  standardStopId: '900000001',
  ...overrides,
});

const bookings = (count, status) => Array.from({ length: count }, (_, i) => booking(`b${i + 1}`, status));
const selectionOf = (...items) => new Map(items.map((item) => [item.bookingId, item]));
const response = (...results) => ({
  successCount: results.filter((result) => result.success).length,
  failureCount: results.filter((result) => !result.success).length,
  results,
});

/** 문구의 글자는 보지 않고, 비어 있지 않은 글자인지만 본다. */
const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

// ─── 상수 ────────────────────────────────────────────────────────────────────

test('동작 이름표와 한도는 정한 값이다', () => {
  assert.deepEqual(BOOKING_ADMIN_ACTION_LABEL, {
    APPROVE: '승인',
    REJECT: '반려',
    CANCEL_APPROVAL: '가부킹 취소',
    EXTEND: '기한 변경',
  });
  assert.equal(MAX_PROCESS_BOOKINGS, 100);
  assert.equal(BOOKING_REASON_MAX_LENGTH, 500);
});

// ─── 상태별 동작 ─────────────────────────────────────────────────────────────

// 설계 변경 2: 가부킹 완료에서 확정을, 확정에서 확정 정보 수정과 되돌리기를 한다.
test('가부킹 신청은 승인·반려·기한 변경, 가부킹 완료는 확정·가부킹 취소·기한 변경, 확정은 확정 정보 수정·되돌리기만 할 수 있다', () => {
  assert.deepEqual(availableActions('PENDING'), ['APPROVE', 'REJECT', 'EXTEND']);
  assert.deepEqual(availableActions('APPROVED'), ['CONFIRM', 'CANCEL_APPROVAL', 'EXTEND']);
  assert.deepEqual(availableActions('CONFIRMED'), ['UPDATE_CONFIRM', 'REVERT_CONFIRM']);
});

test('끝난 상태와 모르는 상태에는 할 수 있는 동작이 없다', () => {
  for (const status of ['REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'SOMETHING_NEW']) {
    assert.deepEqual(availableActions(status), [], status);
  }
});

test('동작에 맞는 상태만 골랐으면 막는 이유가 없다', () => {
  assert.equal(actionBlockedReason('APPROVE', bookings(3, 'PENDING')), null);
  assert.equal(actionBlockedReason('REJECT', bookings(3, 'PENDING')), null);
  assert.equal(actionBlockedReason('CANCEL_APPROVAL', bookings(3, 'APPROVED')), null);
  assert.equal(actionBlockedReason('EXTEND', bookings(3, 'APPROVED')), null);
});

test('동작에 맞지 않는 상태만 골랐으면 이유를 준다', () => {
  assertMessage(actionBlockedReason('APPROVE', bookings(1, 'APPROVED')));
  assertMessage(actionBlockedReason('REJECT', bookings(1, 'APPROVED')));
  assertMessage(actionBlockedReason('CANCEL_APPROVAL', bookings(1, 'PENDING')));
  for (const action of ACTIONS) {
    for (const status of ['REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'SOMETHING_NEW']) {
      assertMessage(actionBlockedReason(action, bookings(1, status)), `${action} ${status}`);
    }
  }
});

test('맞지 않는 상태가 한 건이라도 섞이면 어느 자리에 있든 이유를 준다', () => {
  const pending = bookings(5, 'PENDING');
  const approved = bookings(5, 'APPROVED');
  const oddPending = booking('odd', 'PENDING');
  const oddApproved = booking('odd', 'APPROVED');
  for (const action of ['APPROVE', 'REJECT']) {
    assertMessage(actionBlockedReason(action, [oddApproved, ...pending]), `${action} 맨 앞`);
    assertMessage(actionBlockedReason(action, [...pending, oddApproved]), `${action} 맨 뒤`);
  }
  assertMessage(actionBlockedReason('CANCEL_APPROVAL', [oddPending, ...approved]), 'CANCEL_APPROVAL 맨 앞');
  assertMessage(actionBlockedReason('CANCEL_APPROVAL', [...approved, oddPending]), 'CANCEL_APPROVAL 맨 뒤');
  // 기한 변경은 신청과 완료 모두 되므로 끝난 상태가 섞인 것으로 본다.
  const oddEnded = booking('odd', 'EXPIRED');
  assertMessage(actionBlockedReason('EXTEND', [oddEnded, ...pending, ...approved]), 'EXTEND 맨 앞');
  assertMessage(actionBlockedReason('EXTEND', [...pending, ...approved, oddEnded]), 'EXTEND 맨 뒤');
});

test('하나도 고르지 않았으면 이유를 준다', () => {
  for (const action of ACTIONS) assertMessage(actionBlockedReason(action, []), action);
});

test('한 번에 100건까지 처리하고 101건이면 이유를 준다', () => {
  assert.equal(actionBlockedReason('APPROVE', bookings(100, 'PENDING')), null);
  assertMessage(actionBlockedReason('APPROVE', bookings(101, 'PENDING')));
  assert.equal(actionBlockedReason('EXTEND', bookings(100, 'APPROVED')), null);
  assertMessage(actionBlockedReason('EXTEND', bookings(101, 'APPROVED')));
});

// ─── 고르기 ──────────────────────────────────────────────────────────────────

test('고르지 않은 부킹은 더하고, 고른 부킹은 뺀다', () => {
  const [first, second] = bookings(2);
  const added = toggleBooking(selectionOf(first), second);
  assert.deepEqual([...added], [['b1', first], ['b2', second]]);
  const removed = toggleBooking(added, first);
  assert.deepEqual([...removed], [['b2', second]]);
});

test('목록을 다시 읽어 값이 바뀐 부킹도 ID가 같으면 고른 것으로 보고 뺀다', () => {
  const selection = selectionOf(booking('b1', 'PENDING'));
  assert.equal(toggleBooking(selection, booking('b1', 'APPROVED')).size, 0);
});

test('고르거나 빼도 받은 선택은 바뀌지 않는다', () => {
  const [first, second] = bookings(2);
  const selection = selectionOf(first);
  toggleBooking(selection, second);
  toggleBooking(selection, first);
  assert.deepEqual([...selection], [['b1', first]]);
});

test('묶음으로 고르면 상태가 같은 부킹만 더한다', () => {
  const selected = booking('other', 'PENDING', { bookingGroupId: 'group-2' });
  const group = [
    booking('b1', 'PENDING'),
    booking('b2', 'APPROVED'),
    booking('b3', 'REJECTED'),
    booking('b4', 'PENDING'),
  ];
  const pending = addGroupToSelection(selectionOf(selected), group, 'PENDING');
  assert.deepEqual([...pending], [['other', selected], ['b1', group[0]], ['b4', group[3]]]);
  const approved = addGroupToSelection(new Map(), group, 'APPROVED');
  assert.deepEqual([...approved.keys()], ['b2']);
});

test('묶음에 이미 고른 부킹이 있으면 새 값으로 바꾸고 자리는 그대로 둔다', () => {
  const old = booking('b1', 'PENDING', { holdExpiresAt: '2030-06-20T10:00:00+09:00' });
  const next = booking('next', 'PENDING');
  const fresh = booking('b1', 'PENDING', { holdExpiresAt: '2030-06-30T10:00:00+09:00' });
  const added = booking('b2', 'PENDING');
  const result = addGroupToSelection(selectionOf(old, next), [added, fresh], 'PENDING');
  assert.deepEqual([...result.keys()], ['b1', 'next', 'b2']);
  assert.deepEqual(result.get('b1'), fresh);
});

test('묶음으로 골라도 받은 선택과 묶음은 바뀌지 않는다', () => {
  const old = booking('b1', 'PENDING');
  const selection = selectionOf(old);
  const group = [booking('b1', 'PENDING', { memo: '새 값' }), booking('b2', 'PENDING')];
  const groupBefore = structuredClone(group);
  addGroupToSelection(selection, group, 'PENDING');
  assert.deepEqual([...selection], [['b1', old]]);
  assert.deepEqual(group, groupBefore);
});

test('묶음에 맞는 부킹이 없으면 고른 것이 그대로다', () => {
  const selected = booking('b1', 'PENDING');
  assert.deepEqual([...addGroupToSelection(selectionOf(selected), [], 'PENDING')], [['b1', selected]]);
  assert.deepEqual(
    [...addGroupToSelection(selectionOf(selected), [booking('b2', 'EXPIRED')], 'PENDING')],
    [['b1', selected]],
  );
});

// ─── 사유 ────────────────────────────────────────────────────────────────────

test('반려와 확정 취소는 사유 없이 보낼 수 없다', () => {
  for (const action of ['REJECT', 'CANCEL_APPROVAL']) {
    for (const reason of ['', '   ', '\n\t ']) {
      assertMessage(validateReason(action, reason), `${action} ${JSON.stringify(reason)}`);
    }
    assert.equal(validateReason(action, '가'), null, action);
  }
});

test('사유는 500자까지 받고 501자는 거절한다', () => {
  for (const action of ['APPROVE', 'REJECT', 'CANCEL_APPROVAL']) {
    assert.equal(validateReason(action, '가'.repeat(499)), null, action);
    assert.equal(validateReason(action, '가'.repeat(500)), null, action);
    assertMessage(validateReason(action, '가'.repeat(501)), action);
  }
});

test('반려와 확정 취소의 글자 수는 앞뒤 공백을 빼고 센다', () => {
  for (const action of ['REJECT', 'CANCEL_APPROVAL']) {
    assert.equal(validateReason(action, `  ${'가'.repeat(500)}\n`), null, action);
    assertMessage(validateReason(action, `  ${'가'.repeat(501)}\n`), action);
  }
});

test('승인은 사유를 비워도 된다', () => {
  assert.equal(validateReason('APPROVE', ''), null);
  assert.equal(validateReason('APPROVE', '   '), null);
});

test('연장은 사유를 보지 않는다', () => {
  assert.equal(validateReason('EXTEND', ''), null);
  assert.equal(validateReason('EXTEND', '가'.repeat(501)), null);
});

// ─── 처리 결과 ───────────────────────────────────────────────────────────────

test('실패한 건만 응답 순서대로 정류장 이름과 서버가 준 이유를 보여 준다', () => {
  const sent = bookings(4);
  const result = failedBookings(
    sent,
    response(
      { bookingId: 'b4', success: false, errorCode: 'R0008', message: '더미 서버 문구 1' },
      { bookingId: 'b1', success: true },
      { bookingId: 'b3', success: true },
      { bookingId: 'b2', success: false, errorCode: 'R0015', message: '더미 서버 문구 2' },
    ),
  );
  assert.deepEqual(result, [
    { bookingId: 'b4', stopName: '테스트 정류장 b4', message: '더미 서버 문구 1' },
    { bookingId: 'b2', stopName: '테스트 정류장 b2', message: '더미 서버 문구 2' },
  ]);
});

test('회원 예약용 서버 문구는 그대로 보여 주지 않고 부킹용 문구로 바꾼다', () => {
  const serverMessage = '회원 예약용 더미 문구';
  for (const errorCode of ['R0004', 'R0006', 'R0014']) {
    const [failed] = failedBookings(
      bookings(1),
      response({ bookingId: 'b1', success: false, errorCode, message: serverMessage }),
    );
    assertMessage(failed.message, errorCode);
    assert.notEqual(failed.message, serverMessage, errorCode);
  }
});

test('서버가 이유를 주지 않아도 이유 자리가 비지 않는다', () => {
  const result = failedBookings(
    bookings(3),
    response(
      { bookingId: 'b1', success: false },
      { bookingId: 'b2', success: false, errorCode: 'R0008' },
      { bookingId: 'b3', success: false, errorCode: 'R0008', message: '' },
    ),
  );
  assert.equal(result.length, 3);
  for (const failed of result) assertMessage(failed.message, failed.bookingId);
});

test('보낸 목록에 없는 부킹이 실패로 오면 이름 자리에 부킹 ID를 쓴다', () => {
  const result = failedBookings(
    bookings(1),
    response({ bookingId: 'unknown-id', success: false, errorCode: 'R0017', message: '더미 서버 문구' }),
  );
  assert.deepEqual(result, [{ bookingId: 'unknown-id', stopName: 'unknown-id', message: '더미 서버 문구' }]);
});

test('모두 성공했으면 실패 목록이 비어 있다', () => {
  assert.deepEqual(failedBookings(bookings(1), response({ bookingId: 'b1', success: true })), []);
});
