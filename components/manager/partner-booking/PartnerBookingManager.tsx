'use client';

import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import PageSizeSelect, { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import StopNumber from '@/components/common/StopNumber';
import {
  useBookingSetting,
  usePartnerBookings,
  useRevalidatePartnerBookings,
} from '@/hooks/manager/partner-booking/usePartnerBookings';
import { useSalesAgencies } from '@/hooks/manager/sales/useSalesPolicy';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import { formatKstDateTime, kstToday } from '@/lib/api/date-serializer';
import { RESULT_CODES, resultCodeOf } from '@/lib/api/result-codes';
import type { PageResult } from '@/lib/api/types';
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
  approvalUpdateBlockedReason,
  availableActions,
  failedBookings,
  toggleBooking,
  type BookingAdminAction,
  type BookingSelection,
  type FailedBooking,
} from '@/lib/partner-booking/actions';
import type { ApprovalMode } from '@/lib/partner-booking/approval';
import { partnerBookingKeys } from '@/lib/partner-booking/keys';
import { refreshSelection, vanishedFromPage, withoutUnavailable } from '@/lib/partner-booking/selection';
import { holdDaysText } from '@/lib/partner-booking/setting';
import { holdExpiryText } from '@/lib/partner/hold-expiry';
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
import ApprovalDrawer, { APPROVAL_MODE_LABEL, type ApprovalDone } from './ApprovalDrawer';
import BookingDetailDrawer from './BookingDetailDrawer';
import BookingProcessDrawer, { type ProcessAction } from './BookingProcessDrawer';
import HoldSettingDrawer from './HoldSettingDrawer';
import { ApprovalSummary, BookingStatusBadge, ZoneJudgementView, approvalPeriodText } from './shared';

type BookingQuery = AdminPartnerBookingListParams & { page: number; size: number };

const INITIAL_QUERY: BookingQuery = { status: 'PENDING', page: 0, size: DEFAULT_PAGE_SIZE };
/** 부킹 목록 API가 한 번에 주는 건수의 상한. 묶음 하나(정류장 100곳까지)도 한 번에 다 읽힌다. */
const MAX_PAGE_SIZE = 100;
const SIZE_OPTIONS = PAGE_SIZE_OPTIONS.filter((size) => size <= MAX_PAGE_SIZE);

/** 고른 부킹에 하는 동작. 승인 정보 수정은 상세에서도 연다. */
type SelectionAction = BookingAdminAction | 'UPDATE_APPROVAL';

const SELECTION_ACTIONS: SelectionAction[] = ['APPROVE', 'UPDATE_APPROVAL', 'REJECT', 'CANCEL_APPROVAL', 'EXTEND'];
const SELECTION_ACTION_LABEL: Record<SelectionAction, string> = {
  ...BOOKING_ADMIN_ACTION_LABEL,
  UPDATE_APPROVAL: APPROVAL_MODE_LABEL.UPDATE,
};
const ACTION_BUTTON: Record<SelectionAction, string> = {
  APPROVE: primaryButton,
  UPDATE_APPROVAL: secondaryButton,
  REJECT: dangerButton,
  CANCEL_APPROVAL: dangerButton,
  EXTEND: secondaryButton,
};

const selectionBlockedReason = (action: SelectionAction, bookings: AdminPartnerBooking[]) =>
  action === 'UPDATE_APPROVAL' ? approvalUpdateBlockedReason(bookings) : actionBlockedReason(action, bookings);

/** 처리를 연 곳. 상세에서 열었으면 결과를 상세 드로어 안에 보인다(목록으로 포커스를 빼앗지 않는다). */
type Origin = 'list' | 'detail';

/**
 * 처리하는 동작과 대상. 드로어를 연 뒤에 묶음 조회가 끝나도 대상이 바뀌지 않게 연 때의 부킹을 둔다.
 * 승인과 승인 정보 수정은 `ApprovalDrawer`, 나머지는 `BookingProcessDrawer`(건별 결과)가 한다.
 */
