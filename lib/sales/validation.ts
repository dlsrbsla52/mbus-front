import * as z from 'zod';
import type {
  CommissionRateTable,
  CommissionRateTableInput,
  PaymentPlan,
  PremiumDistrictVersion,
  PremiumDistrictVersionInput,
  PricingPolicy,
  PricingPolicyInput,
  SalesAgencyRateInput,
  SalesAgencyStatus,
  SellerType,
  SellerTypePeriod,
  SellerTypePeriodInput,
} from '../api/sales-model';

/**
 * 판매 정책 관리 화면의 폼 검증.
 *
 * 입력칸 값은 문자열로 받아 여기서 형식을 확인하고, `to*Input` 이 숫자로 바꾼다. 숫자 칸을 `valueAsNumber` 로
 * 받으면 빈칸이 NaN 이 되고 소수 자릿수를 확인할 수 없어서다. 적용 시작일의 하한(`earliest`)은 호출하는
 * 화면이 `lib/api/date-serializer.ts` 의 `kstToday` 로 구해 넘긴다. 판매 조건은 내일, 판매자 유형·수수료 요율은
 * 이번 달 1일(`lib/api/sales-model.ts` 의 `salesEarliestEffectiveFrom`)이다. 값의 범위는 백엔드 검증과 맞춘다.
 */

const SELLER_TYPE_VALUES = ['SALARIED', 'INCENTIVE'] as const satisfies readonly SellerType[];
const AGENCY_STATUS_VALUES = ['ACTIVE', 'INACTIVE'] as const satisfies readonly SalesAgencyStatus[];

// ─── 값 형식 ──────────────────────────────────────────────────────────────────

const RATE_PATTERN = /^\d{1,3}(\.\d{1,2})?$/;
const WHOLE_PATTERN = /^\d{1,9}$/;
const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const RATE_MESSAGE = '0~100 사이 숫자로, 소수 둘째 자리까지 입력하세요.';
export const WHOLE_MESSAGE = '0 이상의 정수를 입력하세요.';
export const REASON_MAX_LENGTH = 500;
export const AGENCY_NAME_MAX_LENGTH = 100;
export const DISTRICT_CODE_MAX_LENGTH = 50;
export const PREMIUM_DISTRICT_MAX_COUNT = 100;

/** 판매 조건 값의 범위(백엔드 검증과 같다). 정책 값이 아니라 입력 한도다. */
export const PRICING_LIMITS = {
  discountTiers: 20,
  bonusMonths: 12,
  benefitMonths: 120,
  shortTermMaxMonths: 120,
  freeDesignChangesPerYear: 100,
  terminationNoticeDays: 365,
  billingMonthsAfterTermination: 12,
} as const;

/** 급여형 요율표의 낮은 요율 개수 상한(백엔드 검증과 같다). */
export const LOW_TIER_COUNT_MAX = 1000;

/** 비율 입력. 0~100, 소수 둘째 자리까지. */
export const isRateText = (value: string): boolean => RATE_PATTERN.test(value.trim()) && Number(value) <= 100;

/** 0 이상의 정수(원 단위 금액, 개월, 일수, 횟수). */
export const isWholeText = (value: string): boolean => WHOLE_PATTERN.test(value.trim());

/** `min` 이상 `max` 이하의 정수. */
export const isWholeInRange = (value: string, min: number, max: number): boolean =>
  isWholeText(value) && Number(value) >= min && Number(value) <= max;

