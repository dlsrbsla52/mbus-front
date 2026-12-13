import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RATE_MESSAGE,
  NO_POLICY_AREA_MESSAGE,
  commissionPolicyFormDefaults,
  commissionPolicyFormSchema,
  discountTierIssues,
  earliestEffectiveFrom,
  effectiveFromHint,
  effectiveFromIssue,
  effectiveFromRuleText,
  isRateText,
  isWholeInRange,
  isWholeText,
  premiumDistrictIssues,
  pricingPolicyFormDefaults,
  pricingPolicyFormSchema,
  salesAgencyCreateSchema,
  salesAgencyRateFormSchema,
  salesAgencyUpdateSchema,
  sellerTypeCancelRule,
  sellerTypeEarliest,
  sellerTypeFormSchema,
  surchargeOverlapIssue,
  salesAgencyRateFormDefaults,
} from './validation.ts';
import { addDaysToLocalDate } from '../api/date-serializer.ts';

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
    '2030-06-16(내일)부터 선택할 수 있습니다. 시작일이 지나면 고치거나 지울 수 없습니다.',
  );
  assert.equal(
    effectiveFromHint('COMMISSION_RATE_TABLE', TODAY),
    '2030-06-01(이번 달 1일)부터 선택할 수 있습니다. 오늘보다 이른 날을 선택하면 그날부터의 판매분에 적용됩니다.',
  );
  // 오늘이 1일이면 지난 날짜가 없으므로 덧붙이지 않는다.
  assert.equal(effectiveFromHint('AGENCY_RATE', MONTH_START), '2030-06-01(이번 달 1일)부터 선택할 수 있습니다.');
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
    '마지막 유형의 시작일(2030-07-01)보다 뒤인 2030-07-02부터 선택할 수 있습니다.',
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

test('판매 조건 폼: 올바른 값은 통과하고 스키마 출력이 숫자 요청 입력이다', () => {
  const result = pricingPolicyFormSchema(TODAY).safeParse(validPricing());
  assert.equal(result.success, true, JSON.stringify(issuesOf(result)));
  const input = result.data;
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
  assert.match(overlap[0].message, /할인·보너스 적용 기간\(최소\) 6개월보다 작게/);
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

  const base = pricingPolicyFormSchema(TODAY).parse(validPricing());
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
    /마지막 유형의 시작일\(2030-07-01\)/,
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
  assert.deepEqual(ok.data, { sellerType: 'SALARIED', effectiveFrom: '2030-09-01', reason: null });
});

// ─── 요율 판 묶음 ─────────────────────────────────────────────────────────────

// 지역은 공개 법정동코드(종로구 11110, 중구 11140, 수원시 41110), 요율은 더미 값이다.
const JONGNO = { sidoCode: '11', sigunguCode: '11110' };
const JUNG = { sidoCode: '11', sigunguCode: '11140' };
const SUWON = { sidoCode: '41', sigunguCode: '41110' };

const policy = (overrides = {}) => {
  const base = commissionPolicyFormDefaults({ incentive: null, salaried: null, premiumDistricts: null }, []);
  return {
    ...base,
    effectiveFrom: TODAY,
    incentive: { ...base.incentive, baseRate: '1.11', premiumRate: '2.22' },
    salaried: { ...base.salaried, baseRate: '3.33', premiumRate: '4.44', lowTierCount: '3', lowTierRate: '0.5' },
    premiumDistricts: { enabled: false, districts: [JONGNO] },
    ...overrides,
  };
};
const on = (area, values = {}) => ({ ...policy()[area], enabled: true, ...values });

test('묶음: 아무 영역도 켜지 않으면 다음으로 못 간다(A0047을 먼저 막는다)', () => {
  const result = commissionPolicyFormSchema(TODAY).safeParse(policy());
  assert.deepEqual(issuesOf(result), [{ path: 'areas', message: NO_POLICY_AREA_MESSAGE }]);
});

