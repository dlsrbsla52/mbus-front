'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { Select, TextInput } from '@/components/common/FormField';
import ContractTargetPicker, { type PickedContractTarget } from '@/components/manager/contract-target/ContractTargetPicker';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import type {
  BookingConfirmInput,
  BookingConfirmItem,
  BookingConfirmResponse,
  BookingConfirmUpdateInput,
} from '@/lib/api/booking-confirm-model';
import type { AdminPartnerBooking } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { PAYMENT_PLANS, PAYMENT_PLAN_LABEL, type PaymentPlan } from '@/lib/api/sales-model';
import { stopNumberLabel } from '@/lib/api/stop-model';
import { CONFIRM_ADMIN_ACTION_LABEL, confirmActionBlockedReason } from '@/lib/partner-booking/actions';
import { approvalFieldError, selectionWithoutFailures, type ApprovalFailureRow } from '@/lib/partner-booking/approval';
import {
  CONFIRM_NOTE_FIELDS,
  CONFIRM_NOTE_MAX_LENGTH,
  confirmEndDateAfterStartChange,
  confirmFailureRows,
  confirmRegionHint,
  confirmRegionView,
  confirmTargetKeyword,
  currentUnitPrices,
  fillConfirmItems,
  initialConfirmForm,
  initialConfirmUpdateForm,
  isBaseUnitPrice,
  isComputedConfirmEndDate,
  nextAutoUnitPrices,
  sameConfirmRequest,
  shownUnitPrices,
  toConfirmRequest,
  toConfirmUpdateRequest,
  unitPriceMismatches,
  validateConfirmForm,
  withoutBaseUnitPrices,
  type ConfirmField,
  type ConfirmFormErrors,
  type ConfirmFormValues,
  type ConfirmItemValues,
  type ConfirmMode,
  type UnitPriceMismatch,
} from '@/lib/partner-booking/confirm';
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
import { CONFIRM_NOTE_LABEL, UnitPriceText, confirmPeriodText } from './shared';

export const CONFIRM_MODE_LABEL: Record<ConfirmMode, string> = {
  CONFIRM: CONFIRM_ADMIN_ACTION_LABEL.CONFIRM,
  UPDATE: CONFIRM_ADMIN_ACTION_LABEL.UPDATE_CONFIRM,
};

const MODE_TEXT: Record<ConfirmMode, { rejected: string; error: string; unknown: string }> = {
  CONFIRM: {
    rejected: '하나도 확정하지 않았습니다',
    error: '확정하지 못했습니다.',
    unknown: '확정 결과를 확인하지 못했습니다. 창을 닫고 목록에서 상태를 확인한 뒤 다시 시도하세요.',
  },
  UPDATE: {
    rejected: '아무것도 바꾸지 않았습니다',
    error: '확정 정보를 수정하지 못했습니다.',
    unknown: '수정 결과를 확인하지 못했습니다. 창을 닫고 목록에서 상태를 확인한 뒤 다시 시도하세요.',
  },
};

type ConfirmRequest = BookingConfirmInput | BookingConfirmUpdateInput;

/**
 * 확정하거나 고친 결과. 드로어를 닫고 목록에 알린다. `request`는 실제로 보낸 요청이다.
 * `priceMismatches`는 확정 응답에 저장된 단가가 확인 단계에서 보인 단가와 다른 부킹이다(그사이 단가가 바뀌었다).
 */
export interface ConfirmDone {
  mode: ConfirmMode;
  bookings: AdminPartnerBooking[];
  request: ConfirmRequest;
  targetName: string;
  priceMismatches: UnitPriceMismatch[];
}

/** 확인한 요청. 확인 단계와 저장은 이 값만 쓴다(`sameConfirmRequest`로 지금 입력과 견준다). */
interface Checked {
  request: ConfirmRequest;
  targetName: string;
}

/** 부킹마다 보일 등급·단가·지역. 확정은 미리 확인 응답, 수정은 지금 확정 정보에서 온다. */
type ItemFacts = Pick<BookingConfirmItem, 'grade' | 'unitPrice' | 'unitPriceSource' | 'regionName'>;