const isCalendarDate = (value: string): boolean => {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

/** 날짜 칸 확인. 비었거나 달력에 없는 날짜면 문구를, 문제가 없으면 `null` 을 돌려준다. */
export function localDateIssue(value: string): string | null {
  if (!value) return '적용 시작일을 입력하세요.';
  if (!isCalendarDate(value)) return '날짜를 YYYY-MM-DD 형식으로 입력하세요.';
  return null;
}

/**
 * 적용 시작일 확인. `earliest`(YYYY-MM-DD) 이후(그날 포함)만 받는다.
 * 판매 조건은 내일, 수수료 요율·할증 자치구·대행사 요율·판매자 유형은 이번 달 1일이 `earliest` 다. 문제가 없으면 `null`.
 */
export function effectiveFromIssue(value: string, earliest: string): string | null {
  const dateIssue = localDateIssue(value);
  if (dateIssue) return dateIssue;
  if (value < earliest) return `적용 시작일은 ${earliest} 이후로 정하세요.`;
  return null;
}

const rangeMessage = (min: number, max: number) => `${min}~${max} 사이의 정수를 입력하세요.`;

const rateText = z.string().trim().min(1, '비율을 입력하세요.').refine(isRateText, RATE_MESSAGE);
const wholeText = z.string().trim().min(1, '값을 입력하세요.').refine(isWholeText, WHOLE_MESSAGE);
const wholeInRange = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, '값을 입력하세요.')
    .refine((value) => isWholeInRange(value, min, max), rangeMessage(min, max));

const effectiveFromText = (earliest: string) =>
  z.string().superRefine((value, ctx) => {
    const message = effectiveFromIssue(value, earliest);
    if (message) ctx.addIssue({ code: 'custom', message });
  });

const reasonText = z
  .string()
  .trim()
  .max(REASON_MAX_LENGTH, `사유는 ${REASON_MAX_LENGTH}자 이하로 입력하세요.`);

const optionalReason = (value: string | undefined): string | null => value?.trim() || null;

// ─── 판매 조건: 할인 구간 표 ───────────────────────────────────────────────────

export interface DiscountTierText {
  minPaidStops: string;
  discountRate: string;
}

export interface DiscountTierIssue {
  index: number;
  field: keyof DiscountTierText;
  message: string;
}

/**
 * 할인 구간 표 확인.
 * - 첫 구간은 정류장 1개부터 시작한다(모든 계약이 어느 구간엔가 들어가야 한다).
 * - 정류장 수는 위 구간보다 커야 한다(오름차순, 같은 수 중복 불가).
 * - 할인율은 0~100, 소수 둘째 자리까지.
 */
export function discountTierIssues(tiers: readonly DiscountTierText[]): DiscountTierIssue[] {
  const issues: DiscountTierIssue[] = [];
  let previous: number | null = null;
  tiers.forEach((tier, index) => {
    const stopsText = tier.minPaidStops.trim();
    if (!isWholeText(stopsText) || Number(stopsText) < 1) {
      issues.push({ index, field: 'minPaidStops', message: '정류장 수는 1 이상의 정수로 입력하세요.' });
      previous = null;
    } else {
      const stops = Number(stopsText);
      if (index === 0 && stops !== 1) {
        issues.push({ index, field: 'minPaidStops', message: '첫 구간은 정류장 1개부터 시작해야 합니다.' });
      } else if (previous != null && stops <= previous) {
        issues.push({ index, field: 'minPaidStops', message: '정류장 수는 위 구간보다 커야 합니다(오름차순).' });
      }
      previous = stops;
    }
    if (!isRateText(tier.discountRate)) {
      issues.push({ index, field: 'discountRate', message: RATE_MESSAGE });
    }
  });
  return issues;
}

const discountTierSchema = z.object({ minPaidStops: z.string(), discountRate: z.string() });

const planRuleSchema = z
  .object({
    bonusMonths: wholeInRange(0, PRICING_LIMITS.bonusMonths),
    discountTiers: z
      .array(discountTierSchema)
      .min(1, '할인 구간을 하나 이상 입력하세요.')
      .max(PRICING_LIMITS.discountTiers, `할인 구간은 ${PRICING_LIMITS.discountTiers}개까지 입력할 수 있습니다.`),
  })
  .superRefine((rule, ctx) => {
    for (const issue of discountTierIssues(rule.discountTiers)) {
      ctx.addIssue({ code: 'custom', path: ['discountTiers', issue.index, issue.field], message: issue.message });
    }
  });

