import assert from 'node:assert/strict';
import test from 'node:test';
import { PARTNER_BOOKING_KEY_ROOT, isPartnerBookingKey, partnerBookingKeys } from './keys.ts';

const FULL = {
  status: 'PENDING',
  agencyId: 'agency-1',
  bookingGroupId: 'group-1',
  keyword: '테스트',
  createdFrom: '2030-06-01',
  createdTo: '2030-06-30',
  page: 2,
  size: 50,
};

test('키는 부킹 관리 공통 앞부분과 종류로 시작하는 글자·숫자 배열이다', () => {
  for (const key of [partnerBookingKeys.list({}), partnerBookingKeys.list(FULL), partnerBookingKeys.detail('booking-1')]) {
    assert.equal(Array.isArray(key), true);
    assert.equal(key[0], PARTNER_BOOKING_KEY_ROOT);
    assert.equal(typeof key[1], 'string');
    assert.equal(key.every((part) => typeof part === 'string' || typeof part === 'number'), true, JSON.stringify(key));
  }
  assert.notEqual(partnerBookingKeys.list({})[1], partnerBookingKeys.detail('booking-1')[1]);
});

test('조건이 같으면 같은 키다', () => {
  assert.deepEqual(partnerBookingKeys.list({ ...FULL }), partnerBookingKeys.list({ ...FULL }));
  assert.deepEqual(partnerBookingKeys.detail('booking-1'), partnerBookingKeys.detail('booking-1'));
});

test('조건이 하나라도 다르면 다른 키다', () => {
  const changes = {
    status: 'APPROVED',
    agencyId: 'agency-2',
    bookingGroupId: 'group-2',
    keyword: '정류장',
    createdFrom: '2030-06-02',
    createdTo: '2030-06-29',
    page: 3,
    size: 20,
  };
  const base = partnerBookingKeys.list(FULL);
  for (const [name, value] of Object.entries(changes)) {
    assert.notDeepEqual(partnerBookingKeys.list({ ...FULL, [name]: value }), base, `${name} 바꿈`);
    const rest = Object.fromEntries(Object.entries(FULL).filter(([key]) => key !== name));
    assert.notDeepEqual(partnerBookingKeys.list(rest), base, `${name} 뺌`);
  }
  assert.notDeepEqual(partnerBookingKeys.detail('booking-1'), partnerBookingKeys.detail('booking-2'));
});

test('같은 값이라도 다른 조건에 넣으면 다른 키다', () => {
  const keys = ['agencyId', 'bookingGroupId', 'keyword', 'createdFrom', 'createdTo'].map((name) =>
    JSON.stringify(partnerBookingKeys.list({ [name]: '2030-06-01' })),
  );
  assert.equal(new Set(keys).size, keys.length);
});

test('쪽 번호와 크기를 생략하면 0쪽, 20건과 같은 키다', () => {
  assert.deepEqual(partnerBookingKeys.list({}), partnerBookingKeys.list({ page: 0, size: 20 }));
  assert.deepEqual(partnerBookingKeys.list({ status: 'PENDING' }), partnerBookingKeys.list({ status: 'PENDING', page: 0, size: 20 }));
});

test('검색어는 앞뒤 공백을 빼고, 비었으면 없는 것과 같다', () => {
  assert.deepEqual(partnerBookingKeys.list({ keyword: ' 테스트 ' }), partnerBookingKeys.list({ keyword: '테스트' }));
  assert.deepEqual(partnerBookingKeys.list({ keyword: '   ' }), partnerBookingKeys.list({}));
  assert.deepEqual(partnerBookingKeys.list({ keyword: undefined }), partnerBookingKeys.list({}));
});

test('처리한 뒤 목록과 상세를 모두 다시 읽는다', () => {
  assert.equal(isPartnerBookingKey(partnerBookingKeys.list({})), true);
  assert.equal(isPartnerBookingKey(partnerBookingKeys.list(FULL)), true);
  assert.equal(isPartnerBookingKey(partnerBookingKeys.detail('booking-1')), true);
});

test('글자, 빈 값, 다른 화면의 키는 부킹 관리 키가 아니다', () => {
  for (const key of [PARTNER_BOOKING_KEY_ROOT, '', null, undefined, [], {}, ['partner', 'bookings'], ['admin-stop-grade', 'tables']]) {
    assert.equal(isPartnerBookingKey(key), false, JSON.stringify(key));
  }
});
