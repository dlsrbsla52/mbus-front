'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { TextInput, Textarea } from '@/components/common/FormField';
import ContractTargetPicker, { type PickedContractTarget } from '@/components/manager/contract-target/ContractTargetPicker';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import type { BookingApprovalInput, BookingApprovalResponse } from '@/lib/api/booking-approval-model';
import { kstToday } from '@/lib/api/date-serializer';
import type { AdminPartnerBooking } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import { BOOKING_REASON_MAX_LENGTH, actionBlockedReason, approvalUpdateBlockedReason } from '@/lib/partner-booking/actions';
import {
  approvalFailureRows,
  approvalFieldError,
  defaultContractStartDate,
  sameApprovalRequest,
  selectionWithoutFailures,
  toApprovalRequest,
  toApprovalUpdateRequest,
  validateApprovalForm,
  type ApprovalFailureRow,
  type ApprovalFormErrors,
  type ApprovalFormValues,
  type ApprovalMode,
} from '@/lib/partner-booking/approval';
import { Notice } from '../sales/version/VersionCompare';
import {
  FormError,
  InfoItem,
  ModeHeading,
  SuccessMessage,
  primaryButton,
  rowActionButton,
  secondaryButton,
  useModeHeadingFocus,
} from '../sales/shared';
import { ZoneJudgementView, approvalPeriodText } from './shared';

export const APPROVAL_MODE_LABEL: Record<ApprovalMode, string> = {
  APPROVE: '승인',
  UPDATE: '승인 정보 수정',
};

const MODE_TEXT: Record<ApprovalMode, { rejected: string; error: string; unknown: string }> = {
  APPROVE: {
    rejected: '하나도 승인하지 않았습니다',
    error: '승인하지 못했습니다.',
    unknown: '승인 결과를 확인하지 못했습니다. 창을 닫고 목록에서 상태를 확인한 뒤 다시 시도하세요.',
  },
  UPDATE: {
    rejected: '아무것도 바꾸지 않았습니다',
    error: '승인 정보를 수정하지 못했습니다.',
    unknown: '수정 결과를 확인하지 못했습니다. 창을 닫고 목록에서 상태를 확인한 뒤 다시 시도하세요.',
  },
};

/** 승인하거나 고친 결과. 드로어를 닫고 목록에 알린다. `request`는 실제로 보낸 요청이다. */
export interface ApprovalDone {
  mode: ApprovalMode;
  bookings: AdminPartnerBooking[];
  request: BookingApprovalInput;
  targetName: string;
}

/** 확인한 요청. 확인 단계와 승인·저장은 이 값만 쓴다(`sameApprovalRequest`로 지금 입력과 견준다). */
interface Confirmed {
  request: BookingApprovalInput;
  targetName: string;
}

const CHANGED_WHILE_CHECKING = '확인하는 동안 입력이 바뀌었습니다. 바뀐 값으로 다시 확인하세요.';
const CHANGED_AFTER_CHECK = '확인한 뒤 입력이 바뀌었습니다. 바뀐 값으로 다시 확인하세요.';

type Step = 'input' | 'confirm';

const FIELD_ORDER: (keyof ApprovalFormValues)[] = ['contractStartDate', 'contractEndDate', 'contractTargetId', 'reason'];

/** 모든 부킹의 값이 같으면 그 값, 아니면 `undefined`. */
function sameValue<T>(bookings: readonly AdminPartnerBooking[], read: (booking: AdminPartnerBooking) => T | undefined): T | undefined {
  const values = new Set(bookings.map(read));
  return values.size === 1 ? [...values][0] : undefined;
}

