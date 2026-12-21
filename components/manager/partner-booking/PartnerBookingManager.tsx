'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import PageSizeSelect, { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import StopNumber from '@/components/common/StopNumber';
import { usePartnerBookings, useRevalidatePartnerBookings } from '@/hooks/manager/partner-booking/usePartnerBookings';
import { useSalesAgencies } from '@/hooks/manager/sales/useSalesPolicy';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import { formatKstDateTime } from '@/lib/api/date-serializer';
import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABEL,
  type AdminPartnerBooking,
  type AdminPartnerBookingListParams,
  type BookingProcessResponse,
  type BookingStatus,
} from '@/lib/api/partner-model';
import { SALES_AGENCY_STATUS_LABEL } from '@/lib/api/sales-model';
import { stopNumberLabel } from '@/lib/api/stop-model';
import {
  BOOKING_ADMIN_ACTION_LABEL,
  actionBlockedReason,
  addGroupToSelection,
  availableActions,
  failedBookings,
  toggleBooking,
  type BookingAdminAction,
  type BookingSelection,
  type FailedBooking,
} from '@/lib/partner-booking/actions';
import {
  FormError,
  QueryError,
  QueryState,
  SuccessMessage,
  dangerButton,
  errorText,
  primaryButton,
  rowActionButton,
  secondaryButton,
} from '../sales/shared';
import { Notice } from '../sales/version/VersionCompare';
import BookingDetailDrawer from './BookingDetailDrawer';
import BookingProcessDrawer from './BookingProcessDrawer';
import { BookingStatusBadge, ZoneJudgementView } from './shared';

type BookingQuery = AdminPartnerBookingListParams & { page: number; size: number };

const INITIAL_QUERY: BookingQuery = { status: 'PENDING', page: 0, size: DEFAULT_PAGE_SIZE };
/** 부킹 목록 API가 한 번에 주는 건수의 상한. 묶음 하나(정류장 100곳까지)도 한 번에 다 읽힌다. */
const MAX_PAGE_SIZE = 100;
const SIZE_OPTIONS = PAGE_SIZE_OPTIONS.filter((size) => size <= MAX_PAGE_SIZE);

const ACTIONS = Object.keys(BOOKING_ADMIN_ACTION_LABEL) as BookingAdminAction[];
const ACTION_BUTTON: Record<BookingAdminAction, string> = {
  APPROVE: primaryButton,
  REJECT: dangerButton,
  CANCEL_APPROVAL: dangerButton,
  EXTEND: secondaryButton,
};

/** 처리하는 동작과 대상. 드로어를 연 뒤에 묶음 조회가 끝나도 대상이 바뀌지 않게 연 때의 선택을 둔다. */
interface Processing {
  action: BookingAdminAction;
  bookings: BookingSelection;
}

interface ProcessResult extends Processing {
  successCount: number;
  failed: FailedBooking[];
}

/**
 * 최고 관리자의 부킹 관리: 상태·파트너·신청일·정류장으로 거르고, 여러 건이나 같은 묶음을 골라 승인·반려·확정 취소·기한
 * 연장한다. 고른 부킹은 페이지와 조건을 바꿔도 남고, 무엇을 할 수 있는지는 `lib/partner-booking/actions.ts` 가 정한다.
 */
