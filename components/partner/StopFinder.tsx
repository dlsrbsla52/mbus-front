'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Search, X } from 'lucide-react';
import DataTable, { type DataTableColumn } from '@/components/common/DataTable';
import EmptyState from '@/components/common/EmptyState';
import FormField, { TextInput } from '@/components/common/FormField';
import PageHeader from '@/components/common/PageHeader';
import PageSizeSelect, { DEFAULT_PAGE_SIZE } from '@/components/common/PageSizeSelect';
import Pagination from '@/components/common/Pagination';
import StopNumber from '@/components/common/StopNumber';
import { QueryState, primaryButton, rowActionButton, secondaryButton } from '@/components/manager/sales/shared';
import { usePartnerStops, useRevalidatePartner } from '@/hooks/partner/usePartner';
import { kstToday } from '@/lib/api/date-serializer';
import type { PartnerStop, PartnerStopListParams } from '@/lib/api/partner-model';
import { stopNumberLabel, stopOptionLabel } from '@/lib/api/stop-model';
import { MAX_CONTRACT_MONTHS, MIN_CONTRACT_MONTHS, parseContractMonths } from '@/lib/partner/booking-form';
import {
  MAX_BOOKING_STOPS,
  canSelectStop,
  selectionAfterBooking,
  selectionAfterPeriodChange,
  toggleStop,
  type StopPeriod,
  type StopSelection,
} from '@/lib/partner/selection';
import { stopsOfPeriod } from '@/lib/partner/stop-list';
import { isValidLocalDate } from '@/lib/api/date-serializer';
import BookingRequestDrawer from './BookingRequestDrawer';
import { PARTNER_PAGE_SIZES, StopStateBadge } from './shared';

type StopQuery = PartnerStopListParams & { page: number; size: number };

/**
 * 부킹 신청(정류장 찾기): 희망 시작일과 계약 개월 수(선택)로 정한 기간 기준으로 정류장 상태를 보고, 부킹 가능한 곳을 100곳까지 골라 한 번에
 * 신청한다. 고른 정류장은 페이지나 검색어를 바꿔도 남고, 기간을 바꾸면 비운다(상태가 기간에 따라 다르다).
 */