const CHANGED_WHILE_CHECKING = '확인하는 동안 입력이 바뀌었습니다. 바뀐 값으로 다시 확인하세요.';
const CHANGED_AFTER_CHECK = '확인한 뒤 입력이 바뀌었습니다. 바뀐 값으로 다시 확인하세요.';

type Step = 'input' | 'confirm';

const FIELD_ORDER: ConfirmField[] = ['bookingDate', 'contractStartDate', 'contractEndDate', 'paymentType', 'contractTargetId'];
const ITEM_FIELD_ORDER = ['unitPrice', ...CONFIRM_NOTE_FIELDS] as const;

const itemFieldId = (formId: string, bookingId: string, field: string) => `${formId}-${bookingId}-${field}`;

/**
 * 검사를 지난 입력으로 만든 요청. 검사에 걸리면 `null`(요청을 만들지 않는다).
 * 사람이 넣은 단가가 기준 단가(확정은 자동 단가, 수정은 지금 단가)와 같으면 보내지 않는다(`withoutBaseUnitPrices`).
 */
function requestOf(mode: ConfirmMode, values: ConfirmFormValues, basePrices: ReadonlyMap<string, number>): ConfirmRequest | null {
  if (Object.keys(validateConfirmForm(mode, values)).length > 0) return null;
  return withoutBaseUnitPrices(mode === 'CONFIRM' ? toConfirmRequest(values) : toConfirmUpdateRequest(values), basePrices);
}

function factsOfConfirmation(bookings: readonly AdminPartnerBooking[]): Map<string, ItemFacts> {
  return new Map(
    bookings.flatMap(({ bookingId, confirmation }) =>
      confirmation
        ? [
            [
              bookingId,
              {
                grade: confirmation.grade,
                unitPrice: confirmation.unitPrice,
                unitPriceSource: confirmation.unitPriceSource,
                regionName: confirmation.regionName,
              },
            ] as const,
          ]
        : [],
    ),
  );
}

function initialState(mode: ConfirmMode, bookings: readonly AdminPartnerBooking[]) {
  if (mode === 'CONFIRM') return { values: initialConfirmForm(bookings), target: null };
  const values = initialConfirmUpdateForm(bookings);
  const name = new Set(bookings.map((booking) => booking.confirmation?.contractTargetName));
  const [targetName] = [...name];
  return {
    values,
    target: values.contractTargetId && name.size === 1 && targetName ? { id: values.contractTargetId, name: targetName } : null,
  };
}

/**
 * 확정(`CONFIRM`)과 확정 정보 수정(`UPDATE`) 드로어. 부킹일·광고 시작일·종료일·납부 방식·계약 대상과 부킹마다 단가·지역(확정이면
 * 글자 칸 넷도)을 넣고 "다음: 확인"을 누르면, 확정은 저장하지 않는 미리 확인을 불러 등급·단가·지역을 채운다. 걸린 정류장이 있으면
 * 정류장·이유·겹친 계약을 보여 주고, 넣은 값은 그대로 두어 날짜를 다시 고르거나 "걸린 정류장 모두 빼기"로 빼고 다시 확인한다.
 * 확인 단계에서 확정하면 전부 되거나 하나도 되지 않는다. 수정은 미리 확인 API가 없어 저장할 때 같은 방식으로 걸린 것을 돌려받는다.
 * 확인한 값만 보낸다. 확인한 뒤 입력이 바뀌면 다시 확인받는다.
 */
