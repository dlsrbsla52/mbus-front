import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cancellablePeriodOf,
  canDeletePricingPolicy,
  enabledPolicyAreas,
  nextPeriodLabel,
  policyVersionsNotice,
  toCommissionPolicyVersions,
  toCommissionPolicyVersionsBody,
  toSeller,
  discountTierSummary,
  effectiveVersionOn,
  formatCount,
  formatDate,
  formatFrom,
  formatMonthRange,
  formatPeriod,
  formatRate,
  formatWon,
  groupVersionListViews,
  isScheduled,
  periodStatus,
  periodStatuses,
  rateTableSummary,
  requireList,
  requireNumber,
  resolveVersionStatuses,
  sellerTypeCancelConfirm,
  sellerTypeCancelNotice,
  sortVersionsDesc,
  toCommissionRateTable,
  toEffectiveCommissionPolicy,
  toEffectiveSalesPolicy,
  toNumberOrNull,
  toPremiumDistrictVersion,
  toPricingPolicy,
  toSalesAgencyRate,
  toSellerTypePeriod,
  toSellerTypePeriodCancelResult,
  toVersionListView,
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


test('서버 상태가 하나라도 있으면 모두 서버 값을 쓰고 계산값과 섞지 않는다', () => {
  // 서버는 b를 지난 판으로 보지만(날짜 기준이 다름) 계산하면 b가 적용 중이다. 섞으면 적용 중이 둘이 된다.
  const items = [
    { id: 'a', effectiveFrom: '2030-01-01', state: 'CURRENT' },
    { id: 'b', effectiveFrom: '2030-06-15', state: null },
    { id: 'c', effectiveFrom: '2030-06-16', state: 'SCHEDULED' },
  ];
  const statuses = resolveVersionStatuses(items, TODAY);
  assert.equal(statuses.get('a'), 'CURRENT');
  assert.equal(statuses.get('b'), undefined);
  assert.equal(statuses.get('c'), 'SCHEDULED');
  assert.equal([...statuses.values()].filter((status) => status === 'CURRENT').length, 1);
});

test('서버 상태가 하나도 없으면 기준일로 계산한다', () => {
  const statuses = resolveVersionStatuses(versions.map((item) => ({ ...item, state: null })), TODAY);
  assert.deepEqual(statuses, versionStatuses(versions, TODAY));
});

