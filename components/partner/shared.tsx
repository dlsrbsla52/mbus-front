'use client';

import { STOP_STATE_LABEL, type StopState } from '@/lib/api/partner-model';
import { stopNumberLabel } from '@/lib/api/stop-model';

/** 파트너 목록 API의 `size`는 100까지다. */
export const PARTNER_PAGE_SIZES = [10, 20, 50, 100] as const;

const BADGE = 'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';
const NEUTRAL = 'bg-brand-gray-100 text-brand-gray-600';

const STOP_STATE_BADGE: Record<StopState, string> = {
  AVAILABLE: 'bg-success-soft text-success-strong',
  BOOKED: NEUTRAL,
  OURS: 'bg-brand-blue-soft text-brand-blue',
  OUT_OF_ZONE: NEUTRAL,
};

/** 희망 시작일 기준 정류장 상태. 모르는 상태는 값을 그대로 보여 준다. */
export function StopStateBadge({ state }: { state: StopState }) {
  return <span className={`${BADGE} ${STOP_STATE_BADGE[state] ?? NEUTRAL}`}>{STOP_STATE_LABEL[state] ?? state}</span>;
}

/** 현황판에서 우리 회사 부킹을 가리키는 표시. */
export function OursBadge() {
  return <span className={`${BADGE} bg-brand-blue-soft text-brand-blue`}>우리 회사</span>;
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
