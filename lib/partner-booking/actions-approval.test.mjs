import assert from 'node:assert/strict';
import test from 'node:test';
import { actionBlockedReason, approvalUpdateBlockedReason, availableActions } from './actions.ts';

// 설계 변경 6·7·9장: 같은 회사 부킹끼리만 함께 승인하고, 기한 변경은 신청과 완료 모두 된다. 지어낸 값만 쓴다.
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
  zoneJudgement: 'ALLOWED',
});

const many = (count, status, agencyId = 'agency-1', prefix = 'b') =>
  Array.from({ length: count }, (_, i) => booking(`${prefix}${i + 1}`, status, agencyId));

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

// ─── 회사가 섞였을 때 ────────────────────────────────────────────────────────

test('회사가 다른 가부킹 신청을 함께 고르면 승인을 막고 이유를 준다', () => {
  const mixed = [...many(2, 'PENDING', 'agency-1'), booking('other', 'PENDING', 'agency-2')];
  assertMessage(actionBlockedReason('APPROVE', mixed), '맨 뒤');
  assertMessage(actionBlockedReason('APPROVE', [booking('other', 'PENDING', 'agency-2'), ...many(2, 'PENDING')]), '맨 앞');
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

// ─── 승인 정보 수정 ──────────────────────────────────────────────────────────

test('같은 회사의 가부킹 완료면 승인 정보를 고칠 수 있다. 같은 승인 그룹일 필요는 없다', () => {
  assert.equal(approvalUpdateBlockedReason(many(1, 'APPROVED')), null);
  const groups = many(3, 'APPROVED').map((item, index) => ({ ...item, approval: { groupId: `approval-${index}` } }));
  assert.equal(approvalUpdateBlockedReason(groups), null);
});

test('승인 정보 수정은 회사가 섞이면 막고 이유를 준다', () => {
  const mixed = [...many(2, 'APPROVED', 'agency-1'), booking('other', 'APPROVED', 'agency-2')];
  assertMessage(approvalUpdateBlockedReason(mixed), '맨 뒤');
  assertMessage(approvalUpdateBlockedReason([...mixed].reverse()), '맨 앞');
});

test('가부킹 완료가 아닌 부킹이 한 건이라도 섞이면 승인 정보를 고칠 수 없다', () => {
  for (const status of ['PENDING', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED', 'SOMETHING_NEW']) {
    assertMessage(approvalUpdateBlockedReason([booking('odd', status)]), `${status} 하나`);
    assertMessage(approvalUpdateBlockedReason([...many(3, 'APPROVED'), booking('odd', status)]), `${status} 섞임`);
  }
});

test('승인 정보 수정은 하나 이상 100건까지다', () => {
  assertMessage(approvalUpdateBlockedReason([]));
  assert.equal(approvalUpdateBlockedReason(many(100, 'APPROVED')), null);
  assertMessage(approvalUpdateBlockedReason(many(101, 'APPROVED')));
});

test('이유를 정해도 받은 목록은 바뀌지 않는다', () => {
  const selected = Object.freeze([...many(2, 'APPROVED').map(Object.freeze), Object.freeze(booking('other', 'APPROVED', 'agency-2'))]);
  approvalUpdateBlockedReason(selected);
  actionBlockedReason('APPROVE', selected);
  assert.equal(selected.length, 3);
});
