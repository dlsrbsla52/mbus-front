import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import {
  toAdminPartnerBooking,
  toAdminPartnerBookingDetail,
  toPartnerBooking,
  toPartnerBookingDetail,
  toPartnerStop,
} from './partner-model.ts';
import { requirePageOf } from './response-values.ts';

// 설계 변경 2(확정 단계): 부킹의 `approval` 칸은 `confirmation`으로 바뀌고 확정(CONFIRMED)일 때만 온다.
// 설계 변경 1의 만료 없는 우리 부킹은 그대로다. 이름과 번호, 금액은 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

/** 파트너에게 보이는 확정 정보. */
const CONFIRMATION = {
  contractStartDate: '2030-07-01',
  contractEndDate: '2030-12-31',
  contractTargetName: '테스트병원',
};
/** 관리자에게만 보이는 확정 정보의 필수 칸(단가는 아래에서 따로 본다). */
const ADMIN_REQUIRED = {
  ...CONFIRMATION,
  groupId: uuid(40),
  contractTargetId: uuid(50),
  bookingDate: '2030-06-20',
  paymentType: 'MONTHLY',
  grade: 'SA',
  unitPriceSource: 'GRADE',
};
const ADMIN_OPTIONAL = {
  regionName: '테스트시 테스트구',
  creativeNote: '테스트 시안',
  reportNote: '테스트 관리보고일자',
  replacementNote: '테스트 교체',
  note: '테스트 비고',
};
const UNIT_PRICE = 1000000;
const ADMIN_CONFIRMATION = { ...ADMIN_REQUIRED, unitPrice: UNIT_PRICE, ...ADMIN_OPTIONAL };
/** 계약 대상에만 있는 칸. 부킹 응답에는 남으면 안 된다. */
const TARGET_ONLY = { businessNo: '0000000000', address: '테스트 주소', memo: '테스트 메모', status: 'ACTIVE' };
/** 설계 변경 1의 승인 정보. 이제 와도 남지 않는다. */
const OLD_APPROVAL = { groupId: uuid(41), contractStartDate: '2030-07-01', contractEndDate: '2030-12-31', contractTargetName: '테스트병원' };

const BOOKING = {
  bookingId: uuid(20),
  bookingGroupId: uuid(30),
  stopId: uuid(10),
  stopName: '테스트 정류장 1',
  status: 'CONFIRMED',
  desiredStartDate: '2030-07-01',
  advertiserName: '테스트병원',
  requesterName: '테스트직원',
  createdAt: '2030-06-15T10:00:00+09:00',
};
const ADMIN_BOOKING = {
  ...BOOKING,
  agencyId: uuid(2),
  agencyName: '테스트파트너',
  requesterId: uuid(1),
  standardStopId: '900000001',
};

// ── 파트너의 부킹

checkConverter('toPartnerBooking.confirmation', (raw) => toPartnerBooking({ ...BOOKING, confirmation: raw }).confirmation, {
  required: CONFIRMATION,
  nullable: true,
});

test('toPartnerBooking: confirmation이 없거나 null이면 결과에 confirmation 칸이 없다', () => {
  assert.deepEqual(toPartnerBooking(frozen(BOOKING)), BOOKING);
  assert.deepEqual(toPartnerBooking(frozen({ ...BOOKING, confirmation: null })), BOOKING);
});

test('toPartnerBooking: 확정이면 기간과 계약 대상 이름을 옮긴다', () => {
  assert.deepEqual(toPartnerBooking(frozen({ ...BOOKING, confirmation: CONFIRMATION })), { ...BOOKING, confirmation: CONFIRMATION });
});

test('toPartnerBooking: 파트너에게는 단가, 등급, 계약 대상 ID, 사업자등록번호, 주소, 메모, 글자 칸이 남지 않는다', () => {
  const booking = toPartnerBooking(frozen({ ...ADMIN_BOOKING, confirmation: { ...ADMIN_CONFIRMATION, ...TARGET_ONLY } }));
  assert.deepEqual(booking, { ...BOOKING, confirmation: CONFIRMATION });
  assert.deepEqual(Reflect.ownKeys(booking.confirmation).sort(), ['contractEndDate', 'contractStartDate', 'contractTargetName']);
});

test('toPartnerBookingDetail: 상세의 부킹도 같은 규칙으로 confirmation을 옮긴다', () => {
  const detail = toPartnerBookingDetail(
    frozen({ booking: { ...ADMIN_BOOKING, confirmation: { ...ADMIN_CONFIRMATION, ...TARGET_ONLY } }, history: [] }),
  );
  assert.deepEqual(detail.booking, { ...BOOKING, confirmation: CONFIRMATION });
  assert.throws(() =>
    toPartnerBookingDetail({ booking: { ...BOOKING, confirmation: { ...CONFIRMATION, contractTargetName: null } }, history: [] }),
  );
});

test('toPartnerBooking: 설계 변경 1의 approval 칸은 와도 남지 않는다', () => {
  for (const status of ['APPROVED', 'CONFIRMED']) {
    const booking = toPartnerBooking(frozen({ ...BOOKING, status, approval: OLD_APPROVAL }));
    assert.deepEqual(booking, { ...BOOKING, status }, status);
    assert.equal(Object.hasOwn(booking, 'approval'), false, status);
  }
});

// ── 관리자의 부킹

