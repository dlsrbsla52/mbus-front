'use client';

import { Suspense } from 'react';
import NavItemGuard from '@/components/manager/NavItemGuard';
import CommissionRateManager from '@/components/manager/sales/commission/CommissionRateManager';
import { COMMISSION_RATE_NAV } from '@/constants/navigation';

export default function ManagerCommissionRatePage() {
  return (
    <NavItemGuard item={COMMISSION_RATE_NAV}>
      {/* `?register=` 로 등록 드로어를 여는 주소를 읽는다(useSearchParams). */}
      <Suspense fallback={null}>
        <CommissionRateManager />
      </Suspense>
    </NavItemGuard>
  );
}