type Processing =
  | { kind: 'process'; action: ProcessAction; bookings: BookingSelection; origin: Origin }
  | { kind: 'approval'; mode: ApprovalMode; bookings: AdminPartnerBooking[]; origin: Origin };

interface ProcessResult {
  label: string;
  bookings: BookingSelection;
  successMessage: string;
  failed: FailedBooking[];
}

const toSelection = (bookings: readonly AdminPartnerBooking[]): BookingSelection =>
  new Map(bookings.map((booking) => [booking.bookingId, booking]));

/** 목록 한 쪽과 그 조건. 같은 조건을 다시 읽었을 때 빠진 고른 부킹을 찾는 데 쓴다. */
interface SeenPage {
  data: PageResult<AdminPartnerBooking>;
  key: string;
}

const withoutBookings = (selection: BookingSelection, bookingIds: readonly string[]): BookingSelection => {
  const next = new Map(selection);
  for (const bookingId of bookingIds) next.delete(bookingId);
  return next;
};

/**
 * 최고 관리자의 부킹 관리: 상태·파트너·신청일·정류장·종료일 지남으로 거르고, 여러 건이나 같은 묶음·같은 승인 그룹을 골라
 * 승인·승인 정보 수정·반려·가부킹 취소·기한 변경을 한다. 고른 부킹은 페이지와 조건을 바꿔도 남고, 무엇을 할 수 있는지는
 * `lib/partner-booking/actions.ts` 가 정한다. 맨 위에서 기본 유지 기간을 바꾼다.
 */
