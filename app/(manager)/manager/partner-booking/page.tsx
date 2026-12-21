'use client';

import NavItemGuard from '@/components/manager/NavItemGuard';
import PartnerBookingManager from '@/components/manager/partner-booking/PartnerBookingManager';
import { PARTNER_BOOKING_NAV } from '@/constants/navigation';

export default function ManagerPartnerBookingPage() {
  return (
    <NavItemGuard item={PARTNER_BOOKING_NAV}>
      <PartnerBookingManager />
    </NavItemGuard>
  );
}
