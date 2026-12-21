import assert from 'node:assert/strict';
import test from 'node:test';
import { SALES_KEY_ROOT, salesKeys, salesRevalidationFilter, salesRevalidationTargets } from './keys.ts';

const AGENCY = 'agency-1';
const OTHER_AGENCY = 'agency-2';

/** 판매 구역 화면과 파트너 상세가 띄울 수 있는 키. */
const allKeys = () => ({
  zonesToday: salesKeys.zones('2030-06-15'),
  zonesOther: salesKeys.zones('2030-07-01'),
  accounts: salesKeys.agencyAccounts(AGENCY),
  otherAccounts: salesKeys.agencyAccounts(OTHER_AGENCY),
  agencies: salesKeys.agencies(),
  agency: salesKeys.agency(AGENCY),
  agencyRates: salesKeys.agencyRates(AGENCY),
  agencyRateBatch: salesKeys.agencyRateBatch([AGENCY, OTHER_AGENCY]),
  pricingPolicies: salesKeys.pricingPolicies(),
  regionSidos: salesKeys.regions('SIDO'),
  regionSigungus: salesKeys.regions('SIGUNGU', '90'),
});

const matched = (change) => {
  const filter = salesRevalidationFilter(change);
  return Object.entries(allKeys())
    .filter(([, key]) => filter(key))
    .map(([name]) => name)
    .sort();
};

test('판매 구역 키에는 조회 날짜가, 파트너 계정 키에는 회사가 들어간다', () => {
  assert.deepEqual(salesKeys.zones('2030-06-15'), [SALES_KEY_ROOT, 'zones', '2030-06-15']);
  assert.deepEqual(salesKeys.agencyAccounts(AGENCY), [SALES_KEY_ROOT, 'agency-accounts', AGENCY]);
});

test('판매 구역을 바꾸면 모든 날짜의 구역 목록만 다시 부른다', () => {
  assert.deepEqual(salesRevalidationTargets({ type: 'SALES_ZONE' }), [[SALES_KEY_ROOT, 'zones']]);
  assert.deepEqual(matched({ type: 'SALES_ZONE' }), ['zonesOther', 'zonesToday']);
});

test('파트너 계정을 바꾸면 그 회사의 계정 목록만 다시 부른다', () => {
  assert.deepEqual(salesRevalidationTargets({ type: 'AGENCY_ACCOUNT', agencyId: AGENCY }), [
    [SALES_KEY_ROOT, 'agency-accounts', AGENCY],
  ]);
  assert.deepEqual(matched({ type: 'AGENCY_ACCOUNT', agencyId: AGENCY }), ['accounts']);
});

test('회사를 고치거나 등록해도 계정 목록은 다시 부르지 않는다', () => {
  for (const change of [{ type: 'AGENCY', agencyId: AGENCY }, { type: 'AGENCY' }]) {
    const names = matched(change);
    assert.equal(names.includes('agencies'), true);
    assert.equal(names.includes('accounts'), false);
    assert.equal(names.includes('otherAccounts'), false);
  }
});
