import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RATE_MESSAGE,
  commissionRateTableFormDefaults,
  commissionRateTableFormSchema,
  discountTierIssues,
  earliestEffectiveFrom,
  effectiveFromHint,
  effectiveFromIssue,
  effectiveFromRuleText,
  isRateText,
  isWholeInRange,
  isWholeText,
  premiumDistrictFormDefaults,
  premiumDistrictFormSchema,
  pricingPolicyFormDefaults,
  pricingPolicyFormSchema,
  salesAgencyCreateSchema,
  salesAgencyRateFormSchema,
  salesAgencyUpdateSchema,
  sellerTypeCancelBlock,
  sellerTypeCancelRule,
  sellerTypeEarliest,
  sellerTypeFormSchema,
  surchargeOverlapIssue,
  toCommissionRateTableInput,
  toPremiumDistrictVersionInput,
  toPricingPolicyInput,
  toSalesAgencyRateInput,
  toSellerTypePeriodInput,
} from './validation.ts';
import { addDaysToLocalDate } from '../api/date-serializer.ts';
import { toSellerTypePeriod } from '../api/sales-model.ts';

// 실제 판매 조건·요율이 아닌, 눈에 띄는 더미 값만 쓴다.
const TODAY = '2030-06-15';
const TOMORROW = '2030-06-16';
// 판매자 유형·요율의 시작일 하한(이번 달 1일)과 그 경계.
const MONTH_START = '2030-06-01';
const LAST_MONTH_END = '2030-05-31';
const EARLIER_THIS_MONTH = '2030-06-14';

const tiers = (...rows) => rows.map(([minPaidStops, discountRate]) => ({ minPaidStops, discountRate }));
const issuesOf = (result) => result.error?.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })) ?? [];

// ─── 비율·정수 형식 ──────────────────────────────────────────────────────────

test('비율은 0~100, 소수 둘째 자리까지만 받는다', () => {
  for (const value of ['0', '100', '3.33', '11.1', '0.01', ' 7.25 ']) {
    assert.equal(isRateText(value), true, value);
  }
  for (const value of ['', '-1', '100.01', '101', '3.333', '1e2', '.5', '5.', 'abc', '1,000']) {
    assert.equal(isRateText(value), false, value);
  }
});

test('금액·개월·일수는 0 이상의 정수만 받는다', () => {
  assert.equal(isWholeText('0'), true);
  assert.equal(isWholeText('12345'), true);
  for (const value of ['', '-1', '1.5', '12,345', 'abc']) {
    assert.equal(isWholeText(value), false, value);
  }
  assert.equal(isWholeInRange('0', 0, 12), true);
  assert.equal(isWholeInRange('12', 0, 12), true);
  assert.equal(isWholeInRange('13', 0, 12), false);
  assert.equal(isWholeInRange('0', 1, 120), false);
});

// ─── 할인 구간 표 ────────────────────────────────────────────────────────────

test('오름차순이고 1개부터 시작하는 할인 구간은 통과한다', () => {
  assert.deepEqual(discountTierIssues(tiers(['1', '0'], ['3', '3.33'], ['6', '11'])), []);
});

test('첫 구간이 1개가 아니면 거절한다', () => {
  assert.deepEqual(discountTierIssues(tiers(['2', '3'])), [
    { index: 0, field: 'minPaidStops', message: '첫 구간은 정류장 1개부터 시작해야 합니다.' },
  ]);
});

test('정류장 수가 위 구간보다 크지 않으면(내림차순·중복) 거절한다', () => {
  assert.deepEqual(
    discountTierIssues(tiers(['1', '0'], ['6', '11'], ['3', '3.33'], ['3', '3.33'])).map((issue) => [issue.index, issue.field]),
    [
      [2, 'minPaidStops'],
      [3, 'minPaidStops'],
    ],
  );
});

test('정류장 수가 정수가 아니거나 0 이하이면 거절한다', () => {
  for (const value of ['', '0', '-1', '1.5', 'a']) {
    const [issue] = discountTierIssues(tiers([value, '0']));
    assert.equal(issue?.field, 'minPaidStops', value);
  }
});

