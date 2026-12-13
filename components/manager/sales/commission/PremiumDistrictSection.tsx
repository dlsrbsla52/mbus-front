'use client';

import { Plus } from 'lucide-react';
import EmptyState from '@/components/common/EmptyState';
import { usePremiumDistrictVersions } from '@/hooks/manager/sales/useSalesPolicy';
import { formatCount, type PremiumDistrictVersion } from '@/lib/api/sales-model';
import VersionTimeline from '../version/VersionTimeline';
import { ReasonMeta } from '../version/fields';
import { QueryState, SectionHeading, secondaryButton } from '../shared';
import DistrictChips from './DistrictChips';

/**
 * 할증 자치구 판 타임라인. 자치구는 "시도 시군구" 이름으로 보인다. 등록은 화면의 요율 판 묶음 드로어로 하고,
 * "새 판" 버튼은 할증 자치구 영역을 켠 채로 드로어를 연다(`onRegister`, 마스터 관리자만).
 */
export default function PremiumDistrictSection({ onRegister }: { onRegister?: () => void }) {
  const { data, error, isLoading, mutate, versions, statuses } = usePremiumDistrictVersions();
  const createButton = onRegister && (
    <button type="button" onClick={onRegister} className={`inline-flex items-center gap-1.5 ${secondaryButton}`}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      우대 지역 변경
    </button>
  );

  return (
    <section className="flex flex-col gap-4" aria-labelledby="premium-district-heading">
      <SectionHeading
        id="premium-district-heading"
        title="우대 지역"
        description="수수료율표의 우대 지역 수수료율을 쓰는 시군구 목록입니다. 변경할 때마다 목록 전체를 등록합니다."
        actions={createButton}
      />
      <QueryState error={error} hasData={data != null} fallback="우대 지역을 불러오지 못했습니다." onRetry={() => void mutate()}>
        <VersionTimeline<PremiumDistrictVersion>
          label="우대 지역 변경 이력"
          versions={versions}
          statuses={statuses}
          loading={isLoading}
          renderSummary={(version) => (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs tabular-nums text-brand-gray-500">{formatCount(version.districts.length, '곳')}</p>
              <DistrictChips districts={version.districts} emptyText="우대 지역 없음(모든 정류장 기본 수수료율)" />
            </div>
          )}
          renderMeta={(version) => <ReasonMeta reason={version.reason} createdAt={version.createdAt} />}
          empty={
            <EmptyState
              title="등록된 우대 지역이 없습니다."
              description="등록하지 않으면 모든 정류장에 기본 수수료율을 씁니다."
              action={createButton}
            />
          }
        />
      </QueryState>
    </section>
  );
}
