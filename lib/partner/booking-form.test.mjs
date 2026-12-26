import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOKING_STATUSES } from '../api/partner-model.ts';
import {
  ADVERTISER_NAME_MAX_LENGTH,
  BOOKING_MEMO_MAX_LENGTH,
  bookingResultRows,
  canCancelBooking,
  commonMonthsOf,
  stopsWithInvalidMonths,
  toBookingRequest,
  validateBookingForm,
} from './booking-form.ts';
import { bookingErrorMessage } from './messages.ts';

const TODAY = '2030-06-15';
const id = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
// 설계 변경 2: 병원명(advertiserName), 계약 개월 수, 담당자 셋이 필수다. 담당자 값은 지어낸 값이다.
const values = (overrides = {}) =>
  Object.freeze({
    startDate: '2030-07-01',
    advertiserName: '테스트병원',
    memo: '테스트 메모',
    contractMonths: '6',
    contactName: '테스트담당',
    contactPhone: '010-0000-0000',
    contactEmail: 'contact@example.com',
    ...overrides,
  });
const selectionOf = (...numbers) =>
  new Map(numbers.map((n) => [id(n), { stopId: id(n), stopName: `테스트 정류장 ${n}`, arsNo: String(90000 + n) }]));

/** 오류가 달린 칸 이름. 문구는 비어 있지 않은지만 본다. */
function errorFields(overrides) {
  const errors = validateBookingForm(values(overrides), TODAY);
  for (const [field, message] of Object.entries(errors)) {
    assert.ok(typeof message === 'string' && message.trim() !== '', field);
  }
  return Object.keys(errors).sort();
}

test('문제가 없으면 오류가 없다. 메모는 비워도 되고 병원명은 비울 수 없다', () => {
  assert.deepEqual(validateBookingForm(values(), TODAY), {});
  assert.deepEqual(validateBookingForm(values({ memo: '' }), TODAY), {});
  assert.deepEqual(validateBookingForm(values({ memo: '   ' }), TODAY), {});
  assert.deepEqual(errorFields({ advertiserName: '' }), ['advertiserName']);
  assert.deepEqual(errorFields({ advertiserName: '   ' }), ['advertiserName']);
});

test('희망 시작일은 오늘부터 된다', () => {
  assert.deepEqual(errorFields({ startDate: '2030-06-14' }), ['startDate']);
  assert.deepEqual(errorFields({ startDate: '2030-06-15' }), []);
  assert.deepEqual(errorFields({ startDate: '2030-06-16' }), []);
  assert.deepEqual(errorFields({ startDate: '2029-12-31' }), ['startDate']);
});

test('희망 시작일은 달력에 있는 날짜여야 한다', () => {
  for (const startDate of ['', '2030-07-32', '2031-02-29', '2030-7-1', '20300701', '날짜 아님']) {
    assert.deepEqual(errorFields({ startDate }), ['startDate'], startDate);
  }
  assert.deepEqual(errorFields({ startDate: '2032-02-29' }), []);
});

test('광고주는 앞뒤 공백을 뺀 100자까지다', () => {
  assert.equal(ADVERTISER_NAME_MAX_LENGTH, 100);
  assert.deepEqual(errorFields({ advertiserName: '가'.repeat(99) }), []);
  assert.deepEqual(errorFields({ advertiserName: '가'.repeat(100) }), []);
  assert.deepEqual(errorFields({ advertiserName: '가'.repeat(101) }), ['advertiserName']);
  assert.deepEqual(errorFields({ advertiserName: `  ${'가'.repeat(100)}  ` }), []);
});

test('메모는 500자까지다', () => {
  assert.equal(BOOKING_MEMO_MAX_LENGTH, 500);
  assert.deepEqual(errorFields({ memo: '가'.repeat(499) }), []);
  assert.deepEqual(errorFields({ memo: '가'.repeat(500) }), []);
  assert.deepEqual(errorFields({ memo: '가'.repeat(501) }), ['memo']);
});