export default function StopFinder() {
  const [today] = useState(kstToday);
  const [query, setQuery] = useState<StopQuery>({ startDate: today, page: 0, size: DEFAULT_PAGE_SIZE });
  const { data: loaded, error, isValidating, mutate } = usePartnerStops(query);
  const data = stopsOfPeriod(loaded, query);
  const revalidate = useRevalidatePartner();
  const [selection, setSelection] = useState<StopSelection>(new Map());
  const [requesting, setRequesting] = useState(false);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const focusSummaryOnClose = useRef(false);
  const filterId = useId();
  const filtered = !!query.keyword || query.startDate !== today || query.contractMonths !== undefined;

  /** 누른 "빼기"가 사라지므로 고른 정류장 수로 포커스를 옮긴다. */
  const changeSelection = (next: StopSelection) => {
    setSelection(next);
    summaryRef.current?.focus({ preventScroll: true });
  };

  const closeRequest = () => {
    focusSummaryOnClose.current = selection.size === 0;
    setRequesting(false);
  };

  // 고른 정류장이 없어지면 "부킹 신청하기"가 꺼져 드로어가 포커스를 돌려줄 곳이 없다. 드로어가 닫힌 뒤 고른 정류장 수로 옮긴다.
  useEffect(() => {
    if (requesting || !focusSummaryOnClose.current) return;
    focusSummaryOnClose.current = false;
    summaryRef.current?.focus({ preventScroll: true });
  }, [requesting]);

  const search = (period: StopPeriod, keyword: string | undefined) => {
    setSelection((current) => selectionAfterPeriodChange(current, query, period));
    setQuery((current) => ({ ...period, keyword, page: 0, size: current.size }));
  };

  const columns: DataTableColumn<PartnerStop>[] = [
    {
      key: 'select',
      header: <span className="whitespace-nowrap">선택</span>,
      width: '1%',
      align: 'center',
      cell: (stop) => (
        <input
          type="checkbox"
          checked={selection.has(stop.stopId)}
          disabled={!canSelectStop(selection, stop)}
          onChange={() => setSelection((current) => toggleStop(current, stop))}
          aria-label={`${stopOptionLabel({ stopId: stop.standardStopId, arsNo: stop.arsNo ?? null, name: stop.stopName })} 고르기`}
          className="h-4 w-4 accent-brand-black focus:outline-none focus:ring-2 focus:ring-brand-blue"
        />
      ),
    },
    {
      key: 'stop',
      header: '정류장',
      cell: (stop) => (
        <div className="min-w-36">
          <p className="font-semibold text-brand-black">{stop.stopName}</p>
          <StopNumber stop={{ stopId: stop.standardStopId, arsNo: stop.arsNo ?? null }} />
        </div>
      ),
    },
    {
      key: 'state',
      header: '상태',
      cell: (stop) => <StopStateBadge state={stop.state} />,
    },
  ];

  return (
    <>
      <PageHeader
        title="부킹 신청"
        description="희망 시작일에 부킹할 수 있는 정류장을 찾아 여러 곳을 한 번에 신청합니다."
      />

      <div className="flex flex-col gap-4">
        <StopFilter
          id={filterId}
          today={today}
          filtered={filtered}
          hasSelection={selection.size > 0}
          onSearch={search}
          onReset={() => search({ startDate: today }, undefined)}
        />

        <QueryState error={error} hasData={data != null} fallback="정류장 목록을 불러오지 못했습니다." onRetry={() => void mutate()}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-brand-gray-500" aria-live="polite">
              {data ? `정류장 ${data.totalElements.toLocaleString('ko-KR')}곳 · ${periodText(query)} 기준` : ''}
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
            rowKey={(stop) => stop.stopId}
            loading={!data && isValidating}
            empty={
              query.keyword ? (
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
                <EmptyState title="부킹할 수 있는 정류장이 없습니다." />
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

        <RequestBar
          selection={selection}
          summaryRef={summaryRef}
          onRequest={() => setRequesting(true)}
          onChange={changeSelection}
        />
      </div>

      {requesting && (
        <BookingRequestDrawer
          selection={selection}
          startDate={query.startDate}
          contractMonths={query.contractMonths}
          onSelectionChange={setSelection}
          onClose={closeRequest}
          onBooked={(response) => {
            setSelection((current) => selectionAfterBooking(current, response));
            void revalidate();
          }}
          onFailed={() => void revalidate()}
        />
      )}
    </>
  );
}

/** 정류장 상태를 정한 기간. 개월 수가 없으면 희망 시작일만 적는다. */
const periodText = ({ startDate, contractMonths }: StopPeriod) =>
  contractMonths === undefined ? `희망 시작일 ${startDate}` : `희망 시작일 ${startDate}부터 ${contractMonths}개월`;

/** 희망 시작일, 계약 개월 수(선택), 검색어. 모두 "검색"을 누르면 적용한다. */
function StopFilter({
  id,
  today,
  filtered,
  hasSelection,
  onSearch,
  onReset,
}: {
  id: string;
  today: string;
  filtered: boolean;
  hasSelection: boolean;
  onSearch: (period: StopPeriod, keyword: string | undefined) => void;
  onReset: () => void;
}) {
  const [dateError, setDateError] = useState<string | undefined>();
  const [monthsError, setMonthsError] = useState<string | undefined>();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startDate = String(form.get('startDate') ?? '');
    const monthsText = String(form.get('contractMonths') ?? '').trim();
    const contractMonths = monthsText ? parseContractMonths(monthsText) : undefined;
    const invalidDate = !isValidLocalDate(startDate)
      ? '희망 시작일을 날짜로 고르세요.'
      : startDate < kstToday()
        ? '희망 시작일은 오늘부터 고를 수 있습니다.'
        : undefined;
    const invalidMonths =
      contractMonths === null ? `계약 개월 수는 ${MIN_CONTRACT_MONTHS}~${MAX_CONTRACT_MONTHS}개월로 입력하세요.` : undefined;
    setDateError(invalidDate);
    setMonthsError(invalidMonths);
    const firstInvalid = invalidDate ? 'startDate' : invalidMonths ? 'contractMonths' : null;
    if (firstInvalid) {
      const field = event.currentTarget.elements.namedItem(firstInvalid);
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    onSearch(
      { startDate, ...(contractMonths == null ? {} : { contractMonths }) },
      String(form.get('keyword') ?? '').trim() || undefined,
    );
  };

  return (
    <form
      id={id}
      role="search"
      aria-label="정류장 검색 조건"
      onSubmit={onSubmit}
      onReset={() => {
        setDateError(undefined);
        setMonthsError(undefined);
        onReset();
      }}
      noValidate
      className="flex flex-wrap items-start gap-3 rounded-lg border border-brand-gray-200 bg-white p-4"
    >
      <div className="w-44">
        <FormField
          label="희망 시작일"
          htmlFor={`${id}-startDate`}
          required
          error={dateError}
          hint={hasSelection ? '바꾸면 고른 정류장이 비워집니다.' : undefined}
        >
          <TextInput
            id={`${id}-startDate`}
            name="startDate"
            type="date"
            defaultValue={today}
            min={today}
            max="9999-12-31"
            className="tabular-nums"
          />
        </FormField>
      </div>
      <div className="w-36">
        <FormField
          label="계약 개월 수"
          htmlFor={`${id}-contractMonths`}
          error={monthsError}
          hint={monthsError ? undefined : '넣으면 그 기간으로 상태를 봅니다.'}
        >
          <div className="flex items-center gap-2">
            <TextInput
              id={`${id}-contractMonths`}
              name="contractMonths"
              inputMode="numeric"
              maxLength={2}
              className="text-right tabular-nums"
            />
            <span className="shrink-0 text-sm text-brand-gray-600">개월</span>
          </div>
        </FormField>
      </div>
      <div className="min-w-48 flex-1">
        <FormField label="검색어" htmlFor={`${id}-keyword`}>
          <TextInput
            id={`${id}-keyword`}
            name="keyword"
            type="search"
            maxLength={100}
            placeholder="정류장 이름·번호·표준 정류소 ID"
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

/** 화면 아래에 붙어 있는 신청 바. 고른 정류장을 모두 보여 주고 여기서 신청서를 연다. 고른 곳이 없으면 열 수 없다. */
function RequestBar({
  selection,
  summaryRef,
  onRequest,
  onChange,
}: {
  selection: StopSelection;
  /** "빼기"가 사라졌을 때 포커스를 받는 고른 정류장 수. */
  summaryRef: RefObject<HTMLParagraphElement | null>;
  onRequest: () => void;
  onChange: (next: StopSelection) => void;
}) {
  const stops = [...selection.values()];

  const remove = (stopId: string) => {
    const next = new Map(selection);
    next.delete(stopId);
    onChange(next);
  };

  return (
    <section
      aria-label="고른 정류장 신청"
      className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-lg border border-brand-gray-200 bg-white px-4 py-3 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p ref={summaryRef} tabIndex={-1} aria-live="polite" className="text-sm font-semibold text-brand-black focus:outline-none">
            고른 정류장 <span className="tabular-nums">{stops.length}</span> / {MAX_BOOKING_STOPS}곳
          </p>
          {stops.length > 0 && (
            <button
              type="button"
              onClick={() => onChange(new Map())}
              className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
            >
              모두 빼기
            </button>
          )}
        </div>
        <button type="button" onClick={onRequest} disabled={stops.length === 0} className={primaryButton}>
          부킹 신청하기
        </button>
      </div>
      {stops.length === 0 ? (
        <p className="text-xs text-brand-gray-600">목록에서 신청할 정류장을 고르세요.</p>
      ) : (
        <ul aria-label="고른 정류장 목록" className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
          {stops.map((stop) => (
            <li
              key={stop.stopId}
              className="flex items-center gap-1 rounded-md bg-brand-gray-100 py-1 pl-2 pr-1 text-xs text-brand-black"
            >
              <span className="font-semibold">{stop.stopName}</span>
              <span className="font-mono text-brand-gray-600">{stopNumberLabel({ arsNo: stop.arsNo ?? null })}</span>
              <button
                type="button"
                onClick={() => remove(stop.stopId)}
                aria-label={`${stop.stopName} 빼기`}
                className="rounded p-0.5 text-brand-gray-600 hover:bg-brand-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-blue"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {stops.length >= MAX_BOOKING_STOPS && (
        <p className="text-xs text-brand-gray-600">
          한 번에 {MAX_BOOKING_STOPS}곳까지 신청할 수 있습니다. 더 고르려면 고른 정류장을 빼세요.
        </p>
      )}
    </section>
  );
}
