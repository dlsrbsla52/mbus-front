'use client';

import PricingPolicyManager from '@/components/manager/sales/PricingPolicyManager';
import { NavItemGuard } from '@/components/manager/sales/shared';
import { SALES_PRICING_NAV } from '@/constants/navigation';

export default function ManagerSalesPricingPage() {
  return (
    <NavItemGuard item={SALES_PRICING_NAV}>
      <PricingPolicyManager />
    </NavItemGuard>
  );
}
