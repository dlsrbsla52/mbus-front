import assert from 'node:assert/strict';
import test from 'node:test';
import { PARTNER_KEY_ROOT, isPartnerKey, partnerKeys } from './keys.ts';

// 설계 변경 2 9장: 정류장 찾기 키에 계약 개월 수가 들어가고, 신청 팝업의 정류장 확인 키가 생긴다.
const DATE = '2030-07-01';

const isKeyShape = (key) =>
  Array.isArray(key) && key[0] === PARTNER_KEY_ROOT && key.every((part) => typeof part === 'string' || typeof part === 'number');

test('정류장 찾기: 개월 수가 다르면 다른 키이고, 없는 것과 있는 것도 다르다', () => {
  const keys = [
    partnerKeys.stops({ startDate: DATE }),
    partnerKeys.stops({ startDate: DATE, contractMonths: 6 }),
    partnerKeys.stops({ startDate: DATE, contractMonths: 12 }),
  ];
  assert.equal(new Set(keys.map((key) => JSON.stringify(key))).size, keys.length);
  assert.deepEqual(partnerKeys.stops({ startDate: DATE, contractMonths: 6 }), partnerKeys.stops({ contractMonths: 6, startDate: DATE }));
  for (const key of keys) assert.equal(isKeyShape(key), true, JSON.stringify(key));
});

test('정류장 확인: 코드, 시작일, 개월 수가 같으면 같은 키이고 하나라도 다르면 다른 키다', () => {
  const base = { code: '90001', startDate: DATE, contractMonths: 6 };
  assert.deepEqual(partnerKeys.stopCheck(base), partnerKeys.stopCheck({ ...base }));
  assert.deepEqual(partnerKeys.stopCheck({ ...base, code: ' 90001 ' }), partnerKeys.stopCheck(base));
  const keys = [
    partnerKeys.stopCheck(base),
    partnerKeys.stopCheck({ ...base, code: '900000001' }),
    partnerKeys.stopCheck({ ...base, startDate: '2030-07-02' }),
    partnerKeys.stopCheck({ ...base, contractMonths: 12 }),
    partnerKeys.stopCheck({ code: base.code, startDate: DATE }),
  ];
  assert.equal(new Set(keys.map((key) => JSON.stringify(key))).size, keys.length);
  for (const key of keys) assert.equal(isKeyShape(key), true, JSON.stringify(key));
});

test('정류장 확인 키는 정류장 찾기 키와 종류가 다르다', () => {
  assert.notEqual(partnerKeys.stopCheck({ code: '90001', startDate: DATE })[1], partnerKeys.stops({ startDate: DATE })[1]);
});

test('신청 뒤 다시 읽을 키에 정류장 확인과 내 정보(마지막 담당자)가 들어간다', () => {
  assert.equal(isPartnerKey(partnerKeys.stopCheck({ code: '90001', startDate: DATE, contractMonths: 6 })), true);
  assert.equal(isPartnerKey(partnerKeys.me()), true);
  assert.equal(isPartnerKey(partnerKeys.stops({ startDate: DATE, contractMonths: 6 })), true);
});
