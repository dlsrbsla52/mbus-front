'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import type { MemberType, Permission } from '@/lib/api/member';
import { authSiteOfPath, isSamePath, loginPathFor, passwordPathFor } from '@/lib/auth/site';

export interface RequireAuthOptions {
  requirePermission?: Permission;
  requireMemberType?: MemberType | MemberType[];
  requireEmailVerified?: boolean;
}

export function useRequireAuth(options: RequireAuthOptions = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const sessionSite = useAuthStore((s) => s.sessionSite);
  const user = useAuthStore((s) => s.user);
  const isBootstrapped = useAuthStore((s) => s.isBootstrapped);
  const userFetchError = useAuthStore((s) => s.userFetchError);

  useEffect(() => {
    if (!isBootstrapped) return;

    // 서버 장애로 로그인 여부를 모르는 상태다. ProtectedShell 이 다시 시도 화면을 보여준다.
    if (!user && userFetchError) return;

    if (!sessionSite) {
      // 관리자 영역은 관리자 로그인으로 보낸다 — 일반 로그인은 관리자 계정을 받지 않는다.
      const loginPath = loginPathFor(authSiteOfPath(pathname));
      // 관리자 비밀번호 변경 화면은 바꿔야 하는 계정이면 로그인 뒤 다시 열리므로 돌아올 곳으로 남기지 않는다.
      const keepNext = !isSamePath(pathname, passwordPathFor('admin'));
      router.replace(keepNext ? `${loginPath}?next=${encodeURIComponent(pathname ?? '/')}` : loginPath);
      return;
    }
    if (!user) return;

    if (options.requireEmailVerified && !user.emailVerified) {
      router.replace('/verify-email');
      return;
    }
    if (
      options.requirePermission &&
      !user.permissions.includes(options.requirePermission)
    ) {
      router.replace('/403');
      return;
    }
    if (options.requireMemberType) {
      const allowed = Array.isArray(options.requireMemberType)
        ? options.requireMemberType
        : [options.requireMemberType];
      if (!allowed.includes(user.memberType)) {
        router.replace('/403');
      }
    }
  }, [
    sessionSite,
    user,
    isBootstrapped,
    userFetchError,
    options.requireEmailVerified,
    options.requirePermission,
    options.requireMemberType,
    pathname,
    router,
  ]);

  return {
    user,
    isReady: isBootstrapped && !!user,
    isBootstrapping: !isBootstrapped,
  };
}
