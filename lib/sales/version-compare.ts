import {
  PAYMENT_PLANS,
  PAYMENT_PLAN_LABEL,
  POLICY_AREA_LABEL,
  SELLER_TYPE_LABEL,
  discountTierSummary,
  effectiveVersionOn,
  enabledPolicyAreas,
  formatCount,
  formatMonthRange,
  formatRate,
  formatWon,
  premiumCountsLabel,
  sortVersionsDesc,
  type CommissionPolicyVersionsInput,
  type CommissionRateTable,
  type CommissionRateTableInput,
  type PolicyArea,
  type PremiumDistrict,
  type PremiumDistrictVersion,
  type PricingPolicyValues,
  type Versioned,
} from '../api/sales-model';

/**
 * 판 등록 전 확인: 새 판을 그 시작일에 이미 적용되던 판(없으면 가장 최근 판)과 견줘 바뀌는 값을 고르고, 판 규칙을 알린다.
 * 화면(`components/manager/sales/version/VersionCompare.tsx`)은 여기서 만든 줄을 그대로 그린다.
 */

/** 등록 전 확인을 하는 판 종류. 판매자 유형 기간은 판이 아니라 기간이라 넣지 않는다. */
export type VersionKind = 'PRICING_POLICY' | 'COMMISSION_RATE_TABLE' | 'PREMIUM_DISTRICT' | 'AGENCY_RATE';

/** 비교할 값 하나. `value` 는 화면에 보일 문구(단위 포함)라 문자열로 비교한다. */
export interface CompareField {
  key: string;
  /** 묶음 이름(예: 월납, 공통 조건). */
  group: string;
  label: string;
  value: string;
}

export interface CompareRow extends CompareField {
  /** 기준 판의 값. 기준 판이 없으면 `null`. */
  before: string | null;
  changed: boolean;
}

/** 비교 기준 판과 고른 까닭. */
export type CompareBase<T> =
  /** 새 시작일에 이미 적용되던 판. */
  | { reason: 'EFFECTIVE_ON_DATE'; version: T }
  /** 새 시작일 전에 시작한 판이 없어 고른 가장 최근 판. */
  | { reason: 'LATEST'; version: T }
  /** 판이 하나도 없다(첫 판). */
  | { reason: 'NONE'; version: null };

/** 비교 기준 판. 새 시작일(`effectiveFrom`)에 적용되던 판, 없으면 가장 최근 판이다. */
export function compareBaseOf<T extends Versioned>(versions: readonly T[], effectiveFrom: string): CompareBase<T> {
  const onDate = effectiveVersionOn(versions, effectiveFrom);
  if (onDate) return { reason: 'EFFECTIVE_ON_DATE', version: onDate };
  const latest = sortVersionsDesc(versions)[0];
  return latest ? { reason: 'LATEST', version: latest } : { reason: 'NONE', version: null };
}

/** 비교 기준 설명. */
export function compareBaseText(base: CompareBase<Versioned>, effectiveFrom: string): string {
  switch (base.reason) {
    case 'EFFECTIVE_ON_DATE':
      return `${effectiveFrom}에 적용되던 내용(${base.version.effectiveFrom}부터)과 비교합니다.`;
    case 'LATEST':
      return `${effectiveFrom} 전에 시작한 내용이 없어 가장 최근 내용(${base.version.effectiveFrom}부터)과 비교합니다.`;
    case 'NONE':
      return '등록된 내용이 없어 최초 등록입니다.';
  }
}

/** 새 판의 값마다 기준 판 값과 바뀌었는지 붙인다. 기준 판이 없으면 모두 새 값이다. */
export function compareRows(before: readonly CompareField[] | null, after: readonly CompareField[]): CompareRow[] {
  const previous = new Map((before ?? []).map((field) => [field.key, field.value]));
  return after.map((field) => {
    const prior = before ? (previous.get(field.key) ?? null) : null;
    return { ...field, before: prior, changed: prior !== field.value };
  });
}

export const changedCount = (rows: readonly CompareRow[]): number => rows.filter((row) => row.changed).length;

// ─── 판 종류별 비교 값 ────────────────────────────────────────────────────────

const COMMON_GROUP = '공통 조건';

