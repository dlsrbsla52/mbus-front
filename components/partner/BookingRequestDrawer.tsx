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
  secondaryButton,
  useModeHeadingFocus,
} from '@/components/manager/sales/shared';
import { Notice } from '@/components/manager/sales/version/VersionCompare';
import { PartnerService } from '@/lib/api/partner';
import { kstToday } from '@/lib/api/date-serializer';
import type { PartnerBookingCreateResponse } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import {
  ADVERTISER_NAME_MAX_LENGTH,
  BOOKING_MEMO_MAX_LENGTH,
  bookingResultRows,
  toBookingRequest,
  validateBookingForm,
  type BookingFormErrors,
  type BookingFormValues,
  type BookingResultRow,
} from '@/lib/partner/booking-form';
import { requestFailureMessage } from '@/lib/partner/request-failure';
import type { SelectedStop, StopSelection } from '@/lib/partner/selection';

type TextValues = Pick<BookingFormValues, 'advertiserName' | 'memo'>;

/** 오류가 있으면 화면 순서로 먼저 나오는 칸에 포커스를 둔다. */
const FIELD_ORDER: (keyof BookingFormValues)[] = ['startDate', 'advertiserName', 'memo'];

/**
 * 고른 정류장을 한 번에 신청하는 드로어. 희망 시작일은 검색한 날짜를 그대로 쓰고 고치지 못한다.
 * 신청하면 정류장별 성공·실패 이유를 보여 주고, 처리 중(`R0014`)이라 실패한 곳은 같은 신청서로 다시 신청할 수 있다.
 */
export default function BookingRequestDrawer({
  selection,
  startDate,
  onClose,
  onBooked,
  onFailed,
}: {
  /** 지금 고른 정류장. 신청 뒤에는 다시 신청할 곳만 남은 선택이 온다. */
  selection: StopSelection;
  startDate: string;
  onClose: () => void;
  onBooked: (response: PartnerBookingCreateResponse) => void;
  /** 요청 전체가 실패했다. 일부가 저장됐을 수 있어 목록을 다시 읽게 한다. */
  onFailed: () => void;
}) {
  const formId = useId();
  const [values, setValues] = useState<TextValues>({ advertiserName: '', memo: '' });
  const [errors, setErrors] = useState<BookingFormErrors>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<BookingResultRow[] | null>(null);
  // 결과를 새로 받을 때마다(다시 신청 포함) 결과 제목으로 포커스를 옮긴다. 다시 신청이 모두 성공하면 누른 버튼이 사라진다.
  const bodyRef = useModeHeadingFocus(results);
  const stops = [...selection.values()];

  const change = (field: keyof TextValues, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    if (errors[field]) setErrors(validateBookingForm({ startDate, ...next }, kstToday()));
  };

  const submit = async () => {
    const formValues: BookingFormValues = { startDate, ...values };
    const invalid = validateBookingForm(formValues, kstToday());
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
      const response = await PartnerService.book(toBookingRequest(selection, formValues));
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

  const retryCount = selection.size;

  return (
    <Drawer
      open
      onClose={onClose}
      busy={submitting}
      title="부킹 신청"
      description={
        results === null
          ? `희망 시작일 ${startDate}부터 고른 정류장 ${selection.size}곳을 신청합니다. 신청하면 가부킹 신청 상태로 정류장이 잡힙니다.`
          : `희망 시작일 ${startDate}로 신청한 결과입니다.`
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
                label="광고주"
                htmlFor={`${formId}-advertiserName`}
                error={errors.advertiserName}
                hint={`비워도 됩니다. ${values.advertiserName.trim().length}/${ADVERTISER_NAME_MAX_LENGTH}자`}
              >
                <TextInput
                  id={`${formId}-advertiserName`}
                  name="advertiserName"
                  value={values.advertiserName}
                  onChange={(event) => change('advertiserName', event.target.value)}
                />
              </FormField>
              <FormField
                label="메모"
                htmlFor={`${formId}-memo`}
                error={errors.memo}
                hint={`비워도 됩니다. ${values.memo.trim().length}/${BOOKING_MEMO_MAX_LENGTH}자`}
              >
                <Textarea
                  id={`${formId}-memo`}
                  name="memo"
                  rows={4}
                  value={values.memo}
                  onChange={(event) => change('memo', event.target.value)}
                />
              </FormField>
            </form>
            <SelectedStops stops={stops} />
          </>
        ) : (
          <BookingResults rows={results} retryCount={retryCount} />
        )}
      </div>
    </Drawer>
  );
}

function SelectedStops({ stops }: { stops: SelectedStop[] }) {
  return (
    <section aria-labelledby="booking-request-stops" className="flex flex-col gap-2">
      <h3 id="booking-request-stops" className="text-sm font-bold text-brand-black">
        고른 정류장 {stops.length}곳
      </h3>
      <ul className="flex max-h-80 flex-col divide-y divide-brand-gray-100 overflow-y-auto rounded-md border border-brand-gray-200">
        {stops.map((stop) => (
          <li key={stop.stopId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="min-w-0 font-semibold text-brand-black">{stop.stopName}</span>
            <span className="shrink-0 font-mono text-xs text-brand-gray-500">{stopNumberLabel({ arsNo: stop.arsNo ?? null })}</span>
          </li>
        ))}
      </ul>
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
