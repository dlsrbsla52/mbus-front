'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import { SALES_REGISTER_PARAM } from '@/constants/navigation';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import { usePricingPolicyVersions } from '@/hooks/manager/sales/useSalesPolicy';
import { useSearchParamAction } from '@/hooks/manager/sales/useSearchParamAction';
import { canDeletePricingPolicy, type PricingPolicy } from '@/lib/api/sales-model';
import { effectiveFromRuleText } from '@/lib/sales/validation';
import VersionTimeline from '../version/VersionTimeline';
import { Notice } from '../version/VersionCompare';
import { QueryState, SuccessMessage, formatDateTime, primaryButton, rowActionButton } from '../shared';
import PricingPolicyDetailDrawer from './PricingPolicyDetailDrawer';
import { PricingPolicySummary } from './PricingPolicyFacts';
import PricingPolicyRegister from './PricingPolicyRegister';

/** 판매 조건 판 타임라인·상세·새 판 등록·시작 전 판 삭제. `?register=pricing` 으로 열면 등록 드로어가 바로 열린다. */
export default function PricingPolicyManager() {
  const { data, error, isLoading, mutate, today, versions, statuses, current, latest } = usePricingPolicyVersions();
  const revalidate = useRevalidateSales();
  const [registerParam, clearRegisterParam] = useSearchParamAction(SALES_REGISTER_PARAM);
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const registerOpen = (creating || registerParam === 'pricing') && data != null;
  const closeRegister = () => {
    setCreating(false);
    clearRegisterParam();
  };
  const openRegister = () => {
    setNotice('');
    setCreating(true);
  };
  const detail = versions.find((policy) => policy.id === detailId) ?? null;

  const registerButton = (
    <button type="button" onClick={openRegister} className={`inline-flex items-center gap-1.5 ${primaryButton}`}>
      <Plus className="h-4 w-4" aria-hidden="true" />변경 등록
    </button>
  );

  return (
    <>
      <PageHeader
        title="할인·계약 조건"
        description={`납부 방식별 할인 구간·보너스 개월, 단기 계약 추가 요금, 해지 조건을 적용 시작일별로 관리합니다. 시작일은 ${effectiveFromRuleText('PRICING_POLICY')}만 선택할 수 있고, 적용이 시작된 조건은 고칠 수 없어 바꾸려면 변경 등록을 합니다.`}
        actions={registerButton}
      />

      <div className="flex flex-col gap-4">
        {data && !current && (
          <Notice tone="warning">
            오늘 적용 중인 할인·계약 조건이 없습니다. 조건이 없으면 새 계약의 금액을 계산할 수 없습니다.
          </Notice>
        )}
        <SuccessMessage message={notice} />
        <QueryState error={error} hasData={data != null} fallback="할인·계약 조건을 불러오지 못했습니다." onRetry={() => void mutate()}>
          <VersionTimeline<PricingPolicy>
            label="할인·계약 조건 변경 이력"
            versions={versions}
            statuses={statuses}
            loading={isLoading}
            renderSummary={(policy) => <PricingPolicySummary policy={policy} />}
            renderMeta={(policy) => (
              <p className="text-xs tabular-nums text-brand-gray-500">{formatDateTime(policy.createdAt)} 등록</p>
            )}
            renderActions={(policy) => (
              <button
                type="button"
                onClick={() => setDetailId(policy.id)}
                aria-label={`${policy.effectiveFrom}부터 조건 자세히 보기`}
                className={`${rowActionButton} text-brand-blue hover:bg-brand-blue-soft`}
              >
                자세히
              </button>
            )}
            empty={
              <EmptyState
                title="등록된 할인·계약 조건이 없습니다."
                description="처음 등록하면 적용 시작일부터 새 계약에 쓰입니다."
                action={registerButton}
              />
            }
          />
        </QueryState>
      </div>

      {registerOpen && (
        <PricingPolicyRegister
          versions={versions}
          latest={latest}
          onClose={closeRegister}
          onRegistered={async (effectiveFrom) => {
            closeRegister();
            setNotice(`${effectiveFrom}부터 적용할 조건을 등록했습니다. 시작 전까지는 자세히 보기에서 지울 수 있습니다.`);
            await revalidate({ type: 'PRICING_POLICY' });
          }}
        />
      )}

      {detail && (
        <PricingPolicyDetailDrawer
          policy={detail}
          status={statuses.get(detail.id)}
          deletable={canDeletePricingPolicy(detail, statuses.get(detail.id), today)}
          onClose={() => setDetailId(null)}
          onDeleted={async (policy) => {
            setDetailId(null);
            setNotice(`${policy.effectiveFrom}부터 적용할 조건을 삭제했습니다.`);
            await revalidate({ type: 'PRICING_POLICY' });
          }}
        />
      )}
    </>
  );
}