test('할인율이 0~100 밖이거나 소수 셋째 자리면 거절한다', () => {
  const issues = discountTierIssues(tiers(['1', '-1'], ['3', '100.5'], ['6', '3.333'], ['9', '100']));
  assert.deepEqual(
    issues.map((issue) => [issue.index, issue.field, issue.message]),
    [
      [0, 'discountRate', RATE_MESSAGE],
      [1, 'discountRate', RATE_MESSAGE],
      [2, 'discountRate', RATE_MESSAGE],
    ],
  );
});

// ─── 적용 시작일 ──────────────────────────────────────────────────────────────

const MONTH_START_KINDS = ['SELLER_TYPE', 'COMMISSION_RATE_TABLE', 'PREMIUM_DISTRICT', 'AGENCY_RATE'];

test('적용 시작일 하한: 판매 조건은 내일, 판매자 유형·요율은 이번 달 1일', () => {
  assert.equal(earliestEffectiveFrom('PRICING_POLICY', TODAY), TOMORROW);
  assert.equal(earliestEffectiveFrom('PRICING_POLICY', '2030-12-31'), '2031-01-01');
  for (const kind of MONTH_START_KINDS) {
    assert.equal(earliestEffectiveFrom(kind, TODAY), MONTH_START, kind);
    assert.equal(earliestEffectiveFrom(kind, MONTH_START), MONTH_START, kind);
    assert.equal(earliestEffectiveFrom(kind, '2031-01-31'), '2031-01-01', kind);
  }
  assert.equal(effectiveFromRuleText('PRICING_POLICY'), '내일(한국 날짜) 이후');
  assert.equal(effectiveFromRuleText('AGENCY_RATE'), '이번 달 1일(한국 날짜) 이후');
});

test('적용 시작일 확인: 하한과 같은 날은 받고 하루 앞은 규칙 이름과 함께 거절한다', () => {
  assert.equal(effectiveFromIssue('PRICING_POLICY', TOMORROW, TODAY), null);
  assert.equal(effectiveFromIssue('PRICING_POLICY', '2031-01-01', TODAY), null);
  assert.equal(effectiveFromIssue('PRICING_POLICY', TODAY, TODAY), '적용 시작일은 2030-06-16(내일) 이후로 정하세요.');
  for (const kind of MONTH_START_KINDS) {
    assert.equal(effectiveFromIssue(kind, MONTH_START, TODAY), null, kind);
    assert.equal(effectiveFromIssue(kind, EARLIER_THIS_MONTH, TODAY), null, kind);
    assert.equal(effectiveFromIssue(kind, LAST_MONTH_END, TODAY), '적용 시작일은 2030-06-01(이번 달 1일) 이후로 정하세요.', kind);
  }
});

test('적용 시작일이 비었거나 달력에 없으면 거절한다', () => {
  assert.equal(effectiveFromIssue('AGENCY_RATE', '', TODAY), '적용 시작일을 입력하세요.');
  assert.match(effectiveFromIssue('AGENCY_RATE', '2031-02-30', TODAY), /YYYY-MM-DD/);
  assert.match(effectiveFromIssue('PRICING_POLICY', '2031/01/01', TODAY), /YYYY-MM-DD/);
});

test('적용 시작일 안내: 하한 날짜와 규칙 이름, 이번 달 1일 규칙은 지난 날짜를 고를 수 있음을 알린다', () => {
  assert.equal(
    effectiveFromHint('PRICING_POLICY', TODAY),
    '2030-06-16(내일)부터 고를 수 있습니다. 시작일이 지나면 고치거나 지울 수 없습니다.',
  );
  assert.equal(
    effectiveFromHint('COMMISSION_RATE_TABLE', TODAY),
    '2030-06-01(이번 달 1일)부터 고를 수 있습니다. 오늘보다 이른 날을 고르면 그날부터의 판매분에 적용됩니다.',
  );
  // 오늘이 1일이면 지난 날짜가 없으므로 덧붙이지 않는다.
  assert.equal(effectiveFromHint('AGENCY_RATE', MONTH_START), '2030-06-01(이번 달 1일)부터 고를 수 있습니다.');
});

