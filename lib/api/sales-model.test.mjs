import assert from 'node:assert/strict';
import test from 'node:test';
import {
  discountTierSummary,
  formatRate,
  formatWon,
  isScheduled,
  periodStatus,
  premiumDistrictSummary,
  sellerTypeOn,
  sortVersionsDesc,
  toCommissionRateTable,
  toPremiumDistrictVersion,
  toPricingPolicy,
  toSalesAgencyRate,
  toSellerTypePeriod,
  versionStatuses,
} from './sales-model.ts';

// 실제 판매 조건·요율이 아닌, 눈에 띄는 더미 값만 쓴다.
const TODAY = '2030-06-15';

const versions = [
  { id: 'a', effectiveFrom: '2030-01-01' },
  { id: 'b', effectiveFrom: '2030-06-15' },
  { id: 'c', effectiveFrom: '2030-06-16' },
  { id: 'd', effectiveFrom: '2029-01-01' },
];

test('기준일 이하 중 가장 늦은 판이 적용 중이고, 뒤 판은 적용 예정이다', () => {
  const statuses = versionStatuses(versions, TODAY);
  assert.equal(statuses.get('b'), 'CURRENT');
  assert.equal(statuses.get('c'), 'SCHEDULED');
  assert.equal(statuses.get('a'), 'PAST');
  assert.equal(statuses.get('d'), 'PAST');
});

test('시작한 판이 없으면 적용 중도 없다', () => {
  const statuses = versionStatuses([{ id: 'x', effectiveFrom: '2030-06-16' }], TODAY);
  assert.equal(statuses.get('x'), 'SCHEDULED');
  assert.equal([...statuses.values()].includes('CURRENT'), false);
});

test('판 목록은 적용 시작일 내림차순으로 정렬한다', () => {
  assert.deepEqual(
    sortVersionsDesc(versions).map((item) => item.id),
    ['c', 'b', 'a', 'd'],
  );
});

test('같은 시작일로 다시 등록한 판은 나중에 등록한 쪽이 위에 오고 적용 중이 된다', () => {
  const sameDay = [
    { id: 'old', effectiveFrom: '2030-06-01', createdAt: '2030-05-01T10:00:00+09:00' },
    { id: 'new', effectiveFrom: '2030-06-01', createdAt: '2030-05-02T10:00:00+09:00' },
  ];
  assert.deepEqual(sortVersionsDesc(sameDay).map((item) => item.id), ['new', 'old']);
  const statuses = versionStatuses(sameDay, TODAY);
  assert.equal(statuses.get('new'), 'CURRENT');
  assert.equal(statuses.get('old'), 'PAST');
});

test('시작 전 판은 기준일보다 뒤에 시작하는 판뿐이다', () => {
  assert.equal(isScheduled({ id: 'b', effectiveFrom: TODAY }, TODAY), false);
  assert.equal(isScheduled({ id: 'c', effectiveFrom: '2030-06-16' }, TODAY), true);
});

const pricingRaw = {
  id: 'p1',
  effectiveFrom: '2030-07-01',
  state: 'SUPERSEDED',
  shortTermSurchargeMonthly: '12345.00',
  shortTermMaxMonths: 5,
  benefitMinMonths: 6,
  benefitMaxMonths: 18,
  freeDesignChangesPerYear: 6,
  terminationNoticeDays: 45,
  billingMonthsAfterTermination: 2,
  plans: [
    {
      paymentPlan: 'LUMP_SUM',
      bonusMonths: 9,
      discountTiers: [
        { minPaidStops: 6, discountRate: '11.00' },
        { minPaidStops: 1, discountRate: 0 },
        { minPaidStops: 3, discountRate: '3.33' },
      ],
    },
  ],
  createdAt: '2030-06-01T10:00:00+09:00',
};

test('판매 조건 응답의 BigDecimal 문자열을 숫자로 바꾸고 구간을 오름차순으로 맞춘다', () => {
  const policy = toPricingPolicy(pricingRaw);
  assert.equal(policy.shortTermSurchargeMonthly, 12345);
  assert.equal(policy.terminationNoticeDays, 45);
  assert.equal(policy.billingMonthsAfterTermination, 2);
  assert.deepEqual(policy.planRules.LUMP_SUM.discountTiers, [
    { minPaidStops: 1, discountRate: 0 },
    { minPaidStops: 3, discountRate: 3.33 },
    { minPaidStops: 6, discountRate: 11 },
  ]);
  assert.equal(policy.planRules.LUMP_SUM.bonusMonths, 9);
});

