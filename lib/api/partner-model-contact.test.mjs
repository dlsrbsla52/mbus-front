import assert from 'node:assert/strict';
import test from 'node:test';
import { checkConverter, frozen } from '../../scripts/test/converter-checks.mjs';
import {
  UNIT_PRICE_SOURCE_LABEL,
  toAdminPartnerBooking,
  toPartnerBooking,
  toPartnerMe,
} from './partner-model.ts';

// 설계 변경 2: 신청 정보(병원명 필수, 개월 수, 담당자), 내 정보의 lastContact, 구역 판정이 없어진 관리자 부킹.
// 이름, 연락처, 메일은 모두 지어낸 값이다.
const uuid = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;

const CONTACT = { contactName: '테스트담당', contactPhone: '010-0000-0000', contactEmail: 'contact@example.com' };

const ME = {
  memberId: uuid(1),
  loginId: 'test_partner',
  memberName: '테스트직원',
  agencyId: uuid(2),
  agencyName: '테스트파트너',
  bookingLimit: 200,
  bookingCount: 12,
};

const BOOKING = {
  bookingId: uuid(20),
  bookingGroupId: uuid(30),
  stopId: uuid(10),
  stopName: '테스트 정류장 1',
  status: 'PENDING',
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

// ── 이름표

test('단가 출처 이름표', () => {
  assert.deepEqual(UNIT_PRICE_SOURCE_LABEL, { MANUAL: '직접 입력', STOP: '정류장 예외 단가', GRADE: '등급별 단가' });
});

// ── 내 정보의 마지막 담당자

checkConverter('toPartnerMe.lastContact', (raw) => toPartnerMe({ ...ME, lastContact: raw }).lastContact, {
  required: CONTACT,
  nullable: true,
});

test('toPartnerMe: 마지막 담당자가 없거나 null이면 결과에 칸이 없다', () => {
  assert.deepEqual(toPartnerMe(frozen(ME)), ME);
  assert.deepEqual(toPartnerMe(frozen({ ...ME, lastContact: null })), ME);
});

test('toPartnerMe: 마지막 담당자가 있으면 세 칸을 옮기고 다른 칸은 버린다', () => {
  const me = toPartnerMe(frozen({ ...ME, lastContact: { ...CONTACT, memberId: uuid(9), requesterName: '테스트동료' } }));
  assert.deepEqual(me, { ...ME, lastContact: CONTACT });
});

// ── 부킹의 신청 정보

test('toPartnerBooking: 병원명이 없거나 null이면 던진다(설계 변경 2부터 필수)', () => {
  const { advertiserName, ...withoutName } = BOOKING;
  assert.equal(advertiserName, '테스트병원');
  assert.deepEqual(toPartnerBooking(frozen(BOOKING)), BOOKING);
  assert.throws(() => toPartnerBooking(withoutName));
  assert.throws(() => toPartnerBooking({ ...BOOKING, advertiserName: null }));
  assert.throws(() => toAdminPartnerBooking({ ...ADMIN_BOOKING, advertiserName: undefined }));
});

test('toPartnerBooking: 개월 수와 담당자를 옮기고, 설계 변경 2 전의 부킹처럼 없으면 칸이 없다', () => {
  const full = { ...BOOKING, contractMonths: 12, ...CONTACT };
  assert.deepEqual(toPartnerBooking(frozen(full)), full);
  assert.deepEqual(toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, contractMonths: 12, ...CONTACT })), {
    ...ADMIN_BOOKING,
    contractMonths: 12,
    ...CONTACT,
  });
  const empty = { ...BOOKING, contractMonths: null, contactName: null, contactPhone: null, contactEmail: null };
  assert.deepEqual(toPartnerBooking(frozen(empty)), BOOKING);
});

test('toPartnerBooking: 개월 수가 숫자가 아니거나 담당자가 글자가 아니면 던진다', () => {
  // 올바른 값은 통과해야 한다.
  assert.equal(toPartnerBooking({ ...BOOKING, contractMonths: 1 }).contractMonths, 1);
  for (const contractMonths of ['6', true, {}]) {
    assert.throws(() => toPartnerBooking({ ...BOOKING, contractMonths }), JSON.stringify(contractMonths));
  }
  for (const key of Object.keys(CONTACT)) {
    assert.throws(() => toPartnerBooking({ ...BOOKING, ...CONTACT, [key]: 123 }), key);
  }
});

// ── 구역 판정이 없어진 관리자 부킹

test('toAdminPartnerBooking: 구역 판정이 없어도 던지지 않고, 와도 남지 않는다', () => {
  assert.deepEqual(toAdminPartnerBooking(frozen(ADMIN_BOOKING)), ADMIN_BOOKING);
  for (const zoneJudgement of ['ALLOWED', 'OTHER_ZONE', 'NO_ZONE', 'UNKNOWN_REGION', null]) {
    const booking = toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, zoneJudgement }));
    assert.equal(Object.hasOwn(booking, 'zoneJudgement'), false, String(zoneJudgement));
  }
});

test('toAdminPartnerBooking: 지역 이름은 선택이고 파트너에게는 남지 않는다', () => {
  const withRegion = { ...ADMIN_BOOKING, regionName: '테스트시 테스트구' };
  assert.deepEqual(toAdminPartnerBooking(frozen(withRegion)), withRegion);
  assert.deepEqual(toAdminPartnerBooking(frozen({ ...ADMIN_BOOKING, regionName: null })), ADMIN_BOOKING);
  assert.deepEqual(toPartnerBooking(frozen(withRegion)), BOOKING);
});