test('판매자 유형 하한: 이번 달 1일과 마지막 기간 다음 날(끝난 기간이면 종료일 다음 날) 중 늦은 날', () => {
  assert.equal(sellerTypeEarliest(TODAY, null), MONTH_START);
  // 지난달 이전에 시작해 이어지는 기간 → 이번 달 1일이 하한
  assert.equal(sellerTypeEarliest(TODAY, { effectiveFrom: '2030-01-01', effectiveTo: null }), MONTH_START);
  // 이번 달 안에 시작한 기간 → 그다음 날
  assert.equal(sellerTypeEarliest(TODAY, { effectiveFrom: '2030-06-10', effectiveTo: null }), '2030-06-11');
  // 미래 기간 → 그다음 날
  assert.equal(sellerTypeEarliest(TODAY, { effectiveFrom: '2030-07-01', effectiveTo: null }), '2030-07-02');
  // 종료일이 있는 기간 → 종료일 다음 날
  assert.equal(sellerTypeEarliest(TODAY, { effectiveFrom: '2030-01-01', effectiveTo: '2030-08-31' }), '2030-09-01');
  // 지난달에 끝난 기간 → 이번 달 1일
  assert.equal(sellerTypeEarliest(TODAY, { effectiveFrom: '2030-01-01', effectiveTo: '2030-04-30' }), MONTH_START);
  assert.equal(
    effectiveFromHint('SELLER_TYPE', TODAY, { effectiveFrom: '2030-07-01', effectiveTo: null }),
    '마지막 기간의 시작일(2030-07-01)보다 뒤인 2030-07-02부터 고를 수 있습니다.',
  );
  assert.equal(
    effectiveFromHint('SELLER_TYPE', TODAY, { effectiveFrom: '2030-01-01', effectiveTo: null }),
    effectiveFromHint('SELLER_TYPE', TODAY),
  );
});

// ─── 판매 조건 폼 ─────────────────────────────────────────────────────────────

const validPricing = () => ({
  effectiveFrom: TOMORROW,
  plans: {
    MONTHLY: { bonusMonths: '7', discountTiers: tiers(['1', '0'], ['3', '3']) },
    LUMP_SUM: { bonusMonths: '9', discountTiers: tiers(['1', '0'], ['3', '11.11']) },
  },
  shortTermSurchargeMonthly: '12345',
  shortTermMaxMonths: '5',
  benefitMinMonths: '6',
  benefitMaxMonths: '18',
  freeDesignChangesPerYear: '6',
  terminationNoticeDays: '45',
  billingMonthsAfterTermination: '2',
});

test('판매 조건 폼: 올바른 값은 통과하고 숫자 입력으로 바뀐다', () => {
  const result = pricingPolicyFormSchema(TODAY).safeParse(validPricing());
  assert.equal(result.success, true, JSON.stringify(issuesOf(result)));
  const input = toPricingPolicyInput(result.data);
  assert.equal(input.effectiveFrom, TOMORROW);
  assert.equal(input.shortTermSurchargeMonthly, 12345);
  assert.equal(input.terminationNoticeDays, 45);
  assert.equal(input.planRules.LUMP_SUM.bonusMonths, 9);
  assert.deepEqual(input.planRules.LUMP_SUM.discountTiers, [
    { minPaidStops: 1, discountRate: 0 },
    { minPaidStops: 3, discountRate: 11.11 },
  ]);
  assert.equal(input.planRules.MONTHLY.paymentPlan, 'MONTHLY');
});

test('판매 조건 폼: 적용 시작일은 내일 이후만 받는다', () => {
  const result = pricingPolicyFormSchema(TODAY).safeParse({ ...validPricing(), effectiveFrom: TODAY });
  assert.deepEqual(issuesOf(result).map((issue) => issue.path), ['effectiveFrom']);
});

test('판매 조건 폼: 할인 구간 오류는 해당 칸 경로로 알린다', () => {
  const values = validPricing();
  values.plans.MONTHLY.discountTiers = tiers(['1', '0'], ['1', '101']);
  const paths = issuesOf(pricingPolicyFormSchema(TODAY).safeParse(values)).map((issue) => issue.path);
  assert.deepEqual(paths.sort(), ['plans.MONTHLY.discountTiers.1.discountRate', 'plans.MONTHLY.discountTiers.1.minPaidStops']);
});

test('판매 조건 폼: 할인 구간이 없으면 거절한다', () => {
  const values = validPricing();
  values.plans.LUMP_SUM.discountTiers = [];
  const paths = issuesOf(pricingPolicyFormSchema(TODAY).safeParse(values)).map((issue) => issue.path);
  assert.deepEqual(paths, ['plans.LUMP_SUM.discountTiers']);
});

