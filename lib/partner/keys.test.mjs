import assert from 'node:assert/strict';
import test from 'node:test';
import { PARTNER_BOOKING_KEY_ROOT } from '../partner-booking/keys.ts';
import { salesKeys } from '../sales/keys.ts';
import { STOP_GRADE_KEY_ROOT } from '../stop-grade/keys.ts';
import { PARTNER_KEY_ROOT, isPartnerKey, partnerKeys } from './keys.ts';

const DATE = '2030-07-01';

const everyKey = () => [
  partnerKeys.me(),
  partnerKeys.stops({ startDate: DATE }),
  partnerKeys.board({}),
  partnerKeys.bookings({}),
  partnerKeys.booking('booking-1'),
];

test('첫 값은 파트너 키의 뿌리이고 둘째 값은 종류마다 다르다', () => {
  const keys = everyKey();
  for (const key of keys) assert.equal(key[0], PARTNER_KEY_ROOT);
  assert.equal(new Set(keys.map((key) => key[1])).size, keys.length);
});

test('키에는 글자와 숫자만 들어간다', () => {
  for (const key of everyKey()) {
    assert.ok(Array.isArray(key));
    for (const part of key) assert.ok(['string', 'number'].includes(typeof part), JSON.stringify(key));
  }
});

test('조건이 같으면 같은 키다(칸을 적은 순서는 상관없다)', () => {
  assert.deepEqual(partnerKeys.me(), partnerKeys.me());
  assert.deepEqual(partnerKeys.booking('booking-1'), partnerKeys.booking('booking-1'));
  assert.deepEqual(
    partnerKeys.stops({ startDate: DATE, keyword: '테스트', page: 1, size: 50 }),
    partnerKeys.stops({ size: 50, page: 1, keyword: '테스트', startDate: DATE }),
  );
});

test('검색어는 앞뒤 공백을 빼고, 없는 검색어와 빈 검색어는 같다', () => {
  const makers = [
    (keyword) => partnerKeys.stops({ startDate: DATE, keyword }),
    (keyword) => partnerKeys.board({ keyword }),
    (keyword) => partnerKeys.bookings({ keyword }),
  ];
  for (const keyOf of makers) {
    assert.deepEqual(keyOf('  테스트 정류장  '), keyOf('테스트 정류장'));
    assert.deepEqual(keyOf(undefined), keyOf(''));
    assert.deepEqual(keyOf('   '), keyOf(''));
    assert.notDeepEqual(keyOf('테스트 정류장'), keyOf('테스트정류장'));
  }
  assert.deepEqual(partnerKeys.board({}), partnerKeys.board({ keyword: '' }));
});

test('없는 값은 빈 글자로 들어간다', () => {
  assert.ok(partnerKeys.board({}).includes(''));
  assert.equal(partnerKeys.bookings({}).filter((part) => part === '').length, 2);
});

test('page를 생략하면 0, size를 생략하면 20과 같다', () => {
  assert.deepEqual(partnerKeys.stops({ startDate: DATE }), partnerKeys.stops({ startDate: DATE, page: 0, size: 20 }));
  assert.deepEqual(partnerKeys.board({}), partnerKeys.board({ page: 0, size: 20 }));
  assert.deepEqual(partnerKeys.bookings({}), partnerKeys.bookings({ page: 0, size: 20 }));
});

test('조건이 하나라도 다르면 다른 키다', () => {
  const groups = [
    [
      partnerKeys.stops({ startDate: DATE }),
      partnerKeys.stops({ startDate: '2030-07-02' }),
      partnerKeys.stops({ startDate: DATE, keyword: '테스트' }),
      partnerKeys.stops({ startDate: DATE, page: 1 }),
      partnerKeys.stops({ startDate: DATE, size: 50 }),
    ],
    [
      partnerKeys.board({}),
      partnerKeys.board({ keyword: '테스트' }),
      partnerKeys.board({ page: 1 }),
      partnerKeys.board({ size: 50 }),
    ],
    [
      partnerKeys.bookings({}),
      partnerKeys.bookings({ status: 'PENDING' }),
      partnerKeys.bookings({ status: 'APPROVED' }),
      // 상태와 같은 글자를 검색어로 넣어도 섞이지 않는다.
      partnerKeys.bookings({ keyword: 'PENDING' }),
      partnerKeys.bookings({ page: 1 }),
      partnerKeys.bookings({ size: 50 }),
    ],
    [partnerKeys.booking('booking-1'), partnerKeys.booking('booking-2')],
  ];
  for (const keys of groups) {
    assert.equal(new Set(keys.map((key) => JSON.stringify(key))).size, keys.length, JSON.stringify(keys));
  }
});

test('신청·취소 뒤 다시 읽을 키: 파트너 화면의 키는 모두 참이다', () => {
  for (const key of everyKey()) assert.equal(isPartnerKey(key), true, JSON.stringify(key));
  assert.equal(isPartnerKey(partnerKeys.bookings({ status: 'PENDING', keyword: '테스트', page: 3, size: 50 })), true);
});

test('배열이 아닌 값, 빈 배열, 다른 화면의 키는 거짓이다', () => {
  const others = [
    PARTNER_KEY_ROOT,
    '',
    null,
    undefined,
    [],
    {},
    0,
    [null],
    [PARTNER_BOOKING_KEY_ROOT, 'list'],
    [STOP_GRADE_KEY_ROOT, 'tables'],
    salesKeys.agencies(),
    ['다른 화면', PARTNER_KEY_ROOT],
  ];
  for (const key of others) assert.equal(isPartnerKey(key), false, JSON.stringify(key));
});
