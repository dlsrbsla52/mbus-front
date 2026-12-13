import * as z from 'zod';
import { addDaysToLocalDate, isValidLocalDate } from '../api/date-serializer';
import { SALES_AGENCY_STATUSES, SELLER_TYPES } from '../api/sales-model';
import type {
  CommissionPolicyVersionsInput,
  CommissionRateTable,
  PaymentPlan,
  PolicyArea,
  PremiumDistrictVersion,
  PricingPolicy,
  PricingPolicyInput,
  SalesAgencyRateInput,
  SellerTypePeriod,
  SellerTypePeriodInput,
} from '../api/sales-model';
import { isRegionPair } from '../api/region-model';

/**
 * 판매 정책 관리 화면의 폼 검증과 적용 시작일 규칙.
 *
 * 입력칸 값은 문자열로 받아 여기서 형식을 확인하고, 스키마 끝의 `.transform()` 이 요청 입력(숫자, 빈 사유는 `null`)으로
 * 바꾼다. 화면은 `useForm<z.input<…>, unknown, z.output<…>>` 로 받아 검증을 통과한 요청 입력만 `handleSubmit` 에서 받는다.
 * 숫자 칸을 `valueAsNumber` 로 받으면 빈칸이 NaN 이 되고 소수 자릿수를 확인할 수 없어서 문자열로 받는다.
 * 값의 범위는 백엔드 검증과 맞춘다.
 *
 * 적용 시작일의 하한·안내 문구·판매자 유형 취소 조건은 이 파일의 함수 하나에서 정한다. 화면은 오늘(KST,
 * `lib/api/date-serializer.ts` 의 `kstToday`)만 넘기고, 돌려받은 날짜와 문구를 날짜 칸 `min`·안내·설명에 그대로 쓴다.
 * 스키마 팩토리도 같은 함수를 써서 달력에서 고를 수 있는 날짜와 검증이 받는 날짜가 어긋나지 않는다.
 */

// ─── 값 형식 ──────────────────────────────────────────────────────────────────

const RATE_PATTERN = /^\d{1,3}(\.\d{1,2})?$/;
const WHOLE_PATTERN = /^\d{1,9}$/;

export const RATE_MESSAGE = '0~100 사이 숫자로, 소수 둘째 자리까지 입력하세요.';
export const WHOLE_MESSAGE = '0 이상의 정수를 입력하세요.';
export const REASON_MAX_LENGTH = 500;
export const AGENCY_NAME_MAX_LENGTH = 100;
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

/** 날짜 칸 확인. 비었거나 달력에 없는 날짜면 문구를, 문제가 없으면 `null` 을 돌려준다. */
export function localDateIssue(value: string): string | null {
  if (!value) return '적용 시작일을 입력하세요.';
  if (!isValidLocalDate(value)) return '날짜를 YYYY-MM-DD 형식으로 입력하세요.';
  return null;
}

// ─── 적용 시작일 하한 ─────────────────────────────────────────────────────────

/** 적용 시작일을 받는 판·기간의 종류. 종류마다 하한 규칙이 다르다. */
export type EffectiveFromKind =
  | 'PRICING_POLICY'
  | 'SELLER_TYPE'
  | 'COMMISSION_RATE_TABLE'
  | 'PREMIUM_DISTRICT'
  | 'AGENCY_RATE';

type EarliestRule = 'TOMORROW' | 'MONTH_START';

/**
 * 종류별 하한 규칙(백엔드와 같다).
 * - 내일: 판매 조건. 시작한 판은 고치거나 지울 수 없어 오늘 시작하는 판도 받지 않는다(400 `C0022`).
 * - 이번 달 1일: 판매자 유형·요율표·할증 자치구·대행사 요율. 요율은 판매월이 끝난 뒤 정산할 때 고정되므로
 *   이번 달 안의 지난 날짜는 받고 지난달 이전은 받지 않는다(iam `SalesCalendar.earliestEffectiveFrom`, 400 `A0040`).
 */
const EARLIEST_RULE: Record<EffectiveFromKind, EarliestRule> = {
  PRICING_POLICY: 'TOMORROW',
  SELLER_TYPE: 'MONTH_START',
  COMMISSION_RATE_TABLE: 'MONTH_START',
  PREMIUM_DISTRICT: 'MONTH_START',
  AGENCY_RATE: 'MONTH_START',
};

const EARLIEST_RULE_LABEL: Record<EarliestRule, string> = {
  TOMORROW: '내일',
  MONTH_START: '이번 달 1일',
};

