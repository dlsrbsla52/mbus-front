'use client';

import { Suspense } from 'react';
import NavItemGuard from '@/components/manager/NavItemGuard';
import PricingPolicyManager from '@/components/manager/sales/pricing/PricingPolicyManager';
import { SALES_PRICING_NAV } from '@/constants/navigation';

export default function ManagerSalesPricingPage() {
  return (
    <NavItemGuard item={SALES_PRICING_NAV}>
      {/* `?register=` 로 등록 드로어를 여는 주소를 읽는다(useSearchParams). */}
      <Suspense fallback={null}>
        <PricingPolicyManager />
      </Suspense>
    </NavItemGuard>
  );
}
