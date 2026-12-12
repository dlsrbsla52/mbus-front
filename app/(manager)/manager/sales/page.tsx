'use client';

import NavItemGuard from '@/components/manager/NavItemGuard';
import SalesOverview from '@/components/manager/sales/overview/SalesOverview';
import { SALES_OVERVIEW_NAV } from '@/constants/navigation';

export default function ManagerSalesOverviewPage() {
  return (
    <NavItemGuard item={SALES_OVERVIEW_NAV}>
      <SalesOverview />
    </NavItemGuard>
  );
}