/** 판매 조건 판의 비교 값. 납부 방식별 보너스·할인 구간과 공통 조건. */
export function pricingPolicyFields(values: PricingPolicyValues): CompareField[] {
  const plans = PAYMENT_PLANS.flatMap((plan): CompareField[] => {
    const rule = values.planRules[plan];
    const group = PAYMENT_PLAN_LABEL[plan];
    return [
      { key: `${plan}.bonusMonths`, group, label: '보너스 개월', value: `+${formatCount(rule.bonusMonths, '개월')}` },
      { key: `${plan}.discountTiers`, group, label: '할인 구간', value: discountTierSummary(rule.discountTiers) },
    ];
  });
  const group = COMMON_GROUP;
  return [
    ...plans,
    {
      key: 'benefitMonths',
      group,
      label: '할인·보너스 적용 기간',
      value: formatMonthRange(values.benefitMinMonths, values.benefitMaxMonths),
    },
    {
      key: 'shortTermSurchargeMonthly',
      group,
      label: '단기 계약 추가 요금(월)',
      value: values.shortTermSurchargeMonthly === 0 ? '0원(추가 요금 없음)' : formatWon(values.shortTermSurchargeMonthly),
    },
    {
      key: 'shortTermMaxMonths',
      group,
      label: '단기 계약 기준',
      value: `${formatCount(values.shortTermMaxMonths, '개월')} 이하`,
    },
    {
      key: 'freeDesignChangesPerYear',
      group,
      label: '연간 무료 시안 변경',
      value: formatCount(values.freeDesignChangesPerYear, '회'),
    },
    {
      key: 'terminationNoticeDays',
      group,
      label: '해지 통보',
      value: `해지 희망일 ${formatCount(values.terminationNoticeDays, '일')} 전`,
    },
    {
      key: 'billingMonthsAfterTermination',
      group,
      label: '해지 후 추가 청구 개월',
      value: formatCount(values.billingMonthsAfterTermination, '개월'),
    },
  ];
}

/** 요율표 판의 비교 값. 급여형은 낮은 요율 구간 칸이 더 있다. */
export function rateTableFields(table: CommissionRateTableInput): CompareField[] {
  const group = SELLER_TYPE_LABEL[table.sellerType];
  switch (table.sellerType) {
    case 'SALARIED':
      return [
        { key: 'lowTierCount', group, label: '기준 개수', value: `금액 낮은 순 ${formatCount(table.lowTierCount, '개')}까지` },
        { key: 'lowTierRate', group, label: '기준 개수까지 수수료율', value: formatRate(table.lowTierRate) },
        { key: 'baseRate', group, label: '기준 개수 초과 수수료율', value: formatRate(table.baseRate) },
        { key: 'premiumRate', group, label: '우대 지역 수수료율', value: formatRate(table.premiumRate) },
        {
          key: 'premiumCountsTowardTier',
          group,
          label: '우대 지역 정류장',
          value: premiumCountsLabel(table.premiumCountsTowardTier),
        },
      ];
    case 'INCENTIVE':
      return [
        { key: 'baseRate', group, label: '기본 수수료율', value: formatRate(table.baseRate) },
        { key: 'premiumRate', group, label: '우대 지역 수수료율', value: formatRate(table.premiumRate) },
      ];
  }
}

/** 자치구 하나의 표시 이름. 기본은 코드 그대로(`11 11110`)이고, 화면은 지역 이름을 쓰는 함수를 넘긴다. */
export type DistrictLabeler = (district: PremiumDistrict) => string;

const rawDistrictLabel: DistrictLabeler = (district) => `${district.sidoCode} ${district.sigunguCode}`;

/**
 * 할증 자치구 판의 비교 값. 자치구는 이름순으로 이어 순서만 바뀐 목록을 바뀐 값으로 보지 않는다.
 * 어떤 자치구가 빠지고 더해지는지는 {@link districtChanges} 로 따로 보여 준다.
 */
export const premiumDistrictFields = (
  version: { districts: readonly PremiumDistrict[] },
  labelOf: DistrictLabeler = rawDistrictLabel,
): CompareField[] => [
  { key: 'districtCount', group: '우대 지역', label: '지역 수', value: formatCount(version.districts.length, '곳') },
  {
    key: 'districts',
    group: '우대 지역',
    label: '지역',
    value: version.districts.length === 0 ? '없음' : version.districts.map(labelOf).sort((a, b) => a.localeCompare(b, 'ko')).join(', '),
  },
];

/** 대행사 요율 판의 비교 값. */
export const agencyRateFields = (version: { rate: number }): CompareField[] => [
  { key: 'rate', group: '대행사 수수료율', label: '고정 수수료율', value: formatRate(version.rate) },
];

const districtKey = (district: PremiumDistrict) => `${district.sidoCode}\u0000${district.sigunguCode}`;

/** 할증 자치구 목록에서 더해지는 것과 빠지는 것. 기준 판이 없으면 모두 더해진다. */
export function districtChanges(
  before: readonly PremiumDistrict[] | null,
  after: readonly PremiumDistrict[],
): { added: PremiumDistrict[]; removed: PremiumDistrict[] } {
  const beforeKeys = new Set((before ?? []).map(districtKey));
  const afterKeys = new Set(after.map(districtKey));
  return {
    added: after.filter((district) => !beforeKeys.has(districtKey(district))),
    removed: (before ?? []).filter((district) => !afterKeys.has(districtKey(district))),
  };
}

// ─── 판 규칙 안내 ─────────────────────────────────────────────────────────────

/** 등록 전에 알리는 판 규칙(정책 5.5 판매 조건 판, 6.5 요율 판). */
export function versionRuleText(kind: VersionKind): string {
  return kind === 'PRICING_POLICY'
    ? '적용 시작일 전까지는 삭제할 수 있습니다. 시작한 뒤에는 고치거나 지울 수 없으니, 바꾸려면 새 시작일로 변경 등록을 하세요.'
    : '등록한 내용은 고치거나 지울 수 없습니다. 같은 시작일로 다시 등록하면 나중에 등록한 내용이 적용됩니다.';
}

