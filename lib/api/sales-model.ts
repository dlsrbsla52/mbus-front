/**
 * 판매 정책 설정 데이터의 타입·라벨·응답 변환.
 *
 * - 판매 조건(reservation): 납부 방식별 할인 구간·보너스 개월, 단기 할증, 혜택 개월 범위, 시안 변경, 해지 조건
 * - 대행사·판매자 유형(iam): 대행사 조직, 관리자 회원별 급여형·인센티브형 기간
 * - 수수료 요율(iam): 판매자 유형별 요율표, 할증 자치구, 대행사별 요율
 *
 * 모두 적용 시작일을 가진 판(버전)으로 쌓이고 지난 판은 고치지 않는다. 금액은 원 단위 정수,
 * 비율은 0~100(소수 둘째 자리까지)이다. 실제 값은 관리자가 화면에서 입력하며 코드에 두지 않는다.
 *
 * 백엔드 API가 머지되기 전이라 `npm run gen:api` 대신 백엔드가 확정한 계약대로 응답·요청 타입을 직접
 * 정의했다(docs/feature/admin-sales-policy.md). 필드 이름이 달라지면 이 파일의 `*Raw` 타입과 `to*` 변환,
 * 서비스의 요청 조립만 고친다.
 */

// ─── 공통: 적용 시작일을 가진 판 ──────────────────────────────────────────────

export type VersionStatus = 'SCHEDULED' | 'CURRENT' | 'PAST';

export const VERSION_STATUS_LABEL: Record<VersionStatus, string> = {
  SCHEDULED: '적용 예정',
  CURRENT: '적용 중',
  PAST: '지난 판',
};

export interface Versioned {
  id: string;
  /** 적용 시작일(LocalDate, YYYY-MM-DD). */
  effectiveFrom: string;
  /**
   * 같은 시작일 안의 등록 순번(1부터). 같은 시작일로 다시 등록하면 하나 오르고 가장 큰 판만 적용된다(정정).
   * 요율표·할증 자치구·대행사 요율에만 있다. 판매 조건과 판매자 유형은 같은 시작일을 두 번 받지 않아 없다.
   */
  revision?: number;
}

/** 같은 시작일이면 `revision` 이 큰 판이 앞선다(적용되는 판). 백엔드도 등록 시각이 아니라 이 순번으로 정한다. */
const isNewer = (a: Versioned, b: Versioned): boolean =>
  a.effectiveFrom === b.effectiveFrom ? (a.revision ?? 0) > (b.revision ?? 0) : a.effectiveFrom > b.effectiveFrom;

/** 적용 시작일 내림차순(최신 판이 위). 같은 시작일이면 `revision` 이 큰 판이 위, 그래도 같으면 받은 순서를 지킨다. */
export function sortVersionsDesc<T extends Versioned>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (isNewer(a, b) ? -1 : isNewer(b, a) ? 1 : 0));
}

/**
 * 기준일(`today`, YYYY-MM-DD)에 각 판의 상태.
 * 적용 시작일이 기준일 이하인 판 중 가장 늦은 것(같은 날이면 `revision` 이 큰 것)이 "적용 중",
 * 기준일보다 뒤면 "적용 예정", 나머지는 "지난 판"이다.
 */
export function versionStatuses<T extends Versioned>(items: readonly T[], today: string): Map<string, VersionStatus> {
  const result = new Map<string, VersionStatus>();
  let current: T | null = null;
  for (const item of items) {
    if (item.effectiveFrom > today) {
      result.set(item.id, 'SCHEDULED');
    } else if (!current || isNewer(item, current)) {
      current = item;
    }
  }
  for (const item of items) {
    if (result.has(item.id)) continue;
    result.set(item.id, item === current ? 'CURRENT' : 'PAST');
  }
  return result;
}

/** 아직 시작하지 않은 판인지. 판매 조건은 시작 전 판만 지울 수 있다. */
export const isScheduled = (item: Versioned, today: string): boolean => item.effectiveFrom > today;

/**
 * 판매자 유형 기간·요율표·할증 자치구·대행사 요율의 적용 시작일 하한. 기준일(`today`, YYYY-MM-DD)이 든 달의 1일이다.
 * 요율은 판매월이 끝난 뒤 정산할 때 고정되므로 이번 달 안의 지난 날짜는 받고, 지난달 이전은 받지 않는다
 * (백엔드 `SalesCalendar.earliestEffectiveFrom`, 400 `A0040`). 판매 조건은 이 규칙이 아니라 내일 이후다.
 */
export const salesEarliestEffectiveFrom = (today: string): string => `${today.slice(0, 7)}-01`;

