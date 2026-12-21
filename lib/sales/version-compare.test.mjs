import assert from 'node:assert/strict';
import test from 'node:test';
import {
  agencyRateFields,
  changedCount,
  compareBaseOf,
  compareBaseText,
  compareRows,
  districtChanges,
  policyVersionComparisons,
  premiumDistrictFields,
  pricingPolicyFields,
  rateTableFields,
  sameDateNotice,
  versionRuleText,
} from './version-compare.ts';

// 실제 판매 조건·요율이 아닌 더미 값만 쓴다.
const versions = [
  { id: 'a', effectiveFrom: '2030-01-01', revision: 1 },
  { id: 'b', effectiveFrom: '2030-06-01', revision: 1 },
  { id: 'b2', effectiveFrom: '2030-06-01', revision: 2 },
  { id: 'c', effectiveFrom: '2030-09-01', revision: 1 },
];

test('비교 기준은 새 시작일에 적용되던 판이다(같은 시작일이면 나중 등록)', () => {
  assert.deepEqual(compareBaseOf(versions, '2030-07-15'), { reason: 'EFFECTIVE_ON_DATE', version: versions[2] });
  // 같은 시작일로 다시 등록할 때는 그날 적용되던 판(가장 큰 revision)과 견준다.
  assert.equal(compareBaseOf(versions, '2030-06-01').version?.id, 'b2');
  assert.equal(compareBaseOf(versions, '2030-12-01').version?.id, 'c');
});

test('새 시작일 전에 시작한 판이 없으면 가장 최근 판, 판이 없으면 기준이 없다', () => {
  assert.deepEqual(compareBaseOf(versions, '2029-12-31'), { reason: 'LATEST', version: versions[3] });
  assert.deepEqual(compareBaseOf([], '2030-01-01'), { reason: 'NONE', version: null });
  assert.match(compareBaseText(compareBaseOf(versions, '2029-12-31'), '2029-12-31'), /가장 최근 내용\(2030-09-01부터\)/);
  assert.match(compareBaseText(compareBaseOf([], '2030-01-01'), '2030-01-01'), /최초 등록/);
  assert.match(compareBaseText(compareBaseOf(versions, '2030-07-15'), '2030-07-15'), /2030-07-15에 적용되던 내용\(2030-06-01부터\)/);
});

const policy = (overrides = {}) => ({
  effectiveFrom: '2030-07-01',
  shortTermSurchargeMonthly: 12345,
  shortTermMaxMonths: 5,
  benefitMinMonths: 6,
  benefitMaxMonths: 18,
  freeDesignChangesPerYear: 6,
  terminationNoticeDays: 45,
  billingMonthsAfterTermination: 2,
  planRules: {
    MONTHLY: { paymentPlan: 'MONTHLY', bonusMonths: 7, discountTiers: [{ minPaidStops: 1, discountRate: 0 }] },
    LUMP_SUM: {
      paymentPlan: 'LUMP_SUM',
      bonusMonths: 9,
      discountTiers: [
        { minPaidStops: 1, discountRate: 0 },
        { minPaidStops: 3, discountRate: 11.11 },
      ],
    },
  },
  ...overrides,
});

test('판매 조건: 바뀐 값만 changed 이고 단위를 붙인 문구로 견준다', () => {
  const before = pricingPolicyFields(policy());
  const after = pricingPolicyFields(
    policy({
      terminationNoticeDays: 30,
      planRules: { ...policy().planRules, MONTHLY: { paymentPlan: 'MONTHLY', bonusMonths: 8, discountTiers: [{ minPaidStops: 1, discountRate: 0 }] } },
    }),
  );
  const rows = compareRows(before, after);
  assert.deepEqual(
    rows.filter((row) => row.changed).map((row) => [row.key, row.before, row.value]),
    [
      ['MONTHLY.bonusMonths', '+7개월', '+8개월'],
      ['terminationNoticeDays', '해지 희망일 45일 전', '해지 희망일 30일 전'],
    ],
  );
  assert.equal(changedCount(rows), 2);
  assert.equal(rows.find((row) => row.key === 'LUMP_SUM.discountTiers').value, '1개~ 0% · 3개~ 11.11%');
  assert.equal(rows.find((row) => row.key === 'benefitMonths').value, '6~18개월');
});

