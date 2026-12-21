'use client';

import { AlertTriangle, ExternalLink } from 'lucide-react';
import {
  BOOKING_STATUS_LABEL,
  ZONE_JUDGEMENT_LABEL,
  type AdminPartnerBooking,
  type BookingStatus,
  type ZoneJudgement,
} from '@/lib/api/partner-model';
import { kakaoMapUrl } from '@/lib/kakao/link';

const BADGE = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';
const NEUTRAL = 'bg-brand-gray-100 text-brand-gray-600';

const STATUS_BADGE: Record<BookingStatus, string> = {
  PENDING: 'bg-warning-soft text-warning-strong',
  APPROVED: 'bg-success-soft text-success-strong',
  REJECTED: 'bg-danger-soft text-danger',
  CANCELLED: NEUTRAL,
  EXPIRED: NEUTRAL,
  COMPLETED: 'bg-brand-blue-soft text-brand-blue',
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`${BADGE} ${STATUS_BADGE[status] ?? NEUTRAL}`}>{BOOKING_STATUS_LABEL[status] ?? status}</span>;
}

const ZONE_BADGE: Record<ZoneJudgement, string> = {
  ALLOWED: 'bg-success-soft text-success-strong',
  OTHER_ZONE: 'bg-danger-soft text-danger',
  NO_ZONE: 'bg-danger-soft text-danger',
  UNKNOWN_REGION: 'bg-warning-soft text-warning-strong ring-1 ring-warning',
};

/** 구역 판정. "지역 확인 전"은 관리자가 위치를 보고 정해야 하므로 눈에 띄게 하고 카카오맵 링크를 함께 둔다. */
export function ZoneJudgementView({ booking }: { booking: AdminPartnerBooking }) {
  const { zoneJudgement, stopName } = booking;
  const unknown = zoneJudgement === 'UNKNOWN_REGION';
  const mapUrl = unknown ? kakaoMapUrl(booking) : null;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className={`${BADGE} ${ZONE_BADGE[zoneJudgement] ?? NEUTRAL}`}>
        {unknown && <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
        {ZONE_JUDGEMENT_LABEL[zoneJudgement] ?? zoneJudgement}
      </span>
      {mapUrl && (
        <a
          href={mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`카카오맵에서 ${stopName} 위치 보기(새 창)`}
          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-brand-blue hover:underline focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          카카오맵
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      )}
      {unknown && !mapUrl && <span className="text-xs text-brand-gray-500">좌표 없음</span>}
    </span>
  );
}
