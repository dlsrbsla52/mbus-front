import assert from 'node:assert/strict';
import test from 'node:test';
import { contractTargetKeys } from '../contract-target/keys.ts';
import { partnerKeys } from '../partner/keys.ts';
import { salesKeys } from '../sales/keys.ts';
import { PARTNER_BOOKING_KEY_ROOT, partnerBookingKeys, partnerBookingRevalidationFilter } from './keys.ts';

// 설계 변경 1의 8·9장과 설계 변경 2: 목록의 새 조건(확정 그룹, 종료일 지남), 설정 키, 저장 뒤 다시 읽을 키. 지어낸 ID만 쓴다.
// 설계 변경 2에서 승인 그룹(approvalGroupId)은 확정 그룹(confirmGroupId)으로 바뀌었다.
const FULL = {
  status: 'CONFIRMED',
  agencyId: 'agency-1',
  bookingGroupId: 'group-1',
  confirmGroupId: 'confirm-1',
  endedOnly: true,
  keyword: '테스트',
  createdFrom: '2030-06-01',
  createdTo: '2030-06-30',
  page: 2,
  size: 50,
};

const isKeyShape = (key) =>
  Array.isArray(key) && key[0] === PARTNER_BOOKING_KEY_ROOT && typeof key[1] === 'string' &&
  key.every((part) => typeof part === 'string' || typeof part === 'number');

// ─── 목록의 새 조건 ──────────────────────────────────────────────────────────

test('확정 그룹과 종료일 지남이 다르면 다른 키다', () => {
  const base = partnerBookingKeys.list(FULL);
  assert.notDeepEqual(partnerBookingKeys.list({ ...FULL, confirmGroupId: 'confirm-2' }), base, '확정 그룹 바꿈');
  assert.notDeepEqual(partnerBookingKeys.list({ ...FULL, confirmGroupId: undefined }), base, '확정 그룹 뺌');
  assert.notDeepEqual(partnerBookingKeys.list({ ...FULL, endedOnly: false }), base, '종료일 지남 끔');
  assert.notDeepEqual(partnerBookingKeys.list({ ...FULL, endedOnly: undefined }), base, '종료일 지남 뺌');
  assert.deepEqual(partnerBookingKeys.list({ ...FULL }), base, '같은 조건');
});

test('종료일 지남을 생략하면 끈 것과 같은 키다', () => {
  assert.deepEqual(partnerBookingKeys.list({}), partnerBookingKeys.list({ endedOnly: false }));
  assert.deepEqual(partnerBookingKeys.list({ status: 'CONFIRMED' }), partnerBookingKeys.list({ status: 'CONFIRMED', endedOnly: false }));
});

test('확정 그룹은 묶음 번호와 다른 자리에 들어간다', () => {
  assert.notDeepEqual(partnerBookingKeys.list({ confirmGroupId: 'same-id' }), partnerBookingKeys.list({ bookingGroupId: 'same-id' }));
  // 확정 그룹이 키에 들어가야 한다(빠지면 위 비교가 우연히 맞는다).
  assert.notDeepEqual(partnerBookingKeys.list({ confirmGroupId: 'same-id' }), partnerBookingKeys.list({}));
});

test('새 조건이 들어가도 키는 글자·숫자 배열이다', () => {
  for (const key of [partnerBookingKeys.list(FULL), partnerBookingKeys.list({ endedOnly: true }), partnerBookingKeys.setting()]) {
    assert.equal(isKeyShape(key), true, JSON.stringify(key));
  }
});

// ─── 설정 키 ─────────────────────────────────────────────────────────────────

test('설정 키는 늘 같고 목록·상세와 종류가 다르다', () => {
  assert.deepEqual(partnerBookingKeys.setting(), partnerBookingKeys.setting());
  assert.notEqual(partnerBookingKeys.setting()[1], partnerBookingKeys.list({})[1]);
  assert.notEqual(partnerBookingKeys.setting()[1], partnerBookingKeys.detail('booking-1')[1]);
});

// ─── 저장 뒤 다시 읽을 키 ────────────────────────────────────────────────────

// 테스트 안에서 만든다. 키 함수 하나가 없어도 파일 전체가 아니라 그 테스트만 실패하게 한다.
const keysByName = () => ({
  list: partnerBookingKeys.list({}),
  filteredList: partnerBookingKeys.list(FULL),
  detail: partnerBookingKeys.detail('booking-1'),
  setting: partnerBookingKeys.setting(),
  targetList: contractTargetKeys.list({ keyword: '테스트', status: 'ACTIVE' }),
  targetDetail: contractTargetKeys.detail('target-1'),
});
const OTHERS = [
  partnerKeys.bookings({}),
  partnerKeys.booking('booking-1'),
  salesKeys.agencies(),
  ['admin-stop-grade', 'tables'],
  PARTNER_BOOKING_KEY_ROOT,
  'admin-contract-target',
  '',
  null,
  undefined,
  [],
  {},
];

const picked = (change) => {
  const filter = partnerBookingRevalidationFilter(change);
  return Object.entries(keysByName())
    .filter(([, key]) => filter(key))
    .map(([name]) => name);
};

test('부킹을 처리하면 부킹 목록과 상세만 다시 읽는다', () => {
  assert.deepEqual(picked({ type: 'BOOKINGS' }), ['list', 'filteredList', 'detail']);
});

test('설정을 저장하면 설정만 다시 읽는다(이미 있는 부킹은 그대로다)', () => {
  assert.deepEqual(picked({ type: 'SETTING' }), ['setting']);
});

test('계약 대상을 등록하거나 고치면 계약 대상과, 대상 이름을 보여 주는 부킹 목록·상세를 다시 읽는다', () => {
  assert.deepEqual(picked({ type: 'CONTRACT_TARGET' }), ['list', 'filteredList', 'detail', 'targetList', 'targetDetail']);
});

test('다른 화면의 키와 문자열·빈 값은 어느 변경에도 고르지 않는다', () => {
  for (const type of ['BOOKINGS', 'SETTING', 'CONTRACT_TARGET']) {
    const filter = partnerBookingRevalidationFilter({ type });
    for (const key of OTHERS) assert.equal(filter(key), false, `${type} ${JSON.stringify(key)}`);
  }
});
