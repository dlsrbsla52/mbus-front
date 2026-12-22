import assert from 'node:assert/strict';
import test from 'node:test';
import { actionBlockedReason, availableActions, confirmActionBlockedReason } from './actions.ts';

// 설계 변경 1의 6·7·9장과 설계 변경 2: 승인은 건별이라 회사가 섞여도 되고, 같은 회사끼리만 묶는 규칙은 확정과 확정 정보 수정으로 옮겼다.
// 기한 변경은 신청과 완료 모두 된다. 지어낸 값만 쓴다.
const booking = (bookingId, status, agencyId = 'agency-1') => ({
  bookingId,
  bookingGroupId: 'group-1',
  stopId: `stop-${bookingId}`,
  stopName: `테스트 정류장 ${bookingId}`,
  status,
  desiredStartDate: '2030-07-01',
  requesterName: '테스트직원',
  createdAt: '2030-06-01T10:00:00+09:00',
  agencyId,
  agencyName: `테스트파트너 ${agencyId}`,
  requesterId: 'member-1',
  standardStopId: '900000001',
});

const many = (count, status, agencyId = 'agency-1', prefix = 'b') =>
  Array.from({ length: count }, (_, i) => booking(`${prefix}${i + 1}`, status, agencyId));

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

// ─── 회사가 섞였을 때 ────────────────────────────────────────────────────────

test('회사가 다른 가부킹 신청을 함께 골라도 승인할 수 있다(승인은 건별이다)', () => {
  const mixed = [...many(2, 'PENDING', 'agency-1'), booking('other', 'PENDING', 'agency-2')];
  assert.equal(actionBlockedReason('APPROVE', mixed), null, '맨 뒤');
  assert.equal(actionBlockedReason('APPROVE', [booking('other', 'PENDING', 'agency-2'), ...many(2, 'PENDING')]), null, '맨 앞');
});

test('회사가 하나면 몇 건이든 승인할 수 있다', () => {
  assert.equal(actionBlockedReason('APPROVE', many(1, 'PENDING', 'agency-2')), null);
  assert.equal(actionBlockedReason('APPROVE', many(100, 'PENDING', 'agency-2')), null);
});

test('반려, 가부킹 취소, 기한 변경은 회사가 섞여도 된다', () => {
  const pending = [...many(2, 'PENDING', 'agency-1'), ...many(2, 'PENDING', 'agency-2', 'c')];
  const approved = [...many(2, 'APPROVED', 'agency-1'), ...many(2, 'APPROVED', 'agency-2', 'c')];
  assert.equal(actionBlockedReason('REJECT', pending), null);
  assert.equal(actionBlockedReason('CANCEL_APPROVAL', approved), null);
  assert.equal(actionBlockedReason('EXTEND', pending), null);
  assert.equal(actionBlockedReason('EXTEND', approved), null);
});

// ─── 기한 변경은 신청과 완료 모두 ────────────────────────────────────────────

test('기한 변경은 가부킹 신청과 완료에서 할 수 있고, 둘이 섞여도 된다', () => {
  assert.ok(availableActions('PENDING').includes('EXTEND'));
  assert.ok(availableActions('APPROVED').includes('EXTEND'));
  assert.equal(actionBlockedReason('EXTEND', many(3, 'PENDING')), null);
  assert.equal(actionBlockedReason('EXTEND', [...many(2, 'PENDING'), ...many(2, 'APPROVED', 'agency-1', 'c')]), null);
});

test('기한 변경도 한 번에 100건까지다', () => {
  assert.equal(actionBlockedReason('EXTEND', many(100, 'PENDING')), null);
  assertMessage(actionBlockedReason('EXTEND', many(101, 'PENDING')));
});

test('끝난 부킹은 기한을 바꿀 수 없다', () => {
  for (const status of ['REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'SOMETHING_NEW']) {
    assert.equal(availableActions(status).includes('EXTEND'), false, status);
    assertMessage(actionBlockedReason('EXTEND', [booking('ended', status)]), status);
  }
});

// ─── 확정 정보 수정(설계 변경 1의 승인 정보 수정을 옮김) ────────────────────

test('같은 회사의 확정이면 확정 정보를 고칠 수 있다. 같은 확정 그룹일 필요는 없다', () => {
  assert.equal(confirmActionBlockedReason('UPDATE_CONFIRM', many(1, 'CONFIRMED')), null);
  const groups = many(3, 'CONFIRMED').map((item, index) => ({ ...item, confirmation: { groupId: `confirm-${index}` } }));
  assert.equal(confirmActionBlockedReason('UPDATE_CONFIRM', groups), null);
});

test('확정 정보 수정은 회사가 섞이면 막고 이유를 준다', () => {
  const mixed = [...many(2, 'CONFIRMED', 'agency-1'), booking('other', 'CONFIRMED', 'agency-2')];
  assertMessage(confirmActionBlockedReason('UPDATE_CONFIRM', mixed), '맨 뒤');
  assertMessage(confirmActionBlockedReason('UPDATE_CONFIRM', [...mixed].reverse()), '맨 앞');
});

test('확정이 아닌 부킹이 한 건이라도 섞이면 확정 정보를 고칠 수 없다', () => {
  for (const status of ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'SOMETHING_NEW']) {
    assertMessage(confirmActionBlockedReason('UPDATE_CONFIRM', [booking('odd', status)]), `${status} 하나`);
    assertMessage(confirmActionBlockedReason('UPDATE_CONFIRM', [...many(3, 'CONFIRMED'), booking('odd', status)]), `${status} 섞임`);
  }
});

test('확정 정보 수정은 하나 이상 100건까지다', () => {
  assertMessage(confirmActionBlockedReason('UPDATE_CONFIRM', []));
  assert.equal(confirmActionBlockedReason('UPDATE_CONFIRM', many(100, 'CONFIRMED')), null);
  assertMessage(confirmActionBlockedReason('UPDATE_CONFIRM', many(101, 'CONFIRMED')));
});

test('이유를 정해도 받은 목록은 바뀌지 않는다', () => {
  const selected = Object.freeze([...many(2, 'CONFIRMED').map(Object.freeze), Object.freeze(booking('other', 'CONFIRMED', 'agency-2'))]);
  confirmActionBlockedReason('UPDATE_CONFIRM', selected);
  actionBlockedReason('APPROVE', selected);
  assert.equal(selected.length, 3);
});
