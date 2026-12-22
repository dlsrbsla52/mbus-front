import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import { toBookingApprovalResponse, toBookingSetting } from './booking-approval-model.ts';

// 이름과 날짜는 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const CONFLICT = { contractId: uuid(60), contractorName: '테스트광고주', startDate: '2030-06-01', endDate: '2030-07-31' };

const FAILURE = {
  required: { bookingId: uuid(20), errorCode: 'R0008', message: '더미 서버 문구', conflicts: [CONFLICT] },
  optional: { stopName: '테스트 정류장 1' },
};

const all = ({ required, optional = {} }) => ({ ...required, ...optional });

// ── 승인 결과

checkConverter('toBookingApprovalResponse', toBookingApprovalResponse, {
  required: { approved: true, failures: [] },
  optional: { approvalGroupId: uuid(40) },
});

checkConverter(
  'toBookingApprovalResponse.failures',
  (raw) => toBookingApprovalResponse({ approved: false, failures: [raw] }).failures[0],
  FAILURE,
);

checkConverter(
  'toBookingApprovalResponse.conflicts',
  (raw) =>
    toBookingApprovalResponse({ approved: false, failures: [{ ...FAILURE.required, conflicts: [raw] }] }).failures[0]
      .conflicts[0],
  { required: CONFLICT },
);

test('toBookingApprovalResponse: 승인되면 그룹 ID가 있고 걸린 것이 없다', () => {
  const approved = { approved: true, approvalGroupId: uuid(40), failures: [] };
  assert.deepEqual(toBookingApprovalResponse(frozen(approved)), approved);
});

test('toBookingApprovalResponse: 미리 확인에는 그룹 ID가 없다', () => {
  assert.deepEqual(toBookingApprovalResponse(frozen({ approved: true, failures: [] })), { approved: true, failures: [] });
  assert.deepEqual(toBookingApprovalResponse(frozen({ approved: true, approvalGroupId: null, failures: [] })), {
    approved: true,
    failures: [],
  });
});

test('toBookingApprovalResponse: 종류가 다른 실패를 모두 받은 순서대로 두고, 겹친 계약 둘을 모두 둔다', () => {
  const second = { ...CONFLICT, contractId: uuid(61), contractorName: '테스트계약', startDate: '2030-09-01', endDate: '2031-02-28' };
  const failures = [
    { bookingId: uuid(22), stopName: '테스트 정류장 2', errorCode: 'A0063', message: '더미 서버 문구 1', conflicts: [] },
    { bookingId: uuid(21), stopName: '테스트 정류장 1', errorCode: 'R0008', message: '더미 서버 문구 2', conflicts: [CONFLICT, second] },
    { bookingId: uuid(23), errorCode: 'R0017', message: '더미 서버 문구 3', conflicts: [] },
    { bookingId: uuid(24), errorCode: 'NEW_CODE', message: '', conflicts: [] },
  ];
  assert.deepEqual(toBookingApprovalResponse(frozen({ approved: false, failures })), { approved: false, failures });
});

test('toBookingApprovalResponse: 실패의 겹친 계약 목록이 없으면 던진다(빈 목록은 받는다)', () => {
  const withoutConflicts = Object.fromEntries(Object.entries(FAILURE.required).filter(([key]) => key !== 'conflicts'));
  assert.throws(() => toBookingApprovalResponse({ approved: false, failures: [withoutConflicts] }));
  assert.throws(() => toBookingApprovalResponse({ approved: false, failures: [{ ...withoutConflicts, conflicts: null }] }));
  assert.deepEqual(
    toBookingApprovalResponse(frozen({ approved: false, failures: [{ ...withoutConflicts, conflicts: [] }] })).failures[0]
      .conflicts,
    [],
  );
});

test('toBookingApprovalResponse: 실패가 담긴 결과도 모양 그대로 옮긴다', () => {
  const rejected = { approved: false, failures: [all(FAILURE)] };
  assert.deepEqual(toBookingApprovalResponse(frozen(rejected)), rejected);
});

// ── 기본 유지 기간

test('toBookingSetting: 만료 없음이면 일수 칸이 없다', () => {
  for (const defaultHoldDays of [undefined, null, 7]) {
    const raw = defaultHoldDays === undefined ? { noExpiry: true } : { noExpiry: true, defaultHoldDays };
    assert.deepEqual(toBookingSetting(frozen(raw)), { noExpiry: true }, JSON.stringify(raw));
  }
});

test('toBookingSetting: 일수가 있으면 그대로 옮긴다', () => {
  for (const defaultHoldDays of [1, 7, 365]) {
    assert.deepEqual(toBookingSetting(frozen({ noExpiry: false, defaultHoldDays })), { noExpiry: false, defaultHoldDays });
  }
});

test('toBookingSetting: 계약에 없는 칸은 버린다', () => {
  const raw = { noExpiry: false, defaultHoldDays: 7, updatedBy: uuid(3), updatedAt: '2030-06-15T10:00:00+09:00' };
  assert.deepEqual(toBookingSetting(frozen(raw)), { noExpiry: false, defaultHoldDays: 7 });
});

test('toBookingSetting: 만료 없음 여부가 없거나 참·거짓이 아니면 던진다', () => {
  // 올바른 값은 통과해야 한다. 늘 던지는 함수가 이 테스트를 통과하지 못하게 한다.
  assert.deepEqual(toBookingSetting({ noExpiry: false, defaultHoldDays: 7 }), { noExpiry: false, defaultHoldDays: 7 });
  for (const noExpiry of [undefined, null, 'true', 'false', 0, 1]) {
    assert.throws(() => toBookingSetting({ noExpiry, defaultHoldDays: 7 }), `noExpiry=${JSON.stringify(noExpiry)}`);
  }
  for (const raw of [null, undefined, '글자', 1, []]) {
    assert.throws(() => toBookingSetting(raw), `응답 ${JSON.stringify(raw)}`);
  }
});

test('toBookingSetting: 만료가 있는데 일수가 없거나 숫자가 아니면 던진다', () => {
  assert.deepEqual(toBookingSetting({ noExpiry: true }), { noExpiry: true });
  assert.throws(() => toBookingSetting({ noExpiry: false }));
  for (const defaultHoldDays of [null, '7', '']) {
    assert.throws(() => toBookingSetting({ noExpiry: false, defaultHoldDays }), JSON.stringify(defaultHoldDays));
  }
});