/**
 * 단기 할증이 붙는 계약 개월(1~상한)과 혜택 개월 범위가 겹치는지 확인한다(백엔드 400 `C0027`).
 * 할증 월액이 0이면 할증이 없으므로 상한 개월과 상관없이 받는다. 칸 값이 형식·범위에 맞지 않으면 그 칸의 검증이
 * 알리므로 여기서는 넘어간다(같은 칸에 문구를 두 번 달지 않게).
 */
export function surchargeOverlapIssue(values: {
  shortTermSurchargeMonthly: string;
  shortTermMaxMonths: string;
  benefitMinMonths: string;
}): string | null {
  const { shortTermSurchargeMonthly, shortTermMaxMonths, benefitMinMonths } = values;
  if (
    !isWholeText(shortTermSurchargeMonthly) ||
    !isWholeInRange(shortTermMaxMonths, 0, PRICING_LIMITS.shortTermMaxMonths) ||
    !isWholeInRange(benefitMinMonths, 1, PRICING_LIMITS.benefitMonths)
  ) {
    return null;
  }
  if (Number(shortTermSurchargeMonthly) > 0 && Number(shortTermMaxMonths) >= Number(benefitMinMonths)) {
    return `할증이 붙는 개월과 혜택 개월이 겹칩니다. 단기 할증 적용 개월은 혜택 최소 계약 개월(${Number(benefitMinMonths)})보다 작게 정하세요.`;
  }
  return null;
}

/** 판매 조건 새 판 폼. `earliest` 는 내일(KST)이다. */
export const pricingPolicyFormSchema = (earliest: string) =>
  z
    .object({
      effectiveFrom: effectiveFromText(earliest),
      plans: z.object({ MONTHLY: planRuleSchema, LUMP_SUM: planRuleSchema }),
      shortTermSurchargeMonthly: wholeText,
      shortTermMaxMonths: wholeInRange(0, PRICING_LIMITS.shortTermMaxMonths),
      benefitMinMonths: wholeInRange(1, PRICING_LIMITS.benefitMonths),
      benefitMaxMonths: wholeInRange(1, PRICING_LIMITS.benefitMonths),
      freeDesignChangesPerYear: wholeInRange(0, PRICING_LIMITS.freeDesignChangesPerYear),
      terminationNoticeDays: wholeInRange(0, PRICING_LIMITS.terminationNoticeDays),
      billingMonthsAfterTermination: wholeInRange(0, PRICING_LIMITS.billingMonthsAfterTermination),
    })
    .superRefine((values, ctx) => {
      if (
        isWholeText(values.benefitMinMonths) &&
        isWholeText(values.benefitMaxMonths) &&
        Number(values.benefitMaxMonths) < Number(values.benefitMinMonths)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['benefitMaxMonths'],
          message: '혜택 최대 개월은 최소 개월보다 작을 수 없습니다.',
        });
      }
      const issue = surchargeOverlapIssue(values);
      if (issue) ctx.addIssue({ code: 'custom', path: ['shortTermMaxMonths'], message: issue });
    });

export type PricingPolicyFormValues = z.input<ReturnType<typeof pricingPolicyFormSchema>>;

const emptyPlan = () => ({ bonusMonths: '0', discountTiers: [{ minPaidStops: '1', discountRate: '0' }] });

/**
 * 새 판 폼의 처음 값. 지금 판(`base`)이 있으면 그 값을 채워 바꿀 곳만 고치게 하고, 적용 시작일은 비운다.
 * 판이 없으면 모두 0과 "1개부터 0%" 구간 하나로 시작한다(실제 조건은 관리자가 입력한다).
 */
