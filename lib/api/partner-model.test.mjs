import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import {
  ACTOR_TYPE_LABEL,
  BOARD_STATUS_LABEL,
  BOOKING_ACTION_LABEL,
  BOOKING_ACTIONS,
  BOOKING_STATUS_LABEL,
  BOOKING_STATUSES,
  STOP_STATE_LABEL,
  boardRegionLabel,
  toAdminPartnerBooking,
  toAdminPartnerBookingDetail,
  toBookingBoardStop,
  toBookingProcessResponse,
  toPartnerAccount,
  toPartnerBooking,
  toPartnerBookingCreateResponse,
  toPartnerBookingDetail,
  toPartnerMe,
  toPartnerStop,
} from './partner-model.ts';

// 정류장·회사·사람 이름은 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const ME = {
  memberId: uuid(1),
  loginId: 'test_partner',
  memberName: '테스트직원',
  agencyId: uuid(2),
  agencyName: '테스트파트너',
  bookingLimit: 200,
  bookingCount: 12,
};

const OUR_BOOKING = { bookingId: uuid(20), status: 'PENDING', holdExpiresAt: '2030-06-22T10:00:00+09:00' };

const STOP = {
  required: { stopId: uuid(10), standardStopId: '900000001', stopName: '테스트 정류장 1', state: 'OURS' },
  optional: { arsNo: '90001', ourBooking: OUR_BOOKING },
};

const BOARD_STOP = {
  required: { stopId: uuid(10), stopName: '테스트 정류장 1', status: 'CONFIRMED' },
  optional: { arsNo: '90001', adEndDate: '2030-12-31', regionName: '서울특별시 종로구' },
};

const BOOKING = {
  required: {
    bookingId: uuid(20),
    bookingGroupId: uuid(30),
    stopId: uuid(10),
    stopName: '테스트 정류장 1',
    status: 'APPROVED',
    desiredStartDate: '2030-07-01',
    // 설계 변경 2: 병원명은 신청에 필수라 응답에 늘 있다.
    advertiserName: '테스트병원',
    requesterName: '테스트직원',
    createdAt: '2030-06-15T10:00:00+09:00',
  },
  optional: {
    arsNo: '90001',
    // 설계 변경 2: 신청 정보. 설계 변경 2 전의 부킹에는 없다.
    contractMonths: 6,
    contactName: '테스트담당',
    contactPhone: '010-0000-0000',
    contactEmail: 'contact@example.com',
    memo: '테스트 메모',
    holdExpiresAt: '2030-06-22T10:00:00+09:00',
    decisionReason: '테스트 사유',
  },
};

const ADMIN_ONLY = {
  required: {
    agencyId: uuid(2),
    agencyName: '테스트파트너',
    requesterId: uuid(1),
    standardStopId: '900000001',
  },
  // 설계 변경 2: 구역 판정(zoneJudgement) 대신 지역 이름을 보인다.
  optional: { xCrd: '127.0000001', yCrd: '37.0000001', salesGrade: 'SSA', regionName: '테스트시 테스트구' },
};

const ADMIN_BOOKING = {
  required: { ...BOOKING.required, ...ADMIN_ONLY.required },
  optional: { ...BOOKING.optional, ...ADMIN_ONLY.optional },
};

const HISTORY = {
  required: { action: 'HOLD_CHANGED', actorType: 'ADMIN', createdAt: '2030-06-16T10:00:00+09:00' },
  optional: { reason: '테스트 사유', holdExpiresAt: '2030-06-30T10:00:00+09:00' },
};

const ADMIN_HISTORY = {
  required: { ...HISTORY.required, toStatus: 'APPROVED' },
  optional: { ...HISTORY.optional, fromStatus: 'APPROVED', actorId: uuid(3), actorName: '테스트관리자' },
};

const all = ({ required, optional = {} }) => ({ ...required, ...optional });

// ── 이름표

test('부킹 상태 이름표', () => {
  assert.deepEqual(BOOKING_STATUS_LABEL, {
    PENDING: '가부킹 신청',
    APPROVED: '가부킹 완료',
    CONFIRMED: '부킹 확정',
    REJECTED: '반려',
    CANCELLED: '취소',
    EXPIRED: '기한 지남',
    COMPLETED: '계약 완료',
  });
  assert.deepEqual([...BOOKING_STATUSES].sort(), Object.keys(BOOKING_STATUS_LABEL).sort());
});

