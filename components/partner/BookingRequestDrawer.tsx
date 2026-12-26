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
import { usePartnerMe } from '@/hooks/partner/usePartner';
import { PartnerService } from '@/lib/api/partner';
import { kstToday } from '@/lib/api/date-serializer';
import type { PartnerBookingCreateResponse, PartnerContact } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import {
  ADVERTISER_NAME_MAX_LENGTH,
  BOOKING_MEMO_MAX_LENGTH,
  MAX_CONTRACT_MONTHS,
  MIN_CONTRACT_MONTHS,
  bookingResultRows,
  commonMonthsOf,
  fillLastContact,
  stopsWithInvalidMonths,
  toBookingRequest,
  validateBookingForm,
  type BookingFormErrors,
  type BookingFormValues,
  type BookingResultRow,
  type ContactField,
  type StopMonths,
} from '@/lib/partner/booking-form';
import { requestFailureMessage } from '@/lib/partner/request-failure';
import type { SelectedStop, StopSelection } from '@/lib/partner/selection';

type TextValues = Omit<BookingFormValues, 'startDate'>;

/** 오류가 있으면 화면 순서로 먼저 나오는 칸에 포커스를 둔다. */
const FIELD_ORDER: (keyof BookingFormValues)[] = [
  'contractMonths',
  'startDate',
  'advertiserName',
  'contactName',
  'contactPhone',
  'contactEmail',
  'memo',
];

const CONTACT_FIELDS: readonly string[] = ['contactName', 'contactPhone', 'contactEmail'] satisfies ContactField[];

/**
 * 고른 정류장을 한 번에 신청하는 드로어. 희망 시작일은 검색한 날짜를 그대로 쓰고 고치지 못한다. 계약 개월 수는 검색한 값으로
 * 채우고 고칠 수 있다. 병원명과 담당자(명·연락처·메일)는 고른 정류장 모두가 같이 쓰고, 개월 수는 정류장마다 바꿀 수 있다. 담당자는 내가 마지막 신청에 쓴
 * 값으로 채운다.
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
  /** 신청서에서 뺀 선택. */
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
  const [stopMonths, setStopMonths] = useState<StopMonths>(new Map());
  const [errors, setErrors] = useState<BookingFormErrors>({});
  // 한 번 신청해 본 뒤부터 정류장별 개월 수 오류를 보인다.
  const [checkedMonths, setCheckedMonths] = useState(false);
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

  const formValues = (next: TextValues, months: StopMonths = stopMonths): BookingFormValues => ({
    startDate,
    ...next,
    contractMonths: commonMonthsOf(selection, next.contractMonths, months),
  });
  const invalidStops = stopsWithInvalidMonths(selection, values.contractMonths, stopMonths);

  const changeStopMonths = (stopId: string, value: string) => {
    const next = new Map(stopMonths).set(stopId, value);
    setStopMonths(next);
    if (errors.contractMonths) setErrors(validateBookingForm(formValues(values, next), kstToday()));
  };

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
    setCheckedMonths(true);
    if (Object.keys(invalid).length > 0 || invalidStops.length > 0) {
      if (results === null) {
        const field = FIELD_ORDER.find((name) => invalid[name]);
        const monthsFirst = invalidStops.length > 0 && field !== 'contractMonths';
        const target = monthsFirst ? stopMonthsId(formId, invalidStops[0]) : `${formId}-${field}`;
        document.getElementById(target)?.focus();
      }
      setResults(null);
      return;
    }
    setServerError('');
    setSubmitting(true);
    try {
      const response = await PartnerService.book(toBookingRequest(selection, current, stopMonths));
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
            <SelectedStops
              formId={formId}
              stops={stops}
              commonMonths={values.contractMonths}
              commonError={errors.contractMonths}
              stopMonths={stopMonths}
              invalidStops={checkedMonths ? invalidStops : []}
              disabled={submitting}
              onCommonMonthsChange={(value) => change('contractMonths', value)}
              onStopMonthsChange={changeStopMonths}
              onRemove={removeStop}
            />
            <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
              <div className="flex flex-col gap-4">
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
          </>
        ) : (
          <BookingResults rows={results} retryCount={retryCount} />
        )}
      </div>
    </Drawer>
  );
}