export function pricingPolicyFormDefaults(base?: PricingPolicy | null): PricingPolicyFormValues {
  if (!base) {
    return {
      effectiveFrom: '',
      plans: { MONTHLY: emptyPlan(), LUMP_SUM: emptyPlan() },
      shortTermSurchargeMonthly: '0',
      shortTermMaxMonths: '0',
      benefitMinMonths: '1',
      benefitMaxMonths: '1',
      freeDesignChangesPerYear: '0',
      terminationNoticeDays: '0',
      billingMonthsAfterTermination: '0',
    };
  }
  const plan = (key: PaymentPlan) => {
    const rule = base.planRules[key];
    return {
      bonusMonths: String(rule.bonusMonths),
      discountTiers: rule.discountTiers.length
        ? rule.discountTiers.map((tier) => ({
            minPaidStops: String(tier.minPaidStops),
            discountRate: String(tier.discountRate),
          }))
        : emptyPlan().discountTiers,
    };
  };
  return {
    effectiveFrom: '',
    plans: { MONTHLY: plan('MONTHLY'), LUMP_SUM: plan('LUMP_SUM') },
    shortTermSurchargeMonthly: String(base.shortTermSurchargeMonthly),
    shortTermMaxMonths: String(base.shortTermMaxMonths),
    benefitMinMonths: String(base.benefitMinMonths),
    benefitMaxMonths: String(base.benefitMaxMonths),
    freeDesignChangesPerYear: String(base.freeDesignChangesPerYear),
    terminationNoticeDays: String(base.terminationNoticeDays),
    billingMonthsAfterTermination: String(base.billingMonthsAfterTermination),
  };
}

/** 검증을 통과한 폼 값을 요청 입력으로 바꾼다. */
export function toPricingPolicyInput(values: PricingPolicyFormValues): PricingPolicyInput {
  const plan = (key: PaymentPlan) => ({
    paymentPlan: key,
    bonusMonths: Number(values.plans[key].bonusMonths),
    discountTiers: values.plans[key].discountTiers.map((tier) => ({
      minPaidStops: Number(tier.minPaidStops),
      discountRate: Number(tier.discountRate),
    })),
  });
  return {
    effectiveFrom: values.effectiveFrom,
    shortTermSurchargeMonthly: Number(values.shortTermSurchargeMonthly),
    shortTermMaxMonths: Number(values.shortTermMaxMonths),
    benefitMinMonths: Number(values.benefitMinMonths),
    benefitMaxMonths: Number(values.benefitMaxMonths),
    freeDesignChangesPerYear: Number(values.freeDesignChangesPerYear),
    terminationNoticeDays: Number(values.terminationNoticeDays),
    billingMonthsAfterTermination: Number(values.billingMonthsAfterTermination),
    planRules: { MONTHLY: plan('MONTHLY'), LUMP_SUM: plan('LUMP_SUM') },
  };
}

// ─── 대행사 ──────────────────────────────────────────────────────────────────

const agencyName = z
  .string()
  .trim()
  .min(1, '대행사 이름을 입력하세요.')
  .max(AGENCY_NAME_MAX_LENGTH, `대행사 이름은 ${AGENCY_NAME_MAX_LENGTH}자 이하로 입력하세요.`);

export const salesAgencyCreateSchema = z.object({ name: agencyName });

export const salesAgencyUpdateSchema = z.object({
  name: agencyName,
  status: z.enum(AGENCY_STATUS_VALUES, { message: '상태를 선택하세요.' }),
});

export type SalesAgencyCreateFormValues = z.input<typeof salesAgencyCreateSchema>;
export type SalesAgencyUpdateFormValues = z.input<typeof salesAgencyUpdateSchema>;

// ─── 판매자 유형 기간 ─────────────────────────────────────────────────────────

/**
 * 판매자 유형 새 기간 폼. 시작일은 `earliest`(이번 달 1일, KST) 이후이고, 마지막 기간의 시작일(끝난 기간이면
 * 종료일)보다 늦어야 한다. 마지막 기간이 열려 있으면 백엔드가 그 종료일을 새 시작일 전날로 채운다.
 */
