'use client';

import { useId, useState, type FormEvent } from 'react';
import Drawer from '@/components/common/Drawer';
import FormField, { TextInput, Textarea } from '@/components/common/FormField';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import { formatKstDateTime } from '@/lib/api/date-serializer';
import type { AdminPartnerBooking, BookingProcessResponse } from '@/lib/api/partner-model';
import { extractApiError, resultCodeOf } from '@/lib/api/result-codes';
import { stopNumberLabel } from '@/lib/api/stop-model';
import {
  BOOKING_ADMIN_ACTION_LABEL,
  BOOKING_REASON_MAX_LENGTH,
  validateReason,
  type BookingAdminAction,
} from '@/lib/partner-booking/actions';
import {
  holdExpiresAtFromInput,
  latestHoldExpiresAt,
  minExtendInput,
  validateExtendAt,
} from '@/lib/partner-booking/extend';
import { FormError, dangerButton, primaryButton, secondaryButton } from '../sales/shared';
import { ZoneJudgementView } from './shared';

const EFFECT: Record<BookingAdminAction, string> = {
  APPROVE: '승인하면 부킹이 확정됩니다.',
  REJECT: '반려하면 정류장이 풀려 다시 부킹할 수 있게 됩니다.',
  CANCEL_APPROVAL: '확정을 취소하면 정류장이 풀려 다시 부킹할 수 있게 됩니다.',
  EXTEND: '고른 부킹의 만료 일시가 모두 같은 일시로 바뀝니다.',
};

/** 사유 칸의 값 또는 연장할 일시(`datetime-local` 값)로 고른 부킹을 처리한다. */
function processBookings(action: BookingAdminAction, bookingIds: string[], value: string): Promise<BookingProcessResponse> {
  const reason = value.trim();
  switch (action) {
    case 'APPROVE':
      return AdminPartnerBookingService.approve({ bookingIds, reason });
    case 'REJECT':
      return AdminPartnerBookingService.reject({ bookingIds, reason });
    case 'CANCEL_APPROVAL':
      return AdminPartnerBookingService.cancelApproval({ bookingIds, reason });
    case 'EXTEND':
      return AdminPartnerBookingService.extend({ bookingIds, holdExpiresAt: holdExpiresAtFromInput(value) ?? '' });
  }
}

/**
 * 고른 부킹을 한 번에 처리하는 드로어. 다른 페이지에서 고른 것까지 대상을 모두 보여 주고, 승인·반려·확정 취소는 사유를,
 * 기한 연장은 새 만료 일시를 받는다.
 */
export default function BookingProcessDrawer({
  action,
  bookings,
  onClose,
  onProcessed,
  onFailed,
}: {
  action: BookingAdminAction;
  bookings: AdminPartnerBooking[];
  onClose: () => void;
  onProcessed: (response: BookingProcessResponse) => void;
  /** 요청 전체가 실패했다. 일부가 처리됐을 수 있어 목록을 다시 읽게 한다. */
  onFailed: () => void;
}) {
  const formId = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [minExtend] = useState(() => minExtendInput(bookings, new Date()));
  const extending = action === 'EXTEND';
  const releasing = action === 'REJECT' || action === 'CANCEL_APPROVAL';
  const label = BOOKING_ADMIN_ACTION_LABEL[action];

  const validate = (next: string) =>
    extending ? validateExtendAt(bookings, holdExpiresAtFromInput(next) ?? '', new Date()) : validateReason(action, next);

  const change = (next: string) => {
    setValue(next);
    if (error) setError(validate(next));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem('value');
    const invalid = validate(value);
    setError(invalid);
    if (invalid) {
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    setServerError('');
    setSubmitting(true);
    try {
      onProcessed(await processBookings(action, bookings.map((booking) => booking.bookingId), value));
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
          <button type="submit" form={formId} disabled={submitting} className={releasing ? dangerButton : primaryButton}>
            {submitting ? '처리 중…' : `${bookings.length}건 ${label}`}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <FormError message={serverError} />
        {extending ? (
          <FormField
            label="새 만료 일시"
            htmlFor={`${formId}-value`}
            required
            error={error}
            hint={`지금 만료 일시(여러 건이면 가장 늦은 것) ${formatKstDateTime(latestHoldExpiresAt(bookings))}보다 뒤로 고르세요.`}
          >
            <TextInput
              id={`${formId}-value`}
              name="value"
              type="datetime-local"
              value={value}
              min={minExtend}
              max="9999-12-31T23:59"
              className="tabular-nums"
              onChange={(event) => change(event.target.value)}
            />
          </FormField>
        ) : (
          <FormField
            label="사유(파트너에게 보입니다)"
            htmlFor={`${formId}-value`}
            required={releasing}
            error={error}
            hint={`${bookings.length > 1 ? '고른 부킹에 같은 사유가 들어갑니다. ' : ''}${value.trim().length}/${BOOKING_REASON_MAX_LENGTH}자`}
          >
            <Textarea
              id={`${formId}-value`}
              name="value"
              rows={4}
              value={value}
              placeholder={releasing ? undefined : '비워도 됩니다.'}
              onChange={(event) => change(event.target.value)}
            />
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
                <p className="text-xs text-brand-gray-500">{booking.agencyName}</p>
              </div>
              {extending ? (
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-brand-gray-600">
                  {formatKstDateTime(booking.holdExpiresAt)} 만료
                </span>
              ) : (
                <ZoneJudgementView booking={booking} />
              )}
            </li>
          ))}
        </ul>
      </section>
    </Drawer>
  );
}
