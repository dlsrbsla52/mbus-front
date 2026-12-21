import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SALES_KEY_ROOT,
  keyStartsWith,
  salesKeys,
  salesRevalidationFilter,
  salesRevalidationTargets,
} from './keys.ts';

// 더미 ID만 쓴다.
const AGENCY = 'agency-1';
const OTHER_AGENCY = 'agency-2';
const MEMBER = 'member-1';

/** 한 화면(또는 조합 화면)이 동시에 띄울 수 있는 키 전부. */
const allKeys = () => ({
  pricingPolicies: salesKeys.pricingPolicies(),
  agencies: salesKeys.agencies(),
  agency: salesKeys.agency(AGENCY),
  otherAgency: salesKeys.agency(OTHER_AGENCY),
  agencyRates: salesKeys.agencyRates(AGENCY),
  otherAgencyRates: salesKeys.agencyRates(OTHER_AGENCY),
  agencyRateBatch: salesKeys.agencyRateBatch([OTHER_AGENCY, AGENCY]),
  agencyAccounts: salesKeys.agencyAccounts(AGENCY),
  zonesToday: salesKeys.zones('2030-06-15'),
  sellerTypePeriods: salesKeys.sellerTypePeriods(MEMBER),
  otherSellerTypePeriods: salesKeys.sellerTypePeriods('member-2'),
  sellersToday: salesKeys.sellers({ date: '2030-06-15', page: 0, size: 20 }),
  sellersSalaried: salesKeys.sellers({ date: '2030-07-01', sellerType: 'SALARIED', keyword: 'kim', page: 2, size: 50 }),
  regionSidos: salesKeys.regions('SIDO'),
  regionSigungus: salesKeys.regions('SIGUNGU', '11'),
  rateTables: salesKeys.rateTables(),
  premiumDistricts: salesKeys.premiumDistricts(),
  effectiveToday: salesKeys.effectiveCommission('2030-06-15'),
  effectiveOther: salesKeys.effectiveCommission('2030-07-01'),
});

const matched = (change) => {
  const filter = salesRevalidationFilter(change);
  return Object.entries(allKeys())
    .filter(([, key]) => filter(key))
    .map(([name]) => name)
    .sort();
};

test('키는 판매 정책 공통 앞부분과 종류, 인자로 된 배열이다', () => {
  assert.deepEqual(salesKeys.pricingPolicies(), [SALES_KEY_ROOT, 'pricing-policies']);
  assert.deepEqual(salesKeys.agencyRates(AGENCY), [SALES_KEY_ROOT, 'agency-rates', AGENCY]);
  assert.deepEqual(salesKeys.effectiveCommission('2030-06-15'), [SALES_KEY_ROOT, 'effective-commission', '2030-06-15']);
});

test('키 종류는 서로 겹치지 않는다(같은 키를 두 데이터가 쓰지 않는다)', () => {
  const kinds = Object.values(allKeys()).map((key) => key[1]);
  assert.equal(new Set(kinds).size, Object.keys(salesKeys).length);
});

test('대행사 요율을 등록하면 그 대행사의 요율·상세와 대행사 목록, 여러 대행사 요율 묶음을 다시 부른다', () => {
  assert.deepEqual(matched({ type: 'AGENCY_RATE', agencyId: AGENCY }), ['agencies', 'agency', 'agencyRateBatch', 'agencyRates']);
});

test('여러 대행사 요율 키는 ID 순서와 상관없이 같다', () => {
  assert.deepEqual(salesKeys.agencyRateBatch(['b', 'a']), salesKeys.agencyRateBatch(['a', 'b']));
  assert.deepEqual(salesKeys.agencyRateBatch([]), [SALES_KEY_ROOT, 'agency-rate-batch', '']);
});

test('대행사를 고치면 목록과 그 대행사 상세만, 새로 등록하면 목록과 모든 대행사 상세를 다시 부른다', () => {
  assert.deepEqual(matched({ type: 'AGENCY', agencyId: AGENCY }), ['agencies', 'agency']);
  assert.deepEqual(matched({ type: 'AGENCY' }), ['agencies', 'agency', 'otherAgency']);
});

test('요율표·할증 자치구를 등록하면 모든 날짜의 기준일 적용 값도 다시 부른다', () => {
  assert.deepEqual(matched({ type: 'COMMISSION_POLICY' }), ['effectiveOther', 'effectiveToday', 'premiumDistricts', 'rateTables']);
});

test('판매 조건 판을 바꾸면 판매 조건 목록만 다시 부른다(기준일 적용 값의 판매 조건도 이 목록에서 고른다)', () => {
  assert.deepEqual(matched({ type: 'PRICING_POLICY' }), ['pricingPolicies']);
});

test('판매자 유형 기간을 바꾸면 그 회원의 기간만 다시 부른다', () => {
  // 판매자 목록은 기준일·유형 조건마다 키가 달라 모든 목록을 다시 부른다.
  assert.deepEqual(matched({ type: 'SELLER_TYPE', memberId: MEMBER }), ['sellerTypePeriods', 'sellersSalaried', 'sellersToday']);
});

test('갱신 대상은 키 앞부분이다', () => {
  assert.deepEqual(salesRevalidationTargets({ type: 'COMMISSION_POLICY' }), [
    [SALES_KEY_ROOT, 'rate-tables'],
    [SALES_KEY_ROOT, 'premium-districts'],
    [SALES_KEY_ROOT, 'effective-commission'],
  ]);
});

test('배열이 아닌 키나 다른 화면의 키는 고르지 않는다', () => {
  const filter = salesRevalidationFilter({ type: 'AGENCY' });
  assert.equal(filter('admin-sales-agencies'), false);
  assert.equal(filter(undefined), false);
  assert.equal(filter(['admin-contracts', 'agencies']), false);
  // 앞부분보다 짧은 키는 고르지 않는다.
  assert.equal(keyStartsWith([SALES_KEY_ROOT], salesKeys.agencies()), false);
  // 종류 이름은 통째로 비교한다('agency' 가 'agency-rates' 를 고르지 않는다).
  assert.equal(keyStartsWith(salesKeys.agencyRates(AGENCY), [SALES_KEY_ROOT, 'agency']), false);
});

test('판매자 목록 키에는 모든 조건이 들어간다(검색어는 앞뒤 공백 없이)', () => {
  assert.deepEqual(salesKeys.sellers({ date: '2030-06-15', sellerType: 'NONE', keyword: ' kim ', page: 1, size: 50 }), [
    SALES_KEY_ROOT,
    'sellers',
    '2030-06-15',
    'NONE',
    'kim',
    1,
    50,
  ]);
});

test('지역 기준 데이터는 어떤 변경에도 다시 부르지 않는다', () => {
  for (const change of [
    { type: 'COMMISSION_POLICY' },
    { type: 'AGENCY' },
    { type: 'AGENCY_RATE', agencyId: AGENCY },
    { type: 'PRICING_POLICY' },
    { type: 'SELLER_TYPE', memberId: MEMBER },
  ]) {
    assert.equal(matched(change).some((name) => name.startsWith('region')), false, change.type);
  }
});
