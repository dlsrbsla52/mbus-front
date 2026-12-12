'use client';

import { useState } from 'react';
import { CalendarPlus, Search, Undo2 } from 'lucide-react';
import PageHeader from '@/components/common/PageHeader';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import PageSizeSelect from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import { useRevalidateSales } from '@/hooks/manager/sales/useRevalidateSales';
import { useSellers } from '@/hooks/manager/sales/useSalesPolicy';
import { useSellerListQuery } from '@/hooks/manager/sales/useSellerListQuery';
import { AdminSellerTypeService } from '@/lib/api/admin/sales';
import { isValidLocalDate } from '@/lib/api/date-serializer';
import {
  SELLER_TYPE_FILTERS,
  SELLER_TYPE_FILTER_LABEL,
  SELLER_TYPE_LABEL,
  cancellablePeriodOf,
  formatPeriod,
  nextPeriodLabel,
  sellerTypeCancelConfirm,
  sellerTypeCancelNotice,
  type Seller,
  type SellerType,
  type SellerTypeFilter,
} from '@/lib/api/sales-model';
import { sellerTypeCancelRule } from '@/lib/sales/validation';
import { Notice } from '../version/VersionCompare';
import { FormError, QueryState, SuccessMessage, errorText, rowActionButton, secondaryButton } from '../shared';
import SellerTypeDrawer, { type SellerIdentity } from './SellerTypeDrawer';

