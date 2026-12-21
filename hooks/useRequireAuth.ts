'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { decideAccess, type AccessRule } from '@/lib/auth/access';
import { authSiteOfPath, isSamePath, loginPathFor, passwordPathFor } from '@/lib/auth/site';

/**
 * 화면에 들어올 수 있는지 확인하고, 아니면 갈 곳으로 보낸다. 어디로 보낼지는 `decideAccess`가 정한다.
 * `isReady`는 들어올 수 있을 때만 참이다. 그 전에 내용을 그리면 이동하기 전에 그 화면의 API가 먼저 나간다.
 */
export function useRequireAuth(rule: AccessRule = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const sessionSite = useAuthStore((s) => s.sessionSite);
  const user = useAuthStore((s) => s.user);
  const isBootstrapped = useAuthStore((s) => s.isBootstrapped);
  const userFetchError = useAuthStore((s) => s.userFetchError);

  const decision = user ? decideAccess(pathname ?? '/', rule, user) : null;
  const redirectTo = decision?.kind === 'redirect' ? decision.to : null;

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
    if (redirectTo) router.replace(redirectTo);
  }, [sessionSite, user, isBootstrapped, userFetchError, redirectTo, pathname, router]);

  return {
    user,
    isReady: isBootstrapped && decision?.kind === 'allow',
    isBootstrapping: !isBootstrapped,
  };
}
