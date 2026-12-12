'use client';

import { Suspense } from 'react';
import NavItemGuard from '@/components/manager/NavItemGuard';
import SalesAgencyManager from '@/components/manager/sales/agency/SalesAgencyManager';
import { SALES_AGENCY_NAV } from '@/constants/navigation';

export default function ManagerSalesAgencyPage() {
  return (
    <NavItemGuard item={SALES_AGENCY_NAV}>
      {/* `?agency=<id>` 로 대행사 상세 드로어를 여는 주소를 읽는다(useSearchParams). */}
      <Suspense fallback={null}>
        <SalesAgencyManager />
      </Suspense>
    </NavItemGuard>
  );
}
