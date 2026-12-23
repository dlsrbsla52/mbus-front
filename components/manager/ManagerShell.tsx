'use client';

import type { ReactNode } from 'react';
import ProtectedShell from '@/components/auth/ProtectedShell';
import ConsoleFrame from '@/components/common/ConsoleFrame';
import { MEMBER_TYPE_LABEL } from '@/lib/api/member';
import type { AccessRule } from '@/lib/auth/access';
import { useAuthStore } from '@/store/useAuthStore';
import Sidebar from './Sidebar';

export default function ManagerShell({
  children,
  requirePermission = 'MANAGE',
  requireMemberType,
}: { children: ReactNode } & AccessRule) {
  return (
    <ProtectedShell requirePermission={requirePermission} requireMemberType={requireMemberType}>
      <ConsoleFrame
        homeHref="/manager"
        title="Manager"
        renderSidebar={(onNavigate) => <Sidebar onNavigate={onNavigate} />}
        account={<ManagerAccount />}
      >
        {children}
      </ConsoleFrame>
    </ProtectedShell>
  );
}

function ManagerAccount() {
  const user = useAuthStore((s) => s.user);
  if (!user) return null;

  return (
    <div className="hidden text-right text-xs sm:block">
      <p className="font-semibold text-brand-black">{user.loginId}</p>
      <p className="text-brand-gray-500">
        {MEMBER_TYPE_LABEL[user.memberType] ?? user.memberType} · {user.email}
      </p>
    </div>
  );
}
