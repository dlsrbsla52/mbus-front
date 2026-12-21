import { toApiLocalDate } from './date-serializer';
import type { ApiSchema } from './schema';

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
 * 응답 원형(`*Raw`)과 요청 본문(`*Body`)은 백엔드 OpenAPI 스펙에서 만든 타입의 별칭이다(`npm run gen:api`,
 * `lib/api/schema.ts`). 화면은 원형 대신 `to*` 로 바꾼 화면 모델만 쓴다. 백엔드 DTO가 바뀌면 타입을 다시 만들고,
 * 타입 검사가 가리키는 `to*` 변환과 서비스의 요청 조립만 고친다.
 */

// ─── 공통: 적용 시작일을 가진 판 ──────────────────────────────────────────────

export type VersionStatus = 'SCHEDULED' | 'CURRENT' | 'PAST';

export const VERSION_STATUS_LABEL: Record<VersionStatus, string> = {
  SCHEDULED: '적용 예정',
  CURRENT: '적용 중',
  PAST: '종료',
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
 * 기준일(`date`, YYYY-MM-DD)에 적용되는 판. 적용 시작일이 기준일 이하인 판 중 가장 늦은 것이고, 같은 날이면
 * `revision` 이 큰 것이다(백엔드의 "기준일 이하 가장 늦은 판"과 같다). 그런 판이 없으면 `null`.
 */
export function effectiveVersionOn<T extends Versioned>(items: readonly T[], date: string): T | null {
  let current: T | null = null;
  for (const item of items) {
    if (item.effectiveFrom <= date && (!current || isNewer(item, current))) current = item;
  }
  return current;
}

/**
 * 기준일(`today`, YYYY-MM-DD)에 각 판의 상태.
 * 적용 시작일이 기준일 이하인 판 중 가장 늦은 것(같은 날이면 `revision` 이 큰 것)이 "적용 중",
 * 기준일보다 뒤면 "적용 예정", 나머지는 "지난 판"이다.
 */
export function versionStatuses<T extends Versioned>(items: readonly T[], today: string): Map<string, VersionStatus> {
  const current = effectiveVersionOn(items, today);
  const result = new Map<string, VersionStatus>();
  for (const item of items) {
    result.set(item.id, item.effectiveFrom > today ? 'SCHEDULED' : item === current ? 'CURRENT' : 'PAST');
  }
  return result;
}

/** 아직 시작하지 않은 판인지. 판매 조건은 시작 전 판만 지울 수 있다. */
export const isScheduled = (item: Versioned, today: string): boolean => item.effectiveFrom > today;

/**
 * 화면에 보일 판 상태. 서버가 상태(`state`)를 하나라도 내려 주면 모두 서버 값을 쓰고(상태가 빠진 판은 배지를
 * 그리지 않는다), 하나도 없으면 기준일로 계산한다({@link versionStatuses}). 판마다 서버 값과 계산값을 섞으면
 * 서버와 브라우저의 날짜가 다를 때(자정 무렵 등) "적용 중"이 둘 나올 수 있어서다.
 */
export function resolveVersionStatuses<T extends Versioned & { state?: VersionStatus | null }>(
  items: readonly T[],
  today: string,
): Map<string, VersionStatus> {
  if (!items.some((item) => item.state != null)) return versionStatuses(items, today);
  const result = new Map<string, VersionStatus>();
  for (const item of items) {
    if (item.state != null) result.set(item.id, item.state);
  }
  return result;
}

/** 판 목록의 상태를 정하는 함수. 기본은 {@link resolveVersionStatuses}, 판매자 유형 기간은 {@link periodStatuses}. */
export type VersionStatusesOf<T extends Versioned> = (items: readonly T[], today: string) => Map<string, VersionStatus>;

/** 화면이 판 목록에서 쓰는 값. 판 목록 훅(`hooks/manager/sales`)이 조회 결과로 만든다. */
export interface VersionListView<T extends Versioned> {
  /** 최신 판이 위({@link sortVersionsDesc}). */
  versions: T[];
  /** 판 ID별 상태. 서버 상태가 빠진 판처럼 상태를 정하지 못한 판은 맵에 없다(배지를 그리지 않는다). */
  statuses: Map<string, VersionStatus>;
  /** 기준일에 적용 중인 판. 없으면 `null`. */
  current: T | null;
  /** 가장 최근 판(목록 맨 위). 새 판 폼에 미리 채울 값으로 쓴다. 판이 없으면 `null`. */
  latest: T | null;
}

/** 조회한 판 목록을 정렬하고 기준일 상태를 붙인다. */
export function toVersionListView<T extends Versioned & { state?: VersionStatus | null }>(
  items: readonly T[],
  today: string,
  statusesOf: VersionStatusesOf<T> = resolveVersionStatuses,
): VersionListView<T> {
  const versions = sortVersionsDesc(items);
  const statuses = statusesOf(versions, today);
  return {
    versions,
    statuses,
    current: versions.find((item) => statuses.get(item.id) === 'CURRENT') ?? null,
    latest: versions[0] ?? null,
  };
}

/**
 * 한 번에 받은 판을 묶음(예: 판매자 유형)별 판 목록으로 나눈다. 상태도 묶음 안에서만 정한다
 * (요율표는 유형마다 "적용 중" 판이 하나씩 있다). 목록에 없는 묶음은 빈 목록이다.
 */
export function groupVersionListViews<T extends Versioned & { state?: VersionStatus | null }, G extends string>(
  items: readonly T[],
  groups: readonly G[],
  groupOf: (item: T) => G,
  today: string,
): Record<G, VersionListView<T>> {
  return Object.fromEntries(
    groups.map((group) => [group, toVersionListView(items.filter((item) => groupOf(item) === group), today)]),
  ) as Record<G, VersionListView<T>>;
}

/** 비율 표시. `12.5` → `12.5%`, 값이 없으면 `—`. */
export const formatRate = (rate: number | null | undefined): string =>
  rate == null || Number.isNaN(rate) ? '—' : `${rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}%`;

/** 원 단위 금액 표시. `12345` → `12,345원`, 값이 없으면 `—`. */
export const formatWon = (amount: number | null | undefined): string =>
  amount == null || Number.isNaN(amount) ? '—' : `${amount.toLocaleString('ko-KR')}원`;

/** 판매 정책 화면의 날짜 표기. 목록·타임라인·개요·드로어 모두 `YYYY-MM-DD` 하나로 쓴다. 값이 없으면 `—`. */
export const formatDate = (date: string | null | undefined): string => (date ? date.slice(0, 10) : '—');

/** 시작일 표기. `2027-02-01부터`. */
export const formatFrom = (date: string): string => `${formatDate(date)}부터`;

/** 기간 표기. 끝이 있으면 `2026-12-01 ~ 2027-01-31`, 이어지는 기간이면 `2026-12-01부터`. */
export const formatPeriod = (from: string, to: string | null | undefined): string =>
  to ? `${formatDate(from)} ~ ${formatDate(to)}` : formatFrom(from);

/** 개수·개월·일 같은 정수와 단위. `formatCount(12, '개월')` → `12개월`, 값이 없으면 `—`. */
export const formatCount = (value: number | null | undefined, unit: string): string =>
  value == null || Number.isNaN(value) ? '—' : `${value.toLocaleString('ko-KR')}${unit}`;

/** 계약 개월 범위. 같으면 하나만, 다르면 `6~18개월`. */
export const formatMonthRange = (min: number, max: number): string =>
  min === max ? formatCount(min, '개월') : `${min.toLocaleString('ko-KR')}~${formatCount(max, '개월')}`;

// ─── 응답 값 확인 ─────────────────────────────────────────────────────────────
//
// 응답에서 필수 값이 빠졌을 때 0이나 빈 목록으로 바꾸면 화면에 "0%"·"0원"·"없음" 같은 정상 값처럼 보이고, 다음 판
// 폼에도 그 값이 채워진다. 그래서 필수 값이 없으면 던진다. 서비스의 fetcher 가 실패하므로 화면은 SWR 오류로 받아
// 조회 실패(`QueryError`)를 보여 준다.

const contractError = (detail: string) => new Error(`서버 응답 형식이 맞지 않습니다: ${detail}`);

const isBlank = (value: unknown): boolean => value == null || (typeof value === 'string' && value.trim() === '');

/**
 * 필수 숫자 칸. BigDecimal 은 number 또는 문자열(`'12345.00'`)로 올 수 있다.
 * 없거나(빠진 칸·null·빈 문자열) 숫자가 아니면 `field` 이름을 담아 던진다.
 */
export function requireNumber(value: number | string | null | undefined, field: string): number {
  const number = isBlank(value) ? Number.NaN : Number(value);
  if (!Number.isFinite(number)) throw contractError(`${field} 값이 없거나 숫자가 아닙니다.`);
  return number;
}

/** 선택 숫자 칸(급여형 전용 칸 등). 없으면 `null`, 있는데 숫자가 아니면 던진다. */
export const toNumberOrNull = (value: number | string | null | undefined, field: string): number | null =>
  isBlank(value) ? null : requireNumber(value, field);

/** 필수 목록. 없으면 던진다(빈 목록 `[]` 은 그대로 받는다). */
export function requireList<T>(value: readonly T[] | null | undefined, field: string): T[] {
  if (!Array.isArray(value)) throw contractError(`${field} 목록이 없습니다.`);
  return [...value];
}

// ─── 판매 조건 (CT-2) ────────────────────────────────────────────────────────

/** 납부 방식 (백엔드 PaymentPlan enum). 폼 검증(`z.enum`)도 이 목록을 쓴다. */
export const PAYMENT_PLANS = ['MONTHLY', 'LUMP_SUM'] as const;

export type PaymentPlan = (typeof PAYMENT_PLANS)[number];

export const PAYMENT_PLAN_LABEL: Record<PaymentPlan, string> = {
  MONTHLY: '월납',
  LUMP_SUM: '일시납',
};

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

/** 납부 방식 하나의 조건 원형(iam `ContractPricingPlanTermsResponse`). */
export type PricingPlanRuleRaw = ApiSchema<'ContractPricingPlanTermsResponse'>;

/**
 * `GET /api/v1/admin/contract/pricing-policies` 항목 원형(iam `ContractPricingPolicyResponse`).
 * `state` 의 `SUPERSEDED` 는 새 판으로 바뀐 지난 판이다. 금액·비율은 BigDecimal 이라 문자열로 와도 `requireNumber` 가 받는다.
 */
export type PricingPolicyRaw = ApiSchema<'ContractPricingPolicyResponse'>;

/** `POST /api/v1/admin/contract/pricing-policies` 요청 본문(iam `CreateContractPricingPolicyRequest`). */
export type PricingPolicyBody = ApiSchema<'CreateContractPricingPolicyRequest'>;

const POLICY_STATE: Record<NonNullable<PricingPolicyRaw['state']>, VersionStatus> = {
  SCHEDULED: 'SCHEDULED',
  CURRENT: 'CURRENT',
  SUPERSEDED: 'PAST',
};

/** 납부 방식 하나의 조건. 응답에 그 납부 방식이 없으면 던진다(보너스 0·구간 없음으로 채우지 않는다). */
const toPlanRule = (plan: PaymentPlan, plans: readonly PricingPlanRuleRaw[]): PricingPlanRule => {
  const raw = plans.find((rule) => rule.paymentPlan === plan);
  if (!raw) throw contractError(`${PAYMENT_PLAN_LABEL[plan]}(${plan}) 조건이 없습니다.`);
  return {
    paymentPlan: plan,
    bonusMonths: requireNumber(raw.bonusMonths, `${plan}.bonusMonths`),
    discountTiers: requireList(raw.discountTiers, `${plan}.discountTiers`)
      .map((tier) => ({
        minPaidStops: requireNumber(tier.minPaidStops, `${plan}.discountTiers.minPaidStops`),
        discountRate: requireNumber(tier.discountRate, `${plan}.discountTiers.discountRate`),
      }))
      .sort((a, b) => a.minPaidStops - b.minPaidStops),
  };
};

export const toPricingPolicy = (raw: PricingPolicyRaw): PricingPolicy => {
  const plans = requireList(raw.plans, 'plans');
  return {
    id: raw.id,
    effectiveFrom: raw.effectiveFrom.slice(0, 10),
    state: raw.state ? (POLICY_STATE[raw.state] ?? null) : null,
    shortTermSurchargeMonthly: requireNumber(raw.shortTermSurchargeMonthly, 'shortTermSurchargeMonthly'),
    shortTermMaxMonths: requireNumber(raw.shortTermMaxMonths, 'shortTermMaxMonths'),
    benefitMinMonths: requireNumber(raw.benefitMinMonths, 'benefitMinMonths'),
    benefitMaxMonths: requireNumber(raw.benefitMaxMonths, 'benefitMaxMonths'),
    freeDesignChangesPerYear: requireNumber(raw.freeDesignChangesPerYear, 'freeDesignChangesPerYear'),
    terminationNoticeDays: requireNumber(raw.terminationNoticeDays, 'terminationNoticeDays'),
    billingMonthsAfterTermination: requireNumber(raw.billingMonthsAfterTermination, 'billingMonthsAfterTermination'),
    planRules: {
      MONTHLY: toPlanRule('MONTHLY', plans),
      LUMP_SUM: toPlanRule('LUMP_SUM', plans),
    },
    createdAt: raw.createdAt ?? null,
  };
};

/**
 * 판매 조건 판을 지울 수 있는지. 상태(`status`, {@link resolveVersionStatuses})가 적용 예정이고 시작일이 기준일보다
 * 뒤일 때만 지운다(시작한 판은 백엔드가 409 `C0025` 로 거절한다). 서버 상태와 브라우저 날짜가 어긋나도 둘 다 맞아야 한다.
 */
export const canDeletePricingPolicy = (
  policy: Pick<PricingPolicy, 'id' | 'effectiveFrom'>,
  status: VersionStatus | undefined,
  today: string,
): boolean => status === 'SCHEDULED' && isScheduled(policy, today);

/** 할인 구간 한 줄 요약. `1개~ 0% · 2개~ 3%`. 구간이 없으면 `—`. */
export const discountTierSummary = (tiers: readonly DiscountTier[]): string =>
  tiers.length === 0
    ? '—'
    : tiers.map((tier) => `${tier.minPaidStops}개~ ${formatRate(tier.discountRate)}`).join(' · ');

// ─── 대행사·판매자 유형 (CM-3) ───────────────────────────────────────────────

/** 대행사 상태 (백엔드 SalesAgencyStatus enum). 폼 검증(`z.enum`)도 이 목록을 쓴다. */
export const SALES_AGENCY_STATUSES = ['ACTIVE', 'INACTIVE'] as const;

export type SalesAgencyStatus = (typeof SALES_AGENCY_STATUSES)[number];

export const SALES_AGENCY_STATUS_LABEL: Record<SalesAgencyStatus, string> = {
  ACTIVE: '거래 중',
  INACTIVE: '거래 중지',
};

/** 대행사(파트너사). 회사 데이터이고, 직원의 로그인 계정은 `partner-model.ts` 의 `PartnerAccount` 다. 이름은 관리자가 입력한다. */
export interface SalesAgency {
  id: string;
  name: string;
  status: SalesAgencyStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

/** 대행사 응답 원형(iam `SalesAgencyResponse`). */
export type SalesAgencyRaw = ApiSchema<'SalesAgencyResponse'>;

/** `POST /api/v1/admin/sales/agency` 요청 본문(iam `CreateSalesAgencyRequest`). */
export type SalesAgencyCreateBody = ApiSchema<'CreateSalesAgencyRequest'>;

/** `PUT /api/v1/admin/sales/agency/{agencyId}` 요청 본문(iam `UpdateSalesAgencyRequest`). */
export type SalesAgencyUpdateBody = ApiSchema<'UpdateSalesAgencyRequest'>;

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

/** 판매자 유형 (백엔드 SellerType enum). 수수료 요율표의 유형과 같은 값을 쓰고, 폼 검증(`z.enum`)도 이 목록을 쓴다. */
export const SELLER_TYPES = ['SALARIED', 'INCENTIVE'] as const;

export type SellerType = (typeof SELLER_TYPES)[number];

export const SELLER_TYPE_LABEL: Record<SellerType, string> = {
  SALARIED: '급여형',
  INCENTIVE: '인센티브형',
};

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

/** 판매자 유형 기간 응답 원형(iam `SellerTypePeriodResponse`). 이어지는 기간은 `effectiveTo` 가 없다. */
export type SellerTypePeriodRaw = ApiSchema<'SellerTypePeriodResponse'>;

/**
 * `POST /api/v1/admin/sales/seller/{memberId}/type` 요청 본문(iam `CreateSellerTypePeriodRequest`).
 * 백엔드는 종료일(`effectiveTo`)도 받지만 화면은 보내지 않는다(다음 기간이 들어올 때까지 이어진다).
 */
export type SellerTypePeriodBody = ApiSchema<'CreateSellerTypePeriodRequest'>;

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

export const PERIOD_STATUS_LABEL: Record<VersionStatus, string> = {
  SCHEDULED: '적용 예정',
  CURRENT: '적용 중',
  PAST: '종료',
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

/** 기간 목록의 기준일 상태({@link periodStatus}). 판 목록 훅에 넘기는 상태 함수다. */
export const periodStatuses = (
  periods: readonly Pick<SellerTypePeriod, 'id' | 'effectiveFrom' | 'effectiveTo'>[],
  today: string,
): Map<string, VersionStatus> => new Map(periods.map((period) => [period.id, periodStatus(period, today)]));

/** 판매자 유형 기간 취소 결과. */
export interface SellerTypePeriodCancelResult {
  /** 지운 기간(지우기 전 값). */
  cancelled: SellerTypePeriod;
  /** 취소한 기간을 넣을 때 자동으로 끝났다가 종료일이 다시 비워진 이전 기간. 없으면 `null`. */
  reopened: SellerTypePeriod | null;
}

/**
 * `DELETE /api/v1/admin/sales/seller/{memberId}/type/{periodId}` 응답 원형(iam `SellerTypePeriodCancelResponse`).
 * NON_NULL 이라 다시 연 기간이 없으면 `reopened` 칸이 빠진다.
 */
export type SellerTypePeriodCancelRaw = ApiSchema<'SellerTypePeriodCancelResponse'>;

export const toSellerTypePeriodCancelResult = (raw: SellerTypePeriodCancelRaw): SellerTypePeriodCancelResult => ({
  cancelled: toSellerTypePeriod(raw.cancelled),
  reopened: raw.reopened ? toSellerTypePeriod(raw.reopened) : null,
});

const periodLabel = (period: Pick<SellerTypePeriod, 'effectiveFrom' | 'sellerType'>): string =>
  `${formatFrom(period.effectiveFrom)} ${SELLER_TYPE_LABEL[period.sellerType] ?? period.sellerType} 적용`;

/** 취소 확인 문구. */
export const sellerTypeCancelConfirm = (period: Pick<SellerTypePeriod, 'effectiveFrom' | 'sellerType'>): string =>
  `${periodLabel(period)}을 취소할까요? 바로 앞 유형이 있으면 다시 이어집니다.`;

/** 취소 결과 문구. 다시 이어지는 이전 기간이 있으면 함께 알린다. */
export const sellerTypeCancelNotice = ({ cancelled, reopened }: SellerTypePeriodCancelResult): string =>
  `${periodLabel(cancelled)}을 취소했습니다.` +
  (reopened ? ` ${periodLabel(reopened)}이 종료일 없이 다시 이어집니다.` : '');

// ─── 판매자 목록 ──────────────────────────────────────────────────────────────

/** 판매자 목록의 유형 조건. `NONE` 은 기준일에 유형 기간이 없는 회원이다. */
export const SELLER_TYPE_FILTERS = ['SALARIED', 'INCENTIVE', 'NONE'] as const;

export type SellerTypeFilter = (typeof SELLER_TYPE_FILTERS)[number];

export const SELLER_TYPE_FILTER_LABEL: Record<SellerTypeFilter, string> = {
  SALARIED: '급여형',
  INCENTIVE: '인센티브형',
  NONE: '미지정',
};

/** 판매자 목록 조건. 기준일은 YYYY-MM-DD, 페이지는 0부터. */
export interface SellerListParams {
  date: string;
  sellerType?: SellerTypeFilter;
  keyword?: string;
  page: number;
  size: number;
}

/** 판매자(판매자 유형 기간을 넣을 수 있는 활성 관리자) 한 명과 기준일의 유형. */
export interface Seller {
  memberId: string;
  loginId: string;
  email: string;
  memberName: string;
  memberType: string;
  createdAt: string | null;
  /** 기준일에 적용되는 기간. 없으면 `null`(유형 없음). */
  period: { id: string; sellerType: SellerType; effectiveFrom: string; effectiveTo: string | null } | null;
  /** 기준일 뒤에 시작하는 가장 가까운 기간. 없으면 `null`. */
  nextPeriod: SellerTypePeriod | null;
  /** 지금 취소할 수 있는 기간(그 회원의 마지막 기간이고 이번 달 1일 이후 시작). 기준일과 상관없다. 없으면 `null`. */
  cancellablePeriodId: string | null;
}

/** `GET /api/v1/admin/sales/sellers` 항목 원형(iam `SellerListResponse`). null 칸은 빠진다. */
export type SellerRaw = ApiSchema<'SellerListResponse'>;

export function toSeller(raw: SellerRaw): Seller {
  let period: Seller['period'] = null;
  if (raw.periodId) {
    if (!raw.sellerType || !raw.effectiveFrom) throw contractError('판매자의 조회 날짜 기간에 유형·시작일이 없습니다.');
    period = {
      id: raw.periodId,
      sellerType: raw.sellerType,
      effectiveFrom: raw.effectiveFrom.slice(0, 10),
      effectiveTo: raw.effectiveTo ? raw.effectiveTo.slice(0, 10) : null,
    };
  }
  return {
    memberId: raw.memberId,
    loginId: raw.loginId,
    email: raw.email,
    memberName: raw.memberName,
    memberType: raw.memberType,
    createdAt: raw.createdAt ?? null,
    period,
    nextPeriod: raw.nextPeriod ? toSellerTypePeriod(raw.nextPeriod) : null,
    cancellablePeriodId: raw.cancellablePeriodId ?? null,
  };
}

/** 다음 기간 한 줄. `2027-02-01부터 급여형`(날짜 표기는 {@link formatFrom}). */
export const nextPeriodLabel = (next: Pick<SellerTypePeriod, 'effectiveFrom' | 'sellerType'>): string =>
  `${formatFrom(next.effectiveFrom)} ${SELLER_TYPE_LABEL[next.sellerType] ?? next.sellerType}`;

/**
 * 취소할 수 있는 기간의 유형·시작일. 목록 응답에는 ID만 있으므로 기준일 기간이나 다음 기간과 같을 때만 안다.
 * 모르면 `null`(확인 문구를 일반 문구로 쓴다).
 */
export function cancellablePeriodOf(
  seller: Pick<Seller, 'period' | 'nextPeriod' | 'cancellablePeriodId'>,
): Pick<SellerTypePeriod, 'id' | 'effectiveFrom' | 'sellerType'> | null {
  const id = seller.cancellablePeriodId;
  if (!id) return null;
  if (seller.period?.id === id) return seller.period;
  if (seller.nextPeriod?.id === id) return seller.nextPeriod;
  return null;
}

// ─── 수수료 요율 (CM-6) ──────────────────────────────────────────────────────

interface CommissionRateTableBase extends Versioned {
  revision: number;
  /** 기본 요율. 인센티브형은 일반 지역 정류장, 급여형은 낮은 요율 개수를 넘은 정류장에 쓴다. */
  baseRate: number;
  /** 프리미엄 자치구 정류장 요율. */
  premiumRate: number;
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

/** 인센티브형 요율표 한 판. 정류장 자치구만 보고 요율을 정한다(개수·금액 차등 없음). */
export interface IncentiveRateTable extends CommissionRateTableBase {
  sellerType: 'INCENTIVE';
}

/** 급여형 요율표 한 판. 한 달 판매 정류장을 금액이 낮은 순으로 세워 정해진 개수까지 낮은 요율을 준다. */
export interface SalariedRateTable extends CommissionRateTableBase {
  sellerType: 'SALARIED';
  /** 한 달 판매 정류장 중 낮은 요율을 주는 개수(금액이 낮은 정류장부터). */
  lowTierCount: number;
  /** 낮은 요율. */
  lowTierRate: number;
  /** 프리미엄 자치구 정류장을 낮은 요율 개수·순위에 넣는지. */
  premiumCountsTowardTier: boolean;
}

/** 판매자 유형별 수수료 요율표 한 판. 유형(`sellerType`)으로 나눠 다룬다(`switch`). */
export type CommissionRateTable = IncentiveRateTable | SalariedRateTable;

/**
 * 요율표 판 응답 원형(iam `CommissionRateTableResponse`). `revision` 은 같은 시작일 안의 등록 순번(1부터)이다.
 * 급여형 전용 칸(`lowTier*`, `premiumCountsTowardTier`)은 인센티브형에서 빠진다.
 */
export type CommissionRateTableRaw = ApiSchema<'CommissionRateTableResponse'>;

/** 유니온의 각 유형에서 칸을 뺀다(`Omit` 은 유니온을 한 모양으로 합쳐 버린다). */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** 요율표 새 판 입력. 유형별로 받는 칸이 다르다(인센티브형은 구간 칸이 없다). */
export type CommissionRateTableInput = OmitEach<CommissionRateTable, 'id' | 'revision' | 'createdBy' | 'createdAt'>;

/** 응답의 참·거짓 칸. 없으면 던진다. */
function requireBoolean(value: boolean | null | undefined, field: string): boolean {
  if (typeof value !== 'boolean') throw contractError(`${field} 값이 없습니다.`);
  return value;
}

/** 요율표 응답. 급여형은 구간 칸이 모두 있어야 한다(백엔드도 급여형 판에 빈 칸이 있으면 쓰지 않는다). */
export const toCommissionRateTable = (raw: CommissionRateTableRaw): CommissionRateTable => {
  const base = {
    id: raw.id,
    effectiveFrom: raw.effectiveFrom.slice(0, 10),
    revision: requireNumber(raw.revision, 'revision'),
    baseRate: requireNumber(raw.baseRate, 'baseRate'),
    premiumRate: requireNumber(raw.premiumRate, 'premiumRate'),
    reason: raw.reason ?? null,
    createdBy: raw.createdBy ?? null,
    createdAt: raw.createdAt ?? null,
  };
  switch (raw.sellerType) {
    case 'SALARIED':
      return {
        ...base,
        sellerType: 'SALARIED',
        lowTierCount: requireNumber(raw.lowTierCount, 'lowTierCount'),
        lowTierRate: requireNumber(raw.lowTierRate, 'lowTierRate'),
        premiumCountsTowardTier: requireBoolean(raw.premiumCountsTowardTier, 'premiumCountsTowardTier'),
      };
    case 'INCENTIVE':
      return { ...base, sellerType: 'INCENTIVE' };
    default:
      throw contractError(`알 수 없는 판매자 유형(${String(raw.sellerType)})입니다.`);
  }
};

/** 요율표 한 줄 요약. 급여형은 낮은 요율 구간을 먼저 말한다. */
export function rateTableSummary(table: CommissionRateTable): string {
  switch (table.sellerType) {
    case 'SALARIED':
      return `낮은 금액 ${table.lowTierCount}개까지 ${formatRate(table.lowTierRate)} · 초과 ${formatRate(table.baseRate)} · 우대 지역 ${formatRate(table.premiumRate)}`;
    case 'INCENTIVE':
      return `기본 ${formatRate(table.baseRate)} · 우대 지역 ${formatRate(table.premiumRate)}`;
  }
}

/** 급여형 요율표에서 할증 자치구 정류장을 낮은 요율 개수·순위에 넣는지. */
export const premiumCountsLabel = (counts: boolean): string => (counts ? '개수 계산에 포함' : '개수 계산에서 제외');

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

/** 할증 자치구 판 응답 원형(iam `PremiumDistrictVersionResponse`). `revision` 은 같은 시작일 안의 등록 순번(1부터)이다. */
export type PremiumDistrictVersionRaw = ApiSchema<'PremiumDistrictVersionResponse'>;

export interface PremiumDistrictVersionInput {
  effectiveFrom: string;
  districts: PremiumDistrict[];
  reason: string | null;
}

export const toPremiumDistrictVersion = (raw: PremiumDistrictVersionRaw): PremiumDistrictVersion => ({
  id: raw.id,
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  revision: requireNumber(raw.revision, 'revision'),
  districts: requireList(raw.districts, 'districts'),
  reason: raw.reason ?? null,
  createdBy: raw.createdBy ?? null,
  createdAt: raw.createdAt ?? null,
});

/** 대행사 요율 한 판. 대행사마다 고정 요율 하나를 쓴다. */
export interface SalesAgencyRate extends Versioned {
  revision: number;
  agencyId: string;
  rate: number;
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

/** 대행사 요율 판 응답 원형(iam `SalesAgencyRateResponse`). `revision` 은 같은 시작일 안의 등록 순번(1부터)이다. */
export type SalesAgencyRateRaw = ApiSchema<'SalesAgencyRateResponse'>;

/** `POST /api/v1/admin/commission/agency/{agencyId}/rate` 요청 본문(iam `CreateSalesAgencyRateRequest`). */
export type SalesAgencyRateBody = ApiSchema<'CreateSalesAgencyRateRequest'>;

export interface SalesAgencyRateInput {
  rate: number;
  effectiveFrom: string;
  reason: string | null;
}

export const toSalesAgencyRate = (raw: SalesAgencyRateRaw): SalesAgencyRate => ({
  id: raw.id,
  agencyId: raw.agencyId,
  rate: requireNumber(raw.rate, 'rate'),
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  revision: requireNumber(raw.revision, 'revision'),
  reason: raw.reason ?? null,
  createdBy: raw.createdBy ?? null,
  createdAt: raw.createdAt ?? null,
});

// ─── 기준일 적용 값 ───────────────────────────────────────────────────────────

/** 기준일에 적용되는 수수료 판. 판이 없는 칸은 `null` 이다. */
export interface EffectiveCommissionPolicy {
  date: string;
  rateTables: Record<SellerType, CommissionRateTable | null>;
  premiumDistricts: PremiumDistrictVersion | null;
}

/** `GET /api/v1/admin/commission/rate-table/effective` 응답 원형(iam `EffectiveCommissionPolicyResponse`). 판이 없는 칸은 빠진다. */
export type EffectiveCommissionPolicyRaw = ApiSchema<'EffectiveCommissionPolicyResponse'>;

export const toEffectiveCommissionPolicy = (raw: EffectiveCommissionPolicyRaw): EffectiveCommissionPolicy => ({
  date: raw.date.slice(0, 10),
  rateTables: {
    SALARIED: raw.salaried ? toCommissionRateTable(raw.salaried) : null,
    INCENTIVE: raw.incentive ? toCommissionRateTable(raw.incentive) : null,
  },
  premiumDistricts: raw.premiumDistricts ? toPremiumDistrictVersion(raw.premiumDistricts) : null,
});

/** 기준일에 적용되는 판매 정책 전체(판매 조건 + 수수료 판). 판이 없는 칸은 `null` 이다. */
export interface EffectiveSalesPolicy extends EffectiveCommissionPolicy {
  pricingPolicy: PricingPolicy | null;
}

/**
 * 판매 조건 판 목록과 기준일 수수료 판을 합친다. 판매 조건은 기준일 조회 API가 없어 목록에서 고른다
 * ({@link effectiveVersionOn}, 서버 `state` 는 오늘 기준이라 다른 날짜에는 쓰지 않는다).
 */
export const toEffectiveSalesPolicy = (
  pricingPolicies: readonly PricingPolicy[],
  commission: EffectiveCommissionPolicy,
): EffectiveSalesPolicy => ({
  ...commission,
  pricingPolicy: effectiveVersionOn(pricingPolicies, commission.date),
});

// ─── 요율 판 묶음 등록 ────────────────────────────────────────────────────────

/** 묶음으로 등록하는 판의 영역. 인센티브형 요율표, 급여형 요율표, 할증 자치구. */
export const POLICY_AREAS = ['incentive', 'salaried', 'premiumDistricts'] as const;

export type PolicyArea = (typeof POLICY_AREAS)[number];

export const POLICY_AREA_LABEL: Record<PolicyArea, string> = {
  incentive: '인센티브형 수수료율표',
  salaried: '급여형 수수료율표',
  premiumDistricts: '우대 지역',
};

/** 요율표 값(인센티브형). */
export interface RateTableValues {
  baseRate: number;
  premiumRate: number;
}

/** 급여형 요율표 값(낮은 요율 구간 포함). */
export interface SalariedRateValues extends RateTableValues {
  lowTierCount: number;
  lowTierRate: number;
  premiumCountsTowardTier: boolean;
}

/**
 * 같은 시작일·사유로 함께 등록할 판들. `null` 인 영역은 등록하지 않는다. `premiumDistricts: []` 는 등록하는 것이고
 * "그날부터 할증 자치구 없음"이다. 모두 함께 저장되거나 하나도 저장되지 않는다.
 */
export interface CommissionPolicyVersionsInput {
  effectiveFrom: string;
  reason: string | null;
  incentive: RateTableValues | null;
  salaried: SalariedRateValues | null;
  premiumDistricts: PremiumDistrict[] | null;
}

/** `POST /api/v1/admin/commission/policy-versions` 요청 본문(iam `CreateCommissionPolicyVersionsRequest`). */
export type CommissionPolicyVersionsBody = ApiSchema<'CreateCommissionPolicyVersionsRequest'>;

/** 등록하는 영역. */
export const enabledPolicyAreas = (input: CommissionPolicyVersionsInput): PolicyArea[] =>
  POLICY_AREAS.filter((area) => input[area] != null);

/**
 * 묶음 요청 본문. 등록하지 않는 영역은 칸을 빼고(백엔드: 칸 없음 = 등록 안 함), 빈 할증 자치구 목록은 그대로 보낸다.
 * 인센티브형에는 구간 칸을 넣지 않는다(넣으면 A0042).
 */
export function toCommissionPolicyVersionsBody(input: CommissionPolicyVersionsInput): CommissionPolicyVersionsBody {
  const body: CommissionPolicyVersionsBody = { effectiveFrom: toApiLocalDate(input.effectiveFrom), reason: input.reason };
  if (input.incentive) body.incentive = { baseRate: input.incentive.baseRate, premiumRate: input.incentive.premiumRate };
  if (input.salaried) {
    body.salaried = {
      baseRate: input.salaried.baseRate,
      premiumRate: input.salaried.premiumRate,
      lowTierCount: input.salaried.lowTierCount,
      lowTierRate: input.salaried.lowTierRate,
      premiumCountsTowardTier: input.salaried.premiumCountsTowardTier,
    };
  }
  if (input.premiumDistricts) {
    body.premiumDistricts = input.premiumDistricts.map((district) => ({
      sidoCode: district.sidoCode,
      sigunguCode: district.sigunguCode,
    }));
  }
  return body;
}

/** 묶음 등록 결과: 만든 판만 있다. */
export interface CommissionPolicyVersions {
  effectiveFrom: string;
  incentive: CommissionRateTable | null;
  salaried: CommissionRateTable | null;
  premiumDistricts: PremiumDistrictVersion | null;
}

/** 묶음 등록 응답 원형(iam `CommissionPolicyVersionsResponse`). 보내지 않은 판은 칸이 없다. */
export type CommissionPolicyVersionsRaw = ApiSchema<'CommissionPolicyVersionsResponse'>;

export const toCommissionPolicyVersions = (raw: CommissionPolicyVersionsRaw): CommissionPolicyVersions => ({
  effectiveFrom: raw.effectiveFrom.slice(0, 10),
  incentive: raw.incentive ? toCommissionRateTable(raw.incentive) : null,
  salaried: raw.salaried ? toCommissionRateTable(raw.salaried) : null,
  premiumDistricts: raw.premiumDistricts ? toPremiumDistrictVersion(raw.premiumDistricts) : null,
});

/**
 * 묶음 등록 결과 문구. 판 이름 뒤에 조사를 붙이지 않는 문장이다.
 * `2030-07-01부터 적용할 내용을 등록했습니다: 인센티브형 수수료율표(2번째 등록), 우대 지역`
 */
export function policyVersionsNotice(result: CommissionPolicyVersions): string {
  const parts = POLICY_AREAS.flatMap((area) => {
    const version = result[area];
    if (!version) return [];
    return [`${POLICY_AREA_LABEL[area]}${version.revision > 1 ? `(${version.revision}번째 등록)` : ''}`];
  });
  return `${formatFrom(result.effectiveFrom)} 적용할 내용을 등록했습니다: ${parts.join(', ')}`;
}