/** 비율 표시. `12.5` → `12.5%`, 값이 없으면 `—`. */
export const formatRate = (rate: number | null | undefined): string =>
  rate == null || Number.isNaN(rate) ? '—' : `${rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}%`;

/** 원 단위 금액 표시. `12345` → `12,345원`, 값이 없으면 `—`. */
export const formatWon = (amount: number | null | undefined): string =>
  amount == null || Number.isNaN(amount) ? '—' : `${amount.toLocaleString('ko-KR')}원`;

/** BigDecimal 은 number 또는 string 으로 내려올 수 있다. 없으면 `null`. */
const toNumberOrNull = (value: number | string | null | undefined): number | null =>
  value == null || value === '' ? null : Number(value);

const toNumber = (value: number | string | null | undefined): number => toNumberOrNull(value) ?? 0;

// ─── 판매 조건 (CT-2) ────────────────────────────────────────────────────────

/** 납부 방식 (백엔드 PaymentPlan enum). */
export type PaymentPlan = 'MONTHLY' | 'LUMP_SUM';

export const PAYMENT_PLAN_LABEL: Record<PaymentPlan, string> = {
  MONTHLY: '월납',
  LUMP_SUM: '일시납',
};

export const PAYMENT_PLANS: readonly PaymentPlan[] = ['MONTHLY', 'LUMP_SUM'];

/** 할인 구간. 유상 정류장 수가 `minPaidStops` 이상인 가장 큰 구간의 할인율을 쓴다. */
export interface DiscountTier {
  minPaidStops: number;
  /** 할인율(%), 0~100. */
  discountRate: number;
}

export interface PricingPlanRule {
  paymentPlan: PaymentPlan;
  /** 기간 보너스 개월. 청구하지 않고 노출 기간에만 더한다. */
  bonusMonths: number;
  /** `minPaidStops` 오름차순. */
  discountTiers: DiscountTier[];
}

/** 판매 조건 판에 들어가는 값(요청과 응답 공통). */
export interface PricingPolicyValues {
  effectiveFrom: string;
  /** 단기 할증 월액(원). 0이면 할증이 없다. */
  shortTermSurchargeMonthly: number;
  /** 단기 할증을 붙이는 최대 계약 개월(이하). */
  shortTermMaxMonths: number;
  /** 할인·보너스 혜택을 주는 계약 개월 범위(양 끝 포함). */
  benefitMinMonths: number;
  benefitMaxMonths: number;
  /** 연간 무료 시안 변경 횟수. */
  freeDesignChangesPerYear: number;
  /** 해지 통보 일수(해지 희망일 며칠 전까지 알려야 하는지). */
  terminationNoticeDays: number;
  /** 해지월 이후 더 청구하는 개월 수. */
  billingMonthsAfterTermination: number;
  planRules: Record<PaymentPlan, PricingPlanRule>;
}

export interface PricingPolicy extends PricingPolicyValues {
  id: string;
  /** 서버가 오늘(KST) 기준으로 계산한 상태. 응답에 없으면 `null`(화면이 직접 계산한다). */
  state: VersionStatus | null;
  createdAt: string | null;
}

/** 새 판 등록 입력. 적용 시작일은 내일 이후만 받는다. */
export type PricingPolicyInput = PricingPolicyValues;

export interface PricingPlanRuleRaw {
  paymentPlan: PaymentPlan;
  bonusMonths: number;
  discountTiers: { minPaidStops: number; discountRate: number | string }[];
}

/** `GET /api/v1/admin/contract/pricing-policies` 항목 원형(iam `ContractPricingPolicyResponse`). */
export interface PricingPolicyRaw {
  id: string;
  effectiveFrom: string;
  /** `SUPERSEDED` 는 새 판으로 바뀐 지난 판이다. */
  state?: 'SCHEDULED' | 'CURRENT' | 'SUPERSEDED' | null;
  shortTermSurchargeMonthly: number | string;
  shortTermMaxMonths: number;
  benefitMinMonths: number;
  benefitMaxMonths: number;
  freeDesignChangesPerYear: number;
  terminationNoticeDays: number;
  billingMonthsAfterTermination: number;
  plans: PricingPlanRuleRaw[];
  createdBy?: string | null;
  createdAt?: string | null;
}

const POLICY_STATE: Record<NonNullable<PricingPolicyRaw['state']>, VersionStatus> = {
  SCHEDULED: 'SCHEDULED',
  CURRENT: 'CURRENT',
  SUPERSEDED: 'PAST',
};

