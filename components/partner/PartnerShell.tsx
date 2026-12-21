'use client';

import type { ReactNode } from 'react';
import useSWR from 'swr';
import ProtectedShell from '@/components/auth/ProtectedShell';
import ConsoleFrame from '@/components/common/ConsoleFrame';
import ConsoleSidebar from '@/components/common/ConsoleSidebar';
import { Skeleton } from '@/components/common/Skeleton';
import { PARTNER_NAV } from '@/constants/navigation';
import { PartnerService } from '@/lib/api/partner';
import { extractApiError } from '@/lib/api/result-codes';
import { PARTNER_HOME } from '@/lib/auth/access';
import { partnerKeys } from '@/lib/partner/keys';
import { bookingUsage } from '@/lib/partner/usage';

const PARTNER_GROUPS = [{ title: '부킹', items: PARTNER_NAV }];

/**
 * 파트너 화면의 틀: 파트너 메뉴, 회사 이름, 한도와 사용 수, 로그아웃.
 *
 * 가드는 layout이 쓰는 이 틀 하나만 둔다. `ProtectedShell`이 SWR 캐시를 새로 만들어서, 페이지마다 가드를 쓰면
 * 신청·취소 뒤 `mutate(isPartnerKey)`가 틀의 사용 수에 닿지 않는다.
 */
export default function PartnerShell({ children }: { children: ReactNode }) {
  return (
    <ProtectedShell requireMemberType="PARTNER">
      <ConsoleFrame
        homeHref={PARTNER_HOME}
        title="Partner"
        renderSidebar={(onNavigate) => (
          <ConsoleSidebar homeHref={PARTNER_HOME} badge="Partner" groups={PARTNER_GROUPS} onNavigate={onNavigate} />
        )}
        account={<PartnerAccount />}
      >
        {children}
      </ConsoleFrame>
    </ProtectedShell>
  );
}

/** 회사 이름과 부킹 사용 수. */
function PartnerAccount() {
  const { data: me, error, mutate } = useSWR(partnerKeys.me(), PartnerService.me);

  if (!me && error) {
    return (
      <p role="alert" className="min-w-0 text-right text-xs text-danger">
        {extractApiError(error, '회사 정보를 불러오지 못했습니다.')}{' '}
        <button type="button" onClick={() => mutate()} className="font-semibold underline">
          다시 시도
        </button>
      </p>
    );
  }
  if (!me) {
    return (
      <div role="status" aria-label="회사 정보를 불러오는 중">
        <Skeleton className="h-8 w-32" />
      </div>
    );
  }

  const { count, limit, remaining, full } = bookingUsage(me);
  return (
    <div className="min-w-0 text-right text-xs">
      <p className="truncate font-semibold text-brand-black">{me.agencyName}</p>
      <p className="tabular-nums text-brand-gray-500">
        부킹 {count.toLocaleString('ko-KR')} / {limit.toLocaleString('ko-KR')}곳 ·{' '}
        <span className={`whitespace-nowrap ${full ? 'font-semibold text-warning-strong' : ''}`}>
          {remaining.toLocaleString('ko-KR')}곳 남음
        </span>
      </p>
    </div>
  );
}
