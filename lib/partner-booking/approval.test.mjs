import assert from 'node:assert/strict';
import test from 'node:test';
import { approvalFieldError, selectionWithoutFailures } from './approval.ts';

// 설계 변경 1의 6·7·9장에서 설계 변경 2로: 승인 드로어의 처음 값·검사·요청·걸린 부킹 줄 테스트는 확정 드로어로 옮겼다
// (confirm.test.mjs). 걸린 정류장 빼기와 요청 전체 거절을 칸에 잇기는 확정에서도 그대로 쓴다. 이름과 날짜는 모두 지어낸 값이다.

const booking = (bookingId, overrides = {}) => ({
  bookingId,
  bookingGroupId: 'group-1',
  stopId: `stop-${bookingId}`,
  stopName: `테스트 정류장 ${bookingId}`,
  status: 'APPROVED',
  desiredStartDate: '2030-07-01',
  advertiserName: '테스트병원',
  requesterName: '테스트직원',
  createdAt: '2030-06-01T10:00:00+09:00',
  agencyId: 'agency-1',
  agencyName: '테스트파트너',
  requesterId: 'member-1',
  standardStopId: '900000001',
  ...overrides,
});
const selectionOf = (...items) => new Map(items.map((item) => [item.bookingId, item]));

const CONFLICT = { contractId: 'contract-1', contractorName: '테스트광고주', startDate: '2030-06-01', endDate: '2030-07-31' };
const failure = (bookingId, overrides = {}) => ({
  bookingId,
  stopName: `서버 정류장 ${bookingId}`,
  errorCode: 'R0008',
  message: '더미 서버 문구',
  conflicts: [CONFLICT],
  ...overrides,
});
/** 확정 결과(설계 변경 2). 걸린 부킹의 모양은 승인 결과와 같다. */
const rejected = (...failures) => ({ confirmed: false, items: [], failures });

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

// ─── 걸린 정류장 모두 빼기 ───────────────────────────────────────────────────

test('걸린 부킹을 모두 빼고 남은 것은 순서를 지킨다', () => {
  const items = ['b1', 'b2', 'b3', 'b4'].map((id) => booking(id));
  const next = selectionWithoutFailures(selectionOf(...items), rejected(failure('b3'), failure('b1', { errorCode: 'A0063', conflicts: [] })));
  assert.deepEqual([...next], [['b2', items[1]], ['b4', items[3]]]);
});

test('선택에 없는 부킹이 걸렸으면 무시한다', () => {
  const items = ['b1', 'b2'].map((id) => booking(id));
  assert.deepEqual([...selectionWithoutFailures(selectionOf(...items), rejected(failure('other')))], [['b1', items[0]], ['b2', items[1]]]);
});

test('걸린 것이 없으면 선택이 그대로이고, 모두 걸렸으면 빈 선택이다', () => {
  const items = ['b1', 'b2'].map((id) => booking(id));
  assert.deepEqual([...selectionWithoutFailures(selectionOf(...items), { confirmed: true, items: [], failures: [] })], [['b1', items[0]], ['b2', items[1]]]);
  assert.equal(selectionWithoutFailures(selectionOf(...items), rejected(failure('b1'), failure('b2'))).size, 0);
});

test('걸린 것을 빼도 받은 선택은 바뀌지 않는다', () => {
  const items = ['b1', 'b2'].map((id) => booking(id));
  const selection = selectionOf(...items);
  selectionWithoutFailures(selection, rejected(failure('b1')));
  assert.deepEqual([...selection.keys()], ['b1', 'b2']);
});

// ─── 요청 전체 거절을 칸에 잇기 ──────────────────────────────────────────────

const serverError = (status, code, message) => ({ response: { status, data: { code, message } } });

test('계약 대상이 없거나 사용 중지면 대상 칸에 서버 문구를 단다', () => {
  assert.deepEqual(approvalFieldError(serverError(404, 'R0018', '더미 서버 문구 1')), {
    field: 'contractTargetId',
    message: '더미 서버 문구 1',
  });
  assert.deepEqual(approvalFieldError(serverError(409, 'R0019', '더미 서버 문구 2')), {
    field: 'contractTargetId',
    message: '더미 서버 문구 2',
  });
});

test('서버 문구가 비었으면 대상 칸에 기본 문구를 단다', () => {
  for (const code of ['R0018', 'R0019']) {
    const result = approvalFieldError(serverError(409, code, ''));
    assert.equal(result.field, 'contractTargetId', code);
    assertMessage(result.message, code);
  }
});

test('회사 섞임과 다른 오류는 칸에 달지 않는다', () => {
  for (const error of [
    serverError(400, 'R0021', '더미 서버 문구'),
    serverError(400, '00400', '더미 서버 문구'),
    serverError(409, 'R0006', '더미 서버 문구'),
    new Error('Network Error'),
    { response: { status: 502 } },
    null,
    undefined,
  ]) {
    assert.equal(approvalFieldError(error), null, JSON.stringify(error));
  }
});
