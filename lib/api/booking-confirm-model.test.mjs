import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import { toBookingConfirmResponse } from './booking-confirm-model.ts';

// 설계 변경 2(확정 단계): 확정, 미리 확인, 확정 정보 수정의 결과. 걸린 부킹의 모양은 설계 변경 1의 승인 결과와 같다
// (승인 결과의 테스트를 여기로 옮겼다). 이름, 날짜, 금액은 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const CONFLICT = { contractId: uuid(60), contractorName: '테스트광고주', startDate: '2030-06-01', endDate: '2030-07-31' };

const FAILURE = {
  required: { bookingId: uuid(20), errorCode: 'R0008', message: '더미 서버 문구', conflicts: [CONFLICT] },
  optional: { stopName: '테스트 정류장 1' },
};

/** 건마다 채울 값. 단가는 숫자 글자도 받아 아래에서 따로 본다. */
const ITEM = {
  required: { bookingId: uuid(20), stopName: '테스트 정류장 1' },
  optional: { arsNo: '90001', grade: 'SA', unitPriceSource: 'GRADE', regionName: '테스트시 테스트구' },
};

const all = ({ required, optional = {} }) => ({ ...required, ...optional });
const rejected = (...failures) => ({ confirmed: false, items: [], failures });

// ── 결과

checkConverter('toBookingConfirmResponse', toBookingConfirmResponse, {
  required: { confirmed: true, items: [], failures: [] },
  optional: { confirmGroupId: uuid(40) },
});

checkConverter(
  'toBookingConfirmResponse.items',
  (raw) => toBookingConfirmResponse({ confirmed: true, items: [raw], failures: [] }).items[0],
  ITEM,
);

checkConverter(
  'toBookingConfirmResponse.failures',
  (raw) => toBookingConfirmResponse(rejected(raw)).failures[0],
  FAILURE,
);

checkConverter(
  'toBookingConfirmResponse.conflicts',
  (raw) => toBookingConfirmResponse(rejected({ ...FAILURE.required, conflicts: [raw] })).failures[0].conflicts[0],
  { required: CONFLICT },
);

test('toBookingConfirmResponse: 확정되면 그룹 ID가 있고 걸린 것이 없다', () => {
  const confirmed = { confirmed: true, confirmGroupId: uuid(40), items: [all(ITEM)], failures: [] };
  assert.deepEqual(toBookingConfirmResponse(frozen({ ...confirmed, items: [{ ...all(ITEM), unitPrice: 1000000 }] })), {
    ...confirmed,
    items: [{ ...all(ITEM), unitPrice: 1000000 }],
  });
});

test('toBookingConfirmResponse: 미리 확인에는 그룹 ID가 없다', () => {
  const checked = { confirmed: true, items: [], failures: [] };
  assert.deepEqual(toBookingConfirmResponse(frozen(checked)), checked);
  assert.deepEqual(toBookingConfirmResponse(frozen({ ...checked, confirmGroupId: null })), checked);
});

test('toBookingConfirmResponse: 건별 단가는 숫자와 숫자 글자를 숫자로 읽고, 없거나 null이면 칸이 없다', () => {
  const priceOf = (unitPrice) =>
    toBookingConfirmResponse(frozen({ confirmed: true, items: [{ ...ITEM.required, unitPrice }], failures: [] })).items[0];
  assert.equal(priceOf(1000000).unitPrice, 1000000);
  assert.equal(priceOf('1000000.00').unitPrice, 1000000);
  assert.equal(priceOf(0).unitPrice, 0);
  assert.equal(Object.hasOwn(priceOf(null), 'unitPrice'), false);
  assert.deepEqual(toBookingConfirmResponse(frozen({ confirmed: true, items: [ITEM.required], failures: [] })).items, [ITEM.required]);
  for (const unitPrice of ['abc', '', true, {}]) {
    assert.throws(() => priceOf(unitPrice), JSON.stringify(unitPrice));
  }
});

test('toBookingConfirmResponse: 건별 값과 실패는 받은 순서대로 두고, 모르는 등급·출처·코드는 그대로 둔다', () => {
  const items = [
    { ...ITEM.required, bookingId: uuid(22), grade: 'NEW_GRADE', unitPrice: 1, unitPriceSource: 'NEW_SOURCE' },
    { ...ITEM.required, bookingId: uuid(21) },
  ];
  const second = { ...CONFLICT, contractId: uuid(61), contractorName: '테스트계약', startDate: '2030-09-01', endDate: '2031-02-28' };
  const failures = [
    { bookingId: uuid(22), stopName: '테스트 정류장 2', errorCode: 'R0020', message: '더미 서버 문구 1', conflicts: [] },
    { bookingId: uuid(21), stopName: '테스트 정류장 1', errorCode: 'R0008', message: '더미 서버 문구 2', conflicts: [CONFLICT, second] },
    { bookingId: uuid(23), errorCode: 'R0017', message: '더미 서버 문구 3', conflicts: [] },
    { bookingId: uuid(24), errorCode: 'NEW_CODE', message: '', conflicts: [] },
  ];
  assert.deepEqual(toBookingConfirmResponse(frozen({ confirmed: false, items, failures })), { confirmed: false, items, failures });
});

test('toBookingConfirmResponse: 실패의 겹친 계약 목록이 없으면 던진다(빈 목록은 받는다)', () => {
  const withoutConflicts = Object.fromEntries(Object.entries(FAILURE.required).filter(([key]) => key !== 'conflicts'));
  assert.throws(() => toBookingConfirmResponse(rejected(withoutConflicts)));
  assert.throws(() => toBookingConfirmResponse(rejected({ ...withoutConflicts, conflicts: null })));
  assert.deepEqual(toBookingConfirmResponse(frozen(rejected({ ...withoutConflicts, conflicts: [] }))).failures[0].conflicts, []);
});

test('toBookingConfirmResponse: 실패가 담긴 결과도 모양 그대로 옮긴다', () => {
  const response = { confirmed: false, items: [all(ITEM)], failures: [all(FAILURE)] };
  assert.deepEqual(toBookingConfirmResponse(frozen(response)), response);
});
