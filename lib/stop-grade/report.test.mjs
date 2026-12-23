import assert from 'node:assert/strict';
import test from 'node:test';
import { activateBlockedReason, availableTableActions, unregisteredStopCount } from './report.ts';

const issue = (stopId) => ({ stopId, arsNo: '90001', stopName: '테스트 정류장 1' });

const report = (overrides = {}, status = 'DRAFT') => ({
  table: {
    id: 'table-1',
    baseDate: '2030-06-01',
    status,
    declaredCount: 10,
    rowCount: 10,
    createdAt: '2030-06-01T10:00:00+09:00',
  },
  countsByGrade: { SSA: 1, SA: 2, A: 3, B: 4 },
  blockingErrorCount: 0,
  blockingErrors: [],
  missingCount: 0,
  missingStops: [],
  codeMismatchCount: 0,
  codeMismatches: [],
  nameDifferenceCount: 0,
  nameDifferences: [],
  canActivate: true,
  ...overrides,
});

const assertMessage = (value, label) => {
  assert.equal(typeof value, 'string', label);
  assert.notEqual(value.trim(), '', label);
};

test('적용할 수 있으면 막는 이유가 없다', () => {
  assert.equal(activateBlockedReason(report()), null);
  assert.equal(activateBlockedReason(report({}, 'CURRENT')), null);
});

test('DB에 없거나 코드·이름이 다른 정류장은 적용을 막지 않는다', () => {
  const issues = {
    missingCount: 3,
    missingStops: [issue('900000001')],
    codeMismatchCount: 2,
    codeMismatches: [issue('900000002')],
    nameDifferenceCount: 1,
    nameDifferences: [issue('900000003')],
  };
  assert.equal(activateBlockedReason(report(issues)), null);
});

test('막는 오류가 있으면 이유를 준다', () => {
  const blockingErrors = [{ type: 'UNKNOWN_GRADE', lineNo: 3, message: '더미 서버 문구' }];
  assertMessage(activateBlockedReason(report({ blockingErrorCount: 1, blockingErrors, canActivate: false })));
  assertMessage(activateBlockedReason(report({ blockingErrorCount: 300, blockingErrors: [], canActivate: false }, 'CURRENT')));
});

test('지난 등급표는 막는 오류가 없어도 이유를 준다', () => {
  assertMessage(activateBlockedReason(report({ canActivate: false }, 'RETIRED')));
});

test('까닭을 알 수 없어도 서버가 적용할 수 없다고 하면 이유를 준다', () => {
  assertMessage(activateBlockedReason(report({ canActivate: false })));
});

test('등록되지 않는 정류장 수는 DB에 없는 곳과 코드가 다른 곳의 합이다', () => {
  assert.equal(unregisteredStopCount(report()), 0);
  assert.equal(unregisteredStopCount(report({ missingCount: 3 })), 3);
  assert.equal(unregisteredStopCount(report({ codeMismatchCount: 2 })), 2);
  // 목록은 200건에서 잘려 오므로 길이를 세지 않고, 이름만 다른 곳은 등록되므로 넣지 않는다.
  assert.equal(
    unregisteredStopCount(
      report({
        missingCount: 1300,
        missingStops: [issue('900000001')],
        codeMismatchCount: 250,
        codeMismatches: [issue('900000002')],
        nameDifferenceCount: 7,
      }),
    ),
    1550,
  );
});

test('등급표 상태에 따라 할 수 있는 동작만 켠다', () => {
  assert.deepEqual(availableTableActions('DRAFT'), ['UPLOAD', 'REPORT', 'ACTIVATE', 'DELETE']);
  assert.deepEqual(availableTableActions('CURRENT'), ['REPORT', 'REACTIVATE']);
  assert.deepEqual(availableTableActions('RETIRED'), ['REPORT']);
});
