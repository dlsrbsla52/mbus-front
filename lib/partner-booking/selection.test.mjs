import assert from 'node:assert/strict';
import test from 'node:test';
import { refreshSelection, vanishedFromPage, withoutUnavailable } from './selection.ts';

// 2차 프런트 리뷰: 고른 부킹을 다시 읽은 값으로 덮는다. 지어낸 값만 쓴다.
const booking = (bookingId, status = 'PENDING', overrides = {}) => ({
  bookingId,
  bookingGroupId: 'group-1',
  stopId: `stop-${bookingId}`,
  stopName: `테스트 정류장 ${bookingId}`,
  status,
  desiredStartDate: '2030-07-01',
  requesterName: '테스트직원',
  createdAt: '2030-06-01T10:00:00+09:00',
  agencyId: 'agency-1',
  agencyName: '테스트파트너',
  requesterId: 'member-1',
  standardStopId: '900000001',
  zoneJudgement: 'ALLOWED',
  ...overrides,
});
const selectionOf = (...items) => new Map(items.map((item) => [item.bookingId, item]));
const entries = (selection) => [...selection].map(([id, item]) => [id, item.status, item.holdExpiresAt]);

// ─── 다시 읽은 값으로 덮기 ───────────────────────────────────────────────────

test('다시 읽은 부킹은 새 값으로 덮고 자리는 그대로다', () => {
  const selection = selectionOf(booking('b1'), booking('b2'), booking('b3'));
  const next = refreshSelection(selection, [booking('b2', 'APPROVED'), booking('b1', 'PENDING', { holdExpiresAt: '2030-06-20T10:00:00+09:00' })]);
  assert.deepEqual(entries(next), [
    ['b1', 'PENDING', '2030-06-20T10:00:00+09:00'],
    ['b2', 'APPROVED', undefined],
    ['b3', 'PENDING', undefined],
  ]);
});

test('고르지 않은 부킹은 더하지 않는다', () => {
  const next = refreshSelection(selectionOf(booking('b1')), [booking('b1'), booking('b9', 'APPROVED')]);
  assert.deepEqual([...next.keys()], ['b1']);
});

test('다시 읽었더니 없는 부킹은 뺀다', () => {
  const next = refreshSelection(selectionOf(booking('b1'), booking('b2'), booking('b3')), [], ['b2', 'b9']);
  assert.deepEqual([...next.keys()], ['b1', 'b3']);
});

test('바뀐 값이 없으면 받은 선택을 그대로 돌려준다', () => {
  const selection = selectionOf(booking('b1'), booking('b2'));
  assert.equal(refreshSelection(selection, [booking('b1'), booking('b2')]), selection, '값이 같은 새 객체');
  assert.equal(refreshSelection(selection, [booking('b9', 'APPROVED')]), selection, '고르지 않은 부킹만');
  assert.equal(refreshSelection(selection, [], ['b9']), selection, '고르지 않은 ID만 없음');
  assert.equal(refreshSelection(selection, []), selection, '빈 목록');
});

test('값이 하나라도 바뀌면 새 선택이고 받은 선택은 바뀌지 않는다', () => {
  const selection = selectionOf(booking('b1'), booking('b2'));
  const next = refreshSelection(selection, [booking('b2', 'PENDING', { approval: { groupId: 'approval-1' } })]);
  assert.notEqual(next, selection);
  assert.deepEqual(next.get('b2').approval, { groupId: 'approval-1' });
  assert.equal(selection.get('b2').approval, undefined);
});

// ─── 목록 한 쪽에서 빠진 고른 부킹 ───────────────────────────────────────────

test('앞서 읽은 쪽에 있었는데 다시 읽은 쪽에 없는 고른 부킹만 준다', () => {
  const selection = selectionOf(booking('b3'), booking('b1'), booking('b5'), booking('b7'));
  // b1·b3은 앞 쪽에 있다가 빠졌다. b5는 앞 쪽에도 없었다(다른 쪽에서 골랐다). b7은 지금도 있다. b2는 고르지 않았다.
  const vanished = vanishedFromPage(selection, ['b1', 'b2', 'b3', 'b7'], [booking('b7'), booking('b8')]);
  assert.deepEqual(vanished, ['b3', 'b1']);
});

test('빠진 고른 부킹이 없으면 빈 목록이다', () => {
  assert.deepEqual(vanishedFromPage(selectionOf(booking('b1')), ['b1'], [booking('b1')]), []);
  assert.deepEqual(vanishedFromPage(new Map(), ['b1'], []), []);
  assert.deepEqual(vanishedFromPage(selectionOf(booking('b1')), [], []), []);
});

// ─── 할 수 없는 부킹 빼기 ────────────────────────────────────────────────────

test('할 수 있는 동작이 없는 부킹을 빼고 순서는 그대로다', () => {
  const selection = selectionOf(
    booking('b1', 'PENDING'),
    booking('b2', 'EXPIRED'),
    booking('b3', 'APPROVED'),
    booking('b4', 'REJECTED'),
    booking('b5', 'SOMETHING_NEW'),
  );
  const next = withoutUnavailable(selection);
  assert.deepEqual([...next.keys()], ['b1', 'b3']);
  assert.equal(selection.size, 5);
});
