'use client';

import { useId, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import PageSizeSelect, { DEFAULT_PAGE_SIZE } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import { QueryState, secondaryButton } from '@/components/manager/sales/shared';
import { useBookingBoard } from '@/hooks/partner/usePartner';
import { boardRegionLabel, type BookingBoardStop } from '@/lib/api/partner-model';
import { stopNumberLabel } from '@/lib/api/stop-model';
import { BoardStatusBadge, PARTNER_PAGE_SIZES } from './shared';

interface BoardQuery {
  keyword?: string;
  page: number;
  size: number;
}

const INITIAL_QUERY: BoardQuery = { page: 0, size: DEFAULT_PAGE_SIZE };

const COLUMNS: DataTableColumn<BookingBoardStop>[] = [
  {
    key: 'arsNo',
    header: '정류장코드',
    cell: (stop) => (
      <span className={`whitespace-nowrap font-mono text-xs ${stop.arsNo ? 'text-brand-gray-700' : 'text-brand-gray-400'}`}>
        {stopNumberLabel({ arsNo: stop.arsNo ?? null })}
      </span>
    ),
  },
  { key: 'stopName', header: '정류장명', cell: (stop) => <p className="min-w-36 font-semibold text-brand-black">{stop.stopName}</p> },
  { key: 'region', header: '지역 구분', cell: (stop) => <span className="whitespace-nowrap">{boardRegionLabel(stop.regionName)}</span> },
  { key: 'status', header: '상태', cell: (stop) => <BoardStatusBadge status={stop.status} /> },
  { key: 'adEndDate', header: '광고 종료일', cell: (stop) => <span className="whitespace-nowrap tabular-nums">{stop.adEndDate ?? '—'}</span> },
];

/**
 * 부킹 현황판: 부킹되거나 판매된 정류장을 다른 회사 것까지 최근에 잡힌 순서로 보여 준다.
 * 상태와 광고 종료일은 다른 회사 것도 보이고, 회사와 병원 이름은 응답에도 화면에도 없다.
 */
export default function BookingBoard() {
  const [query, setQuery] = useState(INITIAL_QUERY);
  const { data, error, isLoading, isValidating, mutate } = useBookingBoard(query);
  const filterId = useId();
  const filtered = !!query.keyword;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const keyword = String(new FormData(event.currentTarget).get('keyword') ?? '').trim() || undefined;
    setQuery((current) => ({ keyword, page: 0, size: current.size }));
  };

  return (
    <>
      <PageHeader
        title="부킹 현황판"
        description="부킹되거나 판매된 정류장을 최근에 잡힌 순서로 보여 줍니다. 다른 회사 것도 함께 나옵니다. 광고 종료일은 부킹 확정과 계약 중일 때만 나옵니다."
      />

      <div className="flex flex-col gap-4">
        <form
          id={filterId}
          role="search"
          aria-label="부킹 현황 검색"
          onSubmit={onSubmit}
          onReset={() => setQuery((current) => ({ ...INITIAL_QUERY, size: current.size }))}
          className="flex flex-wrap items-start gap-3 rounded-lg border border-brand-gray-200 bg-white p-4"
        >
          <div className="min-w-48 flex-1">
            <FormField label="검색어" htmlFor={`${filterId}-keyword`}>
              <TextInput id={`${filterId}-keyword`} name="keyword" type="search" maxLength={100} placeholder="정류장 이름·번호" />
            </FormField>
          </div>
          <div className="flex flex-wrap items-center gap-3 self-end">
            <button type="submit" className={`inline-flex items-center gap-1 ${secondaryButton}`}>
              <Search className="h-4 w-4" aria-hidden="true" />
              검색
            </button>
            {filtered && (
              <button type="reset" className={secondaryButton}>
                초기화
              </button>
            )}
          </div>
        </form>

        <QueryState error={error} hasData={data != null} fallback="부킹 현황을 불러오지 못했습니다." onRetry={() => void mutate()}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-brand-gray-500" aria-live="polite">
              {data ? `부킹 현황 ${data.totalElements.toLocaleString('ko-KR')}건` : ''}
              {isValidating && data ? ' · 불러오는 중…' : ''}
            </p>
            <PageSizeSelect
              value={query.size}
              onChange={(size) => setQuery((current) => ({ ...current, page: 0, size }))}
              options={PARTNER_PAGE_SIZES}
            />
          </div>
          <DataTable
            columns={COLUMNS}
            rows={data?.content ?? []}
            rowKey={(stop, index) => `${stop.stopId}-${index}`}
            loading={!data && isLoading}
            empty={
              filtered ? (
                <EmptyState
                  title="조건에 맞는 정류장이 없습니다."
                  description="검색 조건을 변경하거나 초기화해보세요."
                  action={
                    <button type="reset" form={filterId} className={secondaryButton}>
                      초기화
                    </button>
                  }
                />
              ) : (
                <EmptyState title="부킹된 정류장이 없습니다." />
              )
            }
          />
          {data && (
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              onChange={(page) => setQuery((current) => ({ ...current, page }))}
            />
          )}
        </QueryState>
      </div>
    </>
  );
}
