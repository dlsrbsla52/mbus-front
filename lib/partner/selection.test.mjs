import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_BOOKING_STOPS,
  canSelectStop,
  isRetryableBookingError,
  selectionAfterBooking,
  selectionAfterDateChange,
  toggleStop,
} from './selection.ts';

const id = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const stop = (n, state = 'AVAILABLE') => ({
  stopId: id(n),
  standardStopId: String(900000000 + n),
  arsNo: String(90000 + n),
  stopName: `테스트 정류장 ${n}`,
  state,
});

const selected = ({ stopId, stopName, arsNo }) => ({ stopId, stopName, arsNo });
const selectionOf = (...numbers) => new Map(numbers.map((n) => [id(n), selected(stop(n))]));
const range = (count) => Array.from({ length: count }, (_, index) => index + 1);
const ids = (selection) => [...selection.keys()];

// 설계 변경 2: 구역 밖(OUT_OF_ZONE)은 없어졌다. 모르는 상태는 고를 수 없다.
const NOT_AVAILABLE = ['BOOKED', 'OURS', 'NEW_STATE'];

test('한 번에 100곳까지다', () => {
  assert.equal(MAX_BOOKING_STOPS, 100);
});

test('부킹 가능한 정류장만 고를 수 있다', () => {
  assert.equal(canSelectStop(new Map(), stop(1)), true);
  for (const state of NOT_AVAILABLE) assert.equal(canSelectStop(new Map(), stop(1, state)), false, state);
});

test('99곳을 골랐으면 더 고를 수 있고, 100곳이면 못 고른다', () => {
  assert.equal(canSelectStop(selectionOf(...range(98)), stop(500)), true);
  assert.equal(canSelectStop(selectionOf(...range(99)), stop(500)), true);
  assert.equal(canSelectStop(selectionOf(...range(100)), stop(500)), false);
});

test('이미 고른 정류장은 100곳을 채웠거나 상태가 바뀌었어도 누를 수 있다', () => {
  const full = selectionOf(...range(100));
  assert.equal(canSelectStop(full, stop(100)), true);
  for (const state of NOT_AVAILABLE) assert.equal(canSelectStop(full, stop(1, state)), true, state);
});

test('누르면 고른 순서대로 쌓이고 이름과 번호를 함께 남긴다', () => {
  let selection = new Map();
  for (const n of [3, 1, 2]) selection = toggleStop(selection, stop(n));
  assert.deepEqual(ids(selection), [id(3), id(1), id(2)]);

  const entry = selection.get(id(1));
  assert.equal(entry.stopId, id(1));
  assert.equal(entry.stopName, '테스트 정류장 1');
  assert.equal(entry.arsNo, '90001');
});

test('번호가 없는 정류장도 고를 수 있다', () => {
  const { arsNo, ...noNumber } = stop(1);
  assert.equal(arsNo, '90001');
  const entry = toggleStop(new Map(), noNumber).get(id(1));
  assert.equal(entry.stopName, '테스트 정류장 1');
  assert.equal(entry.arsNo, undefined);
});

test('다시 누르면 빠지고, 또 누르면 맨 뒤에 붙는다', () => {
  const removed = toggleStop(selectionOf(1, 2, 3), stop(1));
  assert.deepEqual(ids(removed), [id(2), id(3)]);
  assert.deepEqual(ids(toggleStop(removed, stop(1))), [id(2), id(3), id(1)]);
});

test('그 사이 다른 회사가 잡은 정류장도 선택에서 뺄 수 있다', () => {
  assert.deepEqual(ids(toggleStop(selectionOf(1, 2), stop(1, 'BOOKED'))), [id(2)]);
});

test('100번째까지 더해지고, 101번째는 받은 선택을 그대로 돌려준다', () => {
  const full = toggleStop(selectionOf(...range(99)), stop(100));
  assert.equal(full.size, 100);
  assert.equal(toggleStop(full, stop(101)), full);
  // 하나를 빼면 다시 고를 수 있다.
  const replaced = toggleStop(toggleStop(full, stop(1)), stop(101));
  assert.equal(replaced.size, 100);
  assert.equal(replaced.has(id(101)), true);
});