export default function ConfirmDrawer({
  mode,
  bookings: initialBookings,
  onClose,
  onDone,
  onRemove,
  onFailed,
}: {
  mode: ConfirmMode;
  bookings: AdminPartnerBooking[];
  onClose: () => void;
  onDone: (done: ConfirmDone) => void;
  /** 드로어에서 뺀 부킹. 목록의 선택에서도 뺀다. */
  onRemove: (bookingIds: string[]) => void;
  /** 요청이 거절되거나 실패했다. 그사이 부킹이 바뀌었을 수 있어 목록과 선택을 다시 읽게 한다. */
  onFailed: () => void;
}) {
  const formId = useId();
  const [initial] = useState(() => initialState(mode, initialBookings));
  const [targetKeyword] = useState(() => confirmTargetKeyword(initialBookings));
  const [bookings, setBookings] = useState(initialBookings);
  const [values, setValues] = useState<ConfirmFormValues>(initial.values);
  const [target, setTarget] = useState<PickedContractTarget | null>(initial.target);
  const [facts, setFacts] = useState<Map<string, ItemFacts>>(() =>
    mode === 'UPDATE' ? factsOfConfirmation(initialBookings) : new Map(),
  );
  // 단가를 견줄 기준. 확정은 미리 확인이 준 자동 단가, 수정은 지금 단가다. 같은 값을 넣으면 보내지 않는다.
  const [basePrices, setBasePrices] = useState<Map<string, number>>(() =>
    mode === 'UPDATE' ? currentUnitPrices(initialBookings) : new Map(),
  );
  const [errors, setErrors] = useState<ConfirmFormErrors>({});
  const [validated, setValidated] = useState(false);
  const [step, setStep] = useState<Step>('input');
  const [failure, setFailure] = useState<{ response: Pick<BookingConfirmResponse, 'failures'>; rows: ApprovalFailureRow[] } | null>(
    null,
  );
  const [serverError, setServerError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const bodyRef = useModeHeadingFocus(step);
  // 응답을 기다린 뒤에 지금 입력과 견주려고 마지막으로 그린 값을 둔다.
  const latest = useRef(values);
  useEffect(() => {
    latest.current = values;
  });
  const failureRef = useRef<HTMLHeadingElement>(null);
  const targetsRef = useRef<HTMLHeadingElement>(null);
  const label = CONFIRM_MODE_LABEL[mode];
  const confirming = mode === 'CONFIRM';
  const blocked = confirmActionBlockedReason(confirming ? 'CONFIRM' : 'UPDATE_CONFIRM', bookings);

  useEffect(() => {
    if (failure) failureRef.current?.focus();
  }, [failure]);

  const change = (next: ConfirmFormValues) => {
    setValues(next);
    if (validated) setErrors(validateConfirmForm(mode, next));
  };

  const changeItem = (bookingId: string, patch: Partial<ConfirmItemValues>) =>
    change({ ...values, items: values.items.map((item) => (item.bookingId === bookingId ? { ...item, ...patch } : item)) });

  const pickTarget = (picked: PickedContractTarget) => {
    setTarget(picked);
    change({ ...values, contractTargetId: picked.id });
  };

  const remove = (bookingIds: string[]) => {
    const removed = new Set(bookingIds);
    setBookings((current) => current.filter((booking) => !removed.has(booking.bookingId)));
    setValues((current) => ({ ...current, items: current.items.filter((item) => !removed.has(item.bookingId)) }));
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

  /** 확인 단계를 닫고 입력 단계에서 다시 확인받는다. */
  const backToInput = (message = '') => {
    setChecked(null);
    setStep('input');
    if (message) setServerError(message);
  };

  /** 미리 확인이 준 등급·단가·지역을 칸과 표시에 채운다. 사람이 고친 칸은 덮지 않는다. */
  const fill = (response: Pick<BookingConfirmResponse, 'items'>) => {
    if (response.items.length === 0) return;
    setFacts((current) => new Map([...current, ...response.items.map((item) => [item.bookingId, item] as const)]));
    if (confirming) setBasePrices((current) => nextAutoUnitPrices(current, response));
    setValues((current) => ({ ...current, items: fillConfirmItems(current.items, response) }));
  };

  /** 건별로 걸린 것을 보여 주고 입력 단계로 돌아간다. */
  const showFailures = (response: BookingConfirmResponse) => {
    backToInput();
    setFailure({ response, rows: confirmFailureRows(bookings, response) });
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

  /** 오류가 있는 첫 칸으로 포커스를 옮긴다. 접힌 글자 칸이면 펼친다. */
  const focusFirstError = (invalid: ConfirmFormErrors): boolean => {
    const first = FIELD_ORDER.find((name) => invalid[name]);
    if (first) {
      document.getElementById(`${formId}-${first}`)?.focus();
      return true;
    }
    for (const item of values.items) {
      const field = ITEM_FIELD_ORDER.find((name) => invalid.items?.[item.bookingId]?.[name]);
      if (!field) continue;
      const element = document.getElementById(itemFieldId(formId, item.bookingId, field));
      element?.closest('details')?.setAttribute('open', '');
      element?.focus();
      return true;
    }
    return false;
  };

  const onNext = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validateConfirmForm(mode, values);
    setValidated(true);
    setErrors(invalid);
    if (focusFirstError(invalid)) return;
    const request = requestOf(mode, values, basePrices);
    if (!request) return;
    setServerError('');
    setNotice('');
    const next: Checked = { request, targetName: target?.name ?? '' };
    if (!confirming) {
      setFailure(null);
      setChecked(next);
      setStep('confirm');
      return;
    }
    setBusy(true);
    try {
      const response = await AdminPartnerBookingService.checkConfirm(request as BookingConfirmInput);
      const current = requestOf(mode, latest.current, basePrices);
      if (!current || !sameConfirmRequest(request, current)) {
        backToInput(CHANGED_WHILE_CHECKING);
        return;
      }
      fill(response);
      if (response.confirmed) {
        setFailure(null);
        setChecked(next);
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
    if (!checked) return;
    setServerError('');
    // 확인한 요청만 보낸다. 지금 입력이 다르면 보내지 않고 다시 확인받는다.
    const current = requestOf(mode, values, basePrices);
    if (!current || !sameConfirmRequest(checked.request, current)) {
      backToInput(CHANGED_AFTER_CHECK);
      return;
    }
    const { request, targetName } = checked;
    setBusy(true);
    try {
      const response = confirming
        ? await AdminPartnerBookingService.confirm(request as BookingConfirmInput)
        : await AdminPartnerBookingService.updateConfirm(request);
      if (response.confirmed) {
        const sent = new Set(request.bookingIds);
        onDone({
          mode,
          bookings: bookings.filter((booking) => sent.has(booking.bookingId)),
          request,
          targetName,
          // 확인 단계에 보인 단가와 저장된 단가가 다르면 결과에 알린다(수정 응답은 items가 비어 견주지 않는다).
          priceMismatches: unitPriceMismatches(shownUnitPrices(request, facts), response),
        });
        return;
      }
      fill(response);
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
          {busy ? '저장 중…' : `${checked?.request.bookingIds.length ?? bookings.length}건 ${confirming ? '확정' : '저장'}`}
        </button>
      </>
    );

  const startDefaulted = confirming && values.contractStartDate !== '' && values.contractStartDate === initial.values.contractStartDate;
  // 계산한 종료일일 때만 "계약 개월 수로 계산해 채웠습니다"를 보인다(사람이 고친 값이면 보이지 않는다).
  const endComputed = confirming && isComputedConfirmEndDate(values, bookings);

  /** 시작일을 바꾸면 고치지 않은 종료일을 새 시작일과 계약 개월 수로 다시 계산한다(확정만. 수정은 정해 둔 종료일을 그대로 둔다). */
  const changeStartDate = (contractStartDate: string) =>
    change({
      ...values,
      contractStartDate,
      ...(confirming ? { contractEndDate: confirmEndDateAfterStartChange(values, contractStartDate, bookings) } : {}),
    });

  return (
    <Drawer
      open
      size="xl"
      onClose={onClose}
      busy={busy}
      title={`부킹 ${label}`}
      description={
        confirming
          ? '계약 직전에 같은 회사의 가부킹 완료를 한 번에 확정합니다. 기간·계약 대상·납부 방식이 모두 같고, 전부 확정되거나 하나도 확정되지 않습니다.'
          : '고른 확정의 기간·계약 대상·납부 방식과 부킹마다 단가·지역을 고칩니다. 고른 부킹만 새 확정 정보로 옮기고, 하나라도 걸리면 아무것도 바뀌지 않습니다.'
      }
      footer={footer}
    >
      <div ref={bodyRef} className="flex flex-col gap-5">
        <FormError message={serverError} />
        <SuccessMessage message={notice} />
        {blocked && <Notice tone="warning">{blocked}</Notice>}

        {step === 'input' || !checked ? (
          <>
            <ModeHeading>{confirming ? '확정 정보' : '새 확정 정보'}</ModeHeading>
            <form id={formId} onSubmit={onNext} noValidate>
              {/* 확인을 기다리는 동안 칸을 잠가, 확인한 값과 다른 값으로 확인 단계에 들어가지 않게 한다. */}
              <fieldset disabled={busy} aria-busy={busy} className="flex min-w-0 flex-col gap-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    label="부킹일"
                    htmlFor={`${formId}-bookingDate`}
                    required
                    error={errors.bookingDate}
                    hint="아무 날짜나 고를 수 있습니다."
                  >
                    <TextInput
                      id={`${formId}-bookingDate`}
                      type="date"
                      value={values.bookingDate}
                      max="9999-12-31"
                      className="tabular-nums"
                      onChange={(event) => change({ ...values, bookingDate: event.target.value })}
                    />
                  </FormField>
                  <FormField label="납부 방식" htmlFor={`${formId}-paymentType`} required error={errors.paymentType}>
                    <Select
                      id={`${formId}-paymentType`}
                      value={values.paymentType}
                      onChange={(event) => change({ ...values, paymentType: event.target.value as PaymentPlan | '' })}
                    >
                      <option value="">고르세요</option>
                      {PAYMENT_PLANS.map((plan) => (
                        <option key={plan} value={plan}>
                          {PAYMENT_PLAN_LABEL[plan]}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField
                    label="광고 시작일"
                    htmlFor={`${formId}-contractStartDate`}
                    required
                    error={errors.contractStartDate}
                    hint={
                      confirming && values.contractStartDate === '' && bookings.length > 1
                        ? '희망 시작일이 서로 달라 비워 두었습니다. 지난 날짜도 고를 수 있습니다.'
                        : startDefaulted
                          ? '희망 시작일로 채웠습니다. 지난 날짜도 고를 수 있습니다.'
                          : '지난 날짜도 고를 수 있습니다.'
                    }
                  >
                    <TextInput
                      id={`${formId}-contractStartDate`}
                      type="date"
                      value={values.contractStartDate}
                      max="9999-12-31"
                      className="tabular-nums"
                      onChange={(event) => changeStartDate(event.target.value)}
                    />
                  </FormField>
                  <FormField
                    label="광고 종료일"
                    htmlFor={`${formId}-contractEndDate`}
                    required
                    error={errors.contractEndDate}
                    hint={`무료로 더 주는 달까지 포함한, 광고가 내려가는 날입니다(이날 포함).${
                      endComputed ? ' 계약 개월 수로 계산해 채웠습니다.' : ''
                    }`}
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
                <fieldset className="flex min-w-0 flex-col gap-2">
                  <legend className="mb-2 text-sm font-semibold text-brand-black">계약 대상</legend>
                  <ContractTargetPicker
                    inputId={`${formId}-contractTargetId`}
                    selected={target}
                    initialKeyword={confirming ? targetKeyword : ''}
                    error={errors.contractTargetId}
                    disabled={busy}
                    onSelect={pickTarget}
                  />
                </fieldset>
                <ItemFields
                  formId={formId}
                  mode={mode}
                  bookings={bookings}
                  items={values.items}
                  facts={facts}
                  basePrices={basePrices}
                  errors={errors.items}
                  failedIds={new Set(failure?.rows.map((row) => row.bookingId))}
                  headingRef={targetsRef}
                  removable={!busy && bookings.length > 1}
                  onChange={changeItem}
                  onRemove={(booking) => remove([booking.bookingId])}
                />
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
          <ConfirmStep mode={mode} bookings={bookings} checked={checked} items={values.items} facts={facts} />
        )}
      </div>
    </Drawer>
  );
}

/** 부킹마다 등급·단가·지역(확정이면 글자 칸 넷도). 걸린 부킹은 표시하고, 하나씩 뺄 수 있다. */
function ItemFields({
  formId,
  mode,
  bookings,
  items,
  facts,
  basePrices,
  errors,
  failedIds,
  headingRef,
  removable,
  onChange,
  onRemove,
}: {
  formId: string;
  mode: ConfirmMode;
  bookings: AdminPartnerBooking[];
  items: ConfirmItemValues[];
  facts: ReadonlyMap<string, ItemFacts>;
  /** 단가를 견줄 기준(확정은 자동 단가, 수정은 지금 단가). 같은 값을 넣으면 보내지 않는다고 알린다. */
  basePrices: ReadonlyMap<string, number>;
  errors: ConfirmFormErrors['items'];
  failedIds: ReadonlySet<string>;
  headingRef: RefObject<HTMLHeadingElement | null>;
  removable: boolean;
  onChange: (bookingId: string, patch: Partial<ConfirmItemValues>) => void;
  onRemove: (booking: AdminPartnerBooking) => void;
}) {
  const headingId = useId();
  const byId = new Map(bookings.map((booking) => [booking.bookingId, booking]));
  const confirming = mode === 'CONFIRM';
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} ref={headingRef} tabIndex={-1} className="text-sm font-bold text-brand-black focus:outline-none">
        고른 부킹 {items.length}건
      </h3>
      <p className="text-xs text-brand-gray-600">
        {confirming
          ? '등급, 단가, 지역은 "다음: 확인"을 누르면 채웁니다. 단가는 비워 두면 정류장 예외 단가나 등급별 단가를 쓰고, 넣으면 넣은 값을 씁니다.'
          : '단가와 지역은 고친 것만 바꿉니다. 비워 두면 지금 값을 그대로 둡니다.'}
      </p>
      <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
        {items.map((item) => {
          const booking = byId.get(item.bookingId);
          if (!booking) return null;
          const fact = facts.get(item.bookingId);
          const itemErrors = errors?.[item.bookingId] ?? {};
          const failed = failedIds.has(item.bookingId);
          const filledNotes = CONFIRM_NOTE_FIELDS.filter((field) => item[field].trim()).length;
          return (
            <li key={item.bookingId} className={`flex flex-col gap-3 px-3 py-3 text-sm ${failed ? 'bg-danger-soft' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-brand-black">
                    {booking.stopName}{' '}
                    <span className="font-mono text-xs font-normal text-brand-gray-500">
                      {stopNumberLabel({ arsNo: booking.arsNo ?? null })}
                    </span>
                    {failed && <span className="ml-1.5 text-xs font-semibold text-danger">걸림</span>}
                  </p>
                  <p className="text-xs text-brand-gray-600">
                    {booking.agencyName} · 병원명 {booking.advertiserName || '—'}
                    <span className="tabular-nums">
                      {' '}
                      · 희망 시작일 {booking.desiredStartDate}
                      {booking.contractMonths !== undefined && ` · ${booking.contractMonths}개월`}
                    </span>
                  </p>
                  <p className="text-xs text-brand-gray-600">
                    등급 {fact?.grade ?? (confirming ? '확인하면 보입니다' : '—')}
                    {fact?.unitPrice !== undefined && !item.unitPriceEdited && (
                      <>
                        {confirming ? ' · 자동 단가 ' : ' · 지금 단가 '}
                        <UnitPriceText unitPrice={fact.unitPrice} source={fact.unitPriceSource} />
                      </>
                    )}
                  </p>
                </div>
                {removable && (
                  <button
                    type="button"
                    onClick={() => onRemove(booking)}
                    aria-label={`${booking.stopName} 빼기`}
                    className={`${rowActionButton} shrink-0 text-brand-gray-700 hover:bg-brand-gray-100`}
                  >
                    빼기
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  label={`단가(월, 원) · ${booking.stopName}`}
                  htmlFor={itemFieldId(formId, item.bookingId, 'unitPrice')}
                  error={itemErrors.unitPrice}
                  hint={
                    !item.unitPriceEdited
                      ? undefined
                      : isBaseUnitPrice(item.unitPrice, basePrices.get(item.bookingId))
                        ? confirming
                          ? '자동 단가와 같아 따로 보내지 않습니다.'
                          : '지금 단가와 같아 바꾸지 않습니다.'
                        : confirming
                          ? '넣은 단가를 씁니다. 비우면 자동 단가로 돌아갑니다.'
                          : '넣은 단가로 바꿉니다. 비우면 지금 단가를 둡니다.'
                  }
                >
                  <TextInput
                    id={itemFieldId(formId, item.bookingId, 'unitPrice')}
                    inputMode="numeric"
                    value={item.unitPrice}
                    placeholder={confirming ? '자동' : '지금 값'}
                    className="text-right tabular-nums"
                    onChange={(event) =>
                      onChange(item.bookingId, { unitPrice: event.target.value, unitPriceEdited: event.target.value.trim() !== '' })
                    }
                  />
                </FormField>
                <FormField
                  label={`지역 · ${booking.stopName}`}
                  htmlFor={itemFieldId(formId, item.bookingId, 'regionName')}
                  hint={confirmRegionHint(mode, item.regionEdited)}
                >
                  <TextInput
                    id={itemFieldId(formId, item.bookingId, 'regionName')}
                    value={item.regionName}
                    maxLength={100}
                    placeholder={confirming ? '자동(없으면 넣으세요)' : '지금 값'}
                    onChange={(event) =>
                      onChange(item.bookingId, { regionName: event.target.value, regionEdited: event.target.value.trim() !== '' })
                    }
                  />
                </FormField>
              </div>
              {confirming && (
                <details className="rounded-md border border-brand-gray-200 bg-white px-3 py-2">
                  <summary className="cursor-pointer text-xs font-semibold text-brand-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-blue">
                    시안·관리보고일자·교체·비고 {filledNotes > 0 ? `(${filledNotes}칸 넣음)` : '(비워 두고 나중에 채워도 됩니다)'}
                  </summary>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {CONFIRM_NOTE_FIELDS.map((field) => (
                      <FormField
                        key={field}
                        label={CONFIRM_NOTE_LABEL[field]}
                        htmlFor={itemFieldId(formId, item.bookingId, field)}
                        error={itemErrors[field]}
                        hint={`${item[field].trim().length}/${CONFIRM_NOTE_MAX_LENGTH}자`}
                      >
                        <TextInput
                          id={itemFieldId(formId, item.bookingId, field)}
                          value={item[field]}
                          onChange={(event) => onChange(item.bookingId, { [field]: event.target.value })}
                        />
                      </FormField>
                    ))}
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </section>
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
          걸린 정류장 {rows.length}곳이 있어 {rejected}. 날짜를 다시 고르거나, 단가를 넣거나, 걸린 정류장을 빼세요.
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

/** 저장 전 확인. 확인한 요청(`checked`)만 보인다. 수정이면 지금 확정 정보를 함께 보인다. */
function ConfirmStep({
  mode,
  bookings,
  checked: { request, targetName },
  items,
  facts,
}: {
  mode: ConfirmMode;
  bookings: AdminPartnerBooking[];
  checked: Checked;
  items: ConfirmItemValues[];
  facts: ReadonlyMap<string, ItemFacts>;
}) {
  const confirming = mode === 'CONFIRM';
  const sent = new Set(request.bookingIds);
  const before = new Map<string, { text: string; count: number }>();
  for (const { bookingId, confirmation } of bookings) {
    if (!sent.has(bookingId) || !confirmation) continue;
    const current = before.get(confirmation.groupId);
    before.set(confirmation.groupId, {
      text: `${confirmPeriodText(confirmation)} · ${confirmation.contractTargetName} · ${
        PAYMENT_PLAN_LABEL[confirmation.paymentType] ?? confirmation.paymentType
      } · 부킹일 ${confirmation.bookingDate}`,
      count: (current?.count ?? 0) + 1,
    });
  }
  const byId = new Map(bookings.map((booking) => [booking.bookingId, booking]));
  // 보낸 요청에 단가가 있으면 직접 입력, 없으면 미리 확인(수정은 지금 확정 정보)의 단가다. 확정 응답의 단가와 견줄 때도 같은 값을 쓴다.
  const shown = shownUnitPrices(request, facts);

  return (
    <div className="flex flex-col gap-4">
      <ModeHeading>{confirming ? '확정 전 확인' : '저장 전 확인'}</ModeHeading>
      <p className="text-sm text-brand-gray-700">
        {confirming
          ? `미리 확인에서 걸린 정류장이 없습니다. 가부킹 완료 ${request.bookingIds.length}건을 아래 내용으로 확정합니다.`
          : `확정 ${request.bookingIds.length}건의 확정 정보를 아래처럼 바꿉니다.`}
      </p>
      {!confirming && before.size > 0 && (
        <dl className="flex flex-col gap-2 rounded-md border border-brand-gray-200 px-3 py-2">
          <dt className="text-xs font-semibold text-brand-gray-500">변경 전</dt>
          {[...before.values()].map((group, index) => (
            <dd key={index} className="text-sm tabular-nums text-brand-black">
              {group.text}
              {before.size > 1 && <span className="text-brand-gray-500"> ({group.count}건)</span>}
            </dd>
          ))}
        </dl>
      )}
      <dl className="grid grid-cols-1 gap-4 rounded-md border border-brand-blue/30 bg-brand-blue-soft px-3 py-3 sm:grid-cols-2">
        <InfoItem label="광고 기간">
          <span className="tabular-nums">{confirmPeriodText(request)}</span>
        </InfoItem>
        <InfoItem label="부킹일">
          <span className="tabular-nums">{request.bookingDate}</span>
        </InfoItem>
        <InfoItem label="납부 방식">{PAYMENT_PLAN_LABEL[request.paymentType]}</InfoItem>
        <InfoItem label="계약 대상">{targetName || request.contractTargetId}</InfoItem>
      </dl>
      <div className="overflow-x-auto rounded-md border border-brand-gray-200">
        <table className="w-full min-w-[28rem] text-sm">
          <caption className="sr-only">부킹마다 저장할 등급, 단가, 지역</caption>
          <thead className="bg-brand-gray-50 text-left text-xs text-brand-gray-600">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">
                정류장
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                등급
              </th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">
                단가(월)
              </th>
              <th scope="col" className="px-3 py-2 font-semibold">
                지역
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-gray-100">
            {items
              .filter((item) => sent.has(item.bookingId))
              .map((item) => {
                const booking = byId.get(item.bookingId);
                const fact = facts.get(item.bookingId);
                const price = shown.get(item.bookingId);
                const region = confirmRegionView(mode, item, fact?.regionName);
                return (
                  <tr key={item.bookingId}>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-brand-black">{booking?.stopName ?? item.bookingId}</p>
                      <p className="font-mono text-xs text-brand-gray-500">{stopNumberLabel({ arsNo: booking?.arsNo ?? null })}</p>
                    </td>
                    <td className="px-3 py-2">{fact?.grade ?? '—'}</td>
                    <td className="px-3 py-2 text-right">
                      {price ? <UnitPriceText unitPrice={price.unitPrice} source={price.source} /> : '—'}
                    </td>
                    <td className="px-3 py-2 break-words">
                      {region.regionName ?? '—'}
                      {region.notice && <p className="mt-0.5 text-xs text-warning-strong">{region.notice}</p>}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      <Notice tone="info">
        {confirming
          ? '전부 확정되거나 하나도 확정되지 않습니다. 확인한 뒤 다른 계약이 생겼으면 확정하지 않고 걸린 정류장을 보여 줍니다. 확정하면 만료가 없어지고, 등급·단가·정류장 이름은 지금 값으로 남습니다.'
          : '고른 부킹만 새 확정 정보로 옮깁니다. 같은 그룹의 다른 부킹은 그대로이고, 전에 무엇으로 확정했는지는 남습니다. 시안·관리보고일자·교체·비고는 그대로 옮겨집니다.'}
      </Notice>
    </div>
  );
}
