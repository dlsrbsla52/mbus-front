'use client';

import { useId, useState, type FormEvent } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { TextInput, Textarea } from '@/components/common/FormField';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import type { AdminPartnerBooking, BookingProcessResponse } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import {
  BOOKING_ADMIN_ACTION_LABEL,
  BOOKING_REASON_MAX_LENGTH,
  CONFIRM_ADMIN_ACTION_LABEL,
  toApproveRequest,
  validateReason,
  type BookingAdminAction,
} from '@/lib/partner-booking/actions';
import { minExtendInput } from '@/lib/partner-booking/extend';
import { toHoldChangeRequest, validateHoldChange, type HoldChangeFormValues } from '@/lib/partner-booking/hold';
import { NO_EXPIRY_LABEL, holdExpiryText } from '@/lib/partner/hold-expiry';
import { FormError, dangerButton, primaryButton, secondaryButton } from '../sales/shared';

/** 이 드로어가 하는 동작(모두 건별 결과). 확정과 확정 정보 수정은 `ConfirmDrawer`가 한다. */
export type ProcessAction = BookingAdminAction | 'REVERT_CONFIRM';

export const PROCESS_ACTION_LABEL: Record<ProcessAction, string> = {
  ...BOOKING_ADMIN_ACTION_LABEL,
  REVERT_CONFIRM: CONFIRM_ADMIN_ACTION_LABEL.REVERT_CONFIRM,
};

const EFFECT: Record<ProcessAction, string> = {
  APPROVE:
    '고른 가부킹 신청을 한 건씩 가부킹 완료로 바꿉니다. 회사가 섞여도 되고, 거래 중지된 회사나 등급이 없는 정류장은 그 건만 승인되지 않습니다. 기간과 계약 대상은 확정할 때 넣습니다.',
  REJECT: '반려하면 정류장이 풀려 다시 부킹할 수 있게 됩니다.',
  CANCEL_APPROVAL: '가부킹을 취소하면 정류장이 풀려 다시 부킹할 수 있게 됩니다.',
  EXTEND: '고른 부킹의 만료 일시가 모두 같은 값으로 바뀝니다. 앞당기거나 미루거나 만료 없음으로 바꿀 수 있고, 상태는 그대로입니다.',
  REVERT_CONFIRM:
    '고른 확정을 가부킹 완료(만료 없음)로 되돌립니다. 정류장은 계속 잡혀 있습니다. 정류장을 풀려면 이어서 가부킹 취소를 하세요. 기간이나 계약 대상만 잘못 넣었다면 되돌리지 말고 확정 정보를 수정하세요.',
};

/** 사유를 받는 동작의 칸 안내. 승인은 비워도 된다. */
const REASON_OPTIONAL: Partial<Record<ProcessAction, boolean>> = { APPROVE: true };

/** 고른 부킹의 지금 만료. 만료 없음이면 이름표만 보인다. */
const holdText = (booking: AdminPartnerBooking) =>
  booking.holdExpiresAt ? `${holdExpiryText(booking)} 만료` : holdExpiryText(booking);

/**
 * 고른 부킹을 한 번에 처리하는 드로어(건별 결과). 다른 페이지에서 고른 것까지 대상을 모두 보여 주고, 승인은 사유(선택)를,
 * 반려·가부킹 취소·확정 되돌리기는 사유(필수)를, 기한 변경은 새 만료 일시나 만료 없음을 받는다.
 */
