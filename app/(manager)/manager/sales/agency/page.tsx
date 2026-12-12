'use client';

import SalesAgencyManager from '@/components/manager/sales/SalesAgencyManager';
import { NavItemGuard } from '@/components/manager/sales/shared';
import { SALES_AGENCY_NAV } from '@/constants/navigation';

export default function ManagerSalesAgencyPage() {
  return (
    <NavItemGuard item={SALES_AGENCY_NAV}>
      <SalesAgencyManager />
    </NavItemGuard>
  );
}
