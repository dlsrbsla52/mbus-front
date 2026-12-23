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
import type { BookingBoardStop } from '@/lib/api/partner-model';
import { OursBadge, PARTNER_PAGE_SIZES, StopNameCell } from './shared';

interface BoardQuery {
  keyword?: string;
  page: number;
  size: number;
}

const INITIAL_QUERY: BoardQuery = { page: 0, size: DEFAULT_PAGE_SIZE };

const COLUMNS: DataTableColumn<BookingBoardStop>[] = [
  { key: 'stop', header: '정류장', cell: (stop) => <StopNameCell stopName={stop.stopName} arsNo={stop.arsNo} /> },
  { key: 'ours', header: '우리 회사', width: '1%', cell: (stop) => (stop.ours ? <OursBadge /> : null) },
];

/**
 * 부킹 현황판: 지금 부킹된 정류장을 다른 회사 것까지 최근에 잡힌 순서로 보여 준다.
 * 응답에는 정류장과 우리 회사 것인지만 있고, 화면도 그것만 보여 준다.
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
        description="지금 부킹된 정류장을 최근에 잡힌 순서로 보여 줍니다. 다른 회사의 부킹도 함께 나옵니다."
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
              {data ? `부킹된 정류장 ${data.totalElements.toLocaleString('ko-KR')}곳` : ''}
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
            rowKey={(stop) => stop.stopId}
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
