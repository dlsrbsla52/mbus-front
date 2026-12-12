import assert from 'node:assert/strict';
import test from 'node:test';
import {
  discountTierSummary,
  formatRate,
  formatWon,
  isScheduled,
  lastSellerTypePeriod,
  periodStatus,
  premiumDistrictSummary,
  salesEarliestEffectiveFrom,
  sellerTypeCancelBlock,
  sellerTypeCancelConfirm,
  sellerTypeCancelNotice,
  sellerTypeOn,
  sortVersionsDesc,
  toCommissionRateTable,
  toPremiumDistrictVersion,
  toPricingPolicy,
  toSalesAgencyRate,
  toSellerTypePeriod,
  toSellerTypePeriodCancelResult,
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

test('같은 시작일로 다시 등록한 판은 revision이 큰 쪽이 위에 오고 적용 중이 된다', () => {
  const sameDay = [
    { id: 'r1', effectiveFrom: '2030-06-01', revision: 1 },
    { id: 'r3', effectiveFrom: '2030-06-01', revision: 3 },
    { id: 'r2', effectiveFrom: '2030-06-01', revision: 2 },
  ];
  assert.deepEqual(sortVersionsDesc(sameDay).map((item) => item.id), ['r3', 'r2', 'r1']);
  const statuses = versionStatuses(sameDay, TODAY);
  assert.equal(statuses.get('r3'), 'CURRENT');
  assert.equal(statuses.get('r2'), 'PAST');
  assert.equal(statuses.get('r1'), 'PAST');
});

test('같은 시작일이면 등록 시각이 아니라 revision으로 정한다(시각이 같거나 거꾸로여도)', () => {
  const reversed = [
    { id: 'later-revision', effectiveFrom: '2030-06-01', revision: 2, createdAt: '2030-05-01T10:00:00+09:00' },
    { id: 'earlier-revision', effectiveFrom: '2030-06-01', revision: 1, createdAt: '2030-05-02T10:00:00+09:00' },
  ];
  assert.deepEqual(sortVersionsDesc(reversed).map((item) => item.id), ['later-revision', 'earlier-revision']);
  assert.equal(versionStatuses(reversed, TODAY).get('later-revision'), 'CURRENT');
  // 시작일이 다르면 revision과 상관없이 시작일이 늦은 판이 위다.
  const mixed = [
    { id: 'early', effectiveFrom: '2030-05-01', revision: 9 },
    { id: 'late', effectiveFrom: '2030-06-01', revision: 1 },
  ];
  assert.deepEqual(sortVersionsDesc(mixed).map((item) => item.id), ['late', 'early']);
});

test('판매자 유형·요율의 시작일 하한은 기준일이 든 달의 1일이다', () => {
  assert.equal(salesEarliestEffectiveFrom('2030-06-15'), '2030-06-01');
  assert.equal(salesEarliestEffectiveFrom('2030-06-01'), '2030-06-01');
  assert.equal(salesEarliestEffectiveFrom('2031-01-31'), '2031-01-01');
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
    revision: 2,
    baseRate: '7.25',
    premiumRate: 9.75,
  });
  assert.equal(incentive.revision, 2);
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
    revision: 1,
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
    revision: 3,
    districts: [
      { sidoCode: '가나시', sigunguCode: '다라구' },
      { sidoCode: '가나시', sigunguCode: '마바구' },
    ],
  });
  assert.equal(version.reason, null);
  assert.equal(version.revision, 3);
  assert.equal(premiumDistrictSummary(version.districts), '가나시 다라구, 가나시 마바구');
  assert.deepEqual(toPremiumDistrictVersion({ id: 'd2', effectiveFrom: '2030-07-01', revision: 1 }).districts, []);
  assert.equal(premiumDistrictSummary([]), '없음');
});

test('대행사 요율 응답', () => {
  const rate = toSalesAgencyRate({ id: 'r1', agencyId: 'g1', rate: '13.13', effectiveFrom: '2030-07-01', revision: 4 });
  assert.equal(rate.rate, 13.13);
  assert.equal(rate.revision, 4);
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

// ─── 판매자 유형 기간 취소 ─────────────────────────────────────────────────────

const period = (id, effectiveFrom, sellerType = 'SALARIED', effectiveTo = null) =>
  toSellerTypePeriod({ id, memberId: 'm', sellerType, effectiveFrom, effectiveTo });

test('마지막 기간은 시작일이 가장 늦은 기간이다(받은 순서와 상관없이)', () => {
  const periods = [period('s1', '2030-01-01'), period('s3', '2030-07-01'), period('s2', '2030-03-01')];
  assert.equal(lastSellerTypePeriod(periods)?.id, 's3');
  assert.equal(lastSellerTypePeriod([]), null);
});

test('취소: 마지막 기간이 아니면 막는다', () => {
  const periods = [period('s1', '2030-06-01'), period('s2', '2030-07-01')];
  assert.match(sellerTypeCancelBlock(periods, periods[0], '2030-06-01'), /마지막 기간만/);
  assert.equal(sellerTypeCancelBlock(periods, periods[1], '2030-06-01'), null);
});

test('취소: 시작일이 이번 달 1일이면 되고 지난달 말일이면 막는다(이번 달에 이미 시작한 기간도 취소된다)', () => {
  const earliest = salesEarliestEffectiveFrom(TODAY);
  const monthStart = [period('s1', '2030-01-01'), period('s2', '2030-06-01')];
  assert.equal(sellerTypeCancelBlock(monthStart, monthStart[1], earliest), null);
  const lastMonthEnd = [period('s1', '2030-01-01'), period('s2', '2030-05-31')];
  assert.match(sellerTypeCancelBlock(lastMonthEnd, lastMonthEnd[1], earliest), /2030-06-01\(이번 달 1일\) 전에 시작한/);
  const startedThisMonth = [period('s1', '2030-06-10')];
  assert.equal(sellerTypeCancelBlock(startedThisMonth, startedThisMonth[0], earliest), null);
});

test('취소 응답: 다시 연 이전 기간이 없으면(칸이 빠짐) null이고, 있으면 종료일이 빈 기간으로 바꾼다', () => {
  const cancelledRaw = { id: 's2', memberId: 'm', sellerType: 'INCENTIVE', effectiveFrom: '2030-07-01', createdBy: 'a', createdAt: '2030-06-15T10:00:00+09:00' };
  const alone = toSellerTypePeriodCancelResult({ cancelled: cancelledRaw });
  assert.equal(alone.cancelled.id, 's2');
  assert.equal(alone.cancelled.effectiveTo, null);
  assert.equal(alone.reopened, null);
  assert.equal(sellerTypeCancelNotice(alone), '2030-07-01부터의 인센티브형 기간을 취소했습니다.');

  const withReopened = toSellerTypePeriodCancelResult({
    cancelled: cancelledRaw,
    reopened: { id: 's1', memberId: 'm', sellerType: 'SALARIED', effectiveFrom: '2030-01-01', createdBy: 'a', createdAt: '2029-12-01T10:00:00+09:00' },
  });
  assert.equal(withReopened.reopened?.id, 's1');
  assert.equal(withReopened.reopened?.effectiveTo, null);
  assert.equal(
    sellerTypeCancelNotice(withReopened),
    '2030-07-01부터의 인센티브형 기간을 취소했습니다. 2030-01-01부터의 급여형 기간이 종료일 없이 다시 이어집니다.',
  );
  assert.match(sellerTypeCancelConfirm(withReopened.cancelled), /^2030-07-01부터의 인센티브형 기간을 취소할까요\?/);
});