const toPlanRule = (plan: PaymentPlan, raw: PricingPlanRuleRaw | undefined): PricingPlanRule => ({
  paymentPlan: plan,
  bonusMonths: raw?.bonusMonths ?? 0,
  discountTiers: (raw?.discountTiers ?? [])
    .map((tier) => ({ minPaidStops: tier.minPaidStops, discountRate: toNumber(tier.discountRate) }))
    .sort((a, b) => a.minPaidStops - b.minPaidStops),
});

export const toPricingPolicy = (raw: PricingPolicyRaw): PricingPolicy => ({
  id: raw.id,
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  state: raw.state ? (POLICY_STATE[raw.state] ?? null) : null,
  shortTermSurchargeMonthly: toNumber(raw.shortTermSurchargeMonthly),
  shortTermMaxMonths: raw.shortTermMaxMonths,
  benefitMinMonths: raw.benefitMinMonths,
  benefitMaxMonths: raw.benefitMaxMonths,
  freeDesignChangesPerYear: raw.freeDesignChangesPerYear,
  terminationNoticeDays: raw.terminationNoticeDays,
  billingMonthsAfterTermination: raw.billingMonthsAfterTermination,
  planRules: {
    MONTHLY: toPlanRule('MONTHLY', raw.plans?.find((rule) => rule.paymentPlan === 'MONTHLY')),
    LUMP_SUM: toPlanRule('LUMP_SUM', raw.plans?.find((rule) => rule.paymentPlan === 'LUMP_SUM')),
  },
  createdAt: raw.createdAt ?? null,
});

/** 할인 구간 한 줄 요약. `1개~ 0% · 2개~ 3%`. 구간이 없으면 `—`. */
export const discountTierSummary = (tiers: readonly DiscountTier[]): string =>
  tiers.length === 0
    ? '—'
    : tiers.map((tier) => `${tier.minPaidStops}개~ ${formatRate(tier.discountRate)}`).join(' · ');

// ─── 대행사·판매자 유형 (CM-3) ───────────────────────────────────────────────

/** 대행사 상태 (백엔드 SalesAgencyStatus enum). */
export type SalesAgencyStatus = 'ACTIVE' | 'INACTIVE';

export const SALES_AGENCY_STATUS_LABEL: Record<SalesAgencyStatus, string> = {
  ACTIVE: '거래 중',
  INACTIVE: '거래 중지',
};

export const SALES_AGENCY_STATUSES: readonly SalesAgencyStatus[] = ['ACTIVE', 'INACTIVE'];