test('묶음: 켠 영역만 확인하고, 끈 영역의 빈 칸은 문제 삼지 않는다', () => {
  const schema = commissionPolicyFormSchema(TODAY);
  const values = policy({
    incentive: on('incentive', { baseRate: '' }),
    salaried: { ...policy().salaried, enabled: false, lowTierCount: '', baseRate: 'abc' },
  });
  assert.deepEqual(issuesOf(schema.safeParse(values)).map((issue) => issue.path), ['incentive.baseRate']);
});

test('묶음: 급여형은 낮은 요율 개수(0~1000)와 요율이 필요하다', () => {
  const schema = commissionPolicyFormSchema(TODAY);
  const paths = (salaried) => issuesOf(schema.safeParse(policy({ salaried: on('salaried', salaried) }))).map((issue) => issue.path).sort();
  assert.deepEqual(paths({ lowTierCount: '', lowTierRate: '100.5' }), ['salaried.lowTierCount', 'salaried.lowTierRate']);
  assert.deepEqual(paths({ lowTierCount: '1001' }), ['salaried.lowTierCount']);
  assert.deepEqual(paths({ lowTierCount: '0' }), []);
});

test('묶음: 시작일은 이번 달 1일 이후만 받는다', () => {
  const schema = commissionPolicyFormSchema(TODAY);
  for (const effectiveFrom of [MONTH_START, EARLIER_THIS_MONTH, TODAY]) {
    assert.equal(schema.safeParse(policy({ effectiveFrom, incentive: on('incentive') })).success, true, effectiveFrom);
  }
  assert.deepEqual(
    issuesOf(schema.safeParse(policy({ effectiveFrom: LAST_MONTH_END, incentive: on('incentive') }))).map((issue) => issue.path),
    ['effectiveFrom'],
  );
});

test('묶음 출력: 끈 영역은 null, 켠 영역은 숫자 값, 인센티브형에는 구간 칸이 없다', () => {
  const input = commissionPolicyFormSchema(TODAY).parse(
    policy({ reason: ' 테스트 ', incentive: on('incentive'), premiumDistricts: { enabled: true, districts: [{ sidoCode: ' 11 ', sigunguCode: '11110 ' }, SUWON] } }),
  );
  assert.deepEqual(input, {
    effectiveFrom: TODAY,
    reason: '테스트',
    incentive: { baseRate: 1.11, premiumRate: 2.22 },
    salaried: null,
    premiumDistricts: [JONGNO, SUWON],
  });
  const salaried = commissionPolicyFormSchema(TODAY).parse(policy({ salaried: on('salaried', { premiumCountsTowardTier: true }) }));
  assert.deepEqual(salaried.salaried, { baseRate: 3.33, premiumRate: 4.44, lowTierCount: 3, lowTierRate: 0.5, premiumCountsTowardTier: true });
  assert.equal(salaried.reason, null);
});

test('묶음: 할증 자치구 목록을 비우면 빈 목록(그날부터 할증 없음)으로 보내고, 끄면 null(등록 안 함)이다', () => {
  const schema = commissionPolicyFormSchema(TODAY);
  assert.deepEqual(schema.parse(policy({ premiumDistricts: { enabled: true, districts: [] } })).premiumDistricts, []);
  assert.equal(schema.parse(policy({ incentive: on('incentive') })).premiumDistricts, null);
});

