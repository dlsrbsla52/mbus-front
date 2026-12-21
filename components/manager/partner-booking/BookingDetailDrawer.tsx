'use client';

import Drawer from '@/components/common/Drawer';
import SkeletonBlock from '@/components/common/Skeleton';
import StopNumber from '@/components/common/StopNumber';
import { usePartnerBooking } from '@/hooks/manager/partner-booking/usePartnerBookings';
import { formatKstDateTime } from '@/lib/api/date-serializer';
import {
  ACTOR_TYPE_LABEL,
  BOOKING_ACTION_LABEL,
  BOOKING_STATUS_LABEL,
  type AdminPartnerBooking,
  type AdminPartnerBookingHistory,
} from '@/lib/api/partner-model';
import { InfoItem, QueryState, secondaryButton } from '../sales/shared';
import { BookingStatusBadge, ZoneJudgementView } from './shared';

/** 부킹 하나의 전체 값과 이력(누가, 언제, 무엇을, 사유). */
export default function BookingDetailDrawer({ bookingId, onClose }: { bookingId: string; onClose: () => void }) {
  const { data, error, mutate } = usePartnerBooking(bookingId);

  return (
    <Drawer
      open
      onClose={onClose}
      title={
        data ? (
          <span className="flex flex-wrap items-center gap-2">
            {data.booking.stopName}
            <BookingStatusBadge status={data.booking.status} />
          </span>
        ) : (
          '부킹 상세'
        )
      }
      footer={
        <button type="button" onClick={onClose} className={secondaryButton}>
          닫기
        </button>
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

function BookingFacts({ booking }: { booking: AdminPartnerBooking }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <InfoItem label="정류장 번호">
        <StopNumber stop={{ stopId: booking.standardStopId, arsNo: booking.arsNo ?? null }} />
      </InfoItem>
      <InfoItem label="등급">{booking.salesGrade ?? '—'}</InfoItem>
      <InfoItem label="파트너">{booking.agencyName}</InfoItem>
      <InfoItem label="신청한 직원">{booking.requesterName}</InfoItem>
      <InfoItem label="신청일시">
        <span className="tabular-nums">{formatKstDateTime(booking.createdAt)}</span>
      </InfoItem>
      <InfoItem label="만료 일시">
        <span className="tabular-nums">{formatKstDateTime(booking.holdExpiresAt)}</span>
      </InfoItem>
      <InfoItem label="희망 시작일">
        <span className="tabular-nums">{booking.desiredStartDate}</span>
      </InfoItem>
      <InfoItem label="구역 판정">
        <ZoneJudgementView booking={booking} />
      </InfoItem>
      <InfoItem label="광고주">
        <span className="break-words">{booking.advertiserName ?? '—'}</span>
      </InfoItem>
      <div className="sm:col-span-2">
        <InfoItem label="메모">
          <span className="whitespace-pre-line break-words">{booking.memo ?? '—'}</span>
        </InfoItem>
      </div>
      <div className="sm:col-span-2">
        <InfoItem label="처리 사유(파트너에게 보입니다)">
          <span className="whitespace-pre-line break-words">{booking.decisionReason ?? '—'}</span>
        </InfoItem>
      </div>
      <div className="sm:col-span-2">
        <InfoItem label="묶음 번호">
          <span className="break-all font-mono text-xs">{booking.bookingGroupId}</span>
        </InfoItem>
      </div>
    </dl>
  );
}

function BookingHistory({ history }: { history: AdminPartnerBookingHistory[] }) {
  return (
    <section aria-labelledby="booking-history" className="flex flex-col gap-3">
      <h3 id="booking-history" className="text-sm font-bold text-brand-black">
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
                {entry.actorName && ` ${entry.actorName}`}
                {' · '}
                {entry.fromStatus && `${BOOKING_STATUS_LABEL[entry.fromStatus] ?? entry.fromStatus} → `}
                {BOOKING_STATUS_LABEL[entry.toStatus] ?? entry.toStatus}
                {entry.holdExpiresAt && (
                  <span className="tabular-nums"> · 만료 일시 {formatKstDateTime(entry.holdExpiresAt)}</span>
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
