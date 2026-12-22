'use client';

import { AlertTriangle, ExternalLink } from 'lucide-react';
import {
  BOOKING_STATUS_LABEL,
  ZONE_JUDGEMENT_LABEL,
  type AdminPartnerBooking,
  type BookingApproval,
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

/** 승인한 종료일이 지났다(종료일 당일은 아직 지나지 않았다). 목록의 "종료일 지남" 거르기와 같은 뜻이다. */
export const isApprovalEnded = (approval: Pick<BookingApproval, 'contractEndDate'>, today: string): boolean =>
  approval.contractEndDate < today;

/** 승인 기간. 날짜는 양 끝 포함이다. */
export const approvalPeriodText = (approval: Pick<BookingApproval, 'contractStartDate' | 'contractEndDate'>): string =>
  `${approval.contractStartDate} ~ ${approval.contractEndDate}`;

export function ApprovalEndedBadge() {
  return <span className={`${BADGE} bg-warning-soft text-warning-strong`}>종료일 지남</span>;
}

/** 가부킹 완료의 기간과 계약 대상 이름(목록 칸). 종료일이 지났으면 표시를 붙인다. */
export function ApprovalSummary({
  approval,
  status,
  today,
}: {
  approval: BookingApproval | undefined;
  status: BookingStatus;
  today: string;
}) {
  if (!approval) return <span className="text-brand-gray-400">—</span>;
  return (
    <span className="flex min-w-36 flex-col items-start gap-0.5">
      <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-700">{approvalPeriodText(approval)}</span>
      <span className="break-words text-sm text-brand-black">{approval.contractTargetName}</span>
      {status === 'APPROVED' && isApprovalEnded(approval, today) && <ApprovalEndedBadge />}
    </span>
  );
}