/** 종류별 적용 시작일 하한(YYYY-MM-DD, 그날 포함). `today` 는 오늘(KST)이다. */
export function earliestEffectiveFrom(kind: EffectiveFromKind, today: string): string {
  return EARLIEST_RULE[kind] === 'TOMORROW' ? addDaysToLocalDate(today, 1) : `${today.slice(0, 7)}-01`;
}

/** 화면 설명에 쓰는 하한 규칙. `내일(한국 날짜) 이후` 처럼 날짜 없이 규칙만 말한다. */
export const effectiveFromRuleText = (kind: EffectiveFromKind): string =>
  `${EARLIEST_RULE_LABEL[EARLIEST_RULE[kind]]}(한국 날짜) 이후`;

/** 판매자 유형의 마지막 기간. 새 기간은 이 기간의 시작일(끝난 기간이면 종료일)보다 늦게 시작해야 한다. */
export type LatestSellerTypePeriod = Pick<SellerTypePeriod, 'effectiveFrom' | 'effectiveTo'> | null;

interface EffectiveFromBound {
  /** 고를 수 있는 가장 이른 날(그날 포함). 날짜 칸 `min`. */
  date: string;
  /** 하한보다 이른 날을 거절하는 문구. */
  message: string;
  /** 날짜 칸 안내 문구. */
  hint: string;
}

function effectiveFromBound(
  kind: EffectiveFromKind,
  today: string,
  latest: LatestSellerTypePeriod = null,
): EffectiveFromBound {
  const base = earliestEffectiveFrom(kind, today);
  if (kind === 'SELLER_TYPE' && latest) {
    // 끝난 기간이면 종료일, 이어지는 기간이면 시작일보다 뒤여야 한다(백엔드 409 `A0038`).
    const boundary = latest.effectiveTo ?? latest.effectiveFrom;
    const afterLast = addDaysToLocalDate(boundary, 1);
    if (afterLast > base) {
      const what = latest.effectiveTo ? `종료일(${boundary})` : `시작일(${boundary})`;
      return {
        date: afterLast,
        message: `새 유형은 마지막 유형의 ${what}보다 늦게 시작해야 합니다.`,
        hint: `마지막 유형의 ${what}보다 뒤인 ${afterLast}부터 선택할 수 있습니다.`,
      };
    }
  }
  const label = EARLIEST_RULE_LABEL[EARLIEST_RULE[kind]];
  // 판매 조건은 시작한 판을 고칠 수 없음을, 이번 달 1일 규칙은 지난 날짜를 고를 수 있음을 덧붙인다.
  const note =
    kind === 'PRICING_POLICY'
      ? ' 시작일이 지나면 고치거나 지울 수 없습니다.'
      : base < today
        ? ' 오늘보다 이른 날을 선택하면 그날부터의 판매분에 적용됩니다.'
        : '';
  return {
    date: base,
    message: `적용 시작일은 ${base}(${label}) 이후로 정하세요.`,
    hint: `${base}(${label})부터 선택할 수 있습니다.${note}`,
  };
}

/**
 * 판매자 유형 새 기간의 시작일 하한. 이번 달 1일과 마지막 기간 다음 날(끝난 기간이면 종료일 다음 날) 중 늦은 날이다.
 * 날짜 칸 `min` 과 `sellerTypeFormSchema` 가 같은 값을 쓴다.
 */
export const sellerTypeEarliest = (today: string, latest: LatestSellerTypePeriod): string =>
  effectiveFromBound('SELLER_TYPE', today, latest).date;

/** 적용 시작일 칸 안내 문구. 판매자 유형은 마지막 기간(`latest`)을 넘긴다. */
export const effectiveFromHint = (
  kind: EffectiveFromKind,
  today: string,
  latest: LatestSellerTypePeriod = null,
): string => effectiveFromBound(kind, today, latest).hint;

/**
 * 적용 시작일 확인. 비었거나 달력에 없거나 하한보다 이르면 문구를, 문제가 없으면 `null` 을 돌려준다.
 * 판매자 유형은 마지막 기간(`latest`)을 넘긴다.
 */
export function effectiveFromIssue(
  kind: EffectiveFromKind,
  value: string,
  today: string,
  latest: LatestSellerTypePeriod = null,
): string | null {
  const dateIssue = localDateIssue(value);
  if (dateIssue) return dateIssue;
  const bound = effectiveFromBound(kind, today, latest);
  return value < bound.date ? bound.message : null;
}

const rangeMessage = (min: number, max: number) => `${min}~${max} 사이의 정수를 입력하세요.`;