test('이력 동작 이름표', () => {
  assert.deepEqual(BOOKING_ACTION_LABEL, {
    REQUESTED: '신청',
    APPROVED: '승인',
    REJECTED: '반려',
    CANCELLED: '신청 취소',
    HOLD_CHANGED: '기한 변경',
    APPROVAL_CANCELLED: '가부킹 취소',
    CONFIRMED: '확정',
    CONFIRM_UPDATED: '확정 정보 수정',
    CONFIRM_REVERTED: '확정 되돌리기',
    EXPIRED: '기한 지남',
    COMPLETED: '계약 완료',
  });
  assert.deepEqual([...BOOKING_ACTIONS].sort(), Object.keys(BOOKING_ACTION_LABEL).sort());
});

// 설계 변경 2: 구역 밖(OUT_OF_ZONE)과 구역 판정 이름표가 없어진다.
test('처리한 쪽, 정류장 상태 이름표', () => {
  assert.deepEqual(ACTOR_TYPE_LABEL, { PARTNER: '파트너', ADMIN: '관리자', SYSTEM: '자동' });
  assert.deepEqual(STOP_STATE_LABEL, {
    AVAILABLE: '부킹 가능',
    BOOKED: '부킹 불가',
    OURS: '부킹 불가',
  });
});

// ── 내 정보

checkConverter('toPartnerMe', toPartnerMe, { required: ME });

test('toPartnerMe: 한도와 사용 수는 0도 받고, 숫자로 된 글자는 받지 않는다', () => {
  const none = { ...ME, bookingLimit: 0, bookingCount: 0 };
  assert.deepEqual(toPartnerMe(frozen(none)), none);
  assert.throws(() => toPartnerMe({ ...ME, bookingLimit: '200' }));
  assert.throws(() => toPartnerMe({ ...ME, bookingCount: '0' }));
});

// ── 정류장 찾기

checkConverter('toPartnerStop', toPartnerStop, STOP);

// 만료 일시가 없으면 만료 없음이다(필수 칸이 아니다).
checkConverter('toPartnerStop.ourBooking', (raw) => toPartnerStop({ ...all(STOP), ourBooking: raw }).ourBooking, {
  required: { bookingId: OUR_BOOKING.bookingId, status: OUR_BOOKING.status },
  optional: { holdExpiresAt: OUR_BOOKING.holdExpiresAt },
  nullable: true,
});

test('toPartnerStop: 우리 부킹인데 부킹 정보가 없어도 던지지 않는다', () => {
  assert.deepEqual(toPartnerStop(frozen(STOP.required)), STOP.required);
});

test('toPartnerStop: 모르는 상태는 그대로 둔다', () => {
  assert.equal(toPartnerStop({ ...STOP.required, state: 'NEW_STATE' }).state, 'NEW_STATE');
  const stop = toPartnerStop({ ...all(STOP), ourBooking: { ...OUR_BOOKING, status: 'NEW_STATUS' } });
  assert.equal(stop.ourBooking.status, 'NEW_STATUS');
});

test('toPartnerStop: 등급과 단가가 섞여 와도 남지 않는다', () => {
  assert.deepEqual(toPartnerStop(frozen({ ...all(STOP), salesGrade: 'SSA', grade: 'SSA', unitPrice: 12345 })), all(STOP));
});

// ── 부킹 현황판

checkConverter('toBookingBoardStop', toBookingBoardStop, BOARD_STOP);

test('toBookingBoardStop: 다른 회사의 부킹 정보가 섞여 와도 화면에 쓰는 칸만 남는다', () => {
  const leaked = {
    ...all(ADMIN_BOOKING),
    ...all(BOARD_STOP),
    ours: false,
    state: 'BOOKED',
    ourBooking: OUR_BOOKING,
    agency: { id: uuid(2), name: '테스트파트너' },
  };
  const stop = toBookingBoardStop(frozen(leaked));
  assert.deepEqual(stop, all(BOARD_STOP));
  assert.deepEqual(Reflect.ownKeys(stop).sort(), ['adEndDate', 'arsNo', 'regionName', 'status', 'stopId', 'stopName']);
});

