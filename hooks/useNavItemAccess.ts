'use client';

import { canAccessNavItem, type NavAccessRule } from '@/lib/auth/nav-access';
import { useAuthStore } from '@/store/useAuthStore';

/** 로그인 사용자가 메뉴 항목(또는 같은 조건, 예: `COMMISSION_RATE_EDIT`)에 들어갈 수 있는지. */
export const useNavItemAccess = (rule: NavAccessRule): boolean =>
  useAuthStore((state) => canAccessNavItem(rule, state.user));
