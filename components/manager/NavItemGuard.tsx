'use client';

import type { ReactNode } from 'react';
import ProtectedShell from '@/components/auth/ProtectedShell';
import type { ManagerNavItem } from '@/constants/navigation';
import { useNavItemAccess } from '@/hooks/useNavItemAccess';

/**
 * 메뉴 항목과 같은 조건(`canAccessNavItem`)으로 화면을 막는다. 메뉴에서 숨긴 화면을 주소로 열어도 요청을 보내지 않게
 * 조건을 만족할 때만 내용을 그린다(가드는 조건이 맞지 않으면 /403 으로 보낸다).
 *
 * `ProtectedShell` 이 이 화면의 SWR 캐시를 새로 만든다. 그래서 캐시는 페이지마다 따로이고, 같은 페이지 안의 영역끼리만
 * 공유된다(판매 정책 키는 `lib/sales/keys.ts`).
 */
export default function NavItemGuard({ item, children }: { item: ManagerNavItem; children: ReactNode }) {
  const allowed = useNavItemAccess(item);
  return (
    <ProtectedShell requirePermission={item.requirePermission} requireMemberType={item.requireMemberType}>
      {allowed ? children : null}
    </ProtectedShell>
  );
}
