'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import PageSizeSelect, { DEFAULT_PAGE_SIZE } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import StopNumber from '@/components/common/StopNumber';
import { useManagedStops } from '@/hooks/manager/stop-grade/useStopGrade';
import { SALES_GRADES, type ManagedStop, type ManagedStopStatus } from '@/lib/api/grade-model';
import type { SalesGrade } from '@/lib/api/partner-model';
import { formatCount } from '@/lib/api/sales-model';
import { QueryState, SectionHeading, secondaryButton } from '../sales/shared';

/** 목록 API는 한 번에 100건까지 받는다. */
const PAGE_SIZE_CHOICES = [10, 20, 50, 100];

const STATUS_LABEL: Record<ManagedStopStatus, string> = { ACTIVE: '관리 중', INACTIVE: '관리 안 함' };

const COLUMNS: DataTableColumn<ManagedStop>[] = [
  {
    key: 'stopNumber',
    header: '정류장 번호',
    width: '130px',
    cell: (stop) => <StopNumber stop={{ stopId: stop.standardStopId, arsNo: stop.arsNo ?? null }} />,
  },
  {
    key: 'stopName',
    header: '정류장명',
    cell: (stop) => (
      <div className="min-w-32">
        <p className="font-semibold text-brand-black">{stop.stopName}</p>
        {stop.regionName && <p className="text-xs text-brand-gray-500">{stop.regionName}</p>}
      </div>
    ),
  },
  {
    key: 'grade',
    header: '등급',
    width: '180px',
    cell: (stop) =>
      stop.grade ? (
        <span className="font-bold text-brand-black">{stop.grade}</span>
      ) : (
        <span className="whitespace-nowrap text-xs text-brand-gray-500">등급 없음(부킹 안 됨)</span>
      ),
  },
  { key: 'status', header: '상태', width: '120px', cell: (stop) => <span className="whitespace-nowrap">{STATUS_LABEL[stop.status] ?? stop.status}</span> },
];

/** 관리 대상 정류장 목록. 등급표를 적용하면 여기에 등록된다. */
export default function ManagedStopSection() {
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState<{ keyword: string; grade?: SalesGrade; page: number; size: number }>({
    keyword: '',
    page: 0,
    size: DEFAULT_PAGE_SIZE,
  });
  const { data, error, isValidating, mutate } = useManagedStops(query);
  const filtered = query.keyword !== '' || query.grade != null;
  const reset = () => {
    setKeyword('');
    setQuery({ keyword: '', page: 0, size: query.size });
  };

  return (
    <section aria-labelledby="managed-stop-heading" className="flex flex-col gap-4">
      <SectionHeading
        id="managed-stop-heading"
        title="관리 대상 정류장"
        description="등급표를 적용해 등록한 정류장입니다. 등급이 있는 정류장만 부킹을 받습니다."
      />
      <form
        role="search"
        aria-label="관리 대상 정류장 검색 조건"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ ...query, keyword: keyword.trim(), page: 0 });
        }}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-gray-200 bg-white p-4"
      >
        <div className="w-40">
          <FormField label="등급" htmlFor="managed-stop-grade">
            <Select
              id="managed-stop-grade"
              value={query.grade ?? ''}
              onChange={(event) =>
                setQuery({ ...query, grade: (event.target.value || undefined) as SalesGrade | undefined, page: 0 })
              }
            >
              <option value="">전체</option>
              {SALES_GRADES.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className="min-w-48 flex-1">
          <FormField label="검색어" htmlFor="managed-stop-keyword">
            <TextInput
              id="managed-stop-keyword"
              type="search"
              value={keyword}
              maxLength={100}
              placeholder="정류장 이름·번호"
              onChange={(event) => setKeyword(event.target.value)}
            />
          </FormField>
        </div>
        <button type="submit" className={`inline-flex items-center gap-1 ${secondaryButton}`}>
          <Search className="h-4 w-4" aria-hidden="true" />
          검색
        </button>
        {filtered && (
          <button type="button" onClick={reset} className={secondaryButton}>
            초기화
          </button>
        )}
        <PageSizeSelect
          value={query.size}
          options={PAGE_SIZE_CHOICES}
          onChange={(size) => setQuery({ ...query, size, page: 0 })}
          className="ml-auto"
        />
      </form>

      <QueryState
        error={error}
        hasData={data != null}
        fallback="관리 대상 정류장을 불러오지 못했습니다."
        onRetry={() => void mutate()}
      >
        <p className="text-xs text-brand-gray-500" aria-live="polite">
          {data ? `정류장 ${formatCount(data.totalElements, '곳')}` : ''}
          {isValidating && data ? ' · 불러오는 중…' : ''}
        </p>
        <DataTable
          columns={COLUMNS}
          rows={data?.content ?? []}
          rowKey={(stop) => stop.stopId}
          loading={!data}
          empty={
            filtered ? (
              <EmptyState
                title="조건에 맞는 정류장이 없습니다."
                description="검색 조건을 변경하거나 초기화해보세요."
                action={
                  <button type="button" onClick={reset} className={secondaryButton}>
                    초기화
                  </button>
                }
              />
            ) : (
              <EmptyState title="등록된 정류장이 없습니다." description="위 2단계에서 등급표를 적용하면 여기에 보입니다." />
            )
          }
        />
        {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(page) => setQuery({ ...query, page })} />}
      </QueryState>
    </section>
  );
}