test('현황판 상태 이름: 부킹 상태는 내 부킹과 같고 계약은 "계약 중"이다', () => {
  assert.deepEqual(BOARD_STATUS_LABEL, { PENDING: '가부킹 신청', APPROVED: '가부킹 완료', CONFIRMED: '부킹 확정', CONTRACTED: '계약 중' });
});

test('boardRegionLabel: 서울은 구 이름만, 다른 지역은 전체 이름, 없으면 줄표', () => {
  assert.equal(boardRegionLabel('서울특별시 종로구'), '종로구');
  assert.equal(boardRegionLabel('경기도 수원시'), '경기도 수원시');
  assert.equal(boardRegionLabel('서울특별시'), '서울특별시');
  assert.equal(boardRegionLabel(undefined), '—');
  assert.equal(boardRegionLabel(''), '—');
});

// ── 신청 결과

const CREATED = { stopId: uuid(10), success: true, bookingId: uuid(20), holdExpiresAt: '2030-06-22T10:00:00+09:00' };
const REFUSED = { stopId: uuid(11), success: false, errorCode: 'R0016', message: '이미 부킹된 정류장입니다.' };

checkConverter('toPartnerBookingCreateResponse', toPartnerBookingCreateResponse, {
  required: { successCount: 1, failureCount: 1, results: [CREATED, REFUSED] },
  optional: { bookingGroupId: uuid(30) },
});

checkConverter(
  'toPartnerBookingCreateResponse.results',
  (raw) => toPartnerBookingCreateResponse({ successCount: 1, failureCount: 0, results: [raw] }).results[0],
  {
    required: { stopId: uuid(10), success: true },
    optional: { bookingId: uuid(20), holdExpiresAt: '2030-06-22T10:00:00+09:00', errorCode: 'R0014', message: '테스트 문구' },
  },
);

test('toPartnerBookingCreateResponse: 결과 순서를 지키고 빈 목록과 0을 받는다', () => {
  const results = [REFUSED, CREATED, { ...REFUSED, stopId: uuid(9) }];
  const response = toPartnerBookingCreateResponse(frozen({ successCount: 1, failureCount: 2, results }));
  assert.deepEqual(response.results.map((item) => item.stopId), [uuid(11), uuid(10), uuid(9)]);

  const empty = { successCount: 0, failureCount: 0, results: [] };
  assert.deepEqual(toPartnerBookingCreateResponse(frozen(empty)), empty);
});

// ── 내 부킹

checkConverter('toPartnerBooking', toPartnerBooking, BOOKING);

test('toPartnerBooking: 관리자용 칸이 섞여 와도 남지 않는다', () => {
  assert.deepEqual(toPartnerBooking(frozen(all(ADMIN_BOOKING))), all(BOOKING));
});

test('toPartnerBooking: 모르는 상태는 그대로 둔다', () => {
  assert.equal(toPartnerBooking({ ...all(BOOKING), status: 'NEW_STATUS' }).status, 'NEW_STATUS');
});

checkConverter('toPartnerBookingDetail', toPartnerBookingDetail, {
  required: { booking: all(BOOKING), history: [all(HISTORY), HISTORY.required] },
});

checkConverter(
  'toPartnerBookingDetail.booking',
  (raw) => toPartnerBookingDetail({ booking: raw, history: [] }).booking,
  BOOKING,
);

checkConverter(
  'toPartnerBookingDetail.history',
  (raw) => toPartnerBookingDetail({ booking: all(BOOKING), history: [raw] }).history[0],
  HISTORY,
);

test('toPartnerBookingDetail: 이력 순서를 지키고 빈 이력을 받는다', () => {
  const history = ['REQUESTED', 'APPROVED', 'HOLD_CHANGED', 'APPROVAL_CANCELLED'].map((action, index) => ({
    ...HISTORY.required,
    action,
    // 시각이 거꾸로여도 받은 순서를 바꾸지 않는다.
    createdAt: `2030-06-${20 - index}T10:00:00+09:00`,
  }));
  assert.deepEqual(toPartnerBookingDetail(frozen({ booking: all(BOOKING), history })).history, history);
  assert.deepEqual(toPartnerBookingDetail(frozen({ booking: all(BOOKING), history: [] })).history, []);
});