test('틀린 칸이 여럿이면 모두 알려 준다', () => {
  assert.deepEqual(
    errorFields({ startDate: '', advertiserName: '가'.repeat(101), memo: '가'.repeat(501) }),
    ['advertiserName', 'memo', 'startDate'],
  );
});

test('요청 본문: 정류장은 고른 순서이고 글자는 앞뒤 공백을 빼며 개월 수는 숫자다', () => {
  const selection = selectionOf(3, 1, 2);
  const request = toBookingRequest(
    selection,
    values({
      advertiserName: '  테스트 병원  ',
      memo: ' 첫 줄\n둘째 줄 ',
      contractMonths: ' 12 ',
      contactName: ' 테스트담당 ',
      contactPhone: ' 010-0000-0000 ',
      contactEmail: ' contact@example.com ',
    }),
  );
  assert.deepEqual(request, {
    stopIds: [id(3), id(1), id(2)],
    desiredStartDate: '2030-07-01',
    advertiserName: '테스트 병원',
    contractMonths: 12,
    contactName: '테스트담당',
    contactPhone: '010-0000-0000',
    contactEmail: 'contact@example.com',
    memo: '첫 줄\n둘째 줄',
  });
  assert.deepEqual(selection, selectionOf(3, 1, 2));
});

test('요청 본문: 비었거나 공백뿐인 메모는 칸이 없고 병원명과 담당자는 늘 있다', () => {
  const base = {
    stopIds: [id(1)],
    desiredStartDate: '2030-07-01',
    advertiserName: '테스트병원',
    contractMonths: 6,
    contactName: '테스트담당',
    contactPhone: '010-0000-0000',
    contactEmail: 'contact@example.com',
  };
  for (const blank of ['', '   ', '\n']) {
    assert.deepEqual(toBookingRequest(selectionOf(1), values({ memo: blank })), base, JSON.stringify(blank));
  }
  assert.deepEqual(toBookingRequest(selectionOf(1), values()), { ...base, memo: '테스트 메모' });
});

test('요청 본문: 개월 수가 1~60의 정수가 아니면 만들지 않고 던진다', () => {
  for (const contractMonths of ['', '0', '61', '1.5', 'abc', undefined]) {
    assert.throws(() => toBookingRequest(selectionOf(1), values({ contractMonths })), String(contractMonths));
  }
});

test('요청 본문: 공통과 다른 정류장만 정류장별 개월 수에 담는다', () => {
  const selection = selectionOf(1, 2, 3);
  const months = new Map([[id(1), ' 12 '], [id(2), '6'], [id(9), '3']]);
  const request = toBookingRequest(selection, values(), months);
  assert.equal(request.contractMonths, 6);
  assert.deepEqual(request.stopContractMonths, { [id(1)]: 12 });
  assert.equal('stopContractMonths' in toBookingRequest(selection, values()), false);
  for (const bad of ['', '0', '61']) {
    assert.throws(() => toBookingRequest(selection, values(), new Map([[id(3), bad]])), bad);
  }
});

test('정류장별 개월 수: 틀린 곳만 고른 순서로 알려 주고, 따로 적지 않은 곳은 공통 값으로 본다', () => {
  const selection = selectionOf(3, 1, 2);
  assert.deepEqual(stopsWithInvalidMonths(selection, '6', new Map([[id(3), '61'], [id(2), ''], [id(9), '0']])), [id(3), id(2)]);
  assert.deepEqual(stopsWithInvalidMonths(selection, '', new Map([[id(1), '60']])), [id(3), id(2)]);
  assert.deepEqual(stopsWithInvalidMonths(selection, '1', new Map()), []);
});

