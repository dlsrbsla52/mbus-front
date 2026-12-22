import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeSaleResponses, saleCreateActions } from './sale.ts';

// 지어낸 값만 쓴다.
//
// FIX-3 조건 3: 판매분 넣기가 한 번이라도 멈추면 그때까지 넣은 결과를 보여 주고, 다시 넣으려면 확인부터 다시 받는다.
// 멈춘 뒤에는 이어서 넣기가 없다(12-22 코디네이터 결정). 다음에 할 수 있는 동작은 `saleCreateActions`가 정한다.
const row = (n) => ({ arsNo: String(90000 + n), stopName: `테스트 정류장 ${n}`, endDate: '2030-06-15' });
const created = (index, outcome = 'CREATED') => ({ index, ...row(index), outcome, hasActiveBooking: false });

test('넣기 전에는 넣기만 할 수 있다', () => {
  assert.deepEqual(saleCreateActions({ phase: 'idle', interrupted: false }), ['CREATE']);
});

test('넣는 중에는 할 수 있는 동작이 없다', () => {
  assert.deepEqual(saleCreateActions({ phase: 'sending', interrupted: false }), []);
  assert.deepEqual(saleCreateActions({ phase: 'sending', interrupted: true }), []);
});

test('넣기가 멈추면 이어서 넣지 않고 확인부터 다시 받는다', () => {
  assert.deepEqual(saleCreateActions({ phase: 'stopped', interrupted: true }), ['RECHECK']);
  // 멈춰 있는 것만으로도 같다.
  assert.deepEqual(saleCreateActions({ phase: 'stopped', interrupted: false }), ['RECHECK']);
});

test('멈춘 뒤 진행 표시를 지워도 같은 확인 결과로 다시 넣지 않는다', () => {
  // 예전 화면은 "그만두기"를 누르면 확인 결과가 남아 같은 줄 수의 "넣기"가 다시 나왔다.
  assert.deepEqual(saleCreateActions({ phase: 'idle', interrupted: true }), ['RECHECK']);
});

test('멈추기 전까지 받은 묶음만 합쳐도 그때까지 넣은 결과가 된다', () => {
  // 세 묶음 가운데 두 묶음을 넣고 멈췄다.
  const responses = [
    { readyCount: 0, createdCount: 2, results: [created(0), created(1)] },
    { readyCount: 0, createdCount: 1, results: [created(0), created(1, 'ALREADY_SOLD')] },
  ];
  const merged = mergeSaleResponses(responses, 2);
  assert.equal(merged.createdCount, 3);
  assert.deepEqual(
    merged.results.map((item) => [item.index, item.outcome]),
    [
      [0, 'CREATED'],
      [1, 'CREATED'],
      [2, 'CREATED'],
      [3, 'ALREADY_SOLD'],
    ],
  );
});