/** 대행사(파트너사). 로그인 계정이 없는 조직 데이터다. 이름은 관리자가 입력한다. */
export interface SalesAgency {
  id: string;
  name: string;
  status: SalesAgencyStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SalesAgencyRaw {
  id: string;
  name: string;
  status: SalesAgencyStatus;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SalesAgencyCreateInput {
  name: string;
}

export interface SalesAgencyUpdateInput {
  name: string;
  status: SalesAgencyStatus;
}

export const toSalesAgency = (raw: SalesAgencyRaw): SalesAgency => ({
  id: raw.id,
  name: raw.name,
  status: raw.status,
  createdAt: raw.createdAt ?? null,
  updatedAt: raw.updatedAt ?? null,
});

/** 판매자 유형 (백엔드 SellerType enum). 수수료 요율표의 유형과 같은 값을 쓴다. */
export type SellerType = 'SALARIED' | 'INCENTIVE';

export const SELLER_TYPE_LABEL: Record<SellerType, string> = {
  SALARIED: '급여형',
  INCENTIVE: '인센티브형',
};

export const SELLER_TYPES: readonly SellerType[] = ['SALARIED', 'INCENTIVE'];

/** 관리자 회원의 판매자 유형 기간. 새 기간을 등록하면 백엔드가 이전 기간의 종료일을 채운다. */
export interface SellerTypePeriod extends Versioned {
  memberId: string;
  sellerType: SellerType;
  /** 종료일(포함). 지금 이어지는 기간이면 `null`. */
  effectiveTo: string | null;
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

export interface SellerTypePeriodRaw {
  id: string;
  memberId: string;
  sellerType: SellerType;
  effectiveFrom: string;
  effectiveTo?: string | null;
  reason?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
}

export interface SellerTypePeriodInput {
  sellerType: SellerType;
  effectiveFrom: string;
  reason: string | null;
}

export const toSellerTypePeriod = (raw: SellerTypePeriodRaw): SellerTypePeriod => ({
  id: raw.id,
  memberId: raw.memberId,
  sellerType: raw.sellerType,
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  effectiveTo: raw.effectiveTo ? raw.effectiveTo.slice(0, 10) : null,
  reason: raw.reason ?? null,
  createdBy: raw.createdBy ?? null,
  createdAt: raw.createdAt ?? null,
});

/** 기준일에 걸친 판매자 유형 기간. 없으면 `null`(유형 미지정). */
export const sellerTypeOn = (periods: readonly SellerTypePeriod[], today: string): SellerTypePeriod | null =>
  periods.find(
    (period) => period.effectiveFrom <= today && (period.effectiveTo == null || period.effectiveTo >= today),
  ) ?? null;

export const PERIOD_STATUS_LABEL: Record<VersionStatus, string> = {
  SCHEDULED: '시작 전',
  CURRENT: '적용 중',
  PAST: '끝남',
};

/** 기간 하나의 기준일 상태. 시작 전, 기준일이 기간 안(종료일 포함), 끝남. */
export const periodStatus = (
  period: Pick<SellerTypePeriod, 'effectiveFrom' | 'effectiveTo'>,
  today: string,
): VersionStatus => {
  if (period.effectiveFrom > today) return 'SCHEDULED';
  if (period.effectiveTo != null && period.effectiveTo < today) return 'PAST';
  return 'CURRENT';
};

/** 회원의 마지막 기간(시작일이 가장 늦은 것). 기간이 없으면 `null`. */
export const lastSellerTypePeriod = <T extends Pick<SellerTypePeriod, 'id' | 'effectiveFrom'>>(
  periods: readonly T[],
): T | null =>
  periods.reduce<T | null>((last, period) => (!last || period.effectiveFrom > last.effectiveFrom ? period : last), null);

/**
 * 판매자 유형 기간을 취소할 수 없는 까닭. 취소할 수 있으면 `null`.
 * 마지막 기간만, 시작일이 `earliest`(이번 달 1일, {@link salesEarliestEffectiveFrom}) 이후일 때만 취소한다
 * (백엔드 409 `A0045`·`A0046` 과 같은 기준). 이번 달에 이미 시작한 기간도 취소할 수 있다.
 */
export function sellerTypeCancelBlock(
  periods: readonly Pick<SellerTypePeriod, 'id' | 'effectiveFrom'>[],
  period: Pick<SellerTypePeriod, 'id' | 'effectiveFrom'>,
  earliest: string,
): string | null {
  if (lastSellerTypePeriod(periods)?.id !== period.id) return '마지막 기간만 취소할 수 있습니다.';
  if (period.effectiveFrom < earliest) return `${earliest}(이번 달 1일) 전에 시작한 기간은 취소할 수 없습니다.`;
  return null;
}

/** 판매자 유형 기간 취소 결과. */
export interface SellerTypePeriodCancelResult {
  /** 지운 기간(지우기 전 값). */
  cancelled: SellerTypePeriod;
  /** 취소한 기간을 넣을 때 자동으로 끝났다가 종료일이 다시 비워진 이전 기간. 없으면 `null`. */
  reopened: SellerTypePeriod | null;
}

/** `DELETE /api/v1/admin/sales/seller/{memberId}/type/{periodId}` 응답 원형(iam `SellerTypePeriodCancelResponse`). */
export interface SellerTypePeriodCancelRaw {
  cancelled: SellerTypePeriodRaw;
  /** NON_NULL 이라 다시 연 기간이 없으면 칸이 빠진다. */
  reopened?: SellerTypePeriodRaw | null;
}

export const toSellerTypePeriodCancelResult = (raw: SellerTypePeriodCancelRaw): SellerTypePeriodCancelResult => ({
  cancelled: toSellerTypePeriod(raw.cancelled),
  reopened: raw.reopened ? toSellerTypePeriod(raw.reopened) : null,
});

const periodLabel = (period: Pick<SellerTypePeriod, 'effectiveFrom' | 'sellerType'>): string =>
  `${period.effectiveFrom}부터의 ${SELLER_TYPE_LABEL[period.sellerType] ?? period.sellerType} 기간`;

/** 취소 확인 문구. */
export const sellerTypeCancelConfirm = (period: Pick<SellerTypePeriod, 'effectiveFrom' | 'sellerType'>): string =>
  `${periodLabel(period)}을 취소할까요? 이 기간을 넣을 때 자동으로 끝난 이전 기간이 있으면 종료일이 다시 비워집니다.`;

/** 취소 결과 문구. 다시 이어지는 이전 기간이 있으면 함께 알린다. */
export const sellerTypeCancelNotice = ({ cancelled, reopened }: SellerTypePeriodCancelResult): string =>
  `${periodLabel(cancelled)}을 취소했습니다.` +
  (reopened ? ` ${periodLabel(reopened)}이 종료일 없이 다시 이어집니다.` : '');

// ─── 수수료 요율 (CM-6) ──────────────────────────────────────────────────────

/** 판매자 유형별 수수료 요율표 한 판. */
export interface CommissionRateTable extends Versioned {
  sellerType: SellerType;
  revision: number;
  /** 기본 요율. 인센티브형은 일반 지역 정류장, 급여형은 낮은 요율 개수를 넘은 정류장에 쓴다. */
  baseRate: number;
  /** 프리미엄 자치구 정류장 요율. */
  premiumRate: number;
  /** 급여형: 한 달 판매 정류장 중 낮은 요율을 주는 개수(금액이 낮은 정류장부터). 인센티브형은 `null`. */
  lowTierCount: number | null;
  /** 급여형: 낮은 요율. 인센티브형은 `null`. */
  lowTierRate: number | null;
  /** 급여형: 프리미엄 자치구 정류장을 낮은 요율 개수에 넣는지. 인센티브형은 `null`. */
  premiumCountsTowardTier: boolean | null;
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

export interface CommissionRateTableRaw {
  id: string;
  sellerType: SellerType;
  effectiveFrom: string;
  /** 같은 시작일 안의 등록 순번(1부터). */
  revision: number;
  baseRate: number | string;
  premiumRate: number | string;
  lowTierCount?: number | null;
  lowTierRate?: number | string | null;
  premiumCountsTowardTier?: boolean | null;
  reason?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
}

export type CommissionRateTableInput = Omit<CommissionRateTable, 'id' | 'revision' | 'createdBy' | 'createdAt'>;

export const toCommissionRateTable = (raw: CommissionRateTableRaw): CommissionRateTable => ({
  id: raw.id,
  sellerType: raw.sellerType,
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  revision: raw.revision,
  baseRate: toNumber(raw.baseRate),
  premiumRate: toNumber(raw.premiumRate),
  lowTierCount: raw.lowTierCount ?? null,
  lowTierRate: toNumberOrNull(raw.lowTierRate),
  premiumCountsTowardTier: raw.premiumCountsTowardTier ?? null,
  reason: raw.reason ?? null,
  createdBy: raw.createdBy ?? null,
  createdAt: raw.createdAt ?? null,
});

/** 프리미엄(할증) 요율을 쓰는 자치구 하나. 키 형식은 정류장 자치구 키(CM-4)와 같이 정한다. */
export interface PremiumDistrict {
  sidoCode: string;
  sigunguCode: string;
}

/** 할증 자치구 목록 한 판. 요율표와 따로 적용 시작일을 갖는다. */
export interface PremiumDistrictVersion extends Versioned {
  revision: number;
  districts: PremiumDistrict[];
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

export interface PremiumDistrictVersionRaw {
  id: string;
  effectiveFrom: string;
  /** 같은 시작일 안의 등록 순번(1부터). */
  revision: number;
  districts?: PremiumDistrict[] | null;
  reason?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
}

export interface PremiumDistrictVersionInput {
  effectiveFrom: string;
  districts: PremiumDistrict[];
  reason: string | null;
}

export const toPremiumDistrictVersion = (raw: PremiumDistrictVersionRaw): PremiumDistrictVersion => ({
  id: raw.id,
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  revision: raw.revision,
  districts: raw.districts ?? [],
  reason: raw.reason ?? null,
  createdBy: raw.createdBy ?? null,
  createdAt: raw.createdAt ?? null,
});

/** 할증 자치구 한 줄 표시. `시도 자치구` 를 쉼표로 잇는다. 없으면 `없음`. */
export const premiumDistrictSummary = (districts: readonly PremiumDistrict[]): string =>
  districts.length === 0 ? '없음' : districts.map((d) => `${d.sidoCode} ${d.sigunguCode}`).join(', ');

/** 대행사 요율 한 판. 대행사마다 고정 요율 하나를 쓴다. */
export interface SalesAgencyRate extends Versioned {
  revision: number;
  agencyId: string;
  rate: number;
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

export interface SalesAgencyRateRaw {
  id: string;
  agencyId: string;
  rate: number | string;
  effectiveFrom: string;
  /** 같은 시작일 안의 등록 순번(1부터). */
  revision: number;
  reason?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
}

export interface SalesAgencyRateInput {
  rate: number;
  effectiveFrom: string;
  reason: string | null;
}

export const toSalesAgencyRate = (raw: SalesAgencyRateRaw): SalesAgencyRate => ({
  id: raw.id,
  agencyId: raw.agencyId,
  rate: toNumber(raw.rate),
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  revision: raw.revision,
  reason: raw.reason ?? null,
  createdBy: raw.createdBy ?? null,
  createdAt: raw.createdAt ?? null,
});