/** 같은 시작일 판이 이미 있을 때의 안내. `blocking` 이면 백엔드가 거절하므로 등록하지 않는다. */
export interface SameDateNotice {
  message: string;
  blocking: boolean;
}

/**
 * 같은 시작일의 판이 이미 있으면 알린다. 판매 조건은 시작일마다 판 하나뿐이라 막고(백엔드도 거절한다),
 * 요율 판은 같은 시작일의 다음 등록 순번이 되어 그날부터 이번 판이 적용된다.
 */
export function sameDateNotice(
  kind: VersionKind,
  versions: readonly Versioned[],
  effectiveFrom: string,
): SameDateNotice | null {
  const sameDay = versions.filter((version) => version.effectiveFrom === effectiveFrom);
  if (sameDay.length === 0) return null;
  if (kind === 'PRICING_POLICY') {
    return {
      blocking: true,
      message: `${effectiveFrom}에 시작하는 변경이 이미 있습니다. 할인·계약 조건은 시작일마다 하나만 등록할 수 있으니 다른 날짜를 선택하거나, 시작 전이면 먼저 등록한 것을 지운 뒤 등록하세요.`,
    };
  }
  const next = Math.max(...sameDay.map((version) => version.revision ?? 1)) + 1;
  return {
    blocking: false,
    message: `${effectiveFrom}에 시작하는 변경이 이미 있습니다. 이번 등록은 그 시작일의 ${next}번째 등록이 되고, 그날부터는 이번 내용이 적용됩니다.`,
  };
}

// ─── 요율 판 묶음 ─────────────────────────────────────────────────────────────

/** 묶음에서 켠 영역 하나의 등록 전 확인. */
export interface AreaComparison {
  area: PolicyArea;
  title: string;
  kind: VersionKind;
  base: CompareBase<Versioned>;
  rows: CompareRow[];
  sameDate: SameDateNotice | null;
  /** 할증 자치구 영역: 더해지는·빠지는 자치구. 다른 영역은 `null`. */
  districts: { added: PremiumDistrict[]; removed: PremiumDistrict[] } | null;
  /** 할증 자치구 목록을 비워 그날부터 "할증 자치구 없음"이 된다. 따로 강조한다. */
  clearsDistricts: boolean;
}

/** 영역별로 견줄 판 목록(같은 유형·같은 영역의 판 전체). */
export interface PolicyVersionLists {
  incentive: readonly CommissionRateTable[];
  salaried: readonly CommissionRateTable[];
  premiumDistricts: readonly PremiumDistrictVersion[];
}

/**
 * 묶음 등록 전 확인. 켠 영역마다 같은 시작일에 적용되던 그 영역의 판(없으면 가장 최근 판)과 견준다.
 * 영역 순서는 인센티브형 → 급여형 → 할증 자치구(백엔드 잠금 순서와 같다).
 */
export function policyVersionComparisons(
  input: CommissionPolicyVersionsInput,
  lists: PolicyVersionLists,
  labelOf: DistrictLabeler = rawDistrictLabel,
): AreaComparison[] {
  const { effectiveFrom, reason } = input;
  return enabledPolicyAreas(input).flatMap((area): AreaComparison[] => {
    const title = POLICY_AREA_LABEL[area];
    if (area === 'premiumDistricts') {
      const districts = input.premiumDistricts ?? [];
      const base = compareBaseOf(lists.premiumDistricts, effectiveFrom);
      return [
        {
          area,
          title,
          kind: 'PREMIUM_DISTRICT',
          base,
          rows: compareRows(
            base.version ? premiumDistrictFields(base.version, labelOf) : null,
            premiumDistrictFields({ districts }, labelOf),
          ),
          sameDate: sameDateNotice('PREMIUM_DISTRICT', lists.premiumDistricts, effectiveFrom),
          districts: districtChanges(base.version?.districts ?? null, districts),
          clearsDistricts: districts.length === 0,
        },
      ];
    }
    const draft: CommissionRateTableInput | null =
      area === 'salaried'
        ? input.salaried && { sellerType: 'SALARIED', effectiveFrom, reason, ...input.salaried }
        : input.incentive && { sellerType: 'INCENTIVE', effectiveFrom, reason, ...input.incentive };
    if (!draft) return [];
    const versions = lists[area];
    const base = compareBaseOf(versions, effectiveFrom);
    return [
      {
        area,
        title,
        kind: 'COMMISSION_RATE_TABLE',
        base,
        rows: compareRows(base.version ? rateTableFields(base.version) : null, rateTableFields(draft)),
        sameDate: sameDateNotice('COMMISSION_RATE_TABLE', versions, effectiveFrom),
        districts: null,
        clearsDistricts: false,
      },
    ];
  });
}