test('고를 수 없는 정류장을 누르면 받은 선택을 그대로 돌려준다', () => {
  const selection = selectionOf(1);
  for (const state of NOT_AVAILABLE) assert.equal(toggleStop(selection, stop(2, state)), selection, state);
});

test('더하거나 뺄 때 받은 선택은 바뀌지 않는다', () => {
  const selection = selectionOf(1, 2);
  const added = toggleStop(selection, stop(3));
  const removed = toggleStop(selection, stop(1));
  assert.notEqual(added, selection);
  assert.notEqual(removed, selection);
  assert.deepEqual(selection, selectionOf(1, 2));
});

test('희망 시작일이 바뀌면 비우고, 같으면 받은 선택을 그대로 쓴다', () => {
  const selection = selectionOf(1, 2);
  assert.equal(selectionAfterDateChange(selection, '2030-07-01', '2030-07-01'), selection);
  assert.equal(selectionAfterDateChange(selection, '2030-07-01', '2030-07-02').size, 0);
  assert.equal(selectionAfterDateChange(selection, '2030-07-02', '2030-07-01').size, 0);
  assert.deepEqual(selection, selectionOf(1, 2));
});

const succeeded = (n) => ({ stopId: id(n), success: true, bookingId: id(900 + n), holdExpiresAt: '2030-06-22T10:00:00+09:00' });
const failed = (n, errorCode) => ({ stopId: id(n), success: false, errorCode, message: '테스트 문구' });
const responseOf = (...results) => ({
  successCount: results.filter((item) => item.success).length,
  failureCount: results.filter((item) => !item.success).length,
  results,
});

test('다시 신청할 수 있는 실패는 R0014, 00270, 00100뿐이다', () => {
  for (const code of ['R0014', '00270', '00100']) assert.equal(isRetryableBookingError(code), true, code);
  for (const code of ['R0003', 'R0009', 'R0015', 'R0016', '00260', '00290', 'A0033', '99999', 'NEW_CODE', '', undefined]) {
    assert.equal(isRetryableBookingError(code), false, String(code));
  }
});

test('신청 뒤에는 다시 신청할 수 있는 이유(R0014, 00270, 00100)로 실패한 곳만 고른 순서대로 남는다', () => {
  const selection = selectionOf(5, 4, 3, 2, 1);
  // 응답 순서가 고른 순서와 달라도 고른 순서를 지킨다.
  const response = responseOf(
    failed(1, 'R0014'),
    failed(2, 'R0016'),
    failed(3, '00270'),
    succeeded(4),
    failed(5, '00100'),
  );
  const rest = selectionAfterBooking(selection, response);
  assert.deepEqual(rest, new Map([5, 3, 1].map((n) => [id(n), selected(stop(n))])));
  assert.deepEqual(ids(rest), [id(5), id(3), id(1)]);
  assert.deepEqual(ids(selection), [5, 4, 3, 2, 1].map(id));
});

test('응답에 결과가 없는 정류장은 남긴다', () => {
  const rest = selectionAfterBooking(selectionOf(4, 3, 2, 1), responseOf(succeeded(1), failed(3, 'R0016'), failed(2, '00100')));
  assert.deepEqual(ids(rest), [id(4), id(2)]);
});

test('모두 성공했거나 다시 신청할 수 없는 이유로 실패했으면 비운다', () => {
  const selection = selectionOf(1, 2);
  assert.equal(selectionAfterBooking(selection, responseOf(succeeded(1), succeeded(2))).size, 0);
  for (const code of ['R0003', 'R0009', 'R0015', 'R0016', undefined]) {
    assert.equal(selectionAfterBooking(selection, responseOf(failed(1, code), failed(2, code))).size, 0, String(code));
  }
});