export const sellerTypeFormSchema = (
  earliest: string,
  latest: Pick<SellerTypePeriod, 'effectiveFrom' | 'effectiveTo'> | null,
) =>
  z.object({
    sellerType: z.enum(SELLER_TYPE_VALUES, { message: '판매자 유형을 선택하세요.' }),
    effectiveFrom: z.string().superRefine((value, ctx) => {
      const message =
        effectiveFromIssue(value, earliest) ??
        (latest && value <= latest.effectiveFrom
          ? `새 기간은 마지막 기간의 시작일(${latest.effectiveFrom})보다 늦게 시작해야 합니다.`
          : latest?.effectiveTo && value <= latest.effectiveTo
            ? `새 기간은 마지막 기간의 종료일(${latest.effectiveTo})보다 늦게 시작해야 합니다.`
            : null);
      if (message) ctx.addIssue({ code: 'custom', message });
    }),
    reason: reasonText,
  });

export type SellerTypeFormValues = z.input<ReturnType<typeof sellerTypeFormSchema>>;

export const toSellerTypePeriodInput = (values: SellerTypeFormValues): SellerTypePeriodInput => ({
  sellerType: values.sellerType,
  effectiveFrom: values.effectiveFrom,
  reason: optionalReason(values.reason),
});

// ─── 수수료 요율표 ────────────────────────────────────────────────────────────

/** 유형별 요율표 새 판 폼. `earliest` 는 이번 달 1일(KST)이다. 급여형만 낮은 요율 구간 칸을 받는다. */
export const commissionRateTableFormSchema = (earliest: string) =>
  z
    .object({
      sellerType: z.enum(SELLER_TYPE_VALUES, { message: '판매자 유형을 선택하세요.' }),
      effectiveFrom: effectiveFromText(earliest),
      baseRate: rateText,
      premiumRate: rateText,
      lowTierCount: z.string(),
      lowTierRate: z.string(),
      premiumCountsTowardTier: z.boolean(),
      reason: reasonText,
    })
    .superRefine((values, ctx) => {
      if (values.sellerType !== 'SALARIED') return;
      if (!isWholeInRange(values.lowTierCount, 0, LOW_TIER_COUNT_MAX)) {
        ctx.addIssue({ code: 'custom', path: ['lowTierCount'], message: rangeMessage(0, LOW_TIER_COUNT_MAX) });
      }
      if (!isRateText(values.lowTierRate)) {
        ctx.addIssue({ code: 'custom', path: ['lowTierRate'], message: RATE_MESSAGE });
      }
    });

export type CommissionRateTableFormValues = z.input<ReturnType<typeof commissionRateTableFormSchema>>;

/** 요율표 새 판 폼의 처음 값. 같은 유형의 가장 최근 판이 있으면 그 값을 채운다. */
export function commissionRateTableFormDefaults(
  sellerType: SellerType,
  base?: CommissionRateTable | null,
): CommissionRateTableFormValues {
  return {
    sellerType,
    effectiveFrom: '',
    baseRate: base ? String(base.baseRate) : '',
    premiumRate: base ? String(base.premiumRate) : '',
    lowTierCount: base?.lowTierCount != null ? String(base.lowTierCount) : '',
    lowTierRate: base?.lowTierRate != null ? String(base.lowTierRate) : '',
    premiumCountsTowardTier: base?.premiumCountsTowardTier ?? false,
    reason: '',
  };
}

/** 인센티브형은 구간 칸을 보내지 않는다(백엔드가 값이 있으면 거절한다). */
export function toCommissionRateTableInput(values: CommissionRateTableFormValues): CommissionRateTableInput {
  const salaried = values.sellerType === 'SALARIED';
  return {
    sellerType: values.sellerType,
    effectiveFrom: values.effectiveFrom,
    baseRate: Number(values.baseRate),
    premiumRate: Number(values.premiumRate),
    lowTierCount: salaried ? Number(values.lowTierCount) : null,
    lowTierRate: salaried ? Number(values.lowTierRate) : null,
    premiumCountsTowardTier: salaried ? values.premiumCountsTowardTier : null,
    reason: optionalReason(values.reason),
  };
}