test('판매 조건: 할증 월액 0은 할증 없음으로 보인다', () => {
  const fields = pricingPolicyFields(policy({ shortTermSurchargeMonthly: 0 }));
  assert.equal(fields.find((field) => field.key === 'shortTermSurchargeMonthly').value, '0원(추가 요금 없음)');
  assert.equal(pricingPolicyFields(policy()).find((field) => field.key === 'shortTermSurchargeMonthly').value, '12,345원');
});

test('기준 판이 없으면 모든 값이 새 값이다', () => {
  const rows = compareRows(null, agencyRateFields({ rate: 12.5 }));
  assert.deepEqual(rows, [{ key: 'rate', group: '파트너 수수료율', label: '고정 수수료율', value: '12.5%', before: null, changed: true }]);
});

test('요율표: 급여형은 구간 칸까지, 인센티브형은 기본·할증 요율만 견준다', () => {
  const salaried = { sellerType: 'SALARIED', effectiveFrom: '2030-07-01', baseRate: 6.5, premiumRate: 8.5, lowTierCount: 3, lowTierRate: 2.5, premiumCountsTowardTier: false, reason: null };
  const rows = compareRows(rateTableFields(salaried), rateTableFields({ ...salaried, lowTierCount: 5, premiumCountsTowardTier: true }));
  assert.deepEqual(
    rows.filter((row) => row.changed).map((row) => [row.key, row.value]),
    [
      ['lowTierCount', '금액 낮은 순 5개까지'],
      ['premiumCountsTowardTier', '개수 계산에 포함'],
    ],
  );
  const incentive = rateTableFields({ sellerType: 'INCENTIVE', effectiveFrom: '2030-07-01', baseRate: 7.25, premiumRate: 9.75, reason: null });
  assert.deepEqual(incentive.map((field) => field.key), ['baseRate', 'premiumRate']);
  assert.equal(incentive[0].group, '인센티브형');
});

test('할증 자치구: 더해지는 것과 빠지는 것을 고른다', () => {
  const before = [
    { sidoCode: '가나시', sigunguCode: '다라구' },
    { sidoCode: '가나시', sigunguCode: '마바구' },
  ];
  const after = [
    { sidoCode: '가나시', sigunguCode: '마바구' },
    { sidoCode: '사아시', sigunguCode: '자차구' },
  ];
  assert.deepEqual(districtChanges(before, after), {
    added: [{ sidoCode: '사아시', sigunguCode: '자차구' }],
    removed: [{ sidoCode: '가나시', sigunguCode: '다라구' }],
  });
  assert.deepEqual(districtChanges(null, after).added, after);
  // 순서만 바뀌면 바뀐 값이 아니다(자치구 수는 같다).
  assert.deepEqual(districtChanges(before, [...before].reverse()), { added: [], removed: [] });
  assert.equal(compareRows(premiumDistrictFields({ districts: before }), premiumDistrictFields({ districts: after }))[0].changed, false);
});

test('같은 시작일 판: 판매 조건은 막고, 요율 판은 다음 등록 순번을 알린다', () => {
  const pricing = sameDateNotice('PRICING_POLICY', [{ id: 'p', effectiveFrom: '2030-07-01' }], '2030-07-01');
  assert.equal(pricing?.blocking, true);
  const rate = sameDateNotice('AGENCY_RATE', versions, '2030-06-01');
  assert.equal(rate?.blocking, false);
  assert.match(rate.message, /3번째 등록/);
  assert.equal(sameDateNotice('COMMISSION_RATE_TABLE', versions, '2030-06-02'), null);
});

test('판 규칙 안내: 판매 조건은 시작 전 삭제, 요율 판은 고치거나 지울 수 없고 같은 시작일 재등록은 나중 판', () => {
  assert.match(versionRuleText('PRICING_POLICY'), /시작일 전까지는 삭제할 수 있습니다/);
  for (const kind of ['COMMISSION_RATE_TABLE', 'PREMIUM_DISTRICT', 'AGENCY_RATE']) {
    assert.match(versionRuleText(kind), /고치거나 지울 수 없습니다.*나중에 등록한 내용이 적용됩니다/);
  }
});

