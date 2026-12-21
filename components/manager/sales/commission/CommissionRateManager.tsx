'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import { COMMISSION_RATE_EDIT, SALES_AGENCY_NAV, SALES_REGISTER_PARAM, type SalesRegisterTarget } from '@/constants/navigation';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import { usePremiumDistrictVersions, useRateTableVersions } from '@/hooks/manager/sales/useSalesPolicy';
import { useSearchParamAction } from '@/hooks/manager/sales/useSearchParamAction';
import { useNavItemAccess } from '@/hooks/useNavItemAccess';
import { policyVersionsNotice, type PolicyArea } from '@/lib/api/sales-model';
import { effectiveFromRuleText } from '@/lib/sales/validation';
import { Notice } from '../version/VersionCompare';
import { SuccessMessage, primaryButton } from '../shared';
import CommissionPolicyRegister from './CommissionPolicyRegister';
import PremiumDistrictSection from './PremiumDistrictSection';
import RateTableSection from './RateTableSection';

/** 주소(`?register=`)로 연 드로어에서 처음 켤 영역. */
const AREA_OF_TARGET: Partial<Record<SalesRegisterTarget, PolicyArea>> = {
  incentive: 'incentive',
  salaried: 'salaried',
  'premium-district': 'premiumDistricts',
};

/**
 * 판매자 유형별 요율표와 할증 자치구. 모두 적용 시작일을 가진 판으로 쌓는다. 등록은 드로어 하나에서 영역(인센티브형·
 * 급여형·할증 자치구)을 켜서 함께 한다(마스터 관리자). 대행사별 요율은 대행사 화면에서 다룬다.
 * `?register=incentive|salaried|premium-district` 로 열면 그 영역을 켠 채로 드로어가 열린다.
 */
export default function CommissionRateManager() {
  const canEdit = useNavItemAccess(COMMISSION_RATE_EDIT);
  const [registerParam, clearRegisterParam] = useSearchParamAction(SALES_REGISTER_PARAM);
  const rateTables = useRateTableVersions();
  const districts = usePremiumDistrictVersions();
  const revalidate = useRevalidateSales();
  const [opened, setOpened] = useState<PolicyArea[] | null>(null);
  const [notice, setNotice] = useState('');

  const requested = registerParam ? AREA_OF_TARGET[registerParam as SalesRegisterTarget] : undefined;
  const initialAreas = opened ?? (canEdit && requested ? [requested] : null);
  const ready = rateTables.data != null && districts.data != null;

  const open = (areas: PolicyArea[]) => {
    setNotice('');
    setOpened(areas);
  };
  const close = () => {
    setOpened(null);
    clearRegisterParam();
  };

  return (
    <>
      <PageHeader
        title="수수료율"
        description={`수수료는 할인 뒤 실제 판매 금액에 수수료율을 곱해 정합니다. 수수료율은 적용 시작일을 정해 변경 등록하고, 시작일은 ${effectiveFromRuleText('COMMISSION_RATE_TABLE')}만 선택할 수 있습니다. 같은 시작일로 다시 등록하면 나중에 등록한 내용이 적용됩니다.`}
        actions={
          canEdit && (
            <button type="button" onClick={() => open([])} className={`inline-flex items-center gap-1.5 ${primaryButton}`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              수수료율 변경 등록
            </button>
          )
        }
      />
      {!canEdit && <Notice tone="info">수수료율 등록은 마스터 관리자만 할 수 있습니다. 지금은 조회만 됩니다.</Notice>}
      <SuccessMessage message={notice} />
      <div className="flex flex-col gap-10">
        <RateTableSection
          onRegister={canEdit ? (type) => open([type === 'SALARIED' ? 'salaried' : 'incentive']) : undefined}
        />
        <PremiumDistrictSection onRegister={canEdit ? () => open(['premiumDistricts']) : undefined} />
        <p className="text-sm text-brand-gray-600">
          파트너 판매분의 수수료율은 파트너마다 하나이고,{' '}
          <Link href={SALES_AGENCY_NAV.href} className="font-semibold text-brand-blue hover:underline">
            파트너
          </Link>{' '}
          화면의 파트너 상세에서 현재 수수료율·이력과 함께 관리합니다.
        </p>
      </div>

      {initialAreas && ready && (
        <CommissionPolicyRegister
          key={initialAreas.join(',')}
          initialAreas={initialAreas}
          views={{ incentive: rateTables.byType.INCENTIVE, salaried: rateTables.byType.SALARIED, premiumDistricts: districts }}
          onClose={close}
          onRegistered={async (result) => {
            close();
            setNotice(policyVersionsNotice(result));
            await revalidate({ type: 'COMMISSION_POLICY' });
          }}
        />
      )}
    </>
  );
}