export default function PartnerBookingManager() {
  const [query, setQuery] = useState(INITIAL_QUERY);
  const { data, error, isLoading, isValidating, mutate } = usePartnerBookings(query);
  const revalidate = useRevalidatePartnerBookings();
  const [selection, setSelection] = useState<BookingSelection>(new Map());
  const [processing, setProcessing] = useState<Processing | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [groupLoading, setGroupLoading] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [result, setResult] = useState<ProcessResult | null>(null);
  const filterId = useId();

  // 처리한 부킹이 목록에서 빠져 보던 페이지가 없어지면 마지막 페이지로 옮긴다.
  const lastPage = data ? Math.max(0, data.totalPages - 1) : query.page;
  if (query.page > lastPage) setQuery({ ...query, page: lastPage });

  const selected = [...selection.values()];
  const filtered =
    query.status !== INITIAL_QUERY.status || !!(query.agencyId || query.keyword || query.createdFrom || query.createdTo);

  const startProcessing = (action: BookingAdminAction) => {
    setResult(null);
    setGroupError('');
    setProcessing({ action, bookings: selection });
  };

  const onProcessed = (target: Processing, response: BookingProcessResponse) => {
    setResult({
      ...target,
      successCount: response.successCount,
      failed: failedBookings([...target.bookings.values()], response),
    });
    setProcessing(null);
    setSelection(new Map());
    void revalidate();
  };

  const selectGroup = async ({ bookingGroupId, status }: AdminPartnerBooking) => {
    setGroupError('');
    setGroupLoading(true);
    try {
      const group = await AdminPartnerBookingService.list({ bookingGroupId, size: MAX_PAGE_SIZE });
      setSelection((current) => addGroupToSelection(current, group.content, status));
    } catch (e) {
      setGroupError(errorText(e, '같은 묶음을 불러오지 못했습니다.'));
    } finally {
      setGroupLoading(false);
    }
  };

  const columns: DataTableColumn<AdminPartnerBooking>[] = [
    {
      key: 'select',
      header: <span className="whitespace-nowrap">선택</span>,
      width: '1%',
      align: 'center',
      cell: (booking) => {
        const checked = selection.has(booking.bookingId);
        return (
          <input
            type="checkbox"
            checked={checked}
            // 끝난 부킹에는 할 수 있는 동작이 없다. 고른 뒤에 끝난 부킹은 뺄 수 있게 둔다.
            disabled={!checked && availableActions(booking.status).length === 0}
            onChange={() => setSelection((current) => toggleBooking(current, booking))}
            aria-label={`${booking.stopName} ${booking.agencyName} 부킹 고르기`}
            className="h-4 w-4 accent-brand-black focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        );
      },
    },
    {
      key: 'stop',
      header: '정류장·등급',
      cell: (booking) => (
        <div className="relative min-w-36">
          <p className="font-semibold text-brand-black">
            {booking.stopName}
            {booking.salesGrade && (
              <span className="ml-1.5 whitespace-nowrap rounded bg-brand-gray-100 px-1.5 py-0.5 text-xs text-brand-gray-700">
                {booking.salesGrade}
              </span>
            )}
          </p>
          <StopNumber stop={{ stopId: booking.standardStopId, arsNo: booking.arsNo ?? null }} />
        </div>
      ),
    },
    { key: 'status', header: '상태', cell: (booking) => <BookingStatusBadge status={booking.status} /> },
    {
      key: 'zone',
      header: '구역 판정',
      cell: (booking) => <ZoneJudgementView booking={booking} />,
    },
    {
      key: 'agency',
      header: '파트너·신청',
      cell: (booking) => (
        <div className="min-w-32">
          <p className="text-brand-black">{booking.agencyName}</p>
          <p className="text-xs text-brand-gray-500">{booking.requesterName}</p>
          <p className="whitespace-nowrap text-xs tabular-nums text-brand-gray-500">{formatKstDateTime(booking.createdAt)} 신청</p>
        </div>
      ),
    },
    {
      key: 'advertiser',
      header: '광고주',
      cell: (booking) => <span className="line-clamp-2 min-w-20 break-words">{booking.advertiserName ?? '—'}</span>,
    },
    { key: 'desiredStartDate', header: '희망 시작일', cell: (booking) => <DateText value={booking.desiredStartDate} /> },
    { key: 'holdExpiresAt', header: '만료 일시', cell: (booking) => <DateText value={formatKstDateTime(booking.holdExpiresAt)} /> },
    {
      key: 'actions',
      header: '동작',
      width: '1%',
      align: 'right',
      cell: (booking) => (
        <div className="flex justify-end gap-1">
          {availableActions(booking.status).length > 0 && (
            <button
              type="button"
              onClick={() => void selectGroup(booking)}
              disabled={groupLoading}
              aria-label={`${booking.stopName} 부킹과 같은 묶음 고르기`}
              className={`${rowActionButton} text-brand-blue hover:bg-brand-blue-soft`}
            >
              묶음 고르기
            </button>
          )}
          <button
            type="button"
            onClick={() => setDetailId(booking.bookingId)}
            aria-label={`${booking.stopName} 부킹 자세히 보기`}
            className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
          >
            자세히
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="부킹 관리"
        description="파트너가 신청한 부킹을 승인하거나 반려하고, 확정된 부킹의 취소와 기한 연장을 처리합니다."
      />

      <div className="flex flex-col gap-4">
        <BookingFilter
          id={filterId}
          filtered={filtered}
          onSearch={(conditions) => setQuery((current) => ({ ...conditions, page: 0, size: current.size }))}
          onReset={() => setQuery((current) => ({ ...INITIAL_QUERY, size: current.size }))}
        />

        {result && <ProcessResultMessage result={result} />}
        <FormError message={groupError} />

        <SelectionBar selected={selected} onAction={startProcessing} onClear={() => setSelection(new Map())} />

        <QueryState error={error} hasData={data != null} fallback="부킹 목록을 불러오지 못했습니다." onRetry={() => void mutate()}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-brand-gray-500" aria-live="polite">
              {data ? `부킹 ${data.totalElements.toLocaleString('ko-KR')}건` : ''}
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
                <EmptyState title="승인을 기다리는 부킹이 없습니다." description="다른 상태의 부킹은 상태를 바꿔 찾아보세요." />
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

      {processing && (
        <BookingProcessDrawer
          action={processing.action}
          bookings={[...processing.bookings.values()]}
          onClose={() => setProcessing(null)}
          onProcessed={(response) => onProcessed(processing, response)}
          onFailed={() => void revalidate()}
        />
      )}
      {detailId && <BookingDetailDrawer bookingId={detailId} onClose={() => setDetailId(null)} />}
    </>
  );
}

function DateText({ value }: { value: string }) {
  return <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-700">{value}</span>;
}

type BookingConditions = Omit<AdminPartnerBookingListParams, 'page' | 'size' | 'bookingGroupId'>;

/** 검색 조건. 상태와 파트너는 고르면 바로, 신청일과 검색어는 "검색"을 누르면 함께 적용한다. */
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
  const agencies = useSalesAgencies();
  const [rangeError, setRangeError] = useState('');

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim() || undefined;
    const createdFrom = text('createdFrom');
    const createdTo = text('createdTo');
    if (createdFrom && createdTo && createdFrom > createdTo) {
      setRangeError('시작 날짜와 같거나 뒤여야 합니다.');
      return;
    }
    setRangeError('');
    onSearch({
      status: text('status') as BookingStatus | undefined,
      agencyId: text('agencyId'),
      keyword: text('keyword'),
      createdFrom,
      createdTo,
    });
  };

  return (
    <>
      <form
        id={id}
        role="search"
        aria-label="부킹 검색 조건"
        onSubmit={onSubmit}
        onReset={() => {
          setRangeError('');
          onReset();
        }}
        className="flex flex-wrap items-start gap-3 rounded-lg border border-brand-gray-200 bg-white p-4"
      >
        <div className="w-36">
          <FormField label="상태" htmlFor={`${id}-status`}>
            <Select
              id={`${id}-status`}
              name="status"
              defaultValue={INITIAL_QUERY.status}
              onChange={(event) => event.target.form?.requestSubmit()}
            >
              <option value="">전체</option>
              {BOOKING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {BOOKING_STATUS_LABEL[status]}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className="w-48">
          <FormField label="파트너" htmlFor={`${id}-agency`}>
            <Select
              id={`${id}-agency`}
              name="agencyId"
              defaultValue=""
              onChange={(event) => event.target.form?.requestSubmit()}
            >
              <option value="">전체</option>
              {agencies.data?.map((agency) => (
                <option key={agency.id} value={agency.id}>
                  {agency.name}
                  {agency.status === 'INACTIVE' && ` (${SALES_AGENCY_STATUS_LABEL.INACTIVE})`}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className="w-40">
          <FormField label="신청일(부터)" htmlFor={`${id}-from`}>
            <TextInput id={`${id}-from`} name="createdFrom" type="date" max="9999-12-31" className="tabular-nums" />
          </FormField>
        </div>
        <div className="w-40">
          <FormField label="신청일(까지)" htmlFor={`${id}-to`} error={rangeError}>
            <TextInput id={`${id}-to`} name="createdTo" type="date" max="9999-12-31" className="tabular-nums" />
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
      {agencies.error && (
        <QueryError error={agencies.error} fallback="파트너 목록을 불러오지 못했습니다." onRetry={() => void agencies.mutate()} />
      )}
    </>
  );
}

/** 고른 건수와 네 동작. 할 수 없는 동작은 끄고 이유를 아래에 보여 준다. */
function SelectionBar({
  selected,
  onAction,
  onClear,
}: {
  selected: AdminPartnerBooking[];
  onAction: (action: BookingAdminAction) => void;
  onClear: () => void;
}) {
  const reasonsId = useId();
  const blocked = ACTIONS.map((action) => ({ action, reason: actionBlockedReason(action, selected) }));
  const reasons = [...new Set(blocked.flatMap(({ reason }) => reason ?? []))];

  return (
    <section
      aria-label="고른 부킹 처리"
      className="flex flex-col gap-2 rounded-lg border border-brand-gray-200 bg-white px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-2 text-sm font-semibold text-brand-black" aria-live="polite">
          고른 부킹 <span className="tabular-nums">{selected.length}</span>건
        </p>
        {blocked.map(({ action, reason }) => (
          <button
            key={action}
            type="button"
            disabled={reason !== null}
            aria-describedby={reason !== null ? reasonsId : undefined}
            onClick={() => onAction(action)}
            className={ACTION_BUTTON[action]}
          >
            {BOOKING_ADMIN_ACTION_LABEL[action]}
          </button>
        ))}
        {selected.length > 0 && (
          <button type="button" onClick={onClear} className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}>
            모두 빼기
          </button>
        )}
      </div>
      {reasons.length > 0 && (
        <ul id={reasonsId} className="text-xs text-brand-gray-600">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 처리 결과. 드로어가 닫히면 누른 버튼이 꺼져 포커스를 돌려받지 못하므로 결과로 포커스를 옮긴다. */
function ProcessResultMessage({ result }: { result: ProcessResult }) {
  const ref = useRef<HTMLDivElement>(null);
  const label = BOOKING_ADMIN_ACTION_LABEL[result.action];

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div ref={ref} tabIndex={-1} className="flex flex-col gap-2 focus:outline-none">
      <SuccessMessage message={result.successCount > 0 ? `${label}: ${result.successCount}건을 처리했습니다.` : ''} />
      {result.failed.length > 0 && (
        <Notice tone="danger">
          <p className="font-semibold">
            {label}: {result.failed.length}건은 처리하지 못했습니다. 새로 고친 목록에서 상태를 확인하세요.
          </p>
          <ul className="mt-1 max-h-60 list-disc overflow-y-auto pl-5">
            {result.failed.map(({ bookingId, stopName, message }) => {
              const booking = result.bookings.get(bookingId);
              return (
                <li key={bookingId}>
                  {stopName}
                  {booking && ` (${stopNumberLabel({ arsNo: booking.arsNo ?? null })}, ${booking.agencyName})`}: {message}
                </li>
              );
            })}
          </ul>
        </Notice>
      )}
    </div>
  );
}
