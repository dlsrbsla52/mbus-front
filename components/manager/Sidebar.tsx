'use client';

import Link from 'next/link';
import ConsoleSidebar from '@/components/common/ConsoleSidebar';
import { MANAGER_NAV } from '@/constants/navigation';
import { visibleNavGroups } from '@/lib/auth/nav-access';
import { useAuthStore } from '@/store/useAuthStore';

interface SidebarProps {
  onNavigate?: () => void;
}

/** 관리자 메뉴. 들어갈 수 있는 화면만 보이고, 파트너에게는 아무것도 보이지 않는다. */
export default function Sidebar({ onNavigate }: SidebarProps) {
  const user = useAuthStore((s) => s.user);

  return (
    <ConsoleSidebar
      homeHref="/manager"
      badge="Manager"
      groups={visibleNavGroups(MANAGER_NAV, user)}
      onNavigate={onNavigate}
      footer={
        <Link
          href="/"
          className="rounded-md border border-brand-gray-700 px-3 py-2 text-center text-xs text-brand-gray-300 hover:bg-white/5"
        >
          ← 메인 사이트로
        </Link>
      }
    />
  );
}
