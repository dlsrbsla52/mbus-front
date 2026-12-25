'use client';

import { useId, useState, type FormEvent } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import Drawer from '@/components/common/Drawer';
import FormField, { TextInput, Textarea } from '@/components/common/FormField';
import {
  FormError,
  ModeHeading,
  SuccessMessage,
  primaryButton,
  rowActionButton,
  secondaryButton,
  useModeHeadingFocus,
} from '@/components/manager/sales/shared';
import { Notice } from '@/components/manager/sales/version/VersionCompare';
import { usePartnerMe, usePartnerStopCheck } from '@/hooks/partner/usePartner';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { PartnerService } from '@/lib/api/partner';
import { kstToday } from '@/lib/api/date-serializer';
import type { PartnerBookingCreateResponse, PartnerContact, PartnerStop } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import {
  ADVERTISER_NAME_MAX_LENGTH,
  BOOKING_MEMO_MAX_LENGTH,
  MAX_CONTRACT_MONTHS,
  MIN_CONTRACT_MONTHS,
  bookingResultRows,
  fillLastContact,
  normalizeStopCode,
  parseContractMonths,
  toBookingRequest,
  validateBookingForm,
  type BookingFormErrors,
  type BookingFormValues,
  type BookingResultRow,
  type ContactField,
} from '@/lib/partner/booking-form';
import { requestFailureMessage } from '@/lib/partner/request-failure';
import { MAX_BOOKING_STOPS, canSelectStop, toggleStop, type SelectedStop, type StopSelection } from '@/lib/partner/selection';
import { StopStateBadge } from './shared';

type TextValues = Omit<BookingFormValues, 'startDate'>;

/** 오류가 있으면 화면 순서로 먼저 나오는 칸에 포커스를 둔다. */
const FIELD_ORDER: (keyof BookingFormValues)[] = [
  'startDate',
  'contractMonths',
  'advertiserName',
  'contactName',
  'contactPhone',
  'contactEmail',
  'memo',
];

const CONTACT_FIELDS: readonly string[] = ['contactName', 'contactPhone', 'contactEmail'] satisfies ContactField[];

/**
 * 고른 정류장을 한 번에 신청하는 드로어. 희망 시작일은 검색한 날짜를 그대로 쓰고 고치지 못한다. 계약 개월 수는 검색한 값으로
 * 채우고 고칠 수 있다. 병원명, 개월 수, 담당자(명·연락처·메일)는 고른 정류장 모두가 같이 쓰고, 담당자는 내가 마지막 신청에 쓴
 * 값으로 채운다. 정류장 번호나 ID를 넣으면 이 기간에 가부킹할 수 있는지 바로 보이고, 번호가 같은 정류장이 여럿이면 이름을 보고 고른다.
 * 신청하면 정류장별 성공·실패 이유를 보여 주고, 서버가 그때 처리하지 못해 실패한 곳(`isRetryableBookingError`)은 같은 신청서로 다시 신청할 수 있다.
 */
