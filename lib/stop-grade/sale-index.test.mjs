import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeSaleResponses, saleRowsToCreate } from './sale.ts';

// 지어낸 값만 쓴다.
//
// FIX-3 조건 2: 나눠 보낸 응답을 합칠 때 각 결과의 `index`가 그 묶음 안 자리(0부터)와 같은지 보고,
// 다르면 던진다. 넣을 줄과 이름 확인 표시는 결과의 `index`가 아니라 합친 결과의 배열 자리로 고른다.
const row = (n) => ({ arsNo: String(90000 + n), stopName: `테스트 정류장 ${n}`, endDate: '2030-06-15' });
const result = (index, outcome = 'READY', overrides = {}) => ({
  index,
  ...row(index),
  outcome,
  hasActiveBooking: false,
  ...overrides,
});
/** 결과의 `index`를 주어진 그대로 담은 응답 하나. */
const response = (indexes, outcome = 'READY') => ({
  readyCount: outcome === 'READY' ? indexes.length : 0,
  createdCount: outcome === 'CREATED' ? indexes.length : 0,
  results: indexes.map((index) => result(index, outcome)),
});
const range = (from, length) => Array.from({ length }, (_, i) => from + i);

// ─── 묶음 안 자리와 index ────────────────────────────────────────────────────

test('묶음마다 index가 0부터 자리와 같으면 지금처럼 합친다', () => {
  const merged = mergeSaleResponses([response([0, 1]), response([0, 1]), response([0])], 2);
  assert.deepEqual(
    merged.results.map((item) => item.index),
    [0, 1, 2, 3, 4],
  );
  assert.equal(merged.readyCount, 5);
});

test('첫 묶음의 index가 1부터 오면 던진다', () => {
  // 이름이 다른 줄의 확인 표시가 한 줄씩 밀려 확인하지 않은 줄이 들어가는 경우다.
  assert.throws(() => mergeSaleResponses([response([1, 2], 'NAME_DIFFERENT')], 2));
  assert.throws(() => mergeSaleResponses([response(range(1, 1000))]));
});

test('index가 묶음 안 자리보다 하나 작거나 크면 던지고 같으면 합친다', () => {
  for (const [last, ok] of [
    [0, false],
    [1, true],
    [2, false],
  ]) {
    const responses = [response([0, 1]), response([0, last])];
    if (ok) assert.equal(mergeSaleResponses(responses, 2).results.length, 4, `둘째 묶음 끝 index ${last}`);
    else assert.throws(() => mergeSaleResponses(responses, 2), `둘째 묶음 끝 index ${last}`);
  }
});

test('둘째 묶음부터 index를 전체 순번으로 보내면 던진다', () => {
  assert.throws(() => mergeSaleResponses([response([0, 1]), response([2, 3])], 2));
  assert.throws(() => mergeSaleResponses([response(range(0, 1000)), response(range(1000, 1000)), response(range(2000, 500))]));
});

test('묶음 안에서 순서가 바뀌거나 겹친 index는 던진다', () => {
  assert.throws(() => mergeSaleResponses([response([1, 0])], 2));
  assert.throws(() => mergeSaleResponses([response([0, 0])], 2));
  assert.throws(() => mergeSaleResponses([response([0, 1]), response([0, 0])], 2));
});

test('넣은 결과를 합칠 때도 index가 어긋나면 던진다', () => {
  assert.throws(() => mergeSaleResponses([response([0, 1], 'CREATED'), response([1], 'CREATED')], 2));
  assert.equal(mergeSaleResponses([response([0, 1], 'CREATED'), response([0], 'CREATED')], 2).createdCount, 3);
});

// ─── 확인 표시는 배열 자리로 ─────────────────────────────────────────────────

test('넣을 줄과 확인 표시는 결과의 index가 아니라 배열 자리로 고른다', () => {
  const rows = [row(0), row(1), row(2)];
  const results = [result(7), result(8, 'NAME_DIFFERENT'), result(9, 'NAME_DIFFERENT')];
  // 배열 자리 1(둘째 줄)을 확인했다.
  assert.deepEqual(saleRowsToCreate(rows, results, new Set([1])), [row(0), { ...row(1), confirmed: true }]);
  // 결과의 index 값으로는 확인한 줄을 찾지 않는다.
  assert.deepEqual(saleRowsToCreate(rows, results, new Set([8, 9])), [row(0)]);
});