export default function BookingProcessDrawer({
  action,
  bookings,
  onClose,
  onProcessed,
  onFailed,
}: {
  action: ProcessAction;
  bookings: AdminPartnerBooking[];
  onClose: () => void;
  onProcessed: (response: BookingProcessResponse) => void;
  /** 요청 전체가 실패했다. 일부가 처리됐을 수 있어 목록을 다시 읽게 한다. */
  onFailed: () => void;
}) {
  const formId = useId();
  const [reason, setReason] = useState('');
  const [hold, setHold] = useState<HoldChangeFormValues>({ noExpiry: false, holdExpiresAt: '' });
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [minHold] = useState(() => minExtendInput(bookings, new Date()));
  const changingHold = action === 'EXTEND';
  const label = PROCESS_ACTION_LABEL[action];
  const reasonOptional = REASON_OPTIONAL[action] === true;

  const validate = (nextReason: string, nextHold: HoldChangeFormValues) =>
    changingHold ? validateHoldChange(nextHold, new Date()) : validateReason(action, nextReason);

  const changeReason = (next: string) => {
    setReason(next);
    if (checked) setError(validate(next, hold));
  };
  const changeHold = (next: HoldChangeFormValues) => {
    setHold(next);
    if (checked) setError(validate(reason, next));
  };

  const send = (bookingIds: string[]): Promise<BookingProcessResponse> => {
    switch (action) {
      case 'APPROVE':
        return AdminPartnerBookingService.approve(toApproveRequest(bookings, reason));
      case 'REVERT_CONFIRM':
        return AdminPartnerBookingService.revertConfirm({ bookingIds, reason });
      case 'REJECT':
        return AdminPartnerBookingService.reject({ bookingIds, reason });
      case 'CANCEL_APPROVAL':
        return AdminPartnerBookingService.cancelApproval({ bookingIds, reason });
      case 'EXTEND':
        return AdminPartnerBookingService.changeHold(toHoldChangeRequest(bookings, hold));
    }
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = validate(reason, hold);
    setChecked(true);
    setError(invalid);
    if (invalid) {
      document.getElementById(`${formId}-value`)?.focus();
      return;
    }
    setServerError('');
    setSubmitting(true);
    try {
      onProcessed(await send(bookings.map((booking) => booking.bookingId)));
    } catch (e) {
      setServerError(
        resultCodeOf(e)
          ? extractApiError(e, '부킹을 처리하지 못했습니다.')
          : '처리 결과를 확인하지 못했습니다. 창을 닫고 목록에서 상태를 확인한 뒤 다시 시도하세요.',
      );
      setSubmitting(false);
      onFailed();
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      busy={submitting}
      title={`부킹 ${label}`}
      description={EFFECT[action]}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={submitting} className={secondaryButton}>
            닫기
          </button>
          <button
            type="submit"
            form={formId}
            disabled={submitting}
            className={changingHold || action === 'APPROVE' ? primaryButton : dangerButton}
          >
            {submitting ? '처리 중…' : `${bookings.length}건 ${label}`}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <FormError message={serverError} />
        {changingHold ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-semibold text-brand-black">새 만료</legend>
            <label className="flex items-start gap-2 text-sm text-brand-black">
              <input
                type="checkbox"
                checked={hold.noExpiry}
                onChange={(event) => changeHold({ ...hold, noExpiry: event.target.checked })}
                className="mt-0.5 h-4 w-4 accent-brand-black focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
              <span>
                {NO_EXPIRY_LABEL}
                <span className="block text-xs text-brand-gray-500">가부킹 취소나 계약 전환 전까지 정류장을 잡아 둡니다.</span>
              </span>
            </label>
            <FormField
              label="새 만료 일시"
              htmlFor={`${formId}-value`}
              required={!hold.noExpiry}
              error={hold.noExpiry ? null : error}
              hint={hold.noExpiry ? '만료 없음을 끄면 고를 수 있습니다.' : '지금보다 뒤면 지금 만료 일시보다 앞당겨도 됩니다(한국 시간).'}
            >
              <TextInput
                id={`${formId}-value`}
                type="datetime-local"
                value={hold.holdExpiresAt}
                min={minHold}
                max="9999-12-31T23:59"
                disabled={hold.noExpiry}
                className="tabular-nums disabled:bg-brand-gray-50 disabled:text-brand-gray-400"
                onChange={(event) => changeHold({ ...hold, holdExpiresAt: event.target.value })}
              />
            </FormField>
          </fieldset>
        ) : (
          <FormField
            label="사유(파트너에게 보입니다)"
            htmlFor={`${formId}-value`}
            required={!reasonOptional}
            error={error}
            hint={`${reasonOptional ? '비워도 됩니다. ' : ''}${bookings.length > 1 ? '고른 부킹에 같은 사유가 들어갑니다. ' : ''}${reason.trim().length}/${BOOKING_REASON_MAX_LENGTH}자`}
          >
            <Textarea id={`${formId}-value`} rows={4} value={reason} onChange={(event) => changeReason(event.target.value)} />
          </FormField>
        )}
      </form>

      <section aria-labelledby={`${formId}-targets`} className="mt-6 flex flex-col gap-2">
        <h3 id={`${formId}-targets`} className="text-sm font-bold text-brand-black">
          고른 부킹 {bookings.length}건
        </h3>
        <ul className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
          {bookings.map((booking) => (
            <li key={booking.bookingId} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-brand-black">
                  {booking.stopName}{' '}
                  <span className="font-mono text-xs font-normal text-brand-gray-500">
                    {stopNumberLabel({ arsNo: booking.arsNo ?? null })}
                  </span>
                </p>
                <p className="text-xs text-brand-gray-500">
                  {booking.agencyName}
                  {booking.regionName && ` · ${booking.regionName}`}
                </p>
              </div>
              {changingHold && (
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-brand-gray-600">{holdText(booking)}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Drawer>
  );
}
