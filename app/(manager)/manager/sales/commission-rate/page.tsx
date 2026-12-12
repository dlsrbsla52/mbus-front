'use client';

import CommissionRateManager from '@/components/manager/sales/CommissionRateManager';
import { NavItemGuard } from '@/components/manager/sales/shared';
import { COMMISSION_RATE_NAV } from '@/constants/navigation';

export default function ManagerCommissionRatePage() {
  return (
    <NavItemGuard item={COMMISSION_RATE_NAV}>
      <CommissionRateManager />
    </NavItemGuard>
  );
}
