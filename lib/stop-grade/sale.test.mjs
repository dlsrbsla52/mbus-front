import assert from 'node:assert/strict';
import test from 'node:test';
import { countByOutcome, mergeSaleResponses, saleRowsToCreate, salesWithActiveBooking } from './sale.ts';

// 지어낸 값만 쓴다.
const OUTCOMES = [
  'READY', 'CREATED', 'NAME_DIFFERENT', 'NOT_FOUND', 'AMBIGUOUS',
  'NOT_REGISTERED', 'ALREADY_SOLD', 'ENDED', 'INVALID', 'DUPLICATED',
  'FAILED',
];

const row = (n) => ({ arsNo: String(90000 + n), stopName: `테스트 정류장 ${n}`, endDate: '2030-06-15' });
const result = (index, outcome = 'READY', overrides = {}) => ({
  index,
  ...row(index),
  outcome,
  hasActiveBooking: false,
  ...overrides,
});
const rowsOf = (count) => Array.from({ length: count }, (_, i) => row(i));

// ─── 응답 합치기 ─────────────────────────────────────────────────────────────

test('나눠 보낸 응답의 개수를 더하고 줄 순번을 전체 순번으로 바꾼다', () => {
  const responses = [
    { readyCount: 1, createdCount: 0, results: [result(0), result(1, 'NOT_FOUND')] },
    { readyCount: 2, createdCount: 1, results: [result(0), result(1)] },
    { readyCount: 0, createdCount: 4, results: [result(0, 'CREATED', { hasActiveBooking: true })] },
  ];
  const before = structuredClone(responses);
  assert.deepEqual(mergeSaleResponses(responses, 2), {
    readyCount: 3,
    createdCount: 5,
    results: [
      { ...before[0].results[0], index: 0 },
      { ...before[0].results[1], index: 1 },
      { ...before[1].results[0], index: 2 },
      { ...before[1].results[1], index: 3 },
      { ...before[2].results[0], index: 4 },
    ],
  });
  assert.deepEqual(responses, before);
});

test('묶음 크기를 주지 않으면 1,000줄씩 보낸 것으로 본다', () => {
  const chunk = (length) => ({ readyCount: length, createdCount: 0, results: Array.from({ length }, (_, i) => result(i)) });
  const merged = mergeSaleResponses([chunk(1000), chunk(1000), chunk(500)]);
  assert.equal(merged.readyCount, 2500);
  assert.equal(merged.results.length, 2500);
  assert.equal(merged.results.every((item, i) => item.index === i), true);
});

test('합칠 응답이 없으면 0과 빈 목록이다', () => {
  assert.deepEqual(mergeSaleResponses([]), { readyCount: 0, createdCount: 0, results: [] });
});

// ─── 실제로 넣을 줄 ──────────────────────────────────────────────────────────

test('넣을 수 있는 줄은 그대로, 이름이 다른 줄은 확인한 것만 표시를 달아 보낸다', () => {
  const rows = rowsOf(5);
  const results = [
    result(0),
    result(1, 'NAME_DIFFERENT', { matchedStopName: '테스트 정류장 다른 이름' }),
    result(2, 'NAME_DIFFERENT', { matchedStopName: '테스트 정류장 다른 이름' }),
    result(3, 'NOT_FOUND'),
    result(4),
  ];
  assert.deepEqual(saleRowsToCreate(rows, results, new Set([2])), [row(0), { ...row(2), confirmed: true }, row(4)]);
  assert.deepEqual(saleRowsToCreate(rows, results, new Set()), [row(0), row(4)]);
});

test('넣을 수 있는 줄은 확인 목록에 있어도 표시를 달지 않는다', () => {
  assert.deepEqual(saleRowsToCreate(rowsOf(1), [result(0)], new Set([0])), [row(0)]);
});

test('넣을 수 없는 결과의 줄은 확인했더라도 뺀다', () => {
  const blocked = OUTCOMES.filter((outcome) => !['READY', 'NAME_DIFFERENT'].includes(outcome));
  const rows = rowsOf(blocked.length + 1);
  const results = [...blocked.map((outcome, i) => result(i, outcome)), result(blocked.length)];
  assert.deepEqual(saleRowsToCreate(rows, results, new Set(rows.keys())), [row(blocked.length)]);
});

test('나눠 보낸 미리보기도 전체 순번으로 확인한 줄을 찾는다', () => {
  const rows = rowsOf(4);
  const { results } = mergeSaleResponses(
    [
      { readyCount: 0, createdCount: 0, results: [result(0, 'NAME_DIFFERENT'), result(1, 'NAME_DIFFERENT')] },
      { readyCount: 0, createdCount: 0, results: [result(0, 'NAME_DIFFERENT'), result(1, 'NAME_DIFFERENT')] },
    ],
    2,
  );
  assert.deepEqual(saleRowsToCreate(rows, results, new Set([3])), [{ ...row(3), confirmed: true }]);
});

test('넣을 줄을 고르면서 받은 값을 바꾸지 않는다', () => {
  const rows = rowsOf(2);
  const results = [result(0, 'NAME_DIFFERENT'), result(1)];
  const confirmed = new Set([0]);
  saleRowsToCreate(rows, results, confirmed);
  assert.deepEqual(rows, rowsOf(2));
  assert.deepEqual(results, [result(0, 'NAME_DIFFERENT'), result(1)]);
  assert.deepEqual([...confirmed], [0]);
});

test('줄 수와 결과 수가 다르면 던진다', () => {
  assert.deepEqual(saleRowsToCreate([], [], new Set()), []);
  assert.throws(() => saleRowsToCreate(rowsOf(2), [result(0)], new Set()));
  assert.throws(() => saleRowsToCreate(rowsOf(1), [result(0), result(1)], new Set()));
});

// ─── 결과 보여 주기 ──────────────────────────────────────────────────────────

test('결과별 줄 수는 열한 가지가 항상 있고 없는 것은 0이다', () => {
  const zero = Object.fromEntries(OUTCOMES.map((outcome) => [outcome, 0]));
  assert.deepEqual(countByOutcome([]), zero);
  const results = [result(0), result(1, 'INVALID'), result(2), result(3, 'NAME_DIFFERENT'), result(4)];
  assert.deepEqual(countByOutcome(results), { ...zero, READY: 3, INVALID: 1, NAME_DIFFERENT: 1 });
  assert.deepEqual(countByOutcome(OUTCOMES.map((outcome, i) => result(i, outcome))), Object.fromEntries(OUTCOMES.map((outcome) => [outcome, 1])));
});

test('부킹이 잡혀 있는 판매분만 순서대로 고른다', () => {
  const results = [
    result(0),
    result(1, 'CREATED', { hasActiveBooking: true }),
    result(2, 'NAME_DIFFERENT'),
    result(3, 'READY', { hasActiveBooking: true }),
  ];
  const before = structuredClone(results);
  assert.deepEqual(salesWithActiveBooking(results), [before[1], before[3]]);
  assert.deepEqual(results, before);
  assert.deepEqual(salesWithActiveBooking([result(0)]), []);
});