test('판매 조건 폼: 혜택 최대 개월이 최소보다 작으면 거절한다', () => {
  const result = pricingPolicyFormSchema(TODAY).safeParse({ ...validPricing(), benefitMinMonths: '18', benefitMaxMonths: '6' });
  assert.deepEqual(issuesOf(result).map((issue) => issue.path), ['benefitMaxMonths']);
});

test('판매 조건 폼: 할증 월액이 있으면 할증 상한 개월이 혜택 최소 개월보다 작아야 한다(C0027)', () => {
  const schema = pricingPolicyFormSchema(TODAY);
  // 상한 개월 = 혜택 최소 개월이면 겹친다.
  const overlap = issuesOf(schema.safeParse({ ...validPricing(), shortTermMaxMonths: '6', benefitMinMonths: '6' }));
  assert.deepEqual(overlap.map((issue) => issue.path), ['shortTermMaxMonths']);
  assert.match(overlap[0].message, /혜택 최소 계약 개월\(6\)보다 작게/);
  assert.deepEqual(
    issuesOf(schema.safeParse({ ...validPricing(), shortTermMaxMonths: '7', benefitMinMonths: '6' })).map((issue) => issue.path),
    ['shortTermMaxMonths'],
  );
  // 한 개월 작으면 받는다.
  assert.equal(schema.safeParse({ ...validPricing(), shortTermMaxMonths: '5', benefitMinMonths: '6' }).success, true);
  // 할증 월액이 0이면 상한 개월과 상관없이 받는다.
  assert.equal(
    schema.safeParse({ ...validPricing(), shortTermSurchargeMonthly: '0', shortTermMaxMonths: '9', benefitMinMonths: '6' }).success,
    true,
  );
});

test('할증·혜택 겹침 확인은 형식·범위에 맞지 않는 칸을 그 칸의 검증에 맡긴다', () => {
  assert.equal(surchargeOverlapIssue({ shortTermSurchargeMonthly: '', shortTermMaxMonths: '9', benefitMinMonths: '6' }), null);
  assert.equal(surchargeOverlapIssue({ shortTermSurchargeMonthly: '12345', shortTermMaxMonths: 'x', benefitMinMonths: '6' }), null);
  // 범위를 넘은 칸(상한 개월 121)은 그 칸의 범위 문구 하나만 단다.
  assert.equal(surchargeOverlapIssue({ shortTermSurchargeMonthly: '12345', shortTermMaxMonths: '121', benefitMinMonths: '6' }), null);
  assert.equal(surchargeOverlapIssue({ shortTermSurchargeMonthly: '12345', shortTermMaxMonths: '0', benefitMinMonths: '1' }), null);
  assert.notEqual(surchargeOverlapIssue({ shortTermSurchargeMonthly: '1', shortTermMaxMonths: '1', benefitMinMonths: '1' }), null);
});

test('판매 조건 폼: 금액·개월은 0 이상의 정수다', () => {
  const result = pricingPolicyFormSchema(TODAY).safeParse({
    ...validPricing(),
    shortTermSurchargeMonthly: '123.4',
    terminationNoticeDays: '-1',
  });
  assert.deepEqual(issuesOf(result).map((issue) => issue.path).sort(), ['shortTermSurchargeMonthly', 'terminationNoticeDays']);
});

test('판매 조건 폼: 백엔드 입력 상한을 넘으면 거절한다', () => {
  const values = {
    ...validPricing(),
    shortTermMaxMonths: '121',
    benefitMaxMonths: '121',
    freeDesignChangesPerYear: '101',
    terminationNoticeDays: '366',
    billingMonthsAfterTermination: '13',
  };
  values.plans.MONTHLY.bonusMonths = '13';
  assert.deepEqual(issuesOf(pricingPolicyFormSchema(TODAY).safeParse(values)).map((issue) => issue.path).sort(), [
    'benefitMaxMonths',
    'billingMonthsAfterTermination',
    'freeDesignChangesPerYear',
    'plans.MONTHLY.bonusMonths',
    'shortTermMaxMonths',
    'terminationNoticeDays',
  ]);
});