export default function BookingRequestDrawer({
  selection,
  startDate,
  contractMonths,
  onSelectionChange,
  onClose,
  onBooked,
  onFailed,
}: {
  /** 지금 고른 정류장. 신청 뒤에는 다시 신청할 곳만 남은 선택이 온다. */
  selection: StopSelection;
  startDate: string;
  /** 정류장 찾기에서 넣은 계약 개월 수. 없으면 비워 둔다. */
  contractMonths: number | undefined;
  /** 정류장 확인으로 더하거나 신청서에서 뺀 선택. */
  onSelectionChange: (next: StopSelection) => void;
  onClose: () => void;
  onBooked: (response: PartnerBookingCreateResponse) => void;
  /** 요청 전체가 실패했다. 일부가 저장됐을 수 있어 목록을 다시 읽게 한다. */
  onFailed: () => void;
}) {
  const formId = useId();
  const { data: me } = usePartnerMe();
  const [values, setValues] = useState<TextValues>(() =>
    fillLastContact(
      {
        contractMonths: contractMonths === undefined ? '' : String(contractMonths),
        advertiserName: '',
        contactName: '',
        contactPhone: '',
        contactEmail: '',
        memo: '',
      },
      me?.lastContact,
      new Set(),
    ),
  );
  const [edited, setEdited] = useState<ReadonlySet<ContactField>>(new Set());
  const [filledFrom, setFilledFrom] = useState<PartnerContact | undefined>(me?.lastContact);
  const [errors, setErrors] = useState<BookingFormErrors>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<BookingResultRow[] | null>(null);
  // 결과를 새로 받을 때마다(다시 신청 포함) 결과 제목으로 포커스를 옮긴다. 다시 신청이 모두 성공하면 누른 버튼이 사라진다.
  const bodyRef = useModeHeadingFocus(results);
  const stops = [...selection.values()];

  // 내 정보가 늦게 오거나 다시 읽히면 고치지 않은 담당자 칸만 마지막 담당자로 채운다.
  if (me?.lastContact && me.lastContact !== filledFrom) {
    setFilledFrom(me.lastContact);
    setValues((current) => fillLastContact(current, me.lastContact, edited));
  }

  const formValues = (next: TextValues): BookingFormValues => ({ startDate, ...next });

  const change = (field: keyof TextValues, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    if (CONTACT_FIELDS.includes(field)) setEdited((current) => new Set(current).add(field as ContactField));
    if (errors[field]) setErrors(validateBookingForm(formValues(next), kstToday()));
  };

  const submit = async () => {
    const current = formValues(values);
    const invalid = validateBookingForm(current, kstToday());
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) {
      if (results === null) {
        const field = FIELD_ORDER.find((name) => invalid[name]);
        if (field) document.getElementById(`${formId}-${field}`)?.focus();
      }
      setResults(null);
      return;
    }
    setServerError('');
    setSubmitting(true);
    try {
      const response = await PartnerService.book(toBookingRequest(selection, current));
      setResults(bookingResultRows(selection, response));
      onBooked(response);
    } catch (e) {
      setServerError(
        requestFailureMessage(resultCodeOf(e), extractApiError(e, ''), {
          fallback: '부킹을 신청하지 못했습니다.',
          unknownResult: '신청 결과를 확인하지 못했습니다. 내 부킹에서 신청됐는지 확인한 뒤 다시 신청하세요.',
        }),
      );
      onFailed();
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const removeStop = (stopId: string) => {
    const next = new Map(selection);
    next.delete(stopId);
    onSelectionChange(next);
  };

  const retryCount = selection.size;
  const months = parseContractMonths(values.contractMonths);

  return (
    <Drawer
      open
      onClose={onClose}
      busy={submitting}
      title="부킹 신청"
      description={
        results === null
          ? `희망 시작일 ${startDate}부터 고른 정류장을 신청합니다. 신청하면 가부킹 신청 상태로 정류장이 잡힙니다.`
          : `희망 시작일이 ${startDate}인 신청의 결과입니다.`
      }
      footer={
        results === null ? (
          <>
            <button type="button" onClick={onClose} disabled={submitting} className={secondaryButton}>
              취소
            </button>
            <button type="submit" form={formId} disabled={submitting || selection.size === 0} className={primaryButton}>
              {submitting ? '신청하는 중…' : `${selection.size}곳 신청`}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} disabled={submitting} className={secondaryButton}>
              닫기
            </button>
            {retryCount > 0 && (
              <button type="button" onClick={() => void submit()} disabled={submitting} className={primaryButton}>
                {submitting ? '신청하는 중…' : `${retryCount}곳 다시 신청`}
              </button>
            )}
          </>
        )
      }
    >
      <div ref={bodyRef} className="flex flex-col gap-5">
        <FormError message={serverError} />
        {results === null ? (
          <>
            <ModeHeading>신청서</ModeHeading>
            <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="희망 시작일"
                  htmlFor={`${formId}-startDate`}
                  error={errors.startDate}
                  hint="검색한 날짜로 신청합니다. 바꾸려면 창을 닫고 희망 시작일을 바꿔 다시 검색하세요."
                >
                  <TextInput
                    id={`${formId}-startDate`}
                    name="startDate"
                    value={startDate}
                    readOnly
                    className="bg-brand-gray-50 tabular-nums"
                  />
                </FormField>
                <FormField
                  label="계약 개월 수"
                  htmlFor={`${formId}-contractMonths`}
                  required
                  error={errors.contractMonths}
                  hint={`${MIN_CONTRACT_MONTHS}~${MAX_CONTRACT_MONTHS}개월. 이 기간과 겹치는 계약이 있는 정류장은 신청되지 않습니다.`}
                >
                  <div className="flex items-center gap-2">
                    <TextInput
                      id={`${formId}-contractMonths`}
                      name="contractMonths"
                      inputMode="numeric"
                      maxLength={2}
                      value={values.contractMonths}
                      onChange={(event) => change('contractMonths', event.target.value)}
                      className="text-right tabular-nums"
                    />
                    <span className="shrink-0 text-sm text-brand-gray-600">개월</span>
                  </div>
                </FormField>
              </div>
              <FormField
                label="병원명"
                htmlFor={`${formId}-advertiserName`}
                required
                error={errors.advertiserName}
                hint={`${values.advertiserName.trim().length}/${ADVERTISER_NAME_MAX_LENGTH}자`}
              >
                <TextInput
                  id={`${formId}-advertiserName`}
                  name="advertiserName"
                  value={values.advertiserName}
                  onChange={(event) => change('advertiserName', event.target.value)}
                />
              </FormField>
              <fieldset className="flex min-w-0 flex-col gap-4">
                <legend className="mb-1 text-sm font-semibold text-brand-black">담당자</legend>
                <p className="-mt-2 text-xs text-brand-gray-600">
                  {me?.lastContact ? '내가 마지막 신청에 쓴 담당자로 채웠습니다. 고쳐도 됩니다. ' : ''}
                  우리 회사와 관리자에게만 보입니다.
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField label="담당자명" htmlFor={`${formId}-contactName`} required error={errors.contactName}>
                    <TextInput
                      id={`${formId}-contactName`}
                      name="contactName"
                      autoComplete="name"
                      value={values.contactName}
                      onChange={(event) => change('contactName', event.target.value)}
                    />
                  </FormField>
                  <FormField
                    label="연락처"
                    htmlFor={`${formId}-contactPhone`}
                    required
                    error={errors.contactPhone}
                    hint="숫자와 하이픈(-)만 씁니다."
                  >
                    <TextInput
                      id={`${formId}-contactPhone`}
                      name="contactPhone"
                      type="tel"
                      autoComplete="tel"
                      value={values.contactPhone}
                      onChange={(event) => change('contactPhone', event.target.value)}
                      className="tabular-nums"
                    />
                  </FormField>
                </div>
                <FormField label="메일" htmlFor={`${formId}-contactEmail`} required error={errors.contactEmail}>
                  <TextInput
                    id={`${formId}-contactEmail`}
                    name="contactEmail"
                    type="email"
                    autoComplete="email"
                    value={values.contactEmail}
                    onChange={(event) => change('contactEmail', event.target.value)}
                  />
                </FormField>
              </fieldset>
              <FormField
                label="메모"
                htmlFor={`${formId}-memo`}
                error={errors.memo}
                hint={`비워도 됩니다. ${values.memo.trim().length}/${BOOKING_MEMO_MAX_LENGTH}자`}
              >
                <Textarea
                  id={`${formId}-memo`}
                  name="memo"
                  rows={3}
                  value={values.memo}
                  onChange={(event) => change('memo', event.target.value)}
                />
              </FormField>
            </form>
            <StopCheck
              startDate={startDate}
              contractMonths={months ?? undefined}
              selection={selection}
              onToggle={(stop) => onSelectionChange(toggleStop(selection, stop))}
            />
            <SelectedStops stops={stops} disabled={submitting} onRemove={removeStop} />
          </>
        ) : (
          <BookingResults rows={results} retryCount={retryCount} />
        )}
      </div>
    </Drawer>
  );
}