// 빈칸이면 "입력하세요" 하나만 알린다(`abort`: 뒤의 형식 확인을 건너뛴다).
const rateText = z.string().trim().min(1, { message: '비율을 입력하세요.', abort: true }).refine(isRateText, RATE_MESSAGE);
const wholeText = z.string().trim().min(1, { message: '값을 입력하세요.', abort: true }).refine(isWholeText, WHOLE_MESSAGE);
const wholeInRange = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, { message: '값을 입력하세요.', abort: true })
    .refine((value) => isWholeInRange(value, min, max), rangeMessage(min, max));

const effectiveFromText = (kind: EffectiveFromKind, today: string, latest: LatestSellerTypePeriod = null) =>
  z.string().superRefine((value, ctx) => {
    const message = effectiveFromIssue(kind, value, today, latest);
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
    return `단기 계약 기준과 할인·보너스 적용 기간이 겹칩니다. 단기 계약 기준은 할인·보너스 적용 기간(최소) ${Number(benefitMinMonths)}개월보다 작게 정하세요.`;
  }
  return null;
}

/** 판매 조건 새 판 폼. `today` 는 오늘(KST)이고, 시작일 하한은 `earliestEffectiveFrom('PRICING_POLICY', today)` 다. */
export const pricingPolicyFormSchema = (today: string) =>
  z
    .object({
      effectiveFrom: effectiveFromText('PRICING_POLICY', today),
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
          message: '할인·보너스 적용 기간의 최대는 최소보다 작을 수 없습니다.',
        });
      }
      const issue = surchargeOverlapIssue(values);
      if (issue) ctx.addIssue({ code: 'custom', path: ['shortTermMaxMonths'], message: issue });
    })
    .transform((values): PricingPolicyInput => {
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
    });

/** 판매 조건 폼 입력칸 값(문자열). */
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

// ─── 대행사 ──────────────────────────────────────────────────────────────────

const agencyName = z
  .string()
  .trim()
  .min(1, '대행사 이름을 입력하세요.')
  .max(AGENCY_NAME_MAX_LENGTH, `대행사 이름은 ${AGENCY_NAME_MAX_LENGTH}자 이하로 입력하세요.`);

export const salesAgencyCreateSchema = z.object({ name: agencyName });

export const salesAgencyUpdateSchema = z.object({
  name: agencyName,
  status: z.enum(SALES_AGENCY_STATUSES, { message: '상태를 선택하세요.' }),
});

export type SalesAgencyCreateFormValues = z.input<typeof salesAgencyCreateSchema>;
export type SalesAgencyUpdateFormValues = z.input<typeof salesAgencyUpdateSchema>;

// ─── 판매자 유형 기간 ─────────────────────────────────────────────────────────

/**
 * 판매자 유형 새 기간 폼. 시작일은 {@link sellerTypeEarliest}(이번 달 1일과 마지막 기간 다음 날 중 늦은 날) 이후다.
 * 마지막 기간이 열려 있으면 백엔드가 그 종료일을 새 시작일 전날로 채운다.
 */
export const sellerTypeFormSchema = (today: string, latest: LatestSellerTypePeriod) =>
  z
    .object({
      sellerType: z.enum(SELLER_TYPES, { message: '영업사원 유형을 선택하세요.' }),
      effectiveFrom: effectiveFromText('SELLER_TYPE', today, latest),
      reason: reasonText,
    })
    .transform(
      (values): SellerTypePeriodInput => ({
        sellerType: values.sellerType,
        effectiveFrom: values.effectiveFrom,
        reason: optionalReason(values.reason),
      }),
    );

/** 판매자 유형 폼 입력칸 값. */
export type SellerTypeFormValues = z.input<ReturnType<typeof sellerTypeFormSchema>>;

/**
 * 판매자 목록 아래에 두는 취소 조건 설명. 취소할 수 있는 기간은 백엔드가 판매자마다 정해 준다(`cancellablePeriodId`,
 * 취소 API와 같은 판정: 마지막 기간이고 시작일이 이번 달 1일 이후).
 */
export const sellerTypeCancelRule = (today: string): string =>
  `마지막 유형 변경만, 시작일이 ${earliestEffectiveFrom('SELLER_TYPE', today)}(${EARLIEST_RULE_LABEL[EARLIEST_RULE.SELLER_TYPE]}) 이후일 때 취소할 수 있습니다. ` +
  '바로 앞 유형이 있으면 다시 이어집니다.';

// ─── 요율 판 묶음(요율표·할증 자치구) ─────────────────────────────────────────

