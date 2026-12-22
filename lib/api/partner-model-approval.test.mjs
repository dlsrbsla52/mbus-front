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

// 설계 변경(가부킹 완료와 계약 대상): 부킹의 `approval` 칸과 만료 없는 우리 부킹. 이름과 번호는 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const APPROVAL = {
  groupId: uuid(40),
  contractStartDate: '2030-07-01',
  contractEndDate: '2030-12-31',
  contractTargetName: '테스트병원',
};
const ADMIN_APPROVAL = { ...APPROVAL, contractTargetId: uuid(50) };
/** 계약 대상에만 있는 칸. 부킹 응답에는 남으면 안 된다. */
const TARGET_ONLY = { businessNo: '0000000000', address: '테스트 주소', memo: '테스트 메모', status: 'ACTIVE' };

const BOOKING = {
  bookingId: uuid(20),
  bookingGroupId: uuid(30),
  stopId: uuid(10),
  stopName: '테스트 정류장 1',
  status: 'APPROVED',
  desiredStartDate: '2030-07-01',
  requesterName: '테스트직원',
  createdAt: '2030-06-15T10:00:00+09:00',
};
const ADMIN_BOOKING = {
  ...BOOKING,
  agencyId: uuid(2),
  agencyName: '테스트파트너',
  requesterId: uuid(1),
  standardStopId: '900000001',
  zoneJudgement: 'ALLOWED',
};

// ── 파트너의 부킹

checkConverter('toPartnerBooking.approval', (raw) => toPartnerBooking({ ...BOOKING, approval: raw }).approval, {
  required: APPROVAL,
  nullable: true,
});

test('toPartnerBooking: approval이 없거나 null이면 결과에 approval 칸이 없다', () => {
  assert.deepEqual(toPartnerBooking(frozen(BOOKING)), BOOKING);
  assert.deepEqual(toPartnerBooking(frozen({ ...BOOKING, approval: null })), BOOKING);
});

test('toPartnerBooking: 가부킹 완료면 기간과 계약 대상 이름을 옮긴다', () => {
  assert.deepEqual(toPartnerBooking(frozen({ ...BOOKING, approval: APPROVAL })), { ...BOOKING, approval: APPROVAL });
});

test('toPartnerBooking: 파트너에게는 계약 대상 ID, 사업자등록번호, 주소, 메모가 남지 않는다', () => {
  const booking = toPartnerBooking(frozen({ ...ADMIN_BOOKING, approval: { ...ADMIN_APPROVAL, ...TARGET_ONLY } }));
  assert.deepEqual(booking, { ...BOOKING, approval: APPROVAL });
  assert.deepEqual(Reflect.ownKeys(booking.approval).sort(), [
    'contractEndDate',
    'contractStartDate',
    'contractTargetName',
    'groupId',
  ]);
});

test('toPartnerBookingDetail: 상세의 부킹도 같은 규칙으로 approval을 옮긴다', () => {
  const detail = toPartnerBookingDetail(
    frozen({ booking: { ...ADMIN_BOOKING, approval: { ...ADMIN_APPROVAL, ...TARGET_ONLY } }, history: [] }),
  );
  assert.deepEqual(detail.booking, { ...BOOKING, approval: APPROVAL });
  assert.throws(() => toPartnerBookingDetail({ booking: { ...BOOKING, approval: { ...APPROVAL, groupId: null } }, history: [] }));
});

// ── 관리자의 부킹

checkConverter(
  'toAdminPartnerBooking.approval',
  (raw) => toAdminPartnerBooking({ ...ADMIN_BOOKING, approval: raw }).approval,
  { required: ADMIN_APPROVAL, nullable: true },
);

test('toAdminPartnerBooking: approval이 없거나 null이면 결과에 approval 칸이 없다', () => {
  assert.deepEqual(toAdminPartnerBooking(frozen(ADMIN_BOOKING)), ADMIN_BOOKING);
  assert.deepEqual(toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, approval: null })), ADMIN_BOOKING);
});

test('toAdminPartnerBooking: 관리자에게는 계약 대상 ID까지 주고 사업자등록번호, 주소, 메모는 남지 않는다', () => {
  const booking = toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, approval: { ...ADMIN_APPROVAL, ...TARGET_ONLY } }));
  assert.deepEqual(booking, { ...ADMIN_BOOKING, approval: ADMIN_APPROVAL });
});

test('toAdminPartnerBookingDetail: 상세의 부킹도 approval에 계약 대상 ID가 있어야 한다', () => {
  const detail = toAdminPartnerBookingDetail(frozen({ booking: { ...ADMIN_BOOKING, approval: ADMIN_APPROVAL }, history: [] }));
  assert.deepEqual(detail.booking, { ...ADMIN_BOOKING, approval: ADMIN_APPROVAL });
  assert.throws(() => toAdminPartnerBookingDetail({ booking: { ...ADMIN_BOOKING, approval: APPROVAL }, history: [] }));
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
