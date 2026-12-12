'use client';

import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { MemberService } from '@/lib/api/member';
import { describeApiError, isLoginRequired } from '@/lib/api/result-codes';
import { currentAuthSite } from '@/lib/auth/site';
import { usePasswordChangeRedirect } from '@/hooks/usePasswordChangeRedirect';

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const sessionSite = useAuthStore((s) => s.sessionSite);
  const user = useAuthStore((s) => s.user);
  const isBootstrapped = useAuthStore((s) => s.isBootstrapped);
  const startSession = useAuthStore((s) => s.startSession);
  const setUser = useAuthStore((s) => s.setUser);
  const setBootstrapped = useAuthStore((s) => s.setBootstrapped);
  const setUserFetchError = useAuthStore((s) => s.setUserFetchError);

  const bootStarted = useRef(false);

  usePasswordChangeRedirect();

  useEffect(() => {
    if (bootStarted.current) return;
    bootStarted.current = true;

    (async () => {
      // 관리자 화면은 관리자 로그인 쿠키로, 그 외는 일반 로그인 쿠키로 로그인 여부를 확인한다.
      const site = currentAuthSite();
      try {
        const me = await MemberService.getMe();
        startSession(site);
        setUser(me);
      } catch (error) {
        // 서버 장애라면 로그인 여부를 알 수 없다. 로그인 화면으로 보내지 않도록 오류를 남긴다.
        if (!isLoginRequired(error)) {
          const detail = describeApiError(error);
          console.error('[AuthGate] getMe failed during bootstrap:', detail);
          setUserFetchError(detail);
        }
      } finally {
        setBootstrapped(true);
      }
    })();
  }, [startSession, setUser, setBootstrapped, setUserFetchError]);

  useEffect(() => {
    if (!isBootstrapped) return;
    if (!sessionSite || user) return;
    let cancelled = false;
    MemberService.getMe()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch((error) => {
        if (cancelled || isLoginRequired(error)) return;
        const detail = describeApiError(error);
        console.error('[AuthGate] getMe failed after login:', detail);
        setUserFetchError(detail);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionSite, user, isBootstrapped, setUser, setUserFetchError]);

  return <>{children}</>;
}