test('판매 조건은 적용 예정이고 시작일이 기준일보다 뒤인 판만 지울 수 있다', () => {
  const future = { id: 'f', effectiveFrom: '2030-06-16' };
  assert.equal(canDeletePricingPolicy(future, 'SCHEDULED', TODAY), true);
  assert.equal(canDeletePricingPolicy(future, 'CURRENT', TODAY), false);
  assert.equal(canDeletePricingPolicy(future, undefined, TODAY), false);
  // 서버는 아직 적용 예정이라 해도 브라우저 날짜로 시작했으면 지우지 않는다(백엔드 C0025).
  assert.equal(canDeletePricingPolicy({ id: 't', effectiveFrom: TODAY }, 'SCHEDULED', TODAY), false);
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
    { paymentPlan: 'MONTHLY', bonusMonths: 7, discountTiers: [{ minPaidStops: 1, discountRate: '0.00' }] },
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

const FORMAT_ERROR = /서버 응답 형식이 맞지 않습니다/;

test('응답에 납부 방식이 빠지면 보너스 0·구간 없음으로 채우지 않고 실패한다', () => {
  assert.throws(() => toPricingPolicy({ ...pricingRaw, plans: pricingRaw.plans.slice(1) }), /월납\(MONTHLY\) 조건이 없습니다/);
  assert.throws(() => toPricingPolicy({ ...pricingRaw, plans: pricingRaw.plans.slice(0, 1) }), /일시납\(LUMP_SUM\) 조건이 없습니다/);
  assert.throws(() => toPricingPolicy({ ...pricingRaw, plans: undefined }), /plans 목록이 없습니다/);
});

test('판매 조건 응답에서 필수 숫자가 빠지면 0으로 바꾸지 않고 실패한다', () => {
  const noSurcharge = structuredClone(pricingRaw);
  delete noSurcharge.shortTermSurchargeMonthly;
  assert.throws(() => toPricingPolicy(noSurcharge), /shortTermSurchargeMonthly 값이 없거나 숫자가 아닙니다/);
  assert.throws(() => toPricingPolicy({ ...pricingRaw, terminationNoticeDays: null }), /terminationNoticeDays/);

  const noRate = structuredClone(pricingRaw);
  delete noRate.plans[1].discountTiers[0].discountRate;
  assert.throws(() => toPricingPolicy(noRate), /LUMP_SUM\.discountTiers\.discountRate/);

  const noBonus = structuredClone(pricingRaw);
  noBonus.plans[0].bonusMonths = null;
  assert.throws(() => toPricingPolicy(noBonus), /MONTHLY\.bonusMonths/);

  const noTiers = structuredClone(pricingRaw);
  delete noTiers.plans[0].discountTiers;
  assert.throws(() => toPricingPolicy(noTiers), FORMAT_ERROR);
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
  for (const field of ['lowTierCount', 'lowTierRate', 'premiumCountsTowardTier']) {
    assert.equal(field in incentive, false, field);
  }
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

test('급여형 요율표에 구간 칸이 빠지면 실패한다(0이나 빈 값으로 채우지 않는다)', () => {
  const salaried = {
    id: 't3', sellerType: 'SALARIED', effectiveFrom: '2030-07-01', revision: 1, baseRate: 6.5, premiumRate: 8.5,
    lowTierCount: 3, lowTierRate: 2.5, premiumCountsTowardTier: true,
  };
  for (const field of ['lowTierCount', 'lowTierRate', 'premiumCountsTowardTier']) {
    const missing = { ...salaried };
    delete missing[field];
    assert.throws(() => toCommissionRateTable(missing), new RegExp(field));
  }
  assert.throws(() => toCommissionRateTable({ ...salaried, sellerType: 'FREELANCE' }), /판매자 유형/);
});

test('요율표 요약은 유형별로 다르다', () => {
  const base = { id: 'x', effectiveFrom: '2030-07-01', revision: 1, baseRate: 7.25, premiumRate: 9.75, reason: null, createdBy: null, createdAt: null };
  assert.equal(rateTableSummary({ ...base, sellerType: 'INCENTIVE' }), '기본 7.25% · 할증 자치구 9.75%');
  assert.equal(
    rateTableSummary({ ...base, sellerType: 'SALARIED', lowTierCount: 3, lowTierRate: 2.5, premiumCountsTowardTier: false }),
    '낮은 금액 3개까지 2.5% · 그 위 7.25% · 할증 자치구 9.75%',
  );
});

test('개수·개월 표기', () => {
  assert.equal(formatCount(1200, '원'), '1,200원');
  assert.equal(formatCount(null, '개월'), '—');
  assert.equal(formatMonthRange(12, 12), '12개월');
  assert.equal(formatMonthRange(6, 18), '6~18개월');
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
  // 빈 목록은 "할증 자치구 없음" 판이다.
  assert.deepEqual(toPremiumDistrictVersion({ id: 'd2', effectiveFrom: '2030-07-01', revision: 1, districts: [] }).districts, []);
});

test('응답에서 필수 숫자·목록이 빠지면 "0%"·"없음"으로 보이지 않게 실패한다', () => {
  const table = { id: 't', sellerType: 'INCENTIVE', effectiveFrom: '2030-07-01', revision: 1, baseRate: '7.25', premiumRate: '9.75' };
  const noBase = { ...table };
  delete noBase.baseRate;
  assert.throws(() => toCommissionRateTable(noBase), /baseRate 값이 없거나 숫자가 아닙니다/);
  assert.throws(() => toCommissionRateTable({ ...table, premiumRate: null }), /premiumRate/);
  assert.throws(() => toCommissionRateTable({ ...table, revision: undefined }), /revision/);
  assert.throws(
    () => toCommissionRateTable({ ...table, sellerType: 'SALARIED', lowTierCount: 3, lowTierRate: 'abc', premiumCountsTowardTier: false }),
    /lowTierRate/,
  );

  assert.throws(() => toSalesAgencyRate({ id: 'r', agencyId: 'g', effectiveFrom: '2030-07-01', revision: 1 }), /rate 값이/);
  assert.throws(() => toSalesAgencyRate({ id: 'r', agencyId: 'g', rate: '', effectiveFrom: '2030-07-01', revision: 1 }), /rate 값이/);

  // districts 가 빠진 것은 빈 목록(할증 없음)과 다르다.
  assert.throws(() => toPremiumDistrictVersion({ id: 'd', effectiveFrom: '2030-07-01', revision: 1 }), /districts 목록이 없습니다/);
});

test('대행사 요율 응답', () => {
  const rate = toSalesAgencyRate({ id: 'r1', agencyId: 'g1', rate: '13.13', effectiveFrom: '2030-07-01', revision: 4 });
  assert.equal(rate.rate, 13.13);
  assert.equal(rate.revision, 4);
  assert.equal(rate.reason, null);
});

test('판매자 유형 기간: 종료일까지 적용 중이다', () => {
  const periods = [
    toSellerTypePeriod({ id: 's1', memberId: 'm', sellerType: 'SALARIED', effectiveFrom: '2030-01-01', effectiveTo: '2030-06-15' }),
    toSellerTypePeriod({ id: 's2', memberId: 'm', sellerType: 'INCENTIVE', effectiveFrom: '2030-06-16', effectiveTo: null }),
  ];

  assert.equal(periodStatus(periods[0], '2030-06-15'), 'CURRENT');
  assert.equal(periodStatus(periods[0], '2030-06-16'), 'PAST');
  assert.equal(periodStatus(periods[1], '2030-06-15'), 'SCHEDULED');
  assert.equal(periodStatus(periods[1], '2099-01-01'), 'CURRENT');
});

// ─── 판매자 유형 기간 취소 ─────────────────────────────────────────────────────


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

// ─── 응답 값 확인 ─────────────────────────────────────────────────────────────

test('필수 숫자: 숫자·숫자 문자열은 받고, 없거나 숫자가 아니면 칸 이름과 함께 실패한다', () => {
  assert.equal(requireNumber(0, 'x'), 0);
  assert.equal(requireNumber('12345.00', 'x'), 12345);
  assert.equal(requireNumber('3.33', 'x'), 3.33);
  for (const value of [undefined, null, '', '  ', 'abc', Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => requireNumber(value, 'dummyField'), /서버 응답 형식이 맞지 않습니다: dummyField 값이 없거나 숫자가 아닙니다\./, String(value));
  }
});

test('선택 숫자: 없으면 null, 있는데 숫자가 아니면 실패한다', () => {
  assert.equal(toNumberOrNull(undefined, 'x'), null);
  assert.equal(toNumberOrNull(null, 'x'), null);
  assert.equal(toNumberOrNull('', 'x'), null);
  assert.equal(toNumberOrNull('2.50', 'x'), 2.5);
  assert.throws(() => toNumberOrNull('abc', 'dummyField'), /dummyField/);
});

test('필수 목록: 빈 목록은 받고, 없으면 실패한다', () => {
  assert.deepEqual(requireList([], 'x'), []);
  assert.deepEqual(requireList([1, 2], 'x'), [1, 2]);
  assert.throws(() => requireList(undefined, '더미'), /서버 응답 형식이 맞지 않습니다: 더미 목록이 없습니다\./);
  assert.throws(() => requireList(null, 'x'), /목록이 없습니다/);
});

// ─── 판 목록 보기·기준일 적용 값 ─────────────────────────────────────────────

test('기준일에 적용되는 판은 시작일이 기준일 이하인 판 중 가장 늦은 것이고, 같은 날이면 revision이 큰 것이다', () => {
  assert.equal(effectiveVersionOn(versions, TODAY)?.id, 'b');
  assert.equal(effectiveVersionOn(versions, '2030-03-01')?.id, 'a');
  assert.equal(effectiveVersionOn(versions, '2028-12-31'), null);
  const sameDay = [
    { id: 'r1', effectiveFrom: '2030-06-01', revision: 1 },
    { id: 'r2', effectiveFrom: '2030-06-01', revision: 2 },
  ];
  assert.equal(effectiveVersionOn(sameDay, TODAY)?.id, 'r2');
  assert.equal(effectiveVersionOn([], TODAY), null);
});

test('판 목록 보기는 정렬하고 상태·적용 중 판·가장 최근 판을 함께 준다', () => {
  const view = toVersionListView(versions, TODAY);
  assert.deepEqual(view.versions.map((item) => item.id), ['c', 'b', 'a', 'd']);
  assert.equal(view.statuses.get('b'), 'CURRENT');
  assert.equal(view.current?.id, 'b');
  // 가장 최근 판은 적용 예정 판이어도 목록 맨 위다(새 판 폼에 채울 값).
  assert.equal(view.latest?.id, 'c');
  // 받은 배열은 바꾸지 않는다.
  assert.deepEqual(versions.map((item) => item.id), ['a', 'b', 'c', 'd']);
});

test('판 목록 보기는 서버 상태가 있으면 서버 값을 쓴다', () => {
  const items = [
    { id: 'old', effectiveFrom: '2030-01-01', state: 'CURRENT' },
    { id: 'new', effectiveFrom: '2030-06-15', state: 'SCHEDULED' },
  ];
  const view = toVersionListView(items, TODAY);
  assert.equal(view.current?.id, 'old');
  assert.equal(view.statuses.get('new'), 'SCHEDULED');
});

test('판이 없으면 적용 중 판과 가장 최근 판이 없다', () => {
  const view = toVersionListView([], TODAY);
  assert.deepEqual(view.versions, []);
  assert.equal(view.current, null);
  assert.equal(view.latest, null);
});

test('판매자 유형 기간 목록은 기간으로 상태를 정하고 적용 중 기간을 고른다', () => {
  const periods = [
    { id: 'p1', effectiveFrom: '2030-01-01', effectiveTo: '2030-05-31' },
    { id: 'p2', effectiveFrom: '2030-06-01', effectiveTo: null },
    { id: 'p3', effectiveFrom: '2030-07-01', effectiveTo: null },
  ];
  const statuses = periodStatuses(periods, TODAY);
  assert.deepEqual([...statuses.entries()], [
    ['p1', 'PAST'],
    ['p2', 'CURRENT'],
    ['p3', 'SCHEDULED'],
  ]);
  const view = toVersionListView(periods, TODAY, periodStatuses);
  assert.equal(view.current?.id, 'p2');
  assert.equal(view.latest?.id, 'p3');
});

test('묶음별 판 목록은 묶음 안에서만 적용 중 판을 정하고 없는 묶음은 빈 목록이다', () => {
  const tables = [
    { id: 's1', sellerType: 'SALARIED', effectiveFrom: '2030-01-01', revision: 1 },
    { id: 'i1', sellerType: 'INCENTIVE', effectiveFrom: '2030-02-01', revision: 1 },
    { id: 's2', sellerType: 'SALARIED', effectiveFrom: '2030-07-01', revision: 1 },
  ];
  const byType = groupVersionListViews(tables, ['SALARIED', 'INCENTIVE', 'OTHER'], (table) => table.sellerType, TODAY);
  assert.deepEqual(byType.SALARIED.versions.map((table) => table.id), ['s2', 's1']);
  assert.equal(byType.SALARIED.current?.id, 's1');
  assert.equal(byType.SALARIED.statuses.get('s2'), 'SCHEDULED');
  // 다른 유형의 판이 더 늦어도 이 유형의 적용 중 판은 그대로다.
  assert.equal(byType.INCENTIVE.current?.id, 'i1');
  assert.deepEqual(byType.OTHER.versions, []);
  assert.equal(byType.OTHER.latest, null);
});

const rateTableRaw = (overrides = {}) => ({
  id: 't',
  sellerType: 'INCENTIVE',
  effectiveFrom: '2030-06-01',
  revision: 1,
  baseRate: '7.25',
  premiumRate: '9.75',
  createdBy: 'a',
  createdAt: '2030-05-01T10:00:00+09:00',
  ...overrides,
});

test('기준일 수수료 판 응답은 유형별 요율표와 할증 자치구로 바꾸고 판이 없는 칸은 null이다', () => {
  const effective = toEffectiveCommissionPolicy({
    date: '2030-06-15',
    incentive: rateTableRaw(),
    premiumDistricts: { id: 'd', effectiveFrom: '2030-06-01', revision: 2, districts: [{ sidoCode: 'A', sigunguCode: 'B' }], createdBy: 'a', createdAt: '2030-05-01T10:00:00+09:00' },
  });
  assert.equal(effective.date, '2030-06-15');
  assert.equal(effective.rateTables.INCENTIVE?.baseRate, 7.25);
  assert.equal(effective.rateTables.SALARIED, null);
  assert.equal(effective.premiumDistricts?.revision, 2);

  const empty = toEffectiveCommissionPolicy({ date: '2030-06-15', salaried: null });
  assert.deepEqual(empty, { date: '2030-06-15', rateTables: { SALARIED: null, INCENTIVE: null }, premiumDistricts: null });
});

test('기준일 수수료 판의 요율표에 필수 값이 빠지면 실패한다', () => {
  const noBase = rateTableRaw();
  delete noBase.baseRate;
  assert.throws(() => toEffectiveCommissionPolicy({ date: '2030-06-15', incentive: noBase }), /baseRate/);
});

test('기준일 판매 정책은 판매 조건을 목록에서 기준일로 고른다(서버 상태는 오늘 기준이라 보지 않는다)', () => {
  const policies = [
    { id: 'p-old', effectiveFrom: '2030-01-01', state: 'CURRENT' },
    { id: 'p-new', effectiveFrom: '2030-07-01', state: 'SCHEDULED' },
  ];
  const commission = { date: '2030-07-15', rateTables: { SALARIED: null, INCENTIVE: null }, premiumDistricts: null };
  assert.equal(toEffectiveSalesPolicy(policies, commission).pricingPolicy?.id, 'p-new');
  assert.equal(toEffectiveSalesPolicy(policies, { ...commission, date: '2029-12-31' }).pricingPolicy, null);
  assert.equal(toEffectiveSalesPolicy(policies, commission).date, '2030-07-15');
});

// ─── 판매자 목록 ──────────────────────────────────────────────────────────────

const sellerRaw = (overrides = {}) => ({
  memberId: 'm1',
  loginId: 'seller01',
  email: 'seller01@example.com',
  memberName: '테스트',
  memberType: 'ADMIN_USER',
  status: 'ACTIVE',
  createdAt: '2030-01-01T00:00:00+09:00',
  ...overrides,
});

test('판매자 응답: 기준일 기간이 없으면(칸 없음) 유형 없음이다', () => {
  const seller = toSeller(sellerRaw());
  assert.equal(seller.period, null);
  assert.equal(seller.nextPeriod, null);
  assert.equal(seller.cancellablePeriodId, null);
});

test('판매자 응답: 기준일 기간·다음 기간·취소할 수 있는 기간을 담는다', () => {
  const seller = toSeller(
    sellerRaw({
      periodId: 'p1',
      sellerType: 'SALARIED',
      effectiveFrom: '2030-01-01',
      nextPeriod: { id: 'p2', memberId: 'm1', sellerType: 'INCENTIVE', effectiveFrom: '2030-07-01', createdBy: 'a', createdAt: '2030-06-01T00:00:00+09:00' },
      cancellablePeriodId: 'p2',
    }),
  );
  assert.deepEqual(seller.period, { id: 'p1', sellerType: 'SALARIED', effectiveFrom: '2030-01-01', effectiveTo: null });
  assert.equal(seller.nextPeriod?.effectiveTo, null);
  assert.deepEqual(cancellablePeriodOf(seller), seller.nextPeriod);
  assert.deepEqual(cancellablePeriodOf({ ...seller, cancellablePeriodId: 'p1' }), seller.period);
  // 기준일 기간도 다음 기간도 아니면 유형·시작일을 모른다.
  assert.equal(cancellablePeriodOf({ ...seller, cancellablePeriodId: 'p9' }), null);
  assert.equal(cancellablePeriodOf({ ...seller, cancellablePeriodId: null }), null);
});

test('판매자 응답: 기준일 기간 ID만 있고 유형이 빠지면 실패한다', () => {
  assert.throws(() => toSeller(sellerRaw({ periodId: 'p1', effectiveFrom: '2030-01-01' })), /유형/);
});

test('날짜 표기는 늘 YYYY-MM-DD 하나다(다음 기간·기간·시작일)', () => {
  assert.equal(nextPeriodLabel({ effectiveFrom: '2030-07-01', sellerType: 'SALARIED' }), '2030-07-01부터 급여형');
  assert.equal(nextPeriodLabel({ effectiveFrom: '2031-01-01', sellerType: 'INCENTIVE' }), '2031-01-01부터 인센티브형');
  assert.equal(formatPeriod('2030-01-01', '2030-05-31'), '2030-01-01 ~ 2030-05-31');
  assert.equal(formatPeriod('2030-06-01', null), '2030-06-01부터');
  assert.equal(formatFrom('2030-06-01T00:00:00+09:00'), '2030-06-01부터');
  assert.equal(formatDate(null), '—');
});

// ─── 요율 판 묶음 ─────────────────────────────────────────────────────────────

const bundle = (overrides = {}) => ({
  effectiveFrom: '2030-07-01',
  reason: null,
  incentive: null,
  salaried: null,
  premiumDistricts: null,
  ...overrides,
});

test('묶음 요청: 등록하지 않는 영역은 칸을 빼고, 빈 할증 자치구 목록은 그대로 보낸다', () => {
  assert.deepEqual(toCommissionPolicyVersionsBody(bundle({ incentive: { baseRate: 1.11, premiumRate: 2.22 } })), {
    effectiveFrom: '2030-07-01',
    reason: null,
    incentive: { baseRate: 1.11, premiumRate: 2.22 },
  });
  const body = toCommissionPolicyVersionsBody(
    bundle({
      reason: '테스트',
      salaried: { baseRate: 3.33, premiumRate: 4.44, lowTierCount: 3, lowTierRate: 0.5, premiumCountsTowardTier: false },
      premiumDistricts: [],
    }),
  );
  assert.deepEqual(Object.keys(body).sort(), ['effectiveFrom', 'premiumDistricts', 'reason', 'salaried']);
  assert.deepEqual(body.premiumDistricts, []);
  assert.equal(body.salaried.premiumCountsTowardTier, false);
  assert.deepEqual(enabledPolicyAreas(bundle({ salaried: body.salaried, premiumDistricts: [] })), ['salaried', 'premiumDistricts']);
});

test('묶음 응답: 만든 판만 있고, 결과 문구는 같은 시작일 재등록 순번을 함께 말한다', () => {
  const result = toCommissionPolicyVersions({
    effectiveFrom: '2030-07-01',
    incentive: { id: 'i', sellerType: 'INCENTIVE', effectiveFrom: '2030-07-01', revision: 2, baseRate: 1.11, premiumRate: 2.22, createdBy: 'a', createdAt: 'x' },
    premiumDistricts: { id: 'd', effectiveFrom: '2030-07-01', revision: 1, districts: [], createdBy: 'a', createdAt: 'x' },
  });
  assert.equal(result.salaried, null);
  assert.equal(result.incentive?.revision, 2);
  assert.equal(policyVersionsNotice(result), '2030-07-01부터 적용할 판을 등록했습니다: 인센티브형 요율표(2번째 등록), 할증 자치구');
});
