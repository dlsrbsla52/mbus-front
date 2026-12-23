'use client';

import { useRouter } from 'next/navigation';
import { useId, useState, type ReactNode } from 'react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import PageSizeSelect, { DEFAULT_PAGE_SIZE } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import { salesAgencyHref } from '@/constants/navigation';
import { usePartnerMembers } from '@/hooks/manager/usePartnerMembers';
import { MEMBER_STATUS_LABEL, type MemberStatus } from '@/lib/api/member';
import { accountPartnerOptions } from '@/lib/partner/account-form';
import {
  EMPTY_PARTNER_MEMBER_FILTERS,
  partnerMemberPage,
  type PartnerMember,
  type PartnerMemberFilters,
} from '@/lib/partner/account-list';
import { QueryState, formatDateTime } from '../sales/shared';

const FIELD = 'rounded-md border border-brand-gray-200 bg-white px-3 py-2 text-sm focus:border-brand-blue focus:outline-none';
const LABEL = 'text-xs font-semibold text-brand-gray-600';
const STATUSES = Object.keys(MEMBER_STATUS_LABEL) as MemberStatus[];

/** 회원 관리의 파트너 회원 탭. 줄을 누르면 계정을 관리하는 파트너 상세로 간다. */
export default function PartnerMemberList({
  renderStatus,
  actions,
}: {
  renderStatus: (status: MemberStatus) => ReactNode;
  /** 조건 줄 오른쪽에 둘 버튼. */
  actions: ReactNode;
}) {
  const router = useRouter();
  const id = useId();
  const { data, error, isLoading, mutate } = usePartnerMembers();
  const [filters, setFilters] = useState(EMPTY_PARTNER_MEMBER_FILTERS);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const result = partnerMemberPage(data?.members ?? [], filters, page, pageSize);
  const hasFilter = Object.values(filters).some(Boolean);

  const change = (next: Partial<PartnerMemberFilters>) => {
    setFilters({ ...filters, ...next });
    setPage(0);
  };

  const columns: DataTableColumn<PartnerMember>[] = [
    {
      key: 'name',
      header: '이름 / 아이디',
      cell: (r) => (
        <div>
          <p className="font-semibold text-brand-black">{r.memberName}</p>
          <p className="text-xs text-brand-gray-500">{r.loginId}</p>
        </div>
      ),
    },
    { key: 'agency', header: '파트너', cell: (r) => <span className="text-sm text-brand-black">{r.agencyName}</span> },
    { key: 'email', header: '이메일', cell: (r) => <span className="text-sm text-brand-gray-700">{r.email}</span> },
    { key: 'status', header: '상태', width: '80px', align: 'center', cell: (r) => renderStatus(r.status) },
    {
      key: 'createdAt',
      header: '가입일',
      width: '150px',
      cell: (r) => <span className="text-xs text-brand-gray-500">{formatDateTime(r.createdAt)}</span>,
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-keyword`} className={LABEL}>
            검색어
          </label>
          <input
            id={`${id}-keyword`}
            type="text"
            value={filters.keyword}
            onChange={(e) => change({ keyword: e.target.value })}
            placeholder="이름·아이디·이메일"
            className={`${FIELD} w-48`}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-status`} className={LABEL}>
            상태
          </label>
          <select
            id={`${id}-status`}
            value={filters.status}
            onChange={(e) => change({ status: e.target.value as PartnerMemberFilters['status'] })}
            className={FIELD}
          >
            <option value="">전체</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {MEMBER_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-agency`} className={LABEL}>
            파트너
          </label>
          <select
            id={`${id}-agency`}
            value={filters.agencyId}
            onChange={(e) => change({ agencyId: e.target.value })}
            className={`${FIELD} max-w-60`}
          >
            <option value="">전체</option>
            {accountPartnerOptions(data?.agencies ?? []).map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-from`} className={LABEL}>
            가입일(부터)
          </label>
          <input
            id={`${id}-from`}
            type="date"
            value={filters.createdFrom}
            onChange={(e) => change({ createdFrom: e.target.value })}
            className={FIELD}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-to`} className={LABEL}>
            가입일(까지)
          </label>
          <input
            id={`${id}-to`}
            type="date"
            value={filters.createdTo}
            onChange={(e) => change({ createdTo: e.target.value })}
            className={FIELD}
          />
        </div>
        {hasFilter && (
          <button
            type="button"
            onClick={() => change(EMPTY_PARTNER_MEMBER_FILTERS)}
            className="py-2 text-xs text-brand-gray-500 hover:underline"
          >
            초기화
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-end gap-3">
          {actions}
          <PageSizeSelect
            value={pageSize}
            onChange={(size) => {
              setPage(0);
              setPageSize(size);
            }}
          />
        </div>
      </div>

      <QueryState
        error={error}
        hasData={data != null}
        fallback="파트너 회원 목록을 불러오지 못했습니다."
        onRetry={() => void mutate()}
      >
        <DataTable
          columns={columns}
          rows={result.content}
          rowKey={(r) => r.memberId}
          loading={isLoading}
          onRowClick={(r) => router.push(salesAgencyHref(r.agencyId))}
          empty={
            <EmptyState
              title="파트너 회원이 없습니다."
              description={hasFilter ? '검색 조건을 변경하거나 초기화해보세요.' : '파트너 계정을 만들면 여기에 나옵니다.'}
            />
          }
        />
        {data && (
          <div className="flex items-center justify-between text-xs text-brand-gray-500">
            <span>
              전체 {result.totalElements.toLocaleString()}명 · {result.page + 1} / {Math.max(result.totalPages, 1)}페이지
            </span>
            <Pagination page={result.page} totalPages={result.totalPages} onChange={setPage} />
          </div>
        )}
      </QueryState>
    </>
  );
}