test('toPartnerBookingDetail: 처리한 관리자와 관리자용 칸이 섞여 와도 남지 않는다', () => {
  const detail = toPartnerBookingDetail(frozen({ booking: all(ADMIN_BOOKING), history: [all(ADMIN_HISTORY)] }));
  assert.deepEqual(detail, { booking: all(BOOKING), history: [all(HISTORY)] });
});

test('toPartnerBookingDetail: 모르는 동작과 처리한 쪽은 그대로 둔다', () => {
  const [entry] = toPartnerBookingDetail({
    booking: all(BOOKING),
    history: [{ ...HISTORY.required, action: 'NEW_ACTION', actorType: 'NEW_ACTOR' }],
  }).history;
  assert.equal(entry.action, 'NEW_ACTION');
  assert.equal(entry.actorType, 'NEW_ACTOR');
});

// ── 부킹 관리

checkConverter('toAdminPartnerBooking', toAdminPartnerBooking, ADMIN_BOOKING);

test('toAdminPartnerBooking: 모르는 등급은 그대로 두고 좌표는 글자 그대로다', () => {
  const booking = toAdminPartnerBooking({
    ...all(ADMIN_BOOKING),
    salesGrade: 'NEW_GRADE',
    xCrd: '127.10',
    yCrd: '37.50',
  });
  assert.equal(booking.salesGrade, 'NEW_GRADE');
  assert.equal(booking.xCrd, '127.10');
  assert.equal(booking.yCrd, '37.50');
});

checkConverter('toAdminPartnerBookingDetail', toAdminPartnerBookingDetail, {
  required: { booking: all(ADMIN_BOOKING), history: [all(ADMIN_HISTORY)] },
});

checkConverter(
  'toAdminPartnerBookingDetail.booking',
  (raw) => toAdminPartnerBookingDetail({ booking: raw, history: [] }).booking,
  ADMIN_BOOKING,
);

checkConverter(
  'toAdminPartnerBookingDetail.history',
  (raw) => toAdminPartnerBookingDetail({ booking: all(ADMIN_BOOKING), history: [raw] }).history[0],
  ADMIN_HISTORY,
);

test('toAdminPartnerBookingDetail: 신청에는 이전 상태가, 자동 만료에는 처리한 사람이 없다', () => {
  const history = [
    { action: 'REQUESTED', toStatus: 'PENDING', actorType: 'PARTNER', actorId: uuid(1), actorName: '테스트직원', createdAt: '2030-06-15T10:00:00+09:00' },
    { action: 'EXPIRED', fromStatus: 'PENDING', toStatus: 'EXPIRED', actorType: 'SYSTEM', createdAt: '2030-06-22T10:00:00+09:00' },
  ];
  assert.deepEqual(toAdminPartnerBookingDetail(frozen({ booking: all(ADMIN_BOOKING), history })).history, history);
});

checkConverter('toBookingProcessResponse', toBookingProcessResponse, {
  required: {
    successCount: 1,
    failureCount: 1,
    results: [
      { bookingId: uuid(20), success: true },
      { bookingId: uuid(21), success: false, errorCode: 'R0006', message: '테스트 문구' },
    ],
  },
});

checkConverter(
  'toBookingProcessResponse.results',
  (raw) => toBookingProcessResponse({ successCount: 0, failureCount: 1, results: [raw] }).results[0],
  { required: { bookingId: uuid(20), success: false }, optional: { errorCode: 'R0006', message: '테스트 문구' } },
);

// ── 파트너 계정

const ACCOUNT = {
  memberId: uuid(1),
  loginId: 'test_partner',
  memberName: '테스트직원',
  email: 'partner@example.com',
  phoneNumber: '01000000000',
  status: 'ACTIVE',
  passwordChangeRequired: false,
  createdAt: '2030-06-15T10:00:00+09:00',
};

checkConverter('toPartnerAccount', toPartnerAccount, { required: ACCOUNT });

test('toPartnerAccount: 비밀번호가 섞여 와도 남지 않고, 모르는 상태는 그대로 둔다', () => {
  assert.deepEqual(toPartnerAccount(frozen({ ...ACCOUNT, password: 'dummy-password', passwordHash: 'dummy-hash' })), ACCOUNT);
  assert.equal(toPartnerAccount({ ...ACCOUNT, status: 'NEW_STATUS' }).status, 'NEW_STATUS');
});