/** 승인은 희망 시작일로, 수정은 지금 승인 정보로(모두 같을 때만) 채운다. */
function initialState(mode: ApprovalMode, bookings: readonly AdminPartnerBooking[], today: string) {
  if (mode === 'APPROVE') {
    return {
      values: { contractStartDate: defaultContractStartDate(bookings, today), contractEndDate: '', contractTargetId: '', reason: '' },
      target: null,
    };
  }
  const targetId = sameValue(bookings, (booking) => booking.approval?.contractTargetId);
  const targetName = sameValue(bookings, (booking) => booking.approval?.contractTargetName);
  return {
    values: {
      contractStartDate: sameValue(bookings, (booking) => booking.approval?.contractStartDate) ?? '',
      contractEndDate: sameValue(bookings, (booking) => booking.approval?.contractEndDate) ?? '',
      contractTargetId: targetId ?? '',
      reason: '',
    },
    target: targetId && targetName ? { id: targetId, name: targetName } : null,
  };
}

/**
 * 가부킹 승인(`APPROVE`)과 승인 정보 수정(`UPDATE`) 드로어. 시작일·종료일·계약 대상을 넣고 "다음: 확인"을 누르면
 * 승인은 저장하지 않는 미리 확인을 부르고, 걸린 정류장이 있으면 정류장·계약자·기간을 보여 준다. 넣은 값은 그대로 두고
 * 날짜를 다시 고르거나 "걸린 정류장 모두 빼기"로 빼고 다시 확인한다. 확인 단계에서 승인하면 전부 되거나 하나도 되지 않는다.
 * 수정은 미리 확인 API가 없어 저장할 때 같은 방식으로 걸린 것을 돌려받는다.
 */
