'use client';

import { useId, useState, type FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import PageSizeSelect, { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import { useContractTargets, useRevalidateContractTargets } from '@/hooks/manager/contract-target/useContractTargets';
import {
  CONTRACT_TARGET_STATUSES,
  CONTRACT_TARGET_STATUS_LABEL,
  type ContractTarget,
  type ContractTargetListParams,
  type ContractTargetStatus,
} from '@/lib/api/contract-target-model';
import { formatKstDateTime } from '@/lib/api/date-serializer';
import { QueryState, SuccessMessage, primaryButton, rowActionButton, secondaryButton } from '../sales/shared';
import ContractTargetDetailDrawer from './ContractTargetDetailDrawer';
import { ContractTargetCreateDrawer, ContractTargetStatusBadge } from './ContractTargetForms';

type TargetQuery = ContractTargetListParams & { page: number; size: number };

const INITIAL_QUERY: TargetQuery = { page: 0, size: DEFAULT_PAGE_SIZE };
/** 계약 대상 목록 API의 한 번에 주는 건수 상한. */
const SIZE_OPTIONS = PAGE_SIZE_OPTIONS.filter((size) => size <= 100);

/**
 * 계약 대상(병원 등) 목록: 이름·사업자등록번호·주소로 찾고 상태로 거른다(최근 등록순). 등록은 드로어로 하고,
 * 이름을 적으면 비슷한 기존 대상을 보여 준다. 대상을 고르면 상세 드로어에서 고친다.
 */
export default function ContractTargetList() {
  const [query, setQuery] = useState(INITIAL_QUERY);
  const { data, error, isLoading, isValidating, mutate } = useContractTargets(query);
  const revalidate = useRevalidateContractTargets();
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const filterId = useId();
  const filtered = !!(query.keyword || query.status);

  const openCreate = () => {
    setNotice('');
    setCreating(true);
  };

  const createButton = (
    <button type="button" onClick={openCreate} className={`inline-flex items-center gap-1.5 ${primaryButton}`}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      계약 대상 등록
    </button>
  );

  const columns: DataTableColumn<ContractTarget>[] = [
    {
      key: 'name',
      header: '이름',
      cell: (target) => (
        <button
          type="button"
          onClick={() => setDetailId(target.id)}
          className="min-w-32 text-left font-semibold text-brand-blue hover:underline focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          {target.name}
        </button>
      ),
    },
    {
      key: 'businessNo',
      header: '사업자등록번호',
      cell: (target) => <span className="whitespace-nowrap tabular-nums">{target.businessNo ?? '—'}</span>,
    },
    {
      key: 'address',
      header: '주소',
      cell: (target) => <span className="line-clamp-2 min-w-40 break-words">{target.address ?? '—'}</span>,
    },
    { key: 'status', header: '상태', cell: (target) => <ContractTargetStatusBadge status={target.status} /> },
    {
      key: 'createdAt',
      header: '등록일시',
      cell: (target) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-700">{formatKstDateTime(target.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">상세</span>,
      width: '1%',
      align: 'right',
      cell: (target) => (
        <button
          type="button"
          onClick={() => setDetailId(target.id)}
          aria-label={`${target.name} 자세히 보기`}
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
        title="계약 대상"
        description="가부킹 완료와 계약서에 쓰는 계약 대상(병원 등)을 등록하고 찾습니다. 정산할 때 같은 대상의 계약을 합산합니다."
        actions={createButton}
      />

      <div className="flex flex-col gap-4">
        <TargetFilter
          id={filterId}
          filtered={filtered}
          onSearch={(conditions) => setQuery((current) => ({ ...conditions, page: 0, size: current.size }))}
          onReset={() => setQuery((current) => ({ ...INITIAL_QUERY, size: current.size }))}
        />
        <SuccessMessage message={notice} />

        <QueryState error={error} hasData={data != null} fallback="계약 대상 목록을 불러오지 못했습니다." onRetry={() => void mutate()}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-brand-gray-500" aria-live="polite">
              {data ? `계약 대상 ${data.totalElements.toLocaleString('ko-KR')}곳` : ''}
              {isValidating && data ? ' · 불러오는 중…' : ''}
            </p>
            <PageSizeSelect
              value={query.size}
              onChange={(size) => setQuery((current) => ({ ...current, page: 0, size }))}
              options={SIZE_OPTIONS}
            />
          </div>
          <DataTable
            columns={columns}
            rows={data?.content ?? []}
            rowKey={(target) => target.id}
            loading={!data && isLoading}
            empty={
              filtered ? (
                <EmptyState
                  title="조건에 맞는 계약 대상이 없습니다."
                  description="검색 조건을 변경하거나 초기화해보세요."
                  action={
                    <button type="reset" form={filterId} className={secondaryButton}>
                      초기화
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  title="등록된 계약 대상이 없습니다."
                  description="가부킹을 승인할 때 고를 계약 대상을 등록하세요. 승인 화면에서도 등록할 수 있습니다."
                  action={createButton}
                />
              )
            }
          />
          {data && (
            <Pagination page={data.page} totalPages={data.totalPages} onChange={(page) => setQuery((current) => ({ ...current, page }))} />
          )}
        </QueryState>
      </div>

      {creating && (
        <ContractTargetCreateDrawer
          useLabel="이 대상 보기"
          onClose={() => setCreating(false)}
          onUseExisting={(target) => {
            setCreating(false);
            setDetailId(target.id);
          }}
          onCreated={async (target) => {
            setCreating(false);
            setNotice(`계약 대상을 등록했습니다: ${target.name}`);
            await revalidate();
          }}
        />
      )}
      {detailId && <ContractTargetDetailDrawer key={detailId} targetId={detailId} onClose={() => setDetailId(null)} />}
    </>
  );
}

/** 검색 조건. 상태는 고르면 바로, 검색어는 "검색"을 누르면 적용한다. */
function TargetFilter({
  id,
  filtered,
  onSearch,
  onReset,
}: {
  id: string;
  filtered: boolean;
  onSearch: (conditions: Pick<ContractTargetListParams, 'keyword' | 'status'>) => void;
  onReset: () => void;
}) {
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim() || undefined;
    onSearch({ keyword: text('keyword'), status: text('status') as ContractTargetStatus | undefined });
  };

  return (
    <form
      id={id}
      role="search"
      aria-label="계약 대상 검색 조건"
      onSubmit={onSubmit}
      onReset={onReset}
      className="flex flex-wrap items-start gap-3 rounded-lg border border-brand-gray-200 bg-white p-4"
    >
      <div className="w-36">
        <FormField label="상태" htmlFor={`${id}-status`}>
          <Select id={`${id}-status`} name="status" defaultValue="" onChange={(event) => event.target.form?.requestSubmit()}>
            <option value="">전체</option>
            {CONTRACT_TARGET_STATUSES.map((status) => (
              <option key={status} value={status}>
                {CONTRACT_TARGET_STATUS_LABEL[status]}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <div className="min-w-48 flex-1">
        <FormField label="검색어" htmlFor={`${id}-keyword`}>
          <TextInput
            id={`${id}-keyword`}
            name="keyword"
            type="search"
            maxLength={100}
            placeholder="이름·사업자등록번호·주소"
          />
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
  );
}