/** 비율 칸 확인. 문제가 없으면 `null`. */
export function rateIssue(value: string): string | null {
  if (!value.trim()) return '비율을 입력하세요.';
  return isRateText(value) ? null : RATE_MESSAGE;
}

/** `min`~`max` 정수 칸 확인. 문제가 없으면 `null`. */
export function wholeRangeIssue(value: string, min: number, max: number): string | null {
  if (!value.trim()) return '값을 입력하세요.';
  return isWholeInRange(value, min, max) ? null : rangeMessage(min, max);
}

export interface PremiumDistrictText {
  sidoCode: string;
  sigunguCode: string;
}

export interface PremiumDistrictIssue {
  index: number;
  field: keyof PremiumDistrictText;
  message: string;
}

/**
 * 할증 자치구 편집 표 확인. 줄마다 시도와 시군구를 고르고, 둘은 기준 데이터의 짝이어야 하며(시군구 앞 2자리 = 시도,
 * 예전에 자유 문자열로 저장한 값은 다시 고르게 한다, 백엔드 A0048), 같은 시군구를 두 번 넣지 않는다(백엔드 A0043).
 * 목록을 비우는 것은 받는다(그날부터 할증 자치구 없음).
 */
export function premiumDistrictIssues(districts: readonly PremiumDistrictText[]): PremiumDistrictIssue[] {
  const issues: PremiumDistrictIssue[] = [];
  const seen = new Set<string>();
  districts.forEach((district, index) => {
    const sido = district.sidoCode.trim();
    const sigungu = district.sigunguCode.trim();
    if (!sido) issues.push({ index, field: 'sidoCode', message: '시/도를 선택하세요.' });
    if (!sigungu) {
      issues.push({ index, field: 'sigunguCode', message: '시군구를 선택하세요.' });
    } else if (sido && !isRegionPair(sido, sigungu)) {
      issues.push({ index, field: 'sigunguCode', message: '지역 목록에 없는 값입니다. 시/도와 시군구를 다시 선택하세요.' });
    } else if (seen.has(sigungu)) {
      issues.push({ index, field: 'sigunguCode', message: '같은 시군구가 위에 있습니다.' });
    }
    if (sigungu) seen.add(sigungu);
  });
  return issues;
}

export const NO_POLICY_AREA_MESSAGE = '변경할 항목을 하나 이상 선택하세요.';

const rateArea = z.object({ enabled: z.boolean(), baseRate: z.string(), premiumRate: z.string() });

/**
 * 요율 판 묶음 폼. 공통 시작일·사유와 영역 셋(인센티브형 요율표, 급여형 요율표, 할증 자치구). 켠 영역만 확인하고
 * 보낸다. 아무 영역도 켜지 않으면 `areas` 경로로 거절한다(백엔드 A0047을 화면에서 먼저 막는다).
 * 출력은 요청 입력(`CommissionPolicyVersionsInput`)이고 끈 영역은 `null` 이다.
 */
export const commissionPolicyFormSchema = (today: string) =>
  z
    .object({
      effectiveFrom: effectiveFromText('COMMISSION_RATE_TABLE', today),
      reason: reasonText,
      incentive: rateArea,
      salaried: rateArea.extend({
        lowTierCount: z.string(),
        lowTierRate: z.string(),
        premiumCountsTowardTier: z.boolean(),
      }),
      premiumDistricts: z.object({
        enabled: z.boolean(),
        districts: z.array(z.object({ sidoCode: z.string(), sigunguCode: z.string() })),
      }),
    })
    .superRefine((values, ctx) => {
      const issue = (path: (string | number)[], message: string | null) => {
        if (message) ctx.addIssue({ code: 'custom', path, message });
      };
      const { incentive, salaried, premiumDistricts } = values;
      if (!incentive.enabled && !salaried.enabled && !premiumDistricts.enabled) issue(['areas'], NO_POLICY_AREA_MESSAGE);
      if (incentive.enabled) {
        issue(['incentive', 'baseRate'], rateIssue(incentive.baseRate));
        issue(['incentive', 'premiumRate'], rateIssue(incentive.premiumRate));
      }
      if (salaried.enabled) {
        issue(['salaried', 'lowTierCount'], wholeRangeIssue(salaried.lowTierCount, 0, LOW_TIER_COUNT_MAX));
        issue(['salaried', 'lowTierRate'], rateIssue(salaried.lowTierRate));
        issue(['salaried', 'baseRate'], rateIssue(salaried.baseRate));
        issue(['salaried', 'premiumRate'], rateIssue(salaried.premiumRate));
      }
      if (premiumDistricts.enabled) {
        if (premiumDistricts.districts.length > PREMIUM_DISTRICT_MAX_COUNT) {
          issue(['premiumDistricts', 'districts'], `우대 지역은 ${PREMIUM_DISTRICT_MAX_COUNT}곳까지 넣을 수 있습니다.`);
        }
        for (const { index, field, message } of premiumDistrictIssues(premiumDistricts.districts)) {
          issue(['premiumDistricts', 'districts', index, field], message);
        }
      }
    })
    .transform(
      (values): CommissionPolicyVersionsInput => ({
        effectiveFrom: values.effectiveFrom,
        reason: optionalReason(values.reason),
        incentive: values.incentive.enabled
          ? { baseRate: Number(values.incentive.baseRate), premiumRate: Number(values.incentive.premiumRate) }
          : null,
        salaried: values.salaried.enabled
          ? {
              baseRate: Number(values.salaried.baseRate),
              premiumRate: Number(values.salaried.premiumRate),
              lowTierCount: Number(values.salaried.lowTierCount),
              lowTierRate: Number(values.salaried.lowTierRate),
              premiumCountsTowardTier: values.salaried.premiumCountsTowardTier,
            }
          : null,
        premiumDistricts: values.premiumDistricts.enabled
          ? values.premiumDistricts.districts.map((district) => ({
              sidoCode: district.sidoCode.trim(),
              sigunguCode: district.sigunguCode.trim(),
            }))
          : null,
      }),
    );