export default function PartnerBookingManager() {
  const [query, setQuery] = useState(INITIAL_QUERY);
  const { data, error, isLoading, isValidating, mutate } = usePartnerBookings(query);
  const revalidate = useRevalidatePartnerBookings();
  const [today] = useState(() => kstToday());
  const [selection, setSelection] = useState<BookingSelection>(new Map());
  const [processing, setProcessing] = useState<Processing | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailResult, setDetailResult] = useState<ProcessResult | null>(null);
  const [groupLoading, setGroupLoading] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [seenPage, setSeenPage] = useState<SeenPage | null>(null);
  const [recheckIds, setRecheckIds] = useState<string[]>([]);
  const filterId = useId();

  // 처리한 부킹이 목록에서 빠져 보던 페이지가 없어지면 마지막 페이지로 옮긴다.
  const lastPage = data ? Math.max(0, data.totalPages - 1) : query.page;
  if (query.page > lastPage) setQuery({ ...query, page: lastPage });

  // 목록을 다시 읽으면 고른 부킹을 새 값으로 덮는다(고른 때의 상태로 버튼을 정하지 않게).
  // 조건을 바꾸는 동안 보이는 앞 목록(isLoading)은 지금 조건의 값이 아니라 건너뛴다.
  if (data && !isLoading && data !== seenPage?.data) {
    const key = JSON.stringify(partnerBookingKeys.list(query));
    const refreshed = refreshSelection(selection, data.content);
    if (refreshed !== selection) setSelection(refreshed);
    // 같은 조건을 다시 읽었더니 빠진 고른 부킹은 처리됐거나 상태가 바뀌었을 수 있어 하나씩 다시 읽는다.
    if (seenPage?.key === key) {
      const vanished = vanishedFromPage(refreshed, seenPage.data.content.map((booking) => booking.bookingId), data.content);
      if (vanished.length > 0) setRecheckIds(vanished);
    }
    setSeenPage({ data, key });
  }

  useEffect(() => {
    if (recheckIds.length === 0) return;
    let alive = true;
    void Promise.allSettled(recheckIds.map((bookingId) => AdminPartnerBookingService.detail(bookingId))).then((results) => {
      if (!alive) return;
      const fresh = results.flatMap((item) => (item.status === 'fulfilled' ? [item.value.booking] : []));
      const gone = recheckIds.filter(
        (_, index) =>
          results[index].status === 'rejected' &&
          resultCodeOf((results[index] as PromiseRejectedResult).reason) === RESULT_CODES.BOOKING_NOT_FOUND,
      );
      setSelection((current) => refreshSelection(current, fresh, gone));
      setRecheckIds([]);
    });
    return () => {
      alive = false;
    };
  }, [recheckIds]);

  /** 상세에서 읽은 부킹으로 고른 값을 덮는다. */
  const refreshFromDetail = useCallback((booking: AdminPartnerBooking) => {
    setSelection((current) => refreshSelection(current, [booking]));
  }, []);

  const selected = [...selection.values()];
  const filtered =
    query.status !== INITIAL_QUERY.status ||
    !!(query.agencyId || query.keyword || query.createdFrom || query.createdTo || query.endedOnly);

  const open = (next: Processing) => {
    if (next.origin === 'list') setResult(null);
    else setDetailResult(null);
    setGroupError('');
    setProcessing(next);
  };

  const startAction = (action: SelectionAction) => {
    if (action === 'APPROVE' || action === 'UPDATE_APPROVAL') {
      open({ kind: 'approval', mode: action === 'APPROVE' ? 'APPROVE' : 'UPDATE', bookings: selected, origin: 'list' });
    } else {
      open({ kind: 'process', action, bookings: selection, origin: 'list' });
    }
  };

  const showResult = (origin: Origin, next: ProcessResult) => {
    if (origin === 'list') setResult(next);
    else setDetailResult(next);
  };

  const onProcessed = (target: Extract<Processing, { kind: 'process' }>, response: BookingProcessResponse) => {
    const label = BOOKING_ADMIN_ACTION_LABEL[target.action];
    showResult(target.origin, {
      label,
      bookings: target.bookings,
      successMessage: response.successCount > 0 ? `${label}: ${response.successCount}건을 처리했습니다.` : '',
      failed: failedBookings([...target.bookings.values()], response),
    });
    setProcessing(null);
    if (target.origin === 'list') setSelection(new Map());
    void revalidate();
  };

  const onApproved = (origin: Origin, done: ApprovalDone) => {
    const period = approvalPeriodText(done.request);
    showResult(origin, {
      label: APPROVAL_MODE_LABEL[done.mode],
      bookings: toSelection(done.bookings),
      successMessage:
        done.mode === 'APPROVE'
          ? `가부킹 ${done.bookings.length}건을 승인했습니다. 계약 기간 ${period}, 계약 대상 ${done.targetName}`
          : `가부킹 ${done.bookings.length}건의 승인 정보를 바꿨습니다. 계약 기간 ${period}, 계약 대상 ${done.targetName}`,
      failed: [],
    });
    setProcessing(null);
    setSelection((current) => withoutBookings(current, done.bookings.map((booking) => booking.bookingId)));
    void revalidate();
  };

  const selectGroup = async (
    params: Pick<AdminPartnerBookingListParams, 'bookingGroupId' | 'approvalGroupId' | 'status'>,
    status: BookingStatus,
    what: string,
  ) => {
    setGroupError('');
    setGroupLoading(true);
    try {
      const group = await AdminPartnerBookingService.list({ ...params, size: MAX_PAGE_SIZE });
      setSelection((current) => addGroupToSelection(current, group.content, status));
    } catch (e) {
      setGroupError(errorText(e, `${what}을 불러오지 못했습니다.`));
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
      header: <span className="whitespace-nowrap">구역 판정</span>,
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
    {
      key: 'approval',
      header: '기간·계약 대상',
      cell: (booking) => <ApprovalSummary approval={booking.approval} status={booking.status} today={today} />,
    },
    {
      key: 'holdExpiresAt',
      header: <span className="whitespace-nowrap">만료 일시</span>,
      cell: (booking) => <DateText value={holdExpiryText(booking)} />,
    },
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
              onClick={() => void selectGroup({ bookingGroupId: booking.bookingGroupId }, booking.status, '같은 묶음')}
              disabled={groupLoading}
              aria-label={`${booking.stopName} 부킹과 같은 묶음 고르기`}
              className={`${rowActionButton} text-brand-blue hover:bg-brand-blue-soft`}
            >
              묶음 고르기
            </button>
          )}
          {booking.status === 'APPROVED' && booking.approval && (
            <button
              type="button"
              onClick={() =>
                booking.approval &&
                void selectGroup({ approvalGroupId: booking.approval.groupId, status: 'APPROVED' }, 'APPROVED', '같은 그룹')
              }
              disabled={groupLoading}
              aria-label={`${booking.stopName} 부킹과 같은 승인 그룹 고르기`}
              className={`${rowActionButton} text-brand-blue hover:bg-brand-blue-soft`}
            >
              같은 그룹 고르기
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
        description="파트너의 가부킹 신청을 기간·계약 대상과 함께 승인하거나 반려하고, 가부킹 완료의 승인 정보 수정·가부킹 취소와 기한 변경을 처리합니다."
      />

      <div className="flex flex-col gap-4">
        <HoldSettingBar />
        <BookingFilter
          id={filterId}
          filtered={filtered}
          onSearch={(conditions) => setQuery((current) => ({ ...conditions, page: 0, size: current.size }))}
          onReset={() => setQuery((current) => ({ ...INITIAL_QUERY, size: current.size }))}
        />

        {result && <ProcessResultMessage result={result} />}
        <FormError message={groupError} />

        <SelectionBar
          selected={selected}
          onAction={startAction}
          onClear={() => setSelection(new Map())}
          onClearUnavailable={() => setSelection((current) => withoutUnavailable(current))}
        />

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
                <EmptyState title="가부킹 신청이 없습니다." description="다른 상태의 부킹은 상태를 바꿔 찾아보세요." />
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
        <BookingDetailDrawer
          key={detailId}
          bookingId={detailId}
          onLoaded={refreshFromDetail}
          notice={detailResult && <ProcessResultMessage result={detailResult} />}
          onClose={() => {
            setDetailId(null);
            setDetailResult(null);
          }}
          onEditApproval={(group) => open({ kind: 'approval', mode: 'UPDATE', bookings: group, origin: 'detail' })}
          onChangeHold={(booking) =>
            open({ kind: 'process', action: 'EXTEND', bookings: toSelection([booking]), origin: 'detail' })
          }
        />
      )}
      {/* 상세에서 열면 상세 드로어 위에 겹친다(나중에 열린 것이 위다). */}
      {processing?.kind === 'process' && (
        <BookingProcessDrawer
          action={processing.action}
          bookings={[...processing.bookings.values()]}
          onClose={() => setProcessing(null)}
          onProcessed={(response) => onProcessed(processing, response)}
          onFailed={() => void revalidate()}
        />
      )}
      {processing?.kind === 'approval' && (
        <ApprovalDrawer
          mode={processing.mode}
          bookings={processing.bookings}
          onClose={() => setProcessing(null)}
          onDone={(done) => onApproved(processing.origin, done)}
          onRemove={(bookingIds) => setSelection((current) => withoutBookings(current, bookingIds))}
          onFailed={() => void revalidate()}
        />
      )}
    </>
  );
}

