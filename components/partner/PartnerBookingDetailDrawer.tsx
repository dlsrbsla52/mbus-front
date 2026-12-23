'use client';

import Drawer from '@/components/common/Drawer';
import SkeletonBlock from '@/components/common/Skeleton';
import { BookingStatusBadge, confirmPeriodText } from '@/components/manager/partner-booking/shared';
import { InfoItem, QueryState, dangerButton, secondaryButton } from '@/components/manager/sales/shared';
import { usePartnerBooking } from '@/hooks/partner/usePartner';
import { formatKstDateTime } from '@/lib/api/date-serializer';
import {
  ACTOR_TYPE_LABEL,
  BOOKING_ACTION_LABEL,
  type PartnerBooking,
  type PartnerBookingHistory,
} from '@/lib/api/partner-model';
import { stopNumberLabel } from '@/lib/api/stop-model';
import { canCancelBooking } from '@/lib/partner/booking-form';
import { NO_EXPIRY_LABEL, holdExpiryText } from '@/lib/partner/hold-expiry';

/** 우리 회사 부킹 하나와 이력(무슨 일이 언제 있었는지와 사유). 가부킹 신청이면 신청을 취소할 수 있다. */
export default function PartnerBookingDetailDrawer({
  bookingId,
  onClose,
  onCancel,
}: {
  bookingId: string;
  onClose: () => void;
  onCancel: (booking: PartnerBooking) => void;
}) {
  const { data, error, mutate } = usePartnerBooking(bookingId);
  const booking = data?.booking;

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        booking ? (
          <span className="flex flex-wrap items-center gap-2">
            {booking.stopName}
            <BookingStatusBadge status={booking.status} />
          </span>
        ) : (
          '부킹 상세'
        )
      }
      footer={
        <>
          <button type="button" onClick={onClose} className={secondaryButton}>
            닫기
          </button>
          {booking && canCancelBooking(booking.status) && (
            <button type="button" onClick={() => onCancel(booking)} className={dangerButton}>
              신청 취소
            </button>
          )}
        </>
      }
    >
      <QueryState error={error} hasData={data != null} fallback="부킹을 불러오지 못했습니다." onRetry={() => void mutate()}>
        {data ? (
          <div className="flex flex-col gap-6">
            <BookingFacts booking={data.booking} />
            <BookingHistory history={data.history} />
          </div>
        ) : (
          <SkeletonBlock lines={8} label="부킹 불러오는 중" />
        )}
      </QueryState>
    </Drawer>
  );
}

function BookingFacts({ booking }: { booking: PartnerBooking }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <InfoItem label="정류장 번호">
        <span className="font-mono text-xs">{stopNumberLabel({ arsNo: booking.arsNo ?? null })}</span>
      </InfoItem>
      <InfoItem label="병원명">
        <span className="break-words">{booking.advertiserName || '—'}</span>
      </InfoItem>
      <InfoItem label="희망 시작일">
        <span className="tabular-nums">{booking.desiredStartDate}</span>
      </InfoItem>
      <InfoItem label="계약 개월 수">
        <span className="tabular-nums">{booking.contractMonths !== undefined ? `${booking.contractMonths}개월` : '—'}</span>
      </InfoItem>
      {booking.confirmation && (
        <>
          <InfoItem label="광고 기간(확정)">
            <span className="tabular-nums">{confirmPeriodText(booking.confirmation)}</span>
          </InfoItem>
          <InfoItem label="계약 대상(병원)">
            <span className="break-words">{booking.confirmation.contractTargetName}</span>
          </InfoItem>
        </>
      )}
      <InfoItem label="담당자명">{booking.contactName ?? '—'}</InfoItem>
      <InfoItem label="연락처">
        <span className="tabular-nums">{booking.contactPhone ?? '—'}</span>
      </InfoItem>
      <InfoItem label="메일">
        <span className="break-all">{booking.contactEmail ?? '—'}</span>
      </InfoItem>
      <InfoItem label="신청한 직원">{booking.requesterName}</InfoItem>
      <InfoItem label="신청일시">
        <span className="tabular-nums">{formatKstDateTime(booking.createdAt)}</span>
      </InfoItem>
      <InfoItem label="만료 일시">
        <span className="tabular-nums">{booking.status === 'CONFIRMED' ? '—' : holdExpiryText(booking)}</span>
      </InfoItem>
      <div className="sm:col-span-2">
        <InfoItem label="메모">
          <span className="whitespace-pre-line break-words">{booking.memo ?? '—'}</span>
        </InfoItem>
      </div>
      <div className="sm:col-span-2">
        <InfoItem label="처리 사유">
          <span className="whitespace-pre-line break-words">{booking.decisionReason ?? '—'}</span>
        </InfoItem>
      </div>
    </dl>
  );
}

function BookingHistory({ history }: { history: PartnerBookingHistory[] }) {
  return (
    <section aria-labelledby="partner-booking-history" className="flex flex-col gap-3">
      <h3 id="partner-booking-history" className="text-sm font-bold text-brand-black">
        이력
      </h3>
      {history.length === 0 ? (
        <p className="text-sm text-brand-gray-500">이력이 없습니다.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-brand-gray-100 rounded-md border border-brand-gray-200">
          {history.map((entry, index) => (
            <li key={index} className="flex flex-col gap-1 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-brand-black">{BOOKING_ACTION_LABEL[entry.action] ?? entry.action}</span>
                <span className="text-xs tabular-nums text-brand-gray-600">{formatKstDateTime(entry.createdAt)}</span>
              </div>
              <p className="text-xs text-brand-gray-600">
                {ACTOR_TYPE_LABEL[entry.actorType] ?? entry.actorType}
                {entry.holdExpiresAt ? (
                  <span className="tabular-nums"> · 만료 일시 {formatKstDateTime(entry.holdExpiresAt)}</span>
                ) : (
                  entry.action === 'HOLD_CHANGED' && ` · ${NO_EXPIRY_LABEL}`
                )}
              </p>
              {entry.reason && <p className="whitespace-pre-line break-words text-brand-gray-700">{entry.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