/** 기준일 유형 배지. 판 상태 배지와 같은 모양이고, 유형이 있으면 "적용 중" 톤, 없으면 회색이다. */
function SellerTypeBadge({ sellerType }: { sellerType: SellerType | null }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        sellerType ? 'bg-success-soft text-success-strong' : 'bg-brand-gray-100 text-brand-gray-600'
      }`}
    >
      {sellerType ? SELLER_TYPE_LABEL[sellerType] : SELLER_TYPE_FILTER_LABEL.NONE}
    </span>
  );
}

/**
 * 판매자(판매자 유형 기간을 넣을 수 있는 활성 관리자) 전체 목록. 기준일 유형·적용 기간·다음 기간을 보고, 행에서 기간을
 * 추가(드로어)하거나 지금 취소할 수 있는 마지막 기간을 취소한다. 조건(기준일·유형·검색어·페이지)은 주소에 둔다.
 */
export default function SellerTypeManager() {
  const { query, today, update } = useSellerListQuery();
  const { data, error, isLoading, isValidating, mutate } = useSellers(query);
  const revalidate = useRevalidateSales();
  const [adding, setAdding] = useState<SellerIdentity | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Seller | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const filtered = query.date !== today || query.sellerType != null || query.keyword !== '';

  const change = (patch: Partial<typeof query>) => update({ ...query, page: 0, ...patch });
  const reset = () => update({ date: today, page: 0, size: query.size, keyword: '' });

  /** 확인창 문구. 취소할 기간의 유형·시작일을 알면 그 기간을, 모르면 "마지막 기간"을 말한다. */
  const cancelMessage = (seller: Seller) => {
    const period = cancellablePeriodOf(seller);
    const name = seller.memberName || seller.loginId;
    return period
      ? `${name}: ${sellerTypeCancelConfirm(period)}`
      : `${name}의 마지막 기간을 취소할까요? 이 기간을 넣을 때 자동으로 끝난 이전 기간이 있으면 종료일이 다시 비워집니다.`;
  };

  const onCancel = async (seller: Seller) => {
    const periodId = seller.cancellablePeriodId;
    if (!periodId) return;
    const name = seller.memberName || seller.loginId;
    setCancelling(true);
    setActionError('');
    setNotice('');
    try {
      const result = await AdminSellerTypeService.cancel(seller.memberId, periodId);
      setCancelTarget(null);
      setNotice(`${name}: ${sellerTypeCancelNotice(result)}`);
      await revalidate({ type: 'SELLER_TYPE', memberId: seller.memberId });
    } catch (e) {
      setCancelTarget(null);
      setActionError(errorText(e, '판매자 유형 기간을 취소하지 못했습니다.'));
      // 다른 관리자가 기간을 더 넣었으면(A0045) 목록이 달라졌으므로 다시 불러온다.
      void mutate();
    } finally {
      setCancelling(false);
    }
  };

  const columns: DataTableColumn<Seller>[] = [
    {
      key: 'seller',
      header: '판매자',
      cell: (seller) => (
        <div className="min-w-0">
          <p className="font-semibold text-brand-black">{seller.memberName || seller.loginId}</p>
          <p className="text-xs text-brand-gray-500">{seller.loginId}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: '기준일 유형',
      width: '120px',
      cell: (seller) => <SellerTypeBadge sellerType={seller.period?.sellerType ?? null} />,
    },
    {
      key: 'period',
      header: '적용 기간',
      width: '200px',
      cell: (seller) =>
        seller.period ? (
          <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-700">
            {formatPeriod(seller.period.effectiveFrom, seller.period.effectiveTo)}
          </span>
        ) : (
          <span className="text-brand-gray-400">—</span>
        ),
    },
    {
      key: 'next',
      header: '다음 기간',
      width: '190px',
      cell: (seller) =>
        seller.nextPeriod ? (
          <span className="text-xs tabular-nums text-brand-gray-700">{nextPeriodLabel(seller.nextPeriod)}</span>
        ) : (
          <span className="text-brand-gray-400">—</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">동작</span>,
      // 내용 폭에 맞춘다(버튼 글자가 줄바꿈되지 않게).
      width: '1%',
      align: 'right',
      cell: (seller) => {
        const name = seller.memberName || seller.loginId;
        return (
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => {
                setNotice('');
                setActionError('');
                setAdding({ memberId: seller.memberId, memberName: seller.memberName, loginId: seller.loginId });
              }}
              aria-label={`${name} 기간 추가`}
              className={`${rowActionButton} text-brand-blue hover:bg-brand-blue-soft`}
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              기간 추가
            </button>
            {seller.cancellablePeriodId && (
              <button
                type="button"
                onClick={() => setCancelTarget(seller)}
                disabled={cancelling}
                aria-label={`${name}의 마지막 기간 취소`}
                className={`${rowActionButton} text-danger hover:bg-danger-soft`}
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                취소
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="판매자 유형"
        description="판매자 유형 기간을 넣을 수 있는 활성 관리자 전체입니다. 기준일의 유형(급여형·인센티브형)과 다음 기간을 보고, 행에서 기간을 추가하거나 마지막 기간을 취소합니다. 권한(회원 유형)과 따로 관리합니다."
      />

      <div className="flex flex-col gap-4">
        <form
          role="search"
          aria-label="판매자 조건"
          onSubmit={(event) => {
            event.preventDefault();
            const keyword = new FormData(event.currentTarget).get('keyword');
            change({ keyword: typeof keyword === 'string' ? keyword.trim() : '' });
          }}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-gray-200 bg-white p-4"
        >
          <div className="w-44">
            <FormField label="기준일" htmlFor="seller-date">
              <TextInput
                id="seller-date"
                type="date"
                value={query.date}
                max="9999-12-31"
                className="tabular-nums"
                onChange={(event) => {
                  if (isValidLocalDate(event.target.value)) change({ date: event.target.value });
                }}
              />
            </FormField>
          </div>
          <div className="w-40">
            <FormField label="기준일 유형" htmlFor="seller-type">
              <Select
                id="seller-type"
                value={query.sellerType ?? ''}
                onChange={(event) => change({ sellerType: (event.target.value || undefined) as SellerTypeFilter | undefined })}
              >
                <option value="">전체</option>
                {SELLER_TYPE_FILTERS.map((filter) => (
                  <option key={filter} value={filter}>
                    {SELLER_TYPE_FILTER_LABEL[filter]}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className="min-w-48 flex-1">
            <FormField label="검색어" htmlFor="seller-keyword">
              {/* 주소의 검색어가 바뀌면(뒤로가기 등) 칸을 다시 채운다. */}
              <TextInput
                key={query.keyword}
                id="seller-keyword"
                name="keyword"
                type="search"
                defaultValue={query.keyword}
                maxLength={100}
                placeholder="아이디·이메일·이름"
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
          <PageSizeSelect value={query.size} onChange={(size) => change({ size })} className="ml-auto" />
        </form>

        {query.date !== today && (
          <Notice tone="info">
            <span className="tabular-nums">{query.date}</span> 기준 유형과 다음 기간입니다. 취소할 수 있는지는 기준일과 상관없이 지금
            기준입니다.
          </Notice>
        )}
        <SuccessMessage message={notice} />
        <FormError message={actionError} />

        <QueryState error={error} hasData={data != null} fallback="판매자 목록을 불러오지 못했습니다." onRetry={() => void mutate()}>
          <p className="text-xs text-brand-gray-500" aria-live="polite">
            {data ? `판매자 ${data.totalElements.toLocaleString('ko-KR')}명` : ''}
            {isValidating && data ? ' · 불러오는 중…' : ''}
          </p>
          <DataTable
            columns={columns}
            rows={data?.content ?? []}
            rowKey={(seller) => seller.memberId}
            loading={!data && isLoading}
            empty={
              filtered ? (
                <EmptyState
                  title="조건에 맞는 판매자가 없습니다."
                  description="검색 조건을 변경하거나 초기화해보세요."
                  action={
                    <button type="button" onClick={reset} className={secondaryButton}>
                      초기화
                    </button>
                  }
                />
              ) : (
                <EmptyState title="판매자가 없습니다." description="활성 관리자 회원이 생기면 여기에 보입니다." />
              )
            }
          />
          {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={(page) => update({ ...query, page })} />}
          <p className="text-xs text-brand-gray-500">{sellerTypeCancelRule(today)}</p>
        </QueryState>
      </div>

      <ConfirmDialog
        open={cancelTarget != null}
        tone="danger"
        title="판매자 유형 기간 취소"
        message={cancelTarget ? cancelMessage(cancelTarget) : ''}
        confirmLabel="기간 취소"
        busyLabel="취소 중…"
        busy={cancelling}
        onConfirm={() => cancelTarget && void onCancel(cancelTarget)}
        onCancel={() => setCancelTarget(null)}
      />

      {adding && (
        <SellerTypeDrawer
          seller={adding}
          today={today}
          onClose={() => setAdding(null)}
          onCreated={async (message) => {
            const name = adding.memberName || adding.loginId;
            setAdding(null);
            setNotice(`${name}: ${message}`);
            await revalidate({ type: 'SELLER_TYPE', memberId: adding.memberId });
          }}
        />
      )}
    </>
  );
}
