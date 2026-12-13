'use client';

import { useState } from 'react';
import PageHeader from '@/components/common/PageHeader';
import FormField, { TextInput } from '@/components/common/FormField';
import { COMMISSION_RATE_EDIT, SALES_PRICING_NAV } from '@/constants/navigation';
import {
  useAgencyRateStatuses,
  useEffectivePolicy,
  usePremiumDistrictVersions,
  useRateTableVersions,
} from '@/hooks/manager/sales/useSalesPolicy';
import { useNavItemAccess } from '@/hooks/useNavItemAccess';
import { kstToday } from '@/lib/api/date-serializer';
import { secondaryButton } from '../shared';
import { AgencyRateOverview, PremiumDistrictOverview, PricingOverview, RateTableOverview } from './OverviewSections';

/**
 * 판매 정책 현황. 기준일(기본 오늘, KST)에 적용되는 판매 조건·두 유형의 요율표·할증 자치구·대행사 요율 현황과
 * 영역마다 적용 예정 판을 한 화면에 모은다. 영역마다 따로 불러오므로 한 영역이 실패해도 나머지는 보인다.
 * 판매 조건은 마스터 관리자만 볼 수 있어 다른 관리자에게는 그 영역을 그리지 않는다.
 */
export default function SalesOverview() {
  const today = kstToday();
  const [date, setDate] = useState(today);
  const canSeePricing = useNavItemAccess(SALES_PRICING_NAV);
  const canEditRates = useNavItemAccess(COMMISSION_RATE_EDIT);
  const effective = useEffectivePolicy(date, { pricing: canSeePricing });
  const rateTables = useRateTableVersions();
  const districts = usePremiumDistrictVersions();
  const agencyRates = useAgencyRateStatuses(date);

  const relation = date === today ? '오늘' : date < today ? '과거 날짜' : '미래 날짜';

  return (
    <>
      <PageHeader
        title="판매 정책 현황"
        description="조회 날짜에 적용되는 할인·계약 조건과 수수료율을 한 화면에서 봅니다. 각 영역에서 관리 화면이나 변경 등록으로 바로 갑니다."
      />

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-gray-200 bg-white p-4">
        <div className="w-48">
          <FormField
            label="조회 날짜"
            htmlFor="sales-overview-date"
            error={effective.valid ? undefined : '날짜를 선택하세요.'}
            hint={`${relation} 기준`}
          >
            <TextInput
              id="sales-overview-date"
              type="date"
              value={date}
              max="9999-12-31"
              onChange={(event) => setDate(event.target.value)}
              className="tabular-nums"
            />
          </FormField>
        </div>
        {date !== today && (
          <button type="button" onClick={() => setDate(today)} className={`mb-6 ${secondaryButton}`}>
            오늘
          </button>
        )}
      </div>

      {effective.valid && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {canSeePricing && (
            <PricingOverview
              date={date}
              policy={effective.pricing.policy}
              versions={effective.pricing.versions}
              error={effective.pricing.error}
              onRetry={() => void effective.pricing.mutate()}
            />
          )}
          <RateTableOverview
            date={date}
            commission={effective.commission.data}
            commissionError={effective.commission.error}
            commissionLoading={effective.commission.isLoading}
            byType={rateTables.byType}
            canEdit={canEditRates}
            onRetry={() => void Promise.all([effective.commission.mutate(), rateTables.mutate()])}
          />
          <PremiumDistrictOverview
            date={date}
            commission={effective.commission.data}
            commissionError={effective.commission.error}
            commissionLoading={effective.commission.isLoading}
            view={districts}
            canEdit={canEditRates}
            onRetry={() => void Promise.all([effective.commission.mutate(), districts.mutate()])}
          />
          <AgencyRateOverview
            summary={agencyRates.summary}
            statuses={agencyRates.statuses}
            loading={agencyRates.isLoading || !agencyRates.ratesLoaded}
            error={agencyRates.error && !agencyRates.ratesLoaded ? agencyRates.error : null}
            onRetry={() => void agencyRates.mutate()}
          />
        </div>
      )}
    </>
  );
}