test('할증 자치구: 시도·시군구를 모두 고르고, 짝이 맞지 않거나 같은 시군구를 두 번 넣으면 거절한다', () => {
  assert.deepEqual(premiumDistrictIssues([JONGNO, JUNG, SUWON]), []);
  assert.deepEqual(
    premiumDistrictIssues([
      JONGNO,
      { sidoCode: '11', sigunguCode: '11110' },
      { sidoCode: '', sigunguCode: '' },
      { sidoCode: '41', sigunguCode: '11140' },
      { sidoCode: '가나시', sigunguCode: '다라구' },
    ]).map(({ index, field, message }) => [index, field, message]),
    [
      [1, 'sigunguCode', '같은 시군구가 위에 있습니다.'],
      [2, 'sidoCode', '시/도를 선택하세요.'],
      [2, 'sigunguCode', '시군구를 선택하세요.'],
      [3, 'sigunguCode', '지역 목록에 없는 값입니다. 시/도와 시군구를 다시 선택하세요.'],
      [4, 'sigunguCode', '지역 목록에 없는 값입니다. 시/도와 시군구를 다시 선택하세요.'],
    ],
  );
  const result = commissionPolicyFormSchema(TODAY).safeParse(policy({ premiumDistricts: { enabled: true, districts: [JONGNO, JONGNO] } }));
  assert.deepEqual(issuesOf(result).map((issue) => issue.path), ['premiumDistricts.districts.1.sigunguCode']);
});

test('묶음 처음 값: 영역마다 가장 최근 판을 채우고 고른 영역만 켠다. 할증 자치구 판이 없으면 빈 줄 하나', () => {
  const rate = { id: 'r', effectiveFrom: '2030-01-01', revision: 1, baseRate: 6.5, premiumRate: 8.5, reason: null, createdBy: null, createdAt: null };
  const defaults = commissionPolicyFormDefaults(
    {
      incentive: { ...rate, sellerType: 'INCENTIVE' },
      salaried: { ...rate, sellerType: 'SALARIED', lowTierCount: 3, lowTierRate: 2.5, premiumCountsTowardTier: true },
      premiumDistricts: { id: 'd', effectiveFrom: '2030-01-01', revision: 1, districts: [JONGNO], reason: null, createdBy: null, createdAt: null },
    },
    ['salaried'],
  );
  assert.deepEqual(defaults.incentive, { enabled: false, baseRate: '6.5', premiumRate: '8.5' });
  assert.equal(defaults.salaried.enabled, true);
  assert.equal(defaults.salaried.lowTierCount, '3');
  assert.equal(defaults.salaried.premiumCountsTowardTier, true);
  assert.deepEqual(defaults.premiumDistricts, { enabled: false, districts: [JONGNO] });
  const empty = commissionPolicyFormDefaults({ incentive: null, salaried: null, premiumDistricts: null }, ['premiumDistricts']);
  assert.deepEqual(empty.premiumDistricts, { enabled: true, districts: [{ sidoCode: '', sigunguCode: '' }] });
  assert.equal(empty.incentive.baseRate, '');
});

test('대행사 요율: 0~100 비율과 이번 달 1일 이후 시작일', () => {
  const schema = salesAgencyRateFormSchema(TODAY);
  const ok = schema.safeParse({ rate: '13.13', effectiveFrom: MONTH_START, reason: '' });
  assert.equal(ok.success, true);
  assert.deepEqual(ok.data, { rate: 13.13, effectiveFrom: MONTH_START, reason: null });
  assert.deepEqual(salesAgencyRateFormDefaults({ rate: 12.5 }), { rate: '12.5', effectiveFrom: '', reason: '' });
  assert.deepEqual(salesAgencyRateFormDefaults(null).rate, '');
  assert.equal(schema.safeParse({ rate: '13.13', effectiveFrom: EARLIER_THIS_MONTH, reason: '' }).success, true);
  assert.deepEqual(
    issuesOf(schema.safeParse({ rate: '100.01', effectiveFrom: LAST_MONTH_END, reason: '' })).map((i) => i.path).sort(),
    ['effectiveFrom', 'rate'],
  );
});

// ─── 판매자 유형 기간 취소 ─────────────────────────────────────────────────────

test('취소 조건 설명: 이번 달 1일 이후 시작한 마지막 기간만', () => {
  assert.match(sellerTypeCancelRule(TODAY), /^마지막 유형 변경만, 시작일이 2030-06-01\(이번 달 1일\) 이후일 때 취소할 수 있습니다\./);
});
