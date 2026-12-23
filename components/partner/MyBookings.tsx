'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import PageSizeSelect, { DEFAULT_PAGE_SIZE } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import { BookingStatusBadge, ConfirmationSummary } from '@/components/manager/partner-booking/shared';
import {
  QueryState,
  SuccessMessage,
  primaryButton,
  rowActionButton,
  secondaryButton,
} from '@/components/manager/sales/shared';
import { usePartnerBookings, useRevalidatePartner } from '@/hooks/partner/usePartner';
import { PartnerService } from '@/lib/api/partner';
import { formatKstDateTime, kstToday } from '@/lib/api/date-serializer';
import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABEL,
  type BookingStatus,
  type PartnerBooking,
  type PartnerBookingListParams,
} from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import { PARTNER_HOME } from '@/lib/auth/access';
import { canCancelBooking } from '@/lib/partner/booking-form';
import { holdExpiryText } from '@/lib/partner/hold-expiry';
import { requestFailureMessage } from '@/lib/partner/request-failure';
import PartnerBookingDetailDrawer from './PartnerBookingDetailDrawer';
import { PARTNER_PAGE_SIZES, StopNameCell } from './shared';

type BookingQuery = PartnerBookingListParams & { page: number; size: number };

const INITIAL_QUERY: BookingQuery = { page: 0, size: DEFAULT_PAGE_SIZE };

/**
 * 우리 회사 부킹: 상태로 거르고 정류장으로 찾는다. 병원명과 계약 개월 수, 만료 일시(없으면 만료 없음)와 처리 사유, 확정이면
 * 광고 기간과 계약 대상(병원) 이름을 보여 주고, 가부킹 신청은 신청을 취소할 수 있다. 단가와 등급은 보이지 않는다.
 */