test('공통 개월 수: 비워 두면 첫 정류장의 값을 쓴다', () => {
  const months = new Map([[id(2), '12'], [id(1), '3']]);
  assert.equal(commonMonthsOf(selectionOf(2, 1), '', months), '12');
  assert.equal(commonMonthsOf(selectionOf(2, 1), '6', months), '6');
  assert.equal(commonMonthsOf(selectionOf(5), '', months), '');
  assert.equal(commonMonthsOf(new Map(), '', months), '');
  const request = toBookingRequest(selectionOf(2, 1), values({ contractMonths: commonMonthsOf(selectionOf(2, 1), '', months) }), months);
  assert.equal(request.contractMonths, 12);
  assert.deepEqual(request.stopContractMonths, { [id(1)]: 3 });
});

const SERVER = '서버가 보낸 문구';
const succeeded = (n) => ({ stopId: id(n), success: true, bookingId: id(900 + n), holdExpiresAt: '2030-06-22T10:00:00+09:00' });
const failed = (n, errorCode, message = SERVER) => ({ stopId: id(n), success: false, errorCode, message });
const responseOf = (...results) => Object.freeze({
  successCount: results.filter((item) => item.success).length,
  failureCount: results.filter((item) => !item.success).length,
  results: Object.freeze(results),
});

test('신청 결과: 응답 순서대로 정류장 이름과 성공·실패 이유를 보여 준다', () => {
  const rows = bookingResultRows(selectionOf(1, 2, 3), responseOf(failed(3, 'R0016'), succeeded(1), failed(2, 'R0015')));
  assert.deepEqual(rows, [
    { stopId: id(3), stopName: '테스트 정류장 3', success: false, message: SERVER, retryable: false },
    { stopId: id(1), stopName: '테스트 정류장 1', success: true, message: null, retryable: false },
    { stopId: id(2), stopName: '테스트 정류장 2', success: false, message: SERVER, retryable: false },
  ]);
});

test('신청 결과: R0014, 00270, 00100으로 실패한 곳만 다시 신청할 수 있다', () => {
  const codes = ['R0014', '00270', '00100', 'R0003', 'R0009', 'R0016', '00290', undefined];
  const selection = selectionOf(...codes.map((_, i) => i + 1));
  const rows = bookingResultRows(selection, responseOf(...codes.map((code, i) => failed(i + 1, code)), succeeded(9)));
  assert.deepEqual(rows.map((row) => row.retryable), [true, true, true, false, false, false, false, false, false]);
});

test('신청 결과: 다시 신청할 수 있는 R0014와 없는 R0009 모두 부킹용 문구를 쓴다', () => {
  const [busy, limit] = bookingResultRows(selectionOf(1, 2), responseOf(failed(1, 'R0014'), failed(2, 'R0009')));
  assert.equal(busy.retryable, true);
  assert.equal(busy.message, bookingErrorMessage('R0014', SERVER, '기본 문구'));
  assert.equal(limit.retryable, false);
  assert.equal(limit.message, bookingErrorMessage('R0009', SERVER, '기본 문구'));
});

test('신청 결과: 실패했는데 문구가 없어도 이유 칸이 비지 않는다', () => {
  const results = [{ stopId: id(1), success: false }, { stopId: id(2), success: false, errorCode: 'NEW_CODE', message: '  ' }];
  for (const row of bookingResultRows(selectionOf(1, 2), responseOf(...results))) {
    assert.ok(typeof row.message === 'string' && row.message.trim() !== '', row.stopId);
    assert.equal(row.retryable, false);
  }
});

test('신청 결과: 선택에 없는 정류장은 이름 자리에 ID를 쓰고, 결과가 없으면 빈 목록이다', () => {
  const [row] = bookingResultRows(selectionOf(1), responseOf(succeeded(7)));
  assert.equal(row.stopName, id(7));
  assert.deepEqual(bookingResultRows(selectionOf(1), responseOf()), []);
});

test('승인 대기인 부킹만 취소할 수 있다', () => {
  assert.deepEqual(BOOKING_STATUSES.filter((status) => canCancelBooking(status)), ['PENDING']);
  assert.equal(canCancelBooking('NEW_STATUS'), false);
});
