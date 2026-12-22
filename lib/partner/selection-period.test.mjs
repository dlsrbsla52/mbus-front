import assert from 'node:assert/strict';
import test from 'node:test';
import { selectionAfterPeriodChange } from './selection.ts';

// 설계 변경 2 9장: 정류장 상태는 희망 시작일과 계약 개월 수로 정한 기간에 따라 다르다. 둘 중 하나가 바뀌면 고른 정류장을 비운다.
const id = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const selectionOf = (...numbers) =>
  new Map(numbers.map((n) => [id(n), { stopId: id(n), stopName: `테스트 정류장 ${n}`, arsNo: String(90000 + n) }]));

const PERIOD = { startDate: '2030-07-01', contractMonths: 6 };

test('희망 시작일과 개월 수가 같으면 받은 선택을 그대로 쓴다', () => {
  const selection = selectionOf(1, 2);
  assert.equal(selectionAfterPeriodChange(selection, PERIOD, { ...PERIOD }), selection);
  assert.equal(selectionAfterPeriodChange(selection, { startDate: '2030-07-01' }, { startDate: '2030-07-01' }), selection);
});

test('희망 시작일이 바뀌면 비운다', () => {
  const selection = selectionOf(1, 2);
  assert.equal(selectionAfterPeriodChange(selection, PERIOD, { ...PERIOD, startDate: '2030-07-02' }).size, 0);
  assert.equal(selectionAfterPeriodChange(selection, { ...PERIOD, startDate: '2030-07-02' }, PERIOD).size, 0);
});

test('개월 수가 바뀌면 비운다(하나 차이도)', () => {
  const selection = selectionOf(1, 2);
  assert.equal(selectionAfterPeriodChange(selection, PERIOD, { ...PERIOD, contractMonths: 7 }).size, 0);
  assert.equal(selectionAfterPeriodChange(selection, PERIOD, { ...PERIOD, contractMonths: 5 }).size, 0);
});

test('개월 수가 없다가 생기거나 있다가 없어져도 비운다', () => {
  const selection = selectionOf(1);
  assert.equal(selectionAfterPeriodChange(selection, { startDate: PERIOD.startDate }, PERIOD).size, 0);
  assert.equal(selectionAfterPeriodChange(selection, PERIOD, { startDate: PERIOD.startDate }).size, 0);
});

test('비워도 받은 선택은 바뀌지 않는다', () => {
  const selection = selectionOf(1, 2);
  selectionAfterPeriodChange(selection, PERIOD, { ...PERIOD, contractMonths: 12 });
  assert.deepEqual(selection, selectionOf(1, 2));
});
