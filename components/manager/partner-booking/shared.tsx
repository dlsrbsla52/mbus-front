'use client';

import {
  BOOKING_STATUS_LABEL,
  UNIT_PRICE_SOURCE_LABEL,
  type BookingConfirmation,
  type BookingStatus,
  type UnitPriceSource,
} from '@/lib/api/partner-model';
import { formatWon } from '@/lib/api/sales-model';
import type { ConfirmNoteField } from '@/lib/partner-booking/confirm';

const BADGE = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';
const NEUTRAL = 'bg-brand-gray-100 text-brand-gray-600';

const STATUS_BADGE: Record<BookingStatus, string> = {
  PENDING: 'bg-warning-soft text-warning-strong',
  APPROVED: 'bg-success-soft text-success-strong',
  CONFIRMED: 'bg-brand-blue-soft text-brand-blue',
  REJECTED: 'bg-danger-soft text-danger',
  CANCELLED: NEUTRAL,
  EXPIRED: NEUTRAL,
  COMPLETED: 'bg-brand-blue text-white',
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`${BADGE} ${STATUS_BADGE[status] ?? NEUTRAL}`}>{BOOKING_STATUS_LABEL[status] ?? status}</span>;
}

/** 확정 종료일이 지났다(종료일 당일은 아직 지나지 않았다). 목록의 "종료일 지남" 거르기와 같은 뜻이다. */
export const isConfirmEnded = (confirmation: Pick<BookingConfirmation, 'contractEndDate'>, today: string): boolean =>
  confirmation.contractEndDate < today;

/** 확정 기간(광고 시작일 ~ 광고 종료일). 날짜는 양 끝 포함이다. */
export const confirmPeriodText = (confirmation: Pick<BookingConfirmation, 'contractStartDate' | 'contractEndDate'>): string =>
  `${confirmation.contractStartDate} ~ ${confirmation.contractEndDate}`;

export function ConfirmEndedBadge() {
  return <span className={`${BADGE} bg-warning-soft text-warning-strong`}>종료일 지남</span>;
}

/** 확정의 기간과 계약 대상 이름(목록 칸). 종료일이 지났으면 표시를 붙인다. */
export function ConfirmationSummary({
  confirmation,
  status,
  today,
}: {
  confirmation: BookingConfirmation | undefined;
  status: BookingStatus;
  today: string;
}) {
  if (!confirmation) return <span className="text-brand-gray-400">—</span>;
  return (
    <span className="flex min-w-36 flex-col items-start gap-0.5">
      <span className="whitespace-nowrap text-xs tabular-nums text-brand-gray-700">{confirmPeriodText(confirmation)}</span>
      <span className="break-words text-sm text-brand-black">{confirmation.contractTargetName}</span>
      {status === 'CONFIRMED' && isConfirmEnded(confirmation, today) && <ConfirmEndedBadge />}
    </span>
  );
}

/** 단가와 출처. 출처를 모르면 값을 그대로 보인다. */
export function UnitPriceText({ unitPrice, source }: { unitPrice: number; source?: UnitPriceSource }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <span className="whitespace-nowrap tabular-nums">{formatWon(unitPrice)}</span>
      {source && <span className="whitespace-nowrap text-xs text-brand-gray-500">{UNIT_PRICE_SOURCE_LABEL[source] ?? source}</span>}
    </span>
  );
}

/** 확정 줄의 글자 칸 이름. */
export const CONFIRM_NOTE_LABEL: Record<ConfirmNoteField, string> = {
  creativeNote: '시안',
  reportNote: '관리보고일자',
  replacementNote: '교체',
  note: '비고',
};