test('판매 조건 폼: 할인 구간은 20개까지다', () => {
  const values = validPricing();
  values.plans.MONTHLY.discountTiers = Array.from({ length: 21 }, (_, index) => ({
    minPaidStops: String(index + 1),
    discountRate: '0',
  }));
  assert.deepEqual(issuesOf(pricingPolicyFormSchema(TODAY).safeParse(values)).map((issue) => issue.path), [
    'plans.MONTHLY.discountTiers',
  ]);
});

test('새 판 폼의 처음 값: 판이 없으면 1개부터 0% 구간 하나, 있으면 그 판의 값을 채우고 시작일은 비운다', () => {
  const empty = pricingPolicyFormDefaults(null);
  assert.deepEqual(empty.plans.MONTHLY.discountTiers, [{ minPaidStops: '1', discountRate: '0' }]);
  assert.equal(empty.effectiveFrom, '');

  const base = toPricingPolicyInput(validPricing());
  const filled = pricingPolicyFormDefaults({ ...base, id: 'p1', state: null, createdAt: null });
  assert.equal(filled.effectiveFrom, '');
  assert.equal(filled.shortTermSurchargeMonthly, '12345');
  assert.deepEqual(filled.plans.LUMP_SUM.discountTiers, tiers(['1', '0'], ['3', '11.11']));
});

// ─── 대행사·판매자 유형 ───────────────────────────────────────────────────────

test('대행사 이름은 비울 수 없고 100자까지다', () => {
  assert.equal(salesAgencyCreateSchema.safeParse({ name: '  ' }).success, false);
  assert.equal(salesAgencyCreateSchema.safeParse({ name: 'ㄱ'.repeat(101) }).success, false);
  assert.deepEqual(salesAgencyCreateSchema.parse({ name: ' 테스트 대행사 ' }), { name: '테스트 대행사' });
  assert.equal(salesAgencyUpdateSchema.safeParse({ name: '테스트 대행사', status: 'DELETED' }).success, false);
  assert.equal(salesAgencyUpdateSchema.safeParse({ name: '테스트 대행사', status: 'INACTIVE' }).success, true);
});

test('판매자 유형 새 기간은 이번 달 1일 이후이고 마지막 기간 시작일보다 늦어야 한다', () => {
  const schema = sellerTypeFormSchema(TODAY, { effectiveFrom: '2030-07-01', effectiveTo: null });
  assert.equal(schema.safeParse({ sellerType: 'INCENTIVE', effectiveFrom: '2030-07-02', reason: '' }).success, true);
  assert.match(
    issuesOf(schema.safeParse({ sellerType: 'INCENTIVE', effectiveFrom: '2030-07-01', reason: '' }))[0].message,
    /마지막 기간의 시작일\(2030-07-01\)/,
  );
  // 기간이 없어도 지난달 이전 시작일은 거절한다. 이번 달 1일과 이번 달 안의 지난 날짜는 받는다.
  const empty = sellerTypeFormSchema(TODAY, null);
  for (const effectiveFrom of [MONTH_START, EARLIER_THIS_MONTH, TODAY]) {
    assert.equal(empty.safeParse({ sellerType: 'SALARIED', effectiveFrom, reason: '' }).success, true, effectiveFrom);
  }
  const lastMonth = issuesOf(empty.safeParse({ sellerType: 'SALARIED', effectiveFrom: LAST_MONTH_END, reason: '' }));
  assert.deepEqual(lastMonth.map((i) => i.path), ['effectiveFrom']);
  assert.match(lastMonth[0].message, /2030-06-01\(이번 달 1일\) 이후/);
  assert.deepEqual(
    issuesOf(empty.safeParse({ sellerType: 'FREELANCE', effectiveFrom: TODAY, reason: 'ㄱ'.repeat(501) })).map((i) => i.path).sort(),
    ['reason', 'sellerType'],
  );
});

test('판매자 유형 폼은 달력 하한(sellerTypeEarliest)과 같은 날부터 받는다', () => {
  for (const latest of [
    null,
    { effectiveFrom: '2030-01-01', effectiveTo: null },
    { effectiveFrom: '2030-06-10', effectiveTo: null },
    { effectiveFrom: '2030-01-01', effectiveTo: '2030-08-31' },
  ]) {
    const min = sellerTypeEarliest(TODAY, latest);
    const schema = sellerTypeFormSchema(TODAY, latest);
    assert.equal(schema.safeParse({ sellerType: 'SALARIED', effectiveFrom: min, reason: '' }).success, true, min);
    assert.equal(
      schema.safeParse({ sellerType: 'SALARIED', effectiveFrom: addDaysToLocalDate(min, -1), reason: '' }).success,
      false,
      min,
    );
  }
});

