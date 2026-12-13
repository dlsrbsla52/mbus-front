'use client';

import { Plus } from 'lucide-react';
import EmptyState from '@/components/common/EmptyState';
import { useRateTableVersions } from '@/hooks/manager/sales/useSalesPolicy';
import {
  SELLER_TYPES,
  SELLER_TYPE_LABEL,
  type CommissionRateTable,
  type SellerType,
  type VersionListView,
} from '@/lib/api/sales-model';
import { rateTableFields } from '@/lib/sales/version-compare';
import VersionTimeline from '../version/VersionTimeline';
import { Notice } from '../version/VersionCompare';
import { FigureRow, ReasonMeta } from '../version/fields';
import { QueryState, SectionHeading, secondaryButton } from '../shared';

/** 요율표 한 판의 값(급여형은 구간 칸 포함). 비교에 쓰는 문구와 같은 것을 보인다. */
export function RateTableFacts({ table }: { table: CommissionRateTable }) {
  return (
    <dl className="divide-y divide-brand-gray-100">
      {rateTableFields(table).map((field) => (
        <FigureRow key={field.key} label={field.label} numeric={field.key !== 'premiumCountsTowardTier'}>
          {field.value}
        </FigureRow>
      ))}
    </dl>
  );
}

/**
 * 판매자 유형별 요율표. 유형마다 타임라인을 나란히 둔다. 등록은 화면의 요율 판 묶음 드로어로 하고,
 * 유형별 "새 판" 버튼은 그 유형 영역을 켠 채로 드로어를 연다(`onRegister`, 마스터 관리자만).
 */
export default function RateTableSection({ onRegister }: { onRegister?: (type: SellerType) => void }) {
  const { data, error, isLoading, mutate, byType } = useRateTableVersions();
  return (
    <section className="flex flex-col gap-4" aria-labelledby="rate-table-heading">
      <SectionHeading
        id="rate-table-heading"
        title="영업사원 유형별 수수료율표"
        description="직원 판매분에 씁니다. 급여형은 한 달 판매 정류장을 금액이 낮은 순으로 세워 기준 개수까지 낮은 수수료율을 줍니다."
      />
      <QueryState error={error} hasData={data != null} fallback="수수료율표를 불러오지 못했습니다." onRetry={() => void mutate()}>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {SELLER_TYPES.map((type) => (
            <RateTableColumn
              key={type}
              type={type}
              view={byType[type]}
              loading={isLoading}
              onCreate={onRegister ? () => onRegister(type) : undefined}
            />
          ))}
        </div>
      </QueryState>
    </section>
  );
}

function RateTableColumn({
  type,
  view,
  loading,
  onCreate,
}: {
  type: SellerType;
  view: VersionListView<CommissionRateTable>;
  loading: boolean;
  onCreate?: () => void;
}) {
  const label = SELLER_TYPE_LABEL[type];
  const createButton = onCreate && (
    <button type="button" onClick={onCreate} className={`inline-flex items-center gap-1.5 ${secondaryButton}`}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {label} 변경
    </button>
  );
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-brand-black">{label}</h3>
        {createButton}
      </div>
      {!loading && view.versions.length > 0 && !view.current && (
        <Notice tone="warning">오늘 적용 중인 {label} 수수료율표가 없어 이 유형 직원의 수수료 정산이 보류됩니다.</Notice>
      )}
      <VersionTimeline<CommissionRateTable>
        label={`${label} 수수료율표 변경 이력`}
        versions={view.versions}
        statuses={view.statuses}
        loading={loading}
        renderSummary={(table) => <RateTableFacts table={table} />}
        renderMeta={(table) => <ReasonMeta reason={table.reason} createdAt={table.createdAt} />}
        empty={
          <EmptyState
            title={`${label} 수수료율표가 없습니다.`}
            description="수수료율표가 없으면 이 유형 직원의 수수료 정산이 보류됩니다."
            action={createButton}
          />
        }
      />
    </div>
  );
}
