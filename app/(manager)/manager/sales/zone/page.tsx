'use client';

import NavItemGuard from '@/components/manager/NavItemGuard';
import SalesZoneManager from '@/components/manager/sales/zone/SalesZoneManager';
import { SALES_ZONE_NAV } from '@/constants/navigation';

export default function ManagerSalesZonePage() {
  return (
    <NavItemGuard item={SALES_ZONE_NAV}>
      <SalesZoneManager />
    </NavItemGuard>
  );
}