// ─── 할증 자치구 ──────────────────────────────────────────────────────────────

export interface PremiumDistrictText {
  sidoCode: string;
  sigunguCode: string;
}

/**
 * 할증 자치구 목록 새 판 폼. `earliest` 는 이번 달 1일(KST)이다. 목록은 비워도 된다(그날부터 할증 자치구 없음).
 * 줄마다 시/도와 자치구를 모두 채우고, 같은 자치구를 두 번 넣지 않는다.
 */
export const premiumDistrictFormSchema = (earliest: string) =>
  z
    .object({
      effectiveFrom: effectiveFromText(earliest),
      districts: z
        .array(z.object({ sidoCode: z.string(), sigunguCode: z.string() }))
        .max(PREMIUM_DISTRICT_MAX_COUNT, `할증 자치구는 ${PREMIUM_DISTRICT_MAX_COUNT}개까지 입력할 수 있습니다.`),
      reason: reasonText,
    })
    .superRefine((values, ctx) => {
      const seen = new Set<string>();
      values.districts.forEach((district, index) => {
        const sido = district.sidoCode.trim();
        const sigungu = district.sigunguCode.trim();
        for (const [field, value, label] of [
          ['sidoCode', sido, '시/도'],
          ['sigunguCode', sigungu, '자치구'],
        ] as const) {
          if (!value) {
            ctx.addIssue({ code: 'custom', path: ['districts', index, field], message: `${label}를 입력하세요.` });
          } else if (value.length > DISTRICT_CODE_MAX_LENGTH) {
            ctx.addIssue({
              code: 'custom',
              path: ['districts', index, field],
              message: `${label}는 ${DISTRICT_CODE_MAX_LENGTH}자 이하로 입력하세요.`,
            });
          }
        }
        const key = `${sido}\u0000${sigungu}`;
        if (sido && sigungu && seen.has(key)) {
          ctx.addIssue({ code: 'custom', path: ['districts', index, 'sigunguCode'], message: '같은 자치구가 위에 있습니다.' });
        }
        seen.add(key);
      });
    });

export type PremiumDistrictFormValues = z.input<ReturnType<typeof premiumDistrictFormSchema>>;

/** 할증 자치구 새 판 폼의 처음 값. 가장 최근 판의 목록을 채운다. */
export const premiumDistrictFormDefaults = (base?: PremiumDistrictVersion | null): PremiumDistrictFormValues => ({
  effectiveFrom: '',
  districts: base?.districts.length
    ? base.districts.map((district) => ({ sidoCode: district.sidoCode, sigunguCode: district.sigunguCode }))
    : [{ sidoCode: '', sigunguCode: '' }],
  reason: '',
});

export const toPremiumDistrictVersionInput = (values: PremiumDistrictFormValues): PremiumDistrictVersionInput => ({
  effectiveFrom: values.effectiveFrom,
  districts: values.districts.map((district) => ({
    sidoCode: district.sidoCode.trim(),
    sigunguCode: district.sigunguCode.trim(),
  })),
  reason: optionalReason(values.reason),
});

// ─── 대행사 요율 ──────────────────────────────────────────────────────────────

/** 대행사 요율 새 판 폼. `earliest` 는 이번 달 1일(KST)이다. */
export const salesAgencyRateFormSchema = (earliest: string) =>
  z.object({
    rate: rateText,
    effectiveFrom: effectiveFromText(earliest),
    reason: reasonText,
  });

export type SalesAgencyRateFormValues = z.input<ReturnType<typeof salesAgencyRateFormSchema>>;

export const toSalesAgencyRateInput = (values: SalesAgencyRateFormValues): SalesAgencyRateInput => ({
  rate: Number(values.rate),
  effectiveFrom: values.effectiveFrom,
  reason: optionalReason(values.reason),
});