/** 요율 판 묶음 폼 입력칸 값. */
export type CommissionPolicyFormValues = z.input<ReturnType<typeof commissionPolicyFormSchema>>;

/** 영역마다 미리 채울 기준 판(같은 유형의 가장 최근 판). */
export interface CommissionPolicyBases {
  incentive: CommissionRateTable | null;
  salaried: CommissionRateTable | null;
  premiumDistricts: PremiumDistrictVersion | null;
}

/**
 * 묶음 폼의 처음 값. 영역마다 가장 최근 판의 값을 채우고 `enabled` 에 넣은 영역만 켠다.
 * 할증 자치구 판이 없으면 빈 줄 하나로 시작한다(비운 목록은 "할증 자치구 없음"이라 일부러 비워야 한다).
 */
export function commissionPolicyFormDefaults(
  bases: CommissionPolicyBases,
  enabled: readonly PolicyArea[],
): CommissionPolicyFormValues {
  const rate = (table: CommissionRateTable | null) => ({
    baseRate: table ? String(table.baseRate) : '',
    premiumRate: table ? String(table.premiumRate) : '',
  });
  const salaried = bases.salaried?.sellerType === 'SALARIED' ? bases.salaried : null;
  const districts = bases.premiumDistricts?.districts ?? [];
  return {
    effectiveFrom: '',
    reason: '',
    incentive: { enabled: enabled.includes('incentive'), ...rate(bases.incentive) },
    salaried: {
      enabled: enabled.includes('salaried'),
      ...rate(salaried),
      lowTierCount: salaried ? String(salaried.lowTierCount) : '',
      lowTierRate: salaried ? String(salaried.lowTierRate) : '',
      premiumCountsTowardTier: salaried?.premiumCountsTowardTier ?? false,
    },
    premiumDistricts: {
      enabled: enabled.includes('premiumDistricts'),
      districts: bases.premiumDistricts
        ? districts.map((district) => ({ sidoCode: district.sidoCode, sigunguCode: district.sigunguCode }))
        : [{ sidoCode: '', sigunguCode: '' }],
    },
  };
}

// ─── 대행사 요율 ──────────────────────────────────────────────────────────────

/** 대행사 요율 새 판 폼. `today` 는 오늘(KST)이다. */
export const salesAgencyRateFormSchema = (today: string) =>
  z
    .object({
      rate: rateText,
      effectiveFrom: effectiveFromText('AGENCY_RATE', today),
      reason: reasonText,
    })
    .transform(
      (values): SalesAgencyRateInput => ({
        rate: Number(values.rate),
        effectiveFrom: values.effectiveFrom,
        reason: optionalReason(values.reason),
      }),
    );

/** 대행사 요율 폼 입력칸 값. */
export type SalesAgencyRateFormValues = z.input<ReturnType<typeof salesAgencyRateFormSchema>>;

/** 대행사 요율 새 판 폼의 처음 값. 지금 요율이 있으면 채운다. */
export const salesAgencyRateFormDefaults = (base?: { rate: number } | null): SalesAgencyRateFormValues => ({
  rate: base ? String(base.rate) : '',
  effectiveFrom: '',
  reason: '',
});