export default function ApprovalDrawer({
  mode,
  bookings: initialBookings,
  onClose,
  onDone,
  onRemove,
  onFailed,
}: {
  mode: ApprovalMode;
  bookings: AdminPartnerBooking[];
  onClose: () => void;
  onDone: (done: ApprovalDone) => void;
  /** 드로어에서 뺀 부킹. 목록의 선택에서도 뺀다. */
  onRemove: (bookingIds: string[]) => void;
  /** 요청이 거절되거나 실패했다. 그사이 부킹이 바뀌었을 수 있어 목록과 선택을 다시 읽게 한다. */
  onFailed: () => void;
}) {
  const formId = useId();
  const [today] = useState(() => kstToday());
  const [initial] = useState(() => initialState(mode, initialBookings, today));
  const [bookings, setBookings] = useState(initialBookings);
  const [values, setValues] = useState<ApprovalFormValues>(initial.values);
  const [target, setTarget] = useState<PickedContractTarget | null>(initial.target);
  const [errors, setErrors] = useState<ApprovalFormErrors>({});
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState<Step>('input');
  const [failure, setFailure] = useState<{ response: BookingApprovalResponse; rows: ApprovalFailureRow[] } | null>(null);
  const [serverError, setServerError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);
  const bodyRef = useModeHeadingFocus(step);
  // 응답을 기다린 뒤에 지금 입력과 견주려고 마지막으로 그린 값을 둔다.
  const latest = useRef({ bookings, values });
  useEffect(() => {
    latest.current = { bookings, values };
  });
  const failureRef = useRef<HTMLHeadingElement>(null);
  const targetsRef = useRef<HTMLHeadingElement>(null);
  const label = APPROVAL_MODE_LABEL[mode];
  const approving = mode === 'APPROVE';
  const blocked = approving ? actionBlockedReason('APPROVE', bookings) : approvalUpdateBlockedReason(bookings);

  useEffect(() => {
    if (failure) failureRef.current?.focus();
  }, [failure]);

  const change = (next: ApprovalFormValues) => {
    setValues(next);
    if (checked) setErrors(validateApprovalForm(mode, next, today));
  };

  const pickTarget = (picked: PickedContractTarget) => {
    setTarget(picked);
    change({ ...values, contractTargetId: picked.id });
  };

  const remove = (bookingIds: string[]) => {
    const removed = new Set(bookingIds);
    setBookings((current) => current.filter((booking) => !removed.has(booking.bookingId)));
    onRemove(bookingIds);
    // 누른 버튼이 사라지므로 목록 제목으로 포커스를 옮긴다.
    targetsRef.current?.focus();
  };

  const removeFailures = () => {
    if (!failure) return;
    const remaining = selectionWithoutFailures(new Map(bookings.map((booking) => [booking.bookingId, booking])), failure.response);
    const removed = bookings.filter((booking) => !remaining.has(booking.bookingId)).map((booking) => booking.bookingId);
    remove(removed);
    setFailure(null);
    setNotice(`걸린 정류장 ${removed.length}곳을 뺐습니다. 남은 ${remaining.size}건으로 다시 확인하세요.`);
  };

  /** 지금 입력으로 만든 요청. 수정은 사유 칸이 없다. */
  const requestOf = (current: { bookings: AdminPartnerBooking[]; values: ApprovalFormValues }): BookingApprovalInput =>
    approving ? toApprovalRequest(current.bookings, current.values) : toApprovalUpdateRequest(current.bookings, current.values);

  /** 확인 단계를 닫고 입력 단계에서 다시 확인받는다. */
  const backToInput = (message = '') => {
    setConfirmed(null);
    setStep('input');
    if (message) setServerError(message);
  };

  /** 건별로 걸린 것을 보여 주고 입력 단계로 돌아간다. */
  const showFailures = (response: BookingApprovalResponse) => {
    backToInput();
    setFailure({ response, rows: approvalFailureRows(bookings, response) });
    onFailed();
  };

  /** 요청 전체가 거절됐다. 계약 대상 문제는 그 칸에, 나머지는 맨 위에 보인다. */
  const showRequestError = (e: unknown, unknownResult: string) => {
    backToInput();
    onFailed();
    const field = approvalFieldError(e);
    if (field) {
      setErrors((current) => ({ ...current, [field.field]: field.message }));
      document.getElementById(`${formId}-${field.field}`)?.focus();
      return;
    }
    setServerError(resultCodeOf(e) ? extractApiError(e, MODE_TEXT[mode].error) : unknownResult);
  };

  const onNext = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validateApprovalForm(mode, values, today);
    setChecked(true);
    setErrors(invalid);
    const first = FIELD_ORDER.find((name) => invalid[name]);
    if (first) {
      document.getElementById(`${formId}-${first}`)?.focus();
      return;
    }
    setServerError('');
    setNotice('');
    const request = requestOf({ bookings, values });
    const checkedTarget = { request, targetName: target?.name ?? '' };
    if (!approving) {
      setFailure(null);
      setConfirmed(checkedTarget);
      setStep('confirm');
      return;
    }
    setBusy(true);
    try {
      const response = await AdminPartnerBookingService.checkApproval(request);
      if (!sameApprovalRequest(request, requestOf(latest.current))) {
        backToInput(CHANGED_WHILE_CHECKING);
      } else if (response.approved) {
        setFailure(null);
        setConfirmed(checkedTarget);
        setStep('confirm');
      } else {
        showFailures(response);
      }
    } catch (e) {
      showRequestError(e, '미리 확인하지 못했습니다. 잠시 후 다시 시도하세요.');
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = async () => {
    if (!confirmed) return;
    setServerError('');
    // 확인한 요청만 보낸다. 지금 입력이 다르면 보내지 않고 다시 확인받는다.
    if (!sameApprovalRequest(confirmed.request, requestOf({ bookings, values }))) {
      backToInput(CHANGED_AFTER_CHECK);
      return;
    }
    const { request, targetName } = confirmed;
    setBusy(true);
    try {
      const response = approving
        ? await AdminPartnerBookingService.approveAll(request)
        : await AdminPartnerBookingService.updateApproval(request);
      if (response.approved) {
        const sent = new Set(request.bookingIds);
        onDone({ mode, bookings: bookings.filter((booking) => sent.has(booking.bookingId)), request, targetName });
        return;
      }
      showFailures(response);
      setBusy(false);
    } catch (e) {
      showRequestError(e, MODE_TEXT[mode].unknown);
      setBusy(false);
    }
  };

  const footer =
    step === 'input' ? (
      <>
        <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>
          취소
        </button>
        <button type="submit" form={formId} disabled={busy || blocked !== null} className={primaryButton}>
          {busy ? '확인 중…' : '다음: 확인'}
        </button>
      </>
    ) : (
      <>
        <button type="button" onClick={() => backToInput()} disabled={busy} className={secondaryButton}>
          이전
        </button>
        <button type="button" onClick={() => void onSubmit()} disabled={busy || blocked !== null} className={primaryButton}>
          {busy ? '저장 중…' : `${confirmed?.request.bookingIds.length ?? bookings.length}건 ${approving ? '승인' : '저장'}`}
        </button>
      </>
    );

  return (
    <Drawer
      open
      onClose={onClose}
      busy={busy}
      title={`가부킹 ${label}`}
      description={
        approving
          ? '같은 회사의 가부킹 신청을 한 번에 승인합니다. 기간과 계약 대상이 모두 같고, 전부 승인되거나 하나도 승인되지 않습니다.'
          : '고른 가부킹 완료의 기간과 계약 대상을 고칩니다. 고른 부킹만 새 승인 정보로 옮기고, 하나라도 걸리면 아무것도 바뀌지 않습니다.'
      }
      footer={footer}
    >
      <div ref={bodyRef} className="flex flex-col gap-5">
        <FormError message={serverError} />
        <SuccessMessage message={notice} />
        {blocked && <Notice tone="warning">{blocked}</Notice>}

        {step === 'input' || !confirmed ? (
          <>
            <ModeHeading>{approving ? '기간과 계약 대상' : '새 기간과 계약 대상'}</ModeHeading>
            <form id={formId} onSubmit={onNext} noValidate>
              {/* 확인을 기다리는 동안 칸을 잠가, 확인한 값과 다른 값으로 확인 단계에 들어가지 않게 한다. */}
              <fieldset disabled={busy} aria-busy={busy} className="flex min-w-0 flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="시작일"
                  htmlFor={`${formId}-contractStartDate`}
                  required
                  error={errors.contractStartDate}
                  hint={
                    approving
                      ? values.contractStartDate === '' && bookings.length > 1
                        ? '희망 시작일이 서로 달라 비워 두었습니다. 오늘부터 고를 수 있습니다.'
                        : '희망 시작일과 달라도 됩니다. 오늘부터 고를 수 있습니다.'
                      : '지난 날짜도 고를 수 있습니다.'
                  }
                >
                  <TextInput
                    id={`${formId}-contractStartDate`}
                    type="date"
                    value={values.contractStartDate}
                    min={approving ? today : undefined}
                    max="9999-12-31"
                    className="tabular-nums"
                    onChange={(event) => change({ ...values, contractStartDate: event.target.value })}
                  />
                </FormField>
                <FormField
                  label="종료일"
                  htmlFor={`${formId}-contractEndDate`}
                  required
                  error={errors.contractEndDate}
                  hint="무료로 더 주는 달까지 포함한, 광고가 내려가는 날입니다(이날 포함)."
                >
                  <TextInput
                    id={`${formId}-contractEndDate`}
                    type="date"
                    value={values.contractEndDate}
                    min={values.contractStartDate || undefined}
                    max="9999-12-31"
                    className="tabular-nums"
                    onChange={(event) => change({ ...values, contractEndDate: event.target.value })}
                  />
                </FormField>
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-semibold text-brand-black">계약 대상</legend>
                <ContractTargetPicker
                  inputId={`${formId}-contractTargetId`}
                  selected={target}
                  error={errors.contractTargetId}
                  disabled={busy}
                  onSelect={pickTarget}
                />
              </fieldset>
              {approving && (
                <FormField
                  label="사유(파트너에게 보입니다)"
                  htmlFor={`${formId}-reason`}
                  error={errors.reason}
                  hint={`${bookings.length > 1 ? '고른 부킹에 같은 사유가 들어갑니다. ' : ''}${values.reason.trim().length}/${BOOKING_REASON_MAX_LENGTH}자`}
                >
                  <Textarea
                    id={`${formId}-reason`}
                    rows={3}
                    value={values.reason}
                    placeholder="비워도 됩니다."
                    onChange={(event) => change({ ...values, reason: event.target.value })}
                  />
                </FormField>
              )}
              </fieldset>
            </form>

            {failure && (
              <FailureList
                headingRef={failureRef}
                rejected={MODE_TEXT[mode].rejected}
                rows={failure.rows}
                total={bookings.length}
                disabled={busy}
                onRemoveAll={removeFailures}
              />
            )}
          </>
        ) : (
          <ConfirmStep mode={mode} bookings={bookings} confirmed={confirmed} />
        )}

        <TargetList
          headingRef={targetsRef}
          mode={mode}
          bookings={bookings}
          failedIds={new Set(failure?.rows.map((row) => row.bookingId))}
          removable={step === 'input' && !busy && bookings.length > 1}
          onRemove={(booking) => remove([booking.bookingId])}
        />
      </div>
    </Drawer>
  );
}

/** 걸린 정류장과 이유. 계약이 겹쳤으면 "계약자 / 시작일 ~ 종료일"을 모두 보인다. */
function FailureList({
  headingRef,
  rejected,
  rows,
  total,
  disabled,
  onRemoveAll,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  rejected: string;
  rows: ApprovalFailureRow[];
  total: number;
  disabled: boolean;
  onRemoveAll: () => void;
}) {
  const headingId = useId();
  const allFailed = rows.length >= total;
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={headingId} ref={headingRef} tabIndex={-1} className="font-semibold focus:outline-none">
          걸린 정류장 {rows.length}곳이 있어 {rejected}. 날짜를 다시 고르거나 걸린 정류장을 빼세요.
        </h3>
        {!allFailed && (
          <button
            type="button"
            onClick={onRemoveAll}
            disabled={disabled}
            className={`${rowActionButton} border border-danger/40 bg-white text-danger`}
          >
            걸린 정류장 모두 빼기
          </button>
        )}
      </div>
      <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
        {rows.map((row) => (
          <li key={row.bookingId} className="rounded-md bg-white px-3 py-2 text-brand-black">
            <p>
              <span className="font-semibold">{row.stopName}</span>
              <span className="text-danger"> — {row.message}</span>
            </p>
            {row.conflicts.length > 0 && (
              <table className="mt-1 w-full text-xs">
                <caption className="sr-only">{row.stopName}에 이미 있는 계약</caption>
                <thead>
                  <tr className="text-left text-brand-gray-500">
                    <th scope="col" className="py-0.5 pr-3 font-semibold">
                      계약자
                    </th>
                    <th scope="col" className="py-0.5 font-semibold">
                      시작일 ~ 종료일
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {row.conflicts.map((conflict) => (
                    <tr key={conflict.contractId}>
                      <td className="py-0.5 pr-3 break-words">{conflict.contractorName}</td>
                      <td className="whitespace-nowrap py-0.5 tabular-nums">
                        {conflict.startDate} ~ {conflict.endDate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 저장 전 확인. 확인한 요청(`confirmed`)만 보인다. 수정이면 지금 승인 정보를 함께 보인다. */
function ConfirmStep({
  mode,
  bookings,
  confirmed: { request, targetName },
}: {
  mode: ApprovalMode;
  bookings: AdminPartnerBooking[];
  confirmed: Confirmed;
}) {
  const approving = mode === 'APPROVE';
  const reason = request.reason ?? '';
  const sent = new Set(request.bookingIds);
  const before = new Map<string, { period: string; targetName: string; count: number }>();
  for (const { bookingId, approval } of bookings) {
    if (!sent.has(bookingId)) continue;
    if (!approval) continue;
    const current = before.get(approval.groupId);
    before.set(approval.groupId, {
      period: approvalPeriodText(approval),
      targetName: approval.contractTargetName,
      count: (current?.count ?? 0) + 1,
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <ModeHeading>{approving ? '승인 전 확인' : '저장 전 확인'}</ModeHeading>
      <p className="text-sm text-brand-gray-700">
        {approving
          ? `미리 확인에서 걸린 정류장이 없습니다. 가부킹 신청 ${request.bookingIds.length}건을 아래 내용으로 승인합니다.`
          : `가부킹 완료 ${request.bookingIds.length}건의 승인 정보를 아래처럼 바꿉니다.`}
      </p>
      {!approving && before.size > 0 && (
        <dl className="flex flex-col gap-2 rounded-md border border-brand-gray-200 px-3 py-2">
          <dt className="text-xs font-semibold text-brand-gray-500">변경 전</dt>
          {[...before.values()].map((group, index) => (
            <dd key={index} className="text-sm text-brand-black">
              <span className="tabular-nums">{group.period}</span> · {group.targetName}
              {before.size > 1 && <span className="text-brand-gray-500"> ({group.count}건)</span>}
            </dd>
          ))}
        </dl>
      )}
      <dl className="grid grid-cols-1 gap-4 rounded-md border border-brand-blue/30 bg-brand-blue-soft px-3 py-3 sm:grid-cols-2">
        <InfoItem label={approving ? '계약 기간' : '변경 후 계약 기간'}>
          <span className="tabular-nums">{approvalPeriodText(request)}</span>
        </InfoItem>
        <InfoItem label={approving ? '계약 대상' : '변경 후 계약 대상'}>{targetName || request.contractTargetId}</InfoItem>
        {approving && (
          <div className="sm:col-span-2">
            <InfoItem label="사유(파트너에게 보입니다)">
              <span className="whitespace-pre-line break-words">{reason || '—'}</span>
            </InfoItem>
          </div>
        )}
      </dl>
      <Notice tone="info">
        {approving
          ? '전부 승인되거나 하나도 승인되지 않습니다. 확인한 뒤 다른 계약이 생겼으면 승인하지 않고 걸린 정류장을 보여 줍니다. 승인하면 만료 일시는 지금의 기본 유지 기간으로 다시 정해집니다.'
          : '고른 부킹만 새 승인 정보로 옮깁니다. 같은 그룹의 다른 부킹과 만료 일시는 그대로이고, 전에 무엇으로 승인했는지는 남습니다.'}
      </Notice>
    </div>
  );
}

/** 처리할 부킹. 걸린 부킹은 표시하고, 입력 단계에서는 하나씩 뺄 수 있다. */
function TargetList({
  headingRef,
  mode,
  bookings,
  failedIds,
  removable,
  onRemove,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  mode: ApprovalMode;
  bookings: AdminPartnerBooking[];
  failedIds: ReadonlySet<string>;
  removable: boolean;
  onRemove: (booking: AdminPartnerBooking) => void;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} ref={headingRef} tabIndex={-1} className="text-sm font-bold text-brand-black focus:outline-none">
        고른 부킹 {bookings.length}건
      </h3>
      <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
        {bookings.map((booking) => {
          const failed = failedIds.has(booking.bookingId);
          return (
            <li
              key={booking.bookingId}
              className={`flex items-start justify-between gap-3 px-3 py-2 text-sm ${failed ? 'bg-danger-soft' : ''}`}
            >
              <div className="min-w-0">
                <p className="font-semibold text-brand-black">
                  {booking.stopName}{' '}
                  <span className="font-mono text-xs font-normal text-brand-gray-500">
                    {stopNumberLabel({ arsNo: booking.arsNo ?? null })}
                  </span>
                  {failed && <span className="ml-1.5 text-xs font-semibold text-danger">걸림</span>}
                </p>
                <p className="text-xs text-brand-gray-500">
                  {booking.agencyName}
                  {mode === 'APPROVE' ? (
                    <span className="tabular-nums"> · 희망 시작일 {booking.desiredStartDate}</span>
                  ) : (
                    booking.approval && (
                      <span className="tabular-nums">
                        {' '}
                        · 지금 {approvalPeriodText(booking.approval)} · {booking.approval.contractTargetName}
                      </span>
                    )
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-start gap-2">
                {mode === 'APPROVE' && <ZoneJudgementView booking={booking} />}
                {removable && (
                  <button
                    type="button"
                    onClick={() => onRemove(booking)}
                    aria-label={`${booking.stopName} 빼기`}
                    className={`${rowActionButton} text-brand-gray-700 hover:bg-brand-gray-100`}
                  >
                    빼기
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
