import assert from 'node:assert/strict';
import test from 'node:test';
import { approvalUpdateGroup, sameApprovalRequest } from './approval.ts';

// 2차 프런트 리뷰: 미리 확인에 쓴 요청과 지금 입력이 같은지, 승인 정보 수정으로 열 그룹. 지어낸 값만 쓴다.
const request = (overrides = {}) => ({
  bookingIds: ['b1', 'b2', 'b3'],
  contractStartDate: '2030-07-01',
  contractEndDate: '2030-12-31',
  contractTargetId: 'target-1',
  ...overrides,
});

// ─── 확인한 요청과 지금 요청 ─────────────────────────────────────────────────

test('모든 값이 같으면 같은 요청이다', () => {
  assert.equal(sameApprovalRequest(request(), request()), true);
  assert.equal(sameApprovalRequest(request({ reason: '테스트 사유' }), request({ reason: '테스트 사유' })), true);
});

test('부킹은 순서가 달라도 같은 것들이면 같다', () => {
  assert.equal(sameApprovalRequest(request(), request({ bookingIds: ['b3', 'b1', 'b2'] })), true);
});

test('부킹이 빠지거나 더해지거나 바뀌면 다르다', () => {
  for (const bookingIds of [['b1', 'b2'], ['b1', 'b2', 'b3', 'b4'], ['b1', 'b2', 'b4'], []]) {
    assert.equal(sameApprovalRequest(request(), request({ bookingIds })), false, JSON.stringify(bookingIds));
  }
});

test('시작일, 종료일, 계약 대상 가운데 하나라도 다르면 다르다', () => {
  const changes = { contractStartDate: '2030-07-02', contractEndDate: '2030-12-30', contractTargetId: 'target-2' };
  for (const [name, value] of Object.entries(changes)) {
    assert.equal(sameApprovalRequest(request(), request({ [name]: value })), false, name);
    assert.equal(sameApprovalRequest(request({ [name]: value }), request()), false, `${name} 거꾸로`);
  }
});

test('사유가 생기거나 없어지거나 바뀌면 다르다', () => {
  assert.equal(sameApprovalRequest(request(), request({ reason: '테스트 사유' })), false, '생김');
  assert.equal(sameApprovalRequest(request({ reason: '테스트 사유' }), request()), false, '없어짐');
  assert.equal(sameApprovalRequest(request({ reason: '테스트 사유' }), request({ reason: '다른 사유' })), false, '바뀜');
});

test('승인 정보 수정의 요청(사유 칸 없음)끼리도 견준다', () => {
  assert.equal(sameApprovalRequest(request(), request({ bookingIds: ['b2', 'b3', 'b1'] })), true);
  assert.equal(sameApprovalRequest(request(), request({ contractEndDate: '2031-01-31' })), false);
});

test('견주어도 받은 요청은 바뀌지 않는다', () => {
  const checked = Object.freeze({ ...request(), bookingIds: Object.freeze(['b3', 'b1', 'b2']) });
  const current = Object.freeze({ ...request(), bookingIds: Object.freeze(['b1', 'b2', 'b3']) });
  assert.equal(sameApprovalRequest(checked, current), true);
  assert.deepEqual(checked.bookingIds, ['b3', 'b1', 'b2']);
});

// ─── 승인 정보 수정으로 열 그룹 ──────────────────────────────────────────────

const booking = (bookingId) => ({ bookingId, status: 'APPROVED', approval: { groupId: 'approval-1' } });

test('다시 읽은 그룹에 이 부킹이 있으면 그룹을 그대로 연다', () => {
  const group = [booking('b1'), booking('b2'), booking('b3')];
  assert.deepEqual(approvalUpdateGroup('b2', group), group);
});

test('다시 읽은 그룹에 이 부킹이 없으면 열지 않는다(승인 정보나 상태가 바뀌었다)', () => {
  assert.equal(approvalUpdateGroup('b9', [booking('b1'), booking('b2')]), null);
  assert.equal(approvalUpdateGroup('b1', []), null);
});
