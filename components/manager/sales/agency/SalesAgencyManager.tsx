'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { COMMISSION_RATE_EDIT, SALES_AGENCY_PARAM } from '@/constants/navigation';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import { useAgencyRateStatuses } from '@/hooks/manager/sales/useSalesPolicy';
import { useSearchParamAction } from '@/hooks/manager/sales/useSearchParamAction';
import { useNavItemAccess } from '@/hooks/useNavItemAccess';
import { kstToday } from '@/lib/api/date-serializer';
import { formatFrom, formatRate } from '@/lib/api/sales-model';
import type { AgencyRateStatus } from '@/lib/sales/timeline';
import { Notice } from '../version/VersionCompare';
import { NUMBER_CELL } from '../version/fields';
import {
  AgencyStatusBadge,
  QueryError,
  QueryState,
  SuccessMessage,
  formatDateTime,
  primaryButton,
  rowActionButton,
} from '../shared';
import AgencyDetailDrawer from './AgencyDetailDrawer';
import { AgencyCreateDrawer } from './AgencyForms';

/**
 * 대행사 목록과 대행사 하나를 처리하는 상세 드로어(기본 정보·현재 요율·요율 이력·새 요율).
 * 목록에서 대행사마다 오늘 요율과 다음 요율을 함께 본다. `?agency=<id>` 로 열면 그 대행사 상세가 바로 열린다.
 */
export default function SalesAgencyManager() {
  const today = kstToday();
  const { agencies, statuses, summary, ratesLoaded, ratesError, mutate } = useAgencyRateStatuses(today);
  const canEditRates = useNavItemAccess(COMMISSION_RATE_EDIT);
  const revalidate = useRevalidateSales();
  const [agencyParam, clearAgencyParam] = useSearchParamAction(SALES_AGENCY_PARAM);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const openId = selectedId ?? agencyParam;

  const openDetail = (id: string) => {
    setNotice('');
    setSelectedId(id);
  };
  const closeDetail = () => {
    setSelectedId(null);
    clearAgencyParam();
  };

  const createButton = (
    <button
      type="button"
      onClick={() => {
        setNotice('');
        setCreating(true);
      }}
      className={`inline-flex items-center gap-1.5 ${primaryButton}`}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      파트너 등록
    </button>
  );

  const rateCell = (status: AgencyRateStatus) => {
    if (!ratesLoaded) {
      return ratesError ? '—' : <Skeleton className="ml-auto h-4 w-14" />;
    }
    if (!status.current) {
      return <span className="font-semibold text-warning-strong">수수료율 없음</span>;
    }
    return (
      <span className="flex flex-col items-end">
        <span className="font-semibold">{formatRate(status.current.rate)}</span>
        <span className="text-xs text-brand-gray-500">{formatFrom(status.current.effectiveFrom)}</span>
      </span>
    );
  };

  const columns: DataTableColumn<AgencyRateStatus>[] = [
    {
      key: 'name',
      header: '파트너 이름',
      cell: ({ agency }) => (
        <button
          type="button"
          onClick={() => openDetail(agency.id)}
          className="text-left font-semibold text-brand-blue hover:underline focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          {agency.name}
        </button>
      ),
    },
    { key: 'status', header: '상태', width: '110px', cell: ({ agency }) => <AgencyStatusBadge status={agency.status} /> },
    {
      key: 'current',
      header: '오늘 수수료율',
      width: '130px',
      align: 'right',
      cell: (status) => <div className={NUMBER_CELL}>{rateCell(status)}</div>,
    },
    {
      key: 'next',
      header: '변경 예정',
      width: '150px',
      align: 'right',
      cell: ({ next }) =>
        next ? (
          <span className={`flex flex-col items-end ${NUMBER_CELL}`}>
            <span>{formatRate(next.rate)}</span>
            <span className="text-xs text-brand-gray-500">{formatFrom(next.effectiveFrom)}</span>
          </span>
        ) : (
          <span className="text-brand-gray-400">—</span>
        ),
    },
    {
      key: 'updatedAt',
      header: '수정일시',
      width: '170px',
      cell: ({ agency }) => <span className="text-xs tabular-nums text-brand-gray-600">{formatDateTime(agency.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">상세</span>,
      // 내용 폭에 맞춘다(버튼 글자가 줄바꿈되지 않게).
      width: '1%',
      align: 'right',
      cell: ({ agency }) => (
        <button
          type="button"
          onClick={() => openDetail(agency.id)}
          aria-label={`${agency.name} 자세히 보기`}
          className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
        >
          자세히
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="파트너"
        description="계약을 대신 판매하는 파트너와 파트너별 고정 수수료율을 관리합니다. 파트너를 선택하면 기본 정보·로그인 계정·수수료율·변경 이력을 한 창에서 봅니다."
        actions={createButton}
      />

      <div className="flex flex-col gap-4">
        <SuccessMessage message={notice} />
        {ratesLoaded && summary.activeWithoutRate.length > 0 && (
          <Notice tone="warning">
            거래 중인 파트너 {summary.activeCount}곳 중 {summary.activeWithoutRate.length}곳에 오늘 적용되는 수수료율이 없습니다
            ({summary.activeWithoutRate.map((status) => status.agency.name).join(', ')}). 이 파트너들의 판매분 수수료 정산이
            보류됩니다.
          </Notice>
        )}
        {ratesError && agencies.data && (
          <QueryError error={ratesError} fallback="파트너 수수료율을 불러오지 못했습니다." onRetry={() => void mutate()} />
        )}
        <QueryState
          error={agencies.error}
          hasData={agencies.data != null}
          fallback="파트너 목록을 불러오지 못했습니다."
          onRetry={() => void agencies.mutate()}
        >
          <DataTable
            columns={columns}
            rows={statuses}
            rowKey={(status) => status.agency.id}
            loading={agencies.isLoading}
            empty={<EmptyState title="등록된 파트너가 없습니다." description="파트너를 등록한 뒤 수수료율을 등록하세요." action={createButton} />}
          />
        </QueryState>
      </div>

      {creating && (
        <AgencyCreateDrawer
          onClose={() => setCreating(false)}
          onCreated={async (agency) => {
            setCreating(false);
            setNotice(`파트너를 등록했습니다: ${agency.name}.${canEditRates ? ' 이어서 수수료율을 등록하세요.' : ''}`);
            await revalidate({ type: 'AGENCY' });
            setSelectedId(agency.id);
          }}
        />
      )}

      {openId && <AgencyDetailDrawer key={openId} agencyId={openId} canEditRates={canEditRates} onClose={closeDetail} />}
    </>
  );
}