/**
 * 정류장 번호(4·5자리)나 정류장 ID(9자리)를 넣으면 이 기간에 가부킹할 수 있는지 바로 보인다. 번호가 같은 정류장이 여럿이면 모두 보여
 * 이름을 보고 고른다. 없거나 등급이 없으면 "부킹할 수 없는 정류장입니다"라고 보인다.
 */
function StopCheck({
  startDate,
  contractMonths,
  selection,
  onToggle,
}: {
  startDate: string;
  contractMonths: number | undefined;
  selection: StopSelection;
  onToggle: (stop: PartnerStop) => void;
}) {
  const inputId = useId();
  const [code, setCode] = useState('');
  const typed = useDebouncedValue(code.trim());
  const normalized = normalizeStopCode(typed);
  const { data, error, isLoading, mutate } = usePartnerStopCheck(
    normalized ? { code: normalized, startDate, ...(contractMonths === undefined ? {} : { contractMonths }) } : null,
  );
  const invalid = typed !== '' && normalized === null;

  return (
    <section aria-labelledby={`${inputId}-heading`} className="flex flex-col gap-3 rounded-md border border-brand-gray-200 px-3 py-3">
      <h3 id={`${inputId}-heading`} className="text-sm font-bold text-brand-black">
        정류장 번호로 더하기
      </h3>
      <FormField
        label="정류장 번호 또는 정류장 ID"
        htmlFor={inputId}
        error={invalid ? '정류장 번호 4·5자리나 정류장 ID 9자리를 숫자로 넣으세요.' : undefined}
        hint={
          contractMonths === undefined
            ? '넣으면 희망 시작일 기준으로 가부킹할 수 있는지 바로 보입니다.'
            : `넣으면 희망 시작일부터 ${contractMonths}개월 동안 가부킹할 수 있는지 바로 보입니다.`
        }
      >
        <TextInput
          id={inputId}
          type="search"
          inputMode="numeric"
          maxLength={20}
          value={code}
          placeholder="예: 정류장 번호 5자리"
          className="font-mono"
          onChange={(event) => setCode(event.target.value)}
          // 신청서와 같은 드로어에 있어 Enter가 신청을 보내지 않게 한다. 확인은 적는 대로 된다.
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
      </FormField>
      <div aria-live="polite" className="flex flex-col gap-2">
        {normalized && isLoading && <p className="text-xs text-brand-gray-500">확인하는 중…</p>}
        {normalized && error && !data && (
          <p className="text-xs text-danger">
            확인하지 못했습니다.{' '}
            <button type="button" onClick={() => void mutate()} className="font-semibold underline">
              다시 시도
            </button>
          </p>
        )}
        {normalized && data && data.length === 0 && (
          <p className="text-sm font-semibold text-danger">부킹할 수 없는 정류장입니다.</p>
        )}
        {normalized && data && data.length > 0 && (
          <ul aria-label="확인한 정류장" className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
            {data.length > 1 && (
              <li className="px-3 py-2 text-xs text-brand-gray-600">번호가 같은 정류장이 {data.length}곳 있습니다. 이름을 보고 고르세요.</li>
            )}
            {data.map((stop) => {
              const selected = selection.has(stop.stopId);
              const selectable = canSelectStop(selection, stop);
              return (
                <li key={stop.stopId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-brand-black">{stop.stopName}</p>
                    <p className="font-mono text-xs text-brand-gray-500">
                      {stopNumberLabel({ arsNo: stop.arsNo ?? null })} · {stop.standardStopId}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StopStateBadge state={stop.state} />
                    {(selected || stop.state === 'AVAILABLE') && (
                      <button
                        type="button"
                        disabled={!selectable}
                        onClick={() => onToggle(stop)}
                        aria-label={`${stop.stopName} ${selected ? '빼기' : '더하기'}`}
                        className={`${rowActionButton} ${selected ? 'text-brand-gray-700 hover:bg-brand-gray-100' : 'text-brand-blue hover:bg-brand-blue-soft'}`}
                      >
                        {selected ? '빼기' : '더하기'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {selection.size >= MAX_BOOKING_STOPS && (
          <p className="text-xs text-brand-gray-600">한 번에 {MAX_BOOKING_STOPS}곳까지 신청할 수 있습니다. 더 고르려면 고른 정류장을 빼세요.</p>
        )}
      </div>
    </section>
  );
}

function SelectedStops({ stops, disabled, onRemove }: { stops: SelectedStop[]; disabled: boolean; onRemove: (stopId: string) => void }) {
  return (
    <section aria-labelledby="booking-request-stops" className="flex flex-col gap-2">
      <h3 id="booking-request-stops" className="text-sm font-bold text-brand-black">
        고른 정류장 {stops.length}곳
      </h3>
      {stops.length === 0 ? (
        <p className="rounded-md border border-dashed border-brand-gray-200 px-3 py-3 text-sm text-brand-gray-600">
          아직 고른 정류장이 없습니다. 위에서 정류장 번호로 더하거나, 창을 닫고 목록에서 고르세요.
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col divide-y divide-brand-gray-100 overflow-y-auto rounded-md border border-brand-gray-200">
          {stops.map((stop) => (
            <li key={stop.stopId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 font-semibold text-brand-black">{stop.stopName}</span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-xs text-brand-gray-500">{stopNumberLabel({ arsNo: stop.arsNo ?? null })}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRemove(stop.stopId)}
                  aria-label={`${stop.stopName} 빼기`}
                  className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
                >
                  빼기
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 정류장별 신청 결과. 응답 순서대로 성공·실패 이유를 보여 준다. */
function BookingResults({ rows, retryCount }: { rows: BookingResultRow[]; retryCount: number }) {
  const successCount = rows.filter((row) => row.success).length;
  const failureCount = rows.length - successCount;

  return (
    <>
      <ModeHeading>신청 결과</ModeHeading>
      <SuccessMessage
        message={successCount > 0 ? `${successCount}곳을 신청했습니다. 가부킹 신청 상태로 내 부킹에 나옵니다.` : ''}
      />
      {failureCount > 0 && (
        <Notice tone="danger">
          <p className="font-semibold">{failureCount}곳은 신청하지 못했습니다. 정류장마다 이유를 확인하세요.</p>
        </Notice>
      )}
      {retryCount > 0 && (
        <Notice tone="info">
          <p>
            다시 신청할 수 있는 정류장 {retryCount}곳은 고른 채로 두었습니다. &quot;다시 신청&quot;을 누르면 같은 신청서로 다시
            신청합니다.
          </p>
        </Notice>
      )}
      <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
        {rows.map((row) => (
          <li key={row.stopId} className="flex items-start gap-2 px-3 py-2 text-sm">
            {row.success ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-strong" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-brand-black">
                {row.stopName}
                <span className="ml-2 text-xs font-normal text-brand-gray-600">{row.success ? '신청함' : '신청 못 함'}</span>
              </p>
              {row.message && <p className="break-words text-xs text-danger">{row.message}</p>}
              {row.retryable && <p className="text-xs font-semibold text-brand-blue">다시 신청할 수 있습니다.</p>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