test('응답에 없는 납부 방식은 빈 구간으로 둔다', () => {
  const policy = toPricingPolicy(pricingRaw);
  assert.deepEqual(policy.planRules.MONTHLY, { paymentPlan: 'MONTHLY', bonusMonths: 0, discountTiers: [] });
});

test('서버 상태 SUPERSEDED는 지난 판, 상태가 없으면 null(화면이 계산)이다', () => {
  assert.equal(toPricingPolicy(pricingRaw).state, 'PAST');
  assert.equal(toPricingPolicy({ ...pricingRaw, state: 'SCHEDULED' }).state, 'SCHEDULED');
  assert.equal(toPricingPolicy({ ...pricingRaw, state: undefined }).state, null);
});

test('할인 구간 요약', () => {
  assert.equal(discountTierSummary([]), '—');
  assert.equal(
    discountTierSummary([
      { minPaidStops: 1, discountRate: 0 },
      { minPaidStops: 3, discountRate: 3.33 },
    ]),
    '1개~ 0% · 3개~ 3.33%',
  );
});

test('비율과 금액 표시', () => {
  assert.equal(formatRate(7.25), '7.25%');
  assert.equal(formatRate(11), '11%');
  assert.equal(formatRate(null), '—');
  assert.equal(formatWon(12345), '12,345원');
  assert.equal(formatWon(undefined), '—');
});

test('요율표 응답: 인센티브형은 구간 칸이 비고, 문자열 요율은 숫자가 된다', () => {
  const incentive = toCommissionRateTable({
    id: 't1',
    sellerType: 'INCENTIVE',
    effectiveFrom: '2030-07-01',
    baseRate: '7.25',
    premiumRate: 9.75,
  });
  assert.equal(incentive.baseRate, 7.25);
  assert.equal(incentive.premiumRate, 9.75);
  assert.equal(incentive.lowTierCount, null);
  assert.equal(incentive.lowTierRate, null);
  assert.equal(incentive.premiumCountsTowardTier, null);
  assert.equal(incentive.sellerType, 'INCENTIVE');

  const salaried = toCommissionRateTable({
    id: 't2',
    sellerType: 'SALARIED',
    effectiveFrom: '2030-07-01',
    baseRate: '6.50',
    premiumRate: '8.50',
    lowTierCount: 3,
    lowTierRate: '2.50',
    premiumCountsTowardTier: false,
  });
  assert.equal(salaried.lowTierCount, 3);
  assert.equal(salaried.lowTierRate, 2.5);
  assert.equal(salaried.premiumCountsTowardTier, false);
});

test('할증 자치구 판 응답과 요약', () => {
  const version = toPremiumDistrictVersion({
    id: 'd1',
    effectiveFrom: '2030-07-01',
    districts: [
      { sidoCode: '가나시', sigunguCode: '다라구' },
      { sidoCode: '가나시', sigunguCode: '마바구' },
    ],
  });
  assert.equal(version.reason, null);
  assert.equal(premiumDistrictSummary(version.districts), '가나시 다라구, 가나시 마바구');
  assert.deepEqual(toPremiumDistrictVersion({ id: 'd2', effectiveFrom: '2030-07-01' }).districts, []);
  assert.equal(premiumDistrictSummary([]), '없음');
});

test('대행사 요율 응답', () => {
  const rate = toSalesAgencyRate({ id: 'r1', agencyId: 'g1', rate: '13.13', effectiveFrom: '2030-07-01' });
  assert.equal(rate.rate, 13.13);
  assert.equal(rate.reason, null);
});

test('판매자 유형 기간: 종료일을 포함해 기준일의 기간을 찾는다', () => {
  const periods = [
    toSellerTypePeriod({ id: 's1', memberId: 'm', sellerType: 'SALARIED', effectiveFrom: '2030-01-01', effectiveTo: '2030-06-15' }),
    toSellerTypePeriod({ id: 's2', memberId: 'm', sellerType: 'INCENTIVE', effectiveFrom: '2030-06-16', effectiveTo: null }),
  ];
  assert.equal(sellerTypeOn(periods, '2030-06-15')?.id, 's1');
  assert.equal(sellerTypeOn(periods, '2030-06-16')?.id, 's2');
  assert.equal(sellerTypeOn(periods, '2029-12-31'), null);

  assert.equal(periodStatus(periods[0], '2030-06-15'), 'CURRENT');
  assert.equal(periodStatus(periods[0], '2030-06-16'), 'PAST');
  assert.equal(periodStatus(periods[1], '2030-06-15'), 'SCHEDULED');
  assert.equal(periodStatus(periods[1], '2099-01-01'), 'CURRENT');
});
