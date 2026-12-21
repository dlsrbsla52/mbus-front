'use client';

import NavItemGuard from '@/components/manager/NavItemGuard';
import StopGradeManager from '@/components/manager/stop-grade/StopGradeManager';
import { STOP_GRADE_NAV } from '@/constants/navigation';

export default function ManagerStopGradePage() {
  return (
    <NavItemGuard item={STOP_GRADE_NAV}>
      <StopGradeManager />
    </NavItemGuard>
  );
}