export default function MyBookings() {
  const [query, setQuery] = useState(INITIAL_QUERY);
  const [today] = useState(() => kstToday());
  const { data, error, isLoading, isValidating, mutate } = usePartnerBookings(query);
  const revalidate = useRevalidatePartner();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PartnerBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [notice, setNotice] = useState<{ key: number; message: string } | null>(null);
  const filterId = useId();
  const filtered = !!(query.status || query.keyword);

  // 취소한 부킹이 거른 목록에서 빠져 보던 페이지가 없어지면 마지막 페이지로 옮긴다.
  const lastPage = data ? Math.max(0, data.totalPages - 1) : query.page;
  if (query.page > lastPage) setQuery({ ...query, page: lastPage });

  const openCancel = (booking: PartnerBooking) => {
    setNotice(null);
    setCancelError('');
    setCancelTarget(booking);
  };

  const confirmCancel = async (booking: PartnerBooking) => {
    setCancelling(true);
    try {
      await PartnerService.cancel(booking.bookingId);
      setCancelTarget(null);
      setDetailId(null);
      setNotice((current) => ({ key: (current?.key ?? 0) + 1, message: `부킹 신청을 취소했습니다: ${booking.stopName}` }));
    } catch (e) {
      setCancelError(
        requestFailureMessage(resultCodeOf(e), extractApiError(e, ''), {
          fallback: '부킹 신청을 취소하지 못했습니다.',
          unknownResult: '취소 결과를 확인하지 못했습니다. 새로 고친 목록에서 상태를 확인한 뒤 다시 시도하세요.',
        }),
      );
    } finally {
      setCancelling(false);
      void revalidate();
    }
  };

  const columns: DataTableColumn<PartnerBooking>[] = [
    { key: 'stop', header: '정류장', cell: (booking) => <StopNameCell stopName={booking.stopName} arsNo={booking.arsNo} /> },
    { key: 'status', header: '상태', cell: (booking) => <BookingStatusBadge status={booking.status} /> },
    {
      key: 'advertiser',
      header: '병원명',
      cell: (booking) => <span className="line-clamp-2 min-w-20 break-words">{booking.advertiserName || '—'}</span>,
    },
    {
      key: 'desiredStartDate',
      header: <span className="whitespace-nowrap">희망 시작일</span>,
      cell: (booking) => (
        <span className="flex flex-col">
          <DateText value={booking.desiredStartDate} />
          {booking.contractMonths !== undefined && (
            <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-500">{booking.contractMonths}개월</span>
          )}
        </span>
      ),
    },
    {
      key: 'confirmation',
      header: '확정 기간·계약 대상',
      cell: (booking) => <ConfirmationSummary confirmation={booking.confirmation} status={booking.status} today={today} />,
    },
    {
      key: 'holdExpiresAt',
      header: '만료 일시',
      cell: (booking) => <DateText value={booking.status === 'CONFIRMED' ? '—' : holdExpiryText(booking)} />,
    },
    {
      key: 'requester',
      header: '신청',
      cell: (booking) => (
        <div className="min-w-28">
          <p className="text-brand-black">{booking.requesterName}</p>
          <p className="whitespace-nowrap text-xs tabular-nums text-brand-gray-500">{formatKstDateTime(booking.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: '처리 사유',
      cell: (booking) => (
        <span className="line-clamp-2 min-w-32 whitespace-pre-line break-words text-brand-gray-700">
          {booking.decisionReason ?? '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '동작',
      width: '1%',
      align: 'right',
      cell: (booking) => (
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => setDetailId(booking.bookingId)}
            aria-label={`${bookingLabel(booking)} 부킹 자세히 보기`}
            className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
          >
            자세히
          </button>
          {canCancelBooking(booking.status) && (
            <button
              type="button"
              onClick={() => openCancel(booking)}
              aria-label={`${bookingLabel(booking)} 부킹 신청 취소`}
              className={`${rowActionButton} text-danger hover:bg-danger-soft`}
            >
              신청 취소
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="내 부킹"
        description="우리 회사가 신청한 부킹입니다. 동료가 신청한 부킹도 함께 나옵니다. 가부킹 신청인 부킹만 신청을 취소할 수 있습니다."
      />

      <div className="flex flex-col gap-4">
        <BookingFilter
          id={filterId}
          filtered={filtered}
          onSearch={(conditions) => setQuery((current) => ({ ...conditions, page: 0, size: current.size }))}
          onReset={() => setQuery((current) => ({ ...INITIAL_QUERY, size: current.size }))}
        />

        {notice && <CancelNotice key={notice.key} message={notice.message} />}

        <QueryState error={error} hasData={data != null} fallback="부킹 목록을 불러오지 못했습니다." onRetry={() => void mutate()}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-brand-gray-500" aria-live="polite">
              {data ? `부킹 ${data.totalElements.toLocaleString('ko-KR')}건` : ''}
              {isValidating && data ? ' · 불러오는 중…' : ''}
            </p>
            <PageSizeSelect
              value={query.size}
              onChange={(size) => setQuery((current) => ({ ...current, page: 0, size }))}
              options={PARTNER_PAGE_SIZES}
            />
          </div>
          <DataTable
            columns={columns}
            rows={data?.content ?? []}
            rowKey={(booking) => booking.bookingId}
            loading={!data && isLoading}
            empty={
              filtered ? (
                <EmptyState
                  title="조건에 맞는 부킹이 없습니다."
                  description="검색 조건을 변경하거나 초기화해보세요."
                  action={
                    <button type="reset" form={filterId} className={secondaryButton}>
                      초기화
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  title="아직 신청한 부킹이 없습니다."
                  description="정류장 찾기에서 부킹할 정류장을 골라 신청하세요."
                  action={
                    <Link href={PARTNER_HOME} className={primaryButton}>
                      정류장 찾기
                    </Link>
                  }
                />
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

      {detailId && (
        <PartnerBookingDetailDrawer bookingId={detailId} onClose={() => setDetailId(null)} onCancel={openCancel} />
      )}
      <ConfirmDialog
        open={cancelTarget != null}
        tone="danger"
        title="부킹 신청 취소"
        message={
          cancelTarget && (
            <span className="flex flex-col gap-2">
              <span>
                {cancelTarget.stopName} 부킹 신청을 취소합니다. 취소하면 정류장이 풀려 다른 회사가 부킹할 수 있고, 되돌릴 수
                없습니다.
              </span>
              {cancelError && (
                <span role="alert" className="text-danger">
                  {cancelError}
                </span>
              )}
            </span>
          )
        }
        confirmLabel="신청 취소"
        busyLabel="취소하는 중…"
        busy={cancelling}
        onConfirm={() => cancelTarget && void confirmCancel(cancelTarget)}
        onCancel={() => setCancelTarget(null)}
      />
    </>
  );
}

/** 동작 버튼의 이름. 이름이 같은 정류장(길 건너편 등)을 구분하려고 정류장 번호를 붙인다. */
const bookingLabel = (booking: PartnerBooking): string =>
  `${booking.stopName} (${stopNumberLabel({ arsNo: booking.arsNo ?? null })})`;

/** 취소 결과. 누른 "신청 취소"는 목록을 다시 읽으며 사라지므로 이 문구로 포커스를 옮긴다. */
function CancelNotice({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div ref={ref} tabIndex={-1} className="focus:outline-none">
      <SuccessMessage message={message} />
    </div>
  );
}

function DateText({ value }: { value: string }) {
  return <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-700">{value}</span>;
}

type BookingConditions = Omit<PartnerBookingListParams, 'page' | 'size'>;

/** 검색 조건. 상태는 고르면 바로, 검색어는 "검색"을 누르면 적용한다. */
function BookingFilter({
  id,
  filtered,
  onSearch,
  onReset,
}: {
  id: string;
  filtered: boolean;
  onSearch: (conditions: BookingConditions) => void;
  onReset: () => void;
}) {
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim() || undefined;
    onSearch({ status: text('status') as BookingStatus | undefined, keyword: text('keyword') });
  };

  return (
    <form
      id={id}
      role="search"
      aria-label="내 부킹 검색 조건"
      onSubmit={onSubmit}
      onReset={onReset}
      className="flex flex-wrap items-start gap-3 rounded-lg border border-brand-gray-200 bg-white p-4"
    >
      <div className="w-36">
        <FormField label="상태" htmlFor={`${id}-status`}>
          <Select id={`${id}-status`} name="status" defaultValue="" onChange={(event) => event.target.form?.requestSubmit()}>
            <option value="">전체</option>
            {BOOKING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {BOOKING_STATUS_LABEL[status]}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <div className="min-w-48 flex-1">
        <FormField label="검색어" htmlFor={`${id}-keyword`}>
          <TextInput id={`${id}-keyword`} name="keyword" type="search" maxLength={100} placeholder="정류장 이름·번호" />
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
