import assert from 'node:assert/strict';
import test from 'node:test';
import { partnerBookingKeys } from '../partner-booking/keys.ts';
import { CONTRACT_TARGET_KEY_ROOT, contractTargetKeys, isContractTargetKey } from './keys.ts';

const FULL = { keyword: '테스트', status: 'ACTIVE', page: 2, size: 50 };

test('키는 계약 대상 공통 앞부분과 종류로 시작하는 글자·숫자 배열이다', () => {
  for (const key of [contractTargetKeys.list({}), contractTargetKeys.list(FULL), contractTargetKeys.detail('target-1')]) {
    assert.equal(Array.isArray(key), true);
    assert.equal(key[0], CONTRACT_TARGET_KEY_ROOT);
    assert.equal(typeof key[1], 'string');
    assert.equal(key.every((part) => typeof part === 'string' || typeof part === 'number'), true, JSON.stringify(key));
  }
  assert.notEqual(contractTargetKeys.list({})[1], contractTargetKeys.detail('target-1')[1]);
});

test('조건이 같으면 같은 키다', () => {
  assert.deepEqual(contractTargetKeys.list({ ...FULL }), contractTargetKeys.list({ ...FULL }));
  assert.deepEqual(contractTargetKeys.detail('target-1'), contractTargetKeys.detail('target-1'));
});

test('조건이 하나라도 다르면 다른 키다', () => {
  const changes = { keyword: '병원', status: 'INACTIVE', page: 3, size: 20 };
  const base = contractTargetKeys.list(FULL);
  for (const [name, value] of Object.entries(changes)) {
    assert.notDeepEqual(contractTargetKeys.list({ ...FULL, [name]: value }), base, `${name} 바꿈`);
    const rest = Object.fromEntries(Object.entries(FULL).filter(([key]) => key !== name));
    assert.notDeepEqual(contractTargetKeys.list(rest), base, `${name} 뺌`);
  }
  assert.notDeepEqual(contractTargetKeys.detail('target-1'), contractTargetKeys.detail('target-2'));
});

test('쪽 번호와 크기를 생략하면 0쪽, 20건과 같은 키다', () => {
  assert.deepEqual(contractTargetKeys.list({}), contractTargetKeys.list({ page: 0, size: 20 }));
  assert.deepEqual(contractTargetKeys.list({ status: 'ACTIVE' }), contractTargetKeys.list({ status: 'ACTIVE', page: 0, size: 20 }));
});

test('검색어는 앞뒤 공백을 빼고, 비었으면 없는 것과 같다', () => {
  assert.deepEqual(contractTargetKeys.list({ keyword: ' 테스트 ' }), contractTargetKeys.list({ keyword: '테스트' }));
  assert.deepEqual(contractTargetKeys.list({ keyword: '   ' }), contractTargetKeys.list({}));
  assert.deepEqual(contractTargetKeys.list({ keyword: undefined }), contractTargetKeys.list({}));
});

test('등록·수정 뒤 목록과 상세를 모두 다시 읽는다', () => {
  assert.equal(isContractTargetKey(contractTargetKeys.list({})), true);
  assert.equal(isContractTargetKey(contractTargetKeys.list(FULL)), true);
  assert.equal(isContractTargetKey(contractTargetKeys.detail('target-1')), true);
});

test('글자, 빈 값, 다른 화면의 키는 계약 대상 키가 아니다', () => {
  for (const key of [
    CONTRACT_TARGET_KEY_ROOT,
    '',
    null,
    undefined,
    [],
    {},
    partnerBookingKeys.list({}),
    partnerBookingKeys.detail('booking-1'),
    ['partner', 'bookings'],
  ]) {
    assert.equal(isContractTargetKey(key), false, JSON.stringify(key));
  }
});