function DateText({ value }: { value: string }) {
  return <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-700">{value}</span>;
}

type BookingConditions = Omit<AdminPartnerBookingListParams, 'page' | 'size' | 'bookingGroupId' | 'approvalGroupId'>;

/**
 * 검색 조건. 상태·파트너·종료일 지남은 고르면 바로, 신청일과 검색어는 "검색"을 누르면 함께 적용한다.
 * 종료일 지남은 가부킹 완료만 해당해 켜면 상태를 가부킹 완료로 바꾼다.
 */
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
      endedOnly: form.get('endedOnly') === 'on' || undefined,
    });
  };

  const onEndedOnlyChange = (event: ChangeEvent<HTMLInputElement>) => {
    const form = event.target.form;
    const status = form?.elements.namedItem('status');
    if (event.target.checked && status instanceof HTMLSelectElement) status.value = 'APPROVED';
    form?.requestSubmit();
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
        <label className="flex items-center gap-2 self-end py-2 text-sm text-brand-black">
          <input
            type="checkbox"
            name="endedOnly"
            onChange={onEndedOnlyChange}
            className="h-4 w-4 accent-brand-black focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
          <span className="whitespace-nowrap">종료일 지남만</span>
        </label>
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

/**
 * 고른 건수와 다섯 동작. 할 수 없는 동작은 끄고 이유를 아래에 보여 준다. 회사가 섞이면 승인과 승인 정보 수정만 꺼진다
 * (반려·가부킹 취소·기한 변경은 회사가 섞여도 된다).
 */
function SelectionBar({
  selected,
  onAction,
  onClear,
  onClearUnavailable,
}: {
  selected: AdminPartnerBooking[];
  onAction: (action: SelectionAction) => void;
  onClear: () => void;
  /** 할 수 있는 동작이 없어진(끝난) 부킹만 뺀다. 다른 쪽에서 고른 것은 목록에서 체크를 풀 수 없어서다. */
  onClearUnavailable: () => void;
}) {
  const reasonsId = useId();
  const unavailable = selected.filter((booking) => availableActions(booking.status).length === 0).length;
  const blocked = SELECTION_ACTIONS.map((action) => ({ action, reason: selectionBlockedReason(action, selected) }));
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
            {SELECTION_ACTION_LABEL[action]}
          </button>
        ))}
        {selected.length > 0 && (
          <button type="button" onClick={onClear} className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}>
            모두 빼기
          </button>
        )}
        {unavailable > 0 && (
          <button
            type="button"
            onClick={onClearUnavailable}
            className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
          >
            처리할 수 없는 {unavailable}건 빼기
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
function ProcessResultMessage({ result }: { result: ProcessResult }): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const { label } = result;

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div ref={ref} tabIndex={-1} className="flex flex-col gap-2 focus:outline-none">
      <SuccessMessage message={result.successMessage} />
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

/** 기본 유지 기간과 바꾸기. 바꿔도 이미 있는 부킹은 그대로다. */
function HoldSettingBar() {
  const { data, error, mutate } = useBookingSetting();
  const revalidate = useRevalidatePartnerBookings();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');

  return (
    <section
      aria-label="기본 유지 기간"
      className="flex flex-col gap-2 rounded-lg border border-brand-gray-200 bg-white px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-brand-black">
          <span className="font-semibold">기본 유지 기간</span>{' '}
          <span className="tabular-nums">{data ? holdDaysText(data) : error ? '—' : '불러오는 중…'}</span>
          <span className="ml-2 text-xs text-brand-gray-500">
            새로 신청하거나 승인한 부킹의 만료 일시를 정합니다. 바꿔도 이미 있는 부킹은 그대로입니다.
          </span>
        </p>
        <button
          type="button"
          disabled={!data}
          onClick={() => {
            setNotice('');
            setEditing(true);
          }}
          className={secondaryButton}
        >
          기본 유지 기간 변경
        </button>
      </div>
      {error && <QueryError error={error} fallback="기본 유지 기간을 불러오지 못했습니다." onRetry={() => void mutate()} />}
      <SuccessMessage message={notice} />
      {editing && data && (
        <HoldSettingDrawer
          setting={data}
          onClose={() => setEditing(false)}
          onSaved={async (saved) => {
            setEditing(false);
            setNotice(`기본 유지 기간을 바꿨습니다: ${holdDaysText(saved)}`);
            await revalidate({ type: 'SETTING' });
          }}
        />
      )}
    </section>
  );
}
