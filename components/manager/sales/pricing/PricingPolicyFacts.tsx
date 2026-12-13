import {
  PAYMENT_PLANS,
  PAYMENT_PLAN_LABEL,
  discountTierSummary,
  formatCount,
  formatMonthRange,
  formatRate,
  formatWon,
  type PricingPolicyValues,
} from '@/lib/api/sales-model';
import { FigureRow, NUMBER_CELL } from '../version/fields';

const surchargeText = (policy: PricingPolicyValues) =>
  policy.shortTermSurchargeMonthly === 0
    ? '없음'
    : `월 ${formatWon(policy.shortTermSurchargeMonthly)} · ${formatCount(policy.shortTermMaxMonths, '개월')} 이하`;

/** 판매 조건 판 한 줄 요약(타임라인·개요). 납부 방식별 할인 구간·보너스와 공통 조건. */
export function PricingPolicySummary({ policy }: { policy: PricingPolicyValues }) {
  return (
    <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
      {PAYMENT_PLANS.map((plan) => (
        <div key={plan} className="min-w-0">
          <p className="text-xs font-semibold text-brand-gray-500">{PAYMENT_PLAN_LABEL[plan]}</p>
          <p className="tabular-nums text-brand-black">{discountTierSummary(policy.planRules[plan].discountTiers)}</p>
          <p className="text-xs tabular-nums text-brand-gray-500">
            보너스 +{formatCount(policy.planRules[plan].bonusMonths, '개월')}
          </p>
        </div>
      ))}
      <div className="min-w-0">
        <p className="text-xs font-semibold text-brand-gray-500">공통 조건</p>
        <p className="tabular-nums text-brand-black">할인·보너스 적용 {formatMonthRange(policy.benefitMinMonths, policy.benefitMaxMonths)}</p>
        <p className="text-xs tabular-nums text-brand-gray-500">단기 계약 추가 요금 {surchargeText(policy)}</p>
      </div>
    </div>
  );
}

/** 판매 조건 판 전체 값(상세 드로어·개요). 할인 구간은 표로, 나머지는 이름-값 목록으로 보인다. */
export function PricingPolicyFacts({ policy }: { policy: PricingPolicyValues }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {PAYMENT_PLANS.map((plan) => (
          <section key={plan} className="rounded-lg border border-brand-gray-200 p-4" aria-label={`${PAYMENT_PLAN_LABEL[plan]} 조건`}>
            <h4 className="text-sm font-bold text-brand-black">{PAYMENT_PLAN_LABEL[plan]}</h4>
            <p className="mt-1 text-xs tabular-nums text-brand-gray-500">
              보너스 +{formatCount(policy.planRules[plan].bonusMonths, '개월')}
            </p>
            <table className="mt-3 w-full text-sm">
              <caption className="sr-only">{PAYMENT_PLAN_LABEL[plan]} 할인 구간</caption>
              <thead>
                <tr className="border-b border-brand-gray-200 text-xs text-brand-gray-500">
                  <th scope="col" className="py-1.5 text-left font-semibold">
                    유료 정류장 수
                  </th>
                  <th scope="col" className="py-1.5 text-right font-semibold">
                    할인율
                  </th>
                </tr>
              </thead>
              <tbody>
                {policy.planRules[plan].discountTiers.map((tier) => (
                  <tr key={tier.minPaidStops} className="border-b border-brand-gray-100 last:border-0">
                    <td className="py-1.5 tabular-nums">{formatCount(tier.minPaidStops, '개')} 이상</td>
                    <td className={`py-1.5 ${NUMBER_CELL}`}>{formatRate(tier.discountRate)}</td>
                  </tr>
                ))}
                {policy.planRules[plan].discountTiers.length === 0 && (
                  <tr>
                    <td colSpan={2} className="py-2 text-xs text-brand-gray-500">
                      할인 구간이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <dl className="grid grid-cols-1 gap-x-8 divide-y divide-brand-gray-100 sm:grid-cols-2 sm:divide-y-0">
        <FigureRow label="할인·보너스 적용 기간">{formatMonthRange(policy.benefitMinMonths, policy.benefitMaxMonths)}</FigureRow>
        <FigureRow label="단기 계약 추가 요금(월)">{formatWon(policy.shortTermSurchargeMonthly)}</FigureRow>
        <FigureRow label="단기 계약 기준">{formatCount(policy.shortTermMaxMonths, '개월')} 이하</FigureRow>
        <FigureRow label="연간 무료 시안 변경">{formatCount(policy.freeDesignChangesPerYear, '회')}</FigureRow>
        <FigureRow label="해지 통보">해지 희망일 {formatCount(policy.terminationNoticeDays, '일')} 전</FigureRow>
        <FigureRow label="해지 후 추가 청구 개월">{formatCount(policy.billingMonthsAfterTermination, '개월')}</FigureRow>
      </dl>
    </div>
  );
}