test('판매자 유형: 끝난 마지막 기간의 종료일과 겹치면 거절하고, 빈 사유는 null로 보낸다', () => {
  const schema = sellerTypeFormSchema(TODAY, { effectiveFrom: '2030-01-01', effectiveTo: '2030-08-31' });
  assert.match(
    issuesOf(schema.safeParse({ sellerType: 'SALARIED', effectiveFrom: '2030-08-31', reason: '' }))[0].message,
    /종료일\(2030-08-31\)/,
  );
  const ok = schema.safeParse({ sellerType: 'SALARIED', effectiveFrom: '2030-09-01', reason: '  ' });
  assert.equal(ok.success, true);
  assert.deepEqual(toSellerTypePeriodInput(ok.data), { sellerType: 'SALARIED', effectiveFrom: '2030-09-01', reason: null });
});

// ─── 수수료 요율 ──────────────────────────────────────────────────────────────

const rateTable = (overrides = {}) => ({
  ...commissionRateTableFormDefaults('SALARIED'),
  effectiveFrom: TODAY,
  baseRate: '6.5',
  premiumRate: '8.5',
  lowTierCount: '3',
  lowTierRate: '2.5',
  ...overrides,
});

test('요율표: 적용 시작일은 이번 달 1일 이후만 받는다(지난달 말일 거절, 이번 달 1일·이번 달 지난 날짜 허용)', () => {
  const schema = commissionRateTableFormSchema(TODAY);
  for (const effectiveFrom of [MONTH_START, EARLIER_THIS_MONTH, TODAY]) {
    assert.equal(schema.safeParse(rateTable({ effectiveFrom })).success, true, effectiveFrom);
  }
  assert.deepEqual(issuesOf(schema.safeParse(rateTable({ effectiveFrom: LAST_MONTH_END }))).map((i) => i.path), ['effectiveFrom']);
});

test('요율표: 급여형은 낮은 요율 개수(0~1000)와 요율이 필요하고 인센티브형은 필요 없다', () => {
  const schema = commissionRateTableFormSchema(TODAY);
  assert.deepEqual(
    issuesOf(schema.safeParse(rateTable({ lowTierCount: '', lowTierRate: '100.5' }))).map((i) => i.path).sort(),
    ['lowTierCount', 'lowTierRate'],
  );
  assert.deepEqual(issuesOf(schema.safeParse(rateTable({ lowTierCount: '1001' }))).map((i) => i.path), ['lowTierCount']);
  assert.equal(schema.safeParse(rateTable({ lowTierCount: '0' })).success, true);
  assert.equal(schema.safeParse(rateTable({ sellerType: 'INCENTIVE', lowTierCount: '', lowTierRate: '' })).success, true);
});

test('요율표: 요율은 0~100, 소수 둘째 자리까지', () => {
  const schema = commissionRateTableFormSchema(TODAY);
  assert.deepEqual(
    issuesOf(schema.safeParse(rateTable({ baseRate: '6.555', premiumRate: '-1' }))).map((i) => i.path).sort(),
    ['baseRate', 'premiumRate'],
  );
});

test('요율표 입력: 인센티브형은 구간 칸을 null로 보낸다', () => {
  const incentive = toCommissionRateTableInput(rateTable({ sellerType: 'INCENTIVE', premiumCountsTowardTier: true }));
  assert.equal(incentive.sellerType, 'INCENTIVE');
  assert.equal(incentive.lowTierCount, null);
  assert.equal(incentive.lowTierRate, null);
  assert.equal(incentive.premiumCountsTowardTier, null);
  assert.equal(incentive.reason, null);

  const salaried = toCommissionRateTableInput(rateTable({ reason: ' 테스트 ' }));
  assert.equal(salaried.lowTierCount, 3);
  assert.equal(salaried.lowTierRate, 2.5);
  assert.equal(salaried.premiumCountsTowardTier, false);
  assert.equal(salaried.reason, '테스트');
});

