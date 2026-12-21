'use client';

import { SWRConfig } from 'swr';
import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { useAuthStore } from '@/store/useAuthStore';
import { MemberService } from '@/lib/api/member';
import { AuthService } from '@/lib/api/auth';
import { describeApiError, isLoginRequired } from '@/lib/api/result-codes';
import type { AccessRule } from '@/lib/auth/access';
import { authSiteOfPath, currentAuthSite, loginPathFor } from '@/lib/auth/site';

// Give each signed-in account its own request cache.
const sessionQueries = {
  provider: () => new Map(),
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  shouldRetryOnError: false,
};

interface ProtectedShellProps extends AccessRule {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/** 로그인과 접근 조건을 확인하고, 들어올 수 있을 때만 내용을 그린다. */
export default function ProtectedShell({
  children,
  fallback,
  ...rule
}: ProtectedShellProps) {
  const { isReady, isBootstrapping } = useRequireAuth(rule);
  const user = useAuthStore((s) => s.user);
  const userFetchError = useAuthStore((s) => s.userFetchError);

  if (isReady) {
    return <SWRConfig key={user?.id} value={sessionQueries}>{children}</SWRConfig>;
  }

  // 서버 장애로 로그인 여부나 회원 정보를 확인하지 못한 상태 → 명시적 재시도 UI
  if (!isBootstrapping && !user && userFetchError) {
    return <UserFetchErrorView detail={userFetchError} />;
  }

  if (fallback) return <>{fallback}</>;
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-brand-gray-500">
      인증 정보를 확인하는 중입니다…
    </div>
  );
}

function UserFetchErrorView({ detail }: { detail: string }) {
  const router = useRouter();
  const pathSite = authSiteOfPath(usePathname());
  const startSession = useAuthStore((s) => s.startSession);
  const setUser = useAuthStore((s) => s.setUser);
  const setUserFetchError = useAuthStore((s) => s.setUserFetchError);
  const logout = useAuthStore((s) => s.logout);
  const [retrying, setRetrying] = useState(false);

  const onRetry = async () => {
    setRetrying(true);
    try {
      const site = useAuthStore.getState().sessionSite ?? currentAuthSite();
      const me = await MemberService.getMe();
      startSession(site);
      setUser(me);
    } catch (e) {
      if (!isLoginRequired(e)) setUserFetchError(describeApiError(e));
    } finally {
      setRetrying(false);
    }
  };

  const onLogout = async () => {
    // 로그아웃 API는 로그인한 사이트 기준, 이동할 로그인 화면은 현재 영역 기준으로 고른다.
    try {
      await AuthService.logoutCurrent();
    } catch {
      /* ignore */
    } finally {
      logout();
      router.replace(loginPathFor(pathSite));
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6 py-12">
      <div className="max-w-md rounded-lg border border-danger/30 bg-danger-soft p-6 text-sm text-brand-gray-700">
        <p className="text-base font-bold text-danger">회원 정보를 불러올 수 없습니다.</p>
        <p className="mt-2">
          서버에서 로그인 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.
        </p>
        <pre className="mt-3 overflow-auto rounded bg-white p-2 text-[11px] font-mono text-brand-gray-700">
          {detail}
        </pre>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="rounded-md border border-brand-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-gray-700 hover:bg-brand-gray-50"
          >
            로그아웃
          </button>
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="rounded-md bg-brand-black px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-gray-800 disabled:opacity-50"
          >
            {retrying ? '재시도 중…' : '다시 시도'}
          </button>
        </div>
      </div>
    </div>
  );
}