// ─── 요율 판 묶음 ─────────────────────────────────────────────────────────────

const rateVersion = (id, sellerType, effectiveFrom, values, revision = 1) => ({
  id,
  sellerType,
  effectiveFrom,
  revision,
  reason: null,
  createdBy: null,
  createdAt: null,
  ...values,
});
const lists = {
  incentive: [rateVersion('i1', 'INCENTIVE', '2030-01-01', { baseRate: 1.11, premiumRate: 2.22 })],
  salaried: [],
  premiumDistricts: [
    { id: 'd1', effectiveFrom: '2030-01-01', revision: 1, districts: [{ sidoCode: '11', sigunguCode: '11110' }], reason: null, createdBy: null, createdAt: null },
  ],
};
const input = (overrides) => ({ effectiveFrom: '2030-07-01', reason: null, incentive: null, salaried: null, premiumDistricts: null, ...overrides });

test('묶음 확인: 켠 영역마다 그 영역의 판과 견주고, 영역 순서는 인센티브형 → 급여형 → 할증 자치구', () => {
  const comparisons = policyVersionComparisons(
    input({
      premiumDistricts: [{ sidoCode: '11', sigunguCode: '11140' }],
      incentive: { baseRate: 1.11, premiumRate: 3.33 },
      salaried: { baseRate: 1, premiumRate: 2, lowTierCount: 3, lowTierRate: 0.5, premiumCountsTowardTier: false },
    }),
    lists,
  );
  assert.deepEqual(comparisons.map((comparison) => comparison.area), ['incentive', 'salaried', 'premiumDistricts']);
  const [incentive, salaried, districts] = comparisons;
  assert.equal(incentive.base.version?.id, 'i1');
  assert.deepEqual(incentive.rows.filter((row) => row.changed).map((row) => row.key), ['premiumRate']);
  // 급여형 판이 없으면 첫 판이다.
  assert.equal(salaried.base.reason, 'NONE');
  assert.deepEqual(districts.districts, {
    added: [{ sidoCode: '11', sigunguCode: '11140' }],
    removed: [{ sidoCode: '11', sigunguCode: '11110' }],
  });
  assert.equal(districts.clearsDistricts, false);
});

test('묶음 확인: 할증 자치구를 비우면 "할증 자치구 없음"으로 바뀜을 따로 알린다', () => {
  const [districts] = policyVersionComparisons(input({ premiumDistricts: [] }), lists);
  assert.equal(districts.clearsDistricts, true);
  assert.equal(districts.rows.find((row) => row.key === 'districts').value, '없음');
  assert.equal(districts.rows.find((row) => row.key === 'districts').changed, true);
});

test('묶음 확인: 같은 시작일 판이 있으면 영역마다 다음 등록 순번을 알린다', () => {
  const [incentive] = policyVersionComparisons(input({ effectiveFrom: '2030-01-01', incentive: { baseRate: 1, premiumRate: 2 } }), lists);
  assert.match(incentive.sameDate.message, /2번째 등록/);
});

test('할증 자치구 비교 값은 이름으로 쓰고 순서와 상관없이 같다', () => {
  const names = { 11110: '서울특별시 종로구', 11140: '서울특별시 중구' };
  const labelOf = (district) => names[district.sigunguCode] ?? `${district.sidoCode} ${district.sigunguCode}`;
  const a = premiumDistrictFields({ districts: [{ sidoCode: '11', sigunguCode: '11140' }, { sidoCode: '11', sigunguCode: '11110' }] }, labelOf);
  const b = premiumDistrictFields({ districts: [{ sidoCode: '11', sigunguCode: '11110' }, { sidoCode: '11', sigunguCode: '11140' }] }, labelOf);
  assert.equal(a[1].value, '서울특별시 종로구, 서울특별시 중구');
  assert.deepEqual(a, b);
});
