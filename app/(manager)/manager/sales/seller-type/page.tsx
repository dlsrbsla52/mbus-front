'use client';

import SellerTypeManager from '@/components/manager/sales/SellerTypeManager';
import { NavItemGuard } from '@/components/manager/sales/shared';
import { SELLER_TYPE_NAV } from '@/constants/navigation';

export default function ManagerSellerTypePage() {
  return (
    <NavItemGuard item={SELLER_TYPE_NAV}>
      <SellerTypeManager />
    </NavItemGuard>
  );
}