/** 단가를 뺀 칸을 공통 규칙으로 본다. 단가는 숫자 글자도 받아 공통 규칙의 "타입이 다르면 던진다"와 맞지 않아 따로 본다. */
const adminConfirmationWithoutPrice = (raw) => {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? { unitPrice: UNIT_PRICE, ...raw } : raw;
  const confirmation = toAdminPartnerBooking({ ...ADMIN_BOOKING, confirmation: input }).confirmation;
  if (confirmation === undefined) return undefined;
  const { unitPrice, ...rest } = confirmation;
  assert.equal(unitPrice, UNIT_PRICE);
  return rest;
};

checkConverter('toAdminPartnerBooking.confirmation', adminConfirmationWithoutPrice, {
  required: ADMIN_REQUIRED,
  optional: ADMIN_OPTIONAL,
  nullable: true,
});

test('toAdminPartnerBooking: confirmation이 없거나 null이면 결과에 confirmation 칸이 없다', () => {
  assert.deepEqual(toAdminPartnerBooking(frozen(ADMIN_BOOKING)), ADMIN_BOOKING);
  assert.deepEqual(toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, confirmation: null })), ADMIN_BOOKING);
});

test('toAdminPartnerBooking: 관리자에게는 그룹, 계약 대상 ID, 부킹일, 납부 방식, 등급, 단가와 출처, 지역, 글자 칸을 준다', () => {
  const booking = toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, confirmation: { ...ADMIN_CONFIRMATION, ...TARGET_ONLY } }));
  assert.deepEqual(booking, { ...ADMIN_BOOKING, confirmation: ADMIN_CONFIRMATION });
});

test('toAdminPartnerBooking: 단가는 숫자와 숫자 글자를 받고, 없거나 숫자가 아니면 던진다', () => {
  const priceOf = (unitPrice) =>
    toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, confirmation: { ...ADMIN_REQUIRED, unitPrice } })).confirmation.unitPrice;
  assert.equal(priceOf(1000000), 1000000);
  assert.equal(priceOf('1000000'), 1000000);
  assert.equal(priceOf('1000000.00'), 1000000);
  assert.throws(() => toAdminPartnerBooking({ ...ADMIN_BOOKING, confirmation: ADMIN_REQUIRED }), '단가 없음');
  for (const unitPrice of [null, '', '  ', 'abc', true, {}]) {
    assert.throws(() => priceOf(unitPrice), JSON.stringify(unitPrice));
  }
});

test('toAdminPartnerBooking: 모르는 등급, 납부 방식, 단가 출처는 그대로 둔다', () => {
  const unknown = { ...ADMIN_REQUIRED, unitPrice: UNIT_PRICE, grade: 'NEW_GRADE', paymentType: 'NEW_PLAN', unitPriceSource: 'NEW_SOURCE' };
  assert.deepEqual(toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, confirmation: unknown })).confirmation, unknown);
});

test('toAdminPartnerBookingDetail: 상세의 부킹도 confirmation에 관리자 칸이 있어야 한다', () => {
  const detail = toAdminPartnerBookingDetail(frozen({ booking: { ...ADMIN_BOOKING, confirmation: ADMIN_CONFIRMATION }, history: [] }));
  assert.deepEqual(detail.booking, { ...ADMIN_BOOKING, confirmation: ADMIN_CONFIRMATION });
  // 파트너용 세 칸만 있으면 던진다.
  assert.throws(() => toAdminPartnerBookingDetail({ booking: { ...ADMIN_BOOKING, confirmation: CONFIRMATION }, history: [] }));
});

test('toAdminPartnerBooking: 설계 변경 1의 approval 칸은 와도 남지 않는다', () => {
  const booking = toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, status: 'APPROVED', approval: { ...OLD_APPROVAL, contractTargetId: uuid(50) } }));
  assert.deepEqual(booking, { ...ADMIN_BOOKING, status: 'APPROVED' });
});

// ── 만료 없는 우리 부킹

const STOP = { stopId: uuid(10), standardStopId: '900000001', stopName: '테스트 정류장 1', state: 'OURS' };
const NO_EXPIRY = { bookingId: uuid(20), status: 'APPROVED' };

test('toPartnerStop: 만료 일시가 없거나 null인 우리 부킹을 받고 결과에 만료 칸이 없다', () => {
  assert.deepEqual(toPartnerStop(frozen({ ...STOP, ourBooking: NO_EXPIRY })), { ...STOP, ourBooking: NO_EXPIRY });
  assert.deepEqual(
    toPartnerStop(frozen({ ...STOP, ourBooking: { ...NO_EXPIRY, holdExpiresAt: null } })),
    { ...STOP, ourBooking: NO_EXPIRY },
  );
});

test('정류장 찾기: 만료 없는 우리 부킹이 하나 있어도 목록 전체를 읽는다', () => {
  const items = [
    { ...STOP, stopId: uuid(11), ourBooking: { bookingId: uuid(21), status: 'PENDING', holdExpiresAt: '2030-06-22T10:00:00+09:00' } },
    { ...STOP, stopId: uuid(12), ourBooking: NO_EXPIRY },
    { stopId: uuid(13), standardStopId: '900000003', stopName: '테스트 정류장 3', state: 'AVAILABLE' },
  ];
  const page = requirePageOf(frozen({ items, totalCnt: 3, pageRows: 20, pageNum: 0 }), '정류장', toPartnerStop);
  assert.deepEqual(page.content, items);
});

test('정류장 찾기: 확정된 우리 부킹은 만료 없이 OURS다', () => {
  const confirmed = { bookingId: uuid(22), status: 'CONFIRMED' };
  assert.deepEqual(toPartnerStop(frozen({ ...STOP, ourBooking: confirmed })), { ...STOP, ourBooking: confirmed });
});
