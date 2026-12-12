'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { isSamePath, loginPathFor, passwordPathFor, siteOfSession } from '@/lib/auth/site';

/** 비밀번호를 먼저 바꿔야 하는 계정(A0034)을 비밀번호 변경 화면으로 보낸다. */
export function usePasswordChangeRedirect() {
  const router = useRouter();
  const pathname = usePathname();
  const sessionSite = useAuthStore((s) => s.sessionSite);
  const passwordChangeRequired = useAuthStore((s) => s.passwordChangeRequired);

  useEffect(() => {
    if (!passwordChangeRequired) return;
    const site = siteOfSession(sessionSite);
    // 이미 그 화면이면 다시 이동하지 않는다. 로그인 화면은 다른 계정으로 로그인할 수 있게 열어 둔다.
    if (isSamePath(pathname, passwordPathFor(site)) || isSamePath(pathname, loginPathFor(site))) return;
    router.replace(passwordPathFor(site));
  }, [passwordChangeRequired, sessionSite, pathname, router]);
}
