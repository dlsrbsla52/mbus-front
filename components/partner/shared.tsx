'use client';

import { BOARD_STATUS_LABEL, STOP_STATE_LABEL, type BoardStatus, type StopState } from '@/lib/api/partner-model';
import { stopNumberLabel } from '@/lib/api/stop-model';

/** 파트너 목록 API의 `size`는 100까지다. */
export const PARTNER_PAGE_SIZES = [10, 20, 50, 100] as const;

const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';
const NEUTRAL = 'bg-brand-gray-100 text-brand-gray-600';

const STOP_STATE_BADGE: Record<StopState, string> = {
  AVAILABLE: 'bg-success-soft text-success-strong',
  BOOKED: 'bg-danger-soft text-danger',
  OURS: 'bg-danger-soft text-danger',
};

/** 희망 시작일 기준 정류장 상태. 모르는 상태는 값을 그대로 보여 준다. */
export function StopStateBadge({ state }: { state: StopState }) {
  return <span className={`${BADGE} ${STOP_STATE_BADGE[state] ?? NEUTRAL}`}>{STOP_STATE_LABEL[state] ?? state}</span>;
}

const BOARD_STATUS_BADGE: Record<BoardStatus, string> = {
  PENDING: 'bg-warning-soft text-warning-strong',
  APPROVED: 'bg-success-soft text-success-strong',
  CONFIRMED: 'bg-brand-blue-soft text-brand-blue',
  CONTRACTED: 'bg-brand-blue text-white',
};

/** 현황판의 상태. 판매된 계약을 가장 진한 색으로 보여 준다. */
export function BoardStatusBadge({ status }: { status: BoardStatus }) {
  return <span className={`${BADGE} ${BOARD_STATUS_BADGE[status] ?? NEUTRAL}`}>{BOARD_STATUS_LABEL[status] ?? status}</span>;
}

/** 정류장 이름과 번호. 번호가 없으면 "번호 없음"이다(파트너 응답은 번호가 없으면 칸을 빼고 보낸다). */
export function StopNameCell({ stopName, arsNo }: { stopName: string; arsNo?: string }) {
  return (
    <div className="min-w-36">
      <p className="font-semibold text-brand-black">{stopName}</p>
      <p className={`font-mono text-xs ${arsNo ? 'text-brand-gray-600' : 'text-brand-gray-400'}`}>
        {stopNumberLabel({ arsNo: arsNo ?? null })}
      </p>
    </div>
  );
}
