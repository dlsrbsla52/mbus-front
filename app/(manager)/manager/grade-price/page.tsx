'use client';

import NavItemGuard from '@/components/manager/NavItemGuard';
import GradePriceManager from '@/components/manager/grade-price/GradePriceManager';
import { GRADE_PRICE_NAV } from '@/constants/navigation';

export default function ManagerGradePricePage() {
  return (
    <NavItemGuard item={GRADE_PRICE_NAV}>
      <GradePriceManager />
    </NavItemGuard>
  );
}