test('할증 자치구: 줄마다 시/도·자치구가 필요하고 같은 자치구는 두 번 넣지 못한다', () => {
  const schema = premiumDistrictFormSchema(TODAY);
  const districts = [
    { sidoCode: '가나시', sigunguCode: '다라구' },
    { sidoCode: ' 가나시 ', sigunguCode: '다라구 ' },
    { sidoCode: '', sigunguCode: '마바구' },
  ];
  assert.deepEqual(issuesOf(schema.safeParse({ effectiveFrom: TODAY, districts, reason: '' })).map((i) => i.path).sort(), [
    'districts.1.sigunguCode',
    'districts.2.sidoCode',
  ]);
});

test('할증 자치구: 빈 목록은 그날부터 할증 없음으로 받고, 값은 앞뒤 공백을 지워 보낸다', () => {
  const schema = premiumDistrictFormSchema(TODAY);
  assert.equal(schema.safeParse({ effectiveFrom: TODAY, districts: [], reason: '' }).success, true);
  assert.equal(schema.safeParse({ effectiveFrom: MONTH_START, districts: [], reason: '' }).success, true);
  assert.deepEqual(issuesOf(schema.safeParse({ effectiveFrom: LAST_MONTH_END, districts: [], reason: '' })).map((i) => i.path), [
    'effectiveFrom',
  ]);
  const ok = schema.parse({ effectiveFrom: TODAY, districts: [{ sidoCode: ' 가나시 ', sigunguCode: ' 다라구' }], reason: '' });
  assert.deepEqual(toPremiumDistrictVersionInput(ok), {
    effectiveFrom: TODAY,
    districts: [{ sidoCode: '가나시', sigunguCode: '다라구' }],
    reason: null,
  });
  assert.deepEqual(premiumDistrictFormDefaults(null).districts, [{ sidoCode: '', sigunguCode: '' }]);
});

test('대행사 요율: 0~100 비율과 이번 달 1일 이후 시작일', () => {
  const schema = salesAgencyRateFormSchema(TODAY);
  const ok = schema.safeParse({ rate: '13.13', effectiveFrom: MONTH_START, reason: '' });
  assert.equal(ok.success, true);
  assert.deepEqual(toSalesAgencyRateInput(ok.data), { rate: 13.13, effectiveFrom: MONTH_START, reason: null });
  assert.equal(schema.safeParse({ rate: '13.13', effectiveFrom: EARLIER_THIS_MONTH, reason: '' }).success, true);
  assert.deepEqual(
    issuesOf(schema.safeParse({ rate: '100.01', effectiveFrom: LAST_MONTH_END, reason: '' })).map((i) => i.path).sort(),
    ['effectiveFrom', 'rate'],
  );
});

// ─── 판매자 유형 기간 취소 ─────────────────────────────────────────────────────

const period = (id, effectiveFrom) => toSellerTypePeriod({ id, memberId: 'm', sellerType: 'SALARIED', effectiveFrom });

test('취소: 마지막 기간이 아니면 막는다', () => {
  const periods = [period('s1', '2030-06-01'), period('s2', '2030-07-01')];
  assert.match(sellerTypeCancelBlock(periods, periods[0], TODAY), /마지막 기간만/);
  assert.equal(sellerTypeCancelBlock(periods, periods[1], TODAY), null);
});

test('취소: 시작일이 이번 달 1일이면 되고 지난달 말일이면 막는다(이번 달에 이미 시작한 기간도 취소된다)', () => {
  const monthStart = [period('s1', '2030-01-01'), period('s2', MONTH_START)];
  assert.equal(sellerTypeCancelBlock(monthStart, monthStart[1], TODAY), null);
  const lastMonthEnd = [period('s1', '2030-01-01'), period('s2', LAST_MONTH_END)];
  assert.equal(
    sellerTypeCancelBlock(lastMonthEnd, lastMonthEnd[1], TODAY),
    '2030-06-01(이번 달 1일) 전에 시작한 기간은 취소할 수 없습니다.',
  );
  const startedThisMonth = [period('s1', '2030-06-10')];
  assert.equal(sellerTypeCancelBlock(startedThisMonth, startedThisMonth[0], TODAY), null);
  assert.match(sellerTypeCancelRule(TODAY), /^마지막 기간만, 시작일이 2030-06-01\(이번 달 1일\) 이후일 때 취소할 수 있습니다\./);
});