const stopMonthsId = (formId: string, stopId: string) => `${formId}-months-${stopId}`;

/** 고른 정류장과 정류장별 계약 개월 수. 따로 적지 않은 정류장은 위의 공통 개월 수를 따라간다. */
function SelectedStops({
  formId,
  stops,
  commonMonths,
  commonError,
  stopMonths,
  invalidStops,
  disabled,
  onCommonMonthsChange,
  onStopMonthsChange,
  onRemove,
}: {
  formId: string;
  stops: SelectedStop[];
  commonMonths: string;
  commonError: string | undefined;
  stopMonths: StopMonths;
  invalidStops: string[];
  disabled: boolean;
  onCommonMonthsChange: (value: string) => void;
  onStopMonthsChange: (stopId: string, value: string) => void;
  onRemove: (stopId: string) => void;
}) {
  const monthsRange = `${MIN_CONTRACT_MONTHS}~${MAX_CONTRACT_MONTHS}개월`;

  return (
    <section aria-labelledby="booking-request-stops" className="flex flex-col gap-3">
      <h3 id="booking-request-stops" className="text-sm font-bold text-brand-black">
        신청할 정류장 {stops.length}곳
      </h3>
      <FormField
        label="계약 개월 수(공통)"
        htmlFor={`${formId}-contractMonths`}
        error={commonError}
        hint={`${monthsRange}. 정류장마다 다르면 아래 목록에서 고치세요. 그 기간과 겹치는 계약이 있는 정류장은 신청되지 않습니다.`}
      >
        <div className="flex items-center gap-2">
          <TextInput
            id={`${formId}-contractMonths`}
            name="contractMonths"
            inputMode="numeric"
            maxLength={2}
            value={commonMonths}
            onChange={(event) => onCommonMonthsChange(event.target.value)}
            className="max-w-24 text-right tabular-nums"
          />
          <span className="shrink-0 text-sm text-brand-gray-600">개월</span>
        </div>
      </FormField>
      {stops.length === 0 ? (
        <p className="rounded-md border border-dashed border-brand-gray-200 px-3 py-3 text-sm text-brand-gray-600">
          아직 고른 정류장이 없습니다. 창을 닫고 목록에서 고르세요.
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col divide-y divide-brand-gray-100 overflow-y-auto rounded-md border border-brand-gray-200">
          {stops.map((stop) => {
            const invalid = invalidStops.includes(stop.stopId);
            const inputId = stopMonthsId(formId, stop.stopId);
            return (
              <li key={stop.stopId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-brand-black">{stop.stopName}</p>
                  <p className="font-mono text-xs text-brand-gray-500">{stopNumberLabel({ arsNo: stop.arsNo ?? null })}</p>
                  {invalid && (
                    <p id={`${inputId}-error`} className="text-xs text-danger">
                      {monthsRange}로 입력하세요.
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <TextInput
                    id={inputId}
                    inputMode="numeric"
                    maxLength={2}
                    disabled={disabled}
                    invalid={invalid}
                    aria-label={`${stop.stopName} 계약 개월 수`}
                    aria-describedby={invalid ? `${inputId}-error` : undefined}
                    value={stopMonths.get(stop.stopId) ?? commonMonths}
                    onChange={(event) => onStopMonthsChange(stop.stopId, event.target.value)}
                    className="max-w-16 text-right tabular-nums"
                  />
                  <span className="text-xs text-brand-gray-600">개월</span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRemove(stop.stopId)}
                    aria-label={`${stop.stopName} 빼기`}
                    className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
                  >
                    빼기
                  </button>
                </div>
              </li>
            );
          })}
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
