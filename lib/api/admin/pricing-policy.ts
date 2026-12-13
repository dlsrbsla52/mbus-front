import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import type { ApiResponse } from '../types';
import {
  PAYMENT_PLANS,
  requireList,
  toPricingPolicy,
  type PricingPolicy,
  type PricingPolicyBody,
  type PricingPolicyInput,
  type PricingPolicyRaw,
} from '../sales-model';

const BASE_PATH = '/api/v1/admin/contract/pricing-policies';

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/** 새 판 요청 본문(iam `CreateContractPricingPolicyRequest`). 응답 원형과 같은 이름을 쓴다. */
const toRequestBody = (input: PricingPolicyInput): PricingPolicyBody => ({
  effectiveFrom: toApiLocalDate(input.effectiveFrom),
  shortTermSurchargeMonthly: input.shortTermSurchargeMonthly,
  shortTermMaxMonths: input.shortTermMaxMonths,
  benefitMinMonths: input.benefitMinMonths,
  benefitMaxMonths: input.benefitMaxMonths,
  freeDesignChangesPerYear: input.freeDesignChangesPerYear,
  terminationNoticeDays: input.terminationNoticeDays,
  billingMonthsAfterTermination: input.billingMonthsAfterTermination,
  plans: PAYMENT_PLANS.map((plan) => ({
    paymentPlan: plan,
    bonusMonths: input.planRules[plan].bonusMonths,
    discountTiers: input.planRules[plan].discountTiers.map((tier) => ({
      minPaidStops: tier.minPaidStops,
      discountRate: tier.discountRate,
    })),
  })),
});

/**
 * 판매 조건 판 관리. 백엔드 reservation 의 판매 조건을 iam 관리자 API로 다룬다.
 * `ADMIN_MASTER` + `MANAGE` 전용. 적용 시작일은 내일 이후만 받고, 시작한 판은 고치거나 지울 수 없다.
 */
export const AdminPricingPolicyService = {
  /** `GET /api/v1/admin/contract/pricing-policies` — 전체 판 목록. */
  list: (): Promise<PricingPolicy[]> =>
    unwrap<PricingPolicyRaw[]>(api.get(BASE_PATH)).then((list) => requireList(list, '할인·계약 조건').map(toPricingPolicy)),

  /** `POST /api/v1/admin/contract/pricing-policies` — 새 판 등록. */
  create: (input: PricingPolicyInput) => unwrap<unknown>(api.post(BASE_PATH, toRequestBody(input))),

  /** `DELETE /api/v1/admin/contract/pricing-policies/{id}` — 시작 전 판 삭제. */
  remove: (id: string) => unwrap<null>(api.delete(`${BASE_PATH}/${encodeURIComponent(id)}`)),
};
