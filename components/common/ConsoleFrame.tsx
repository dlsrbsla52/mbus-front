'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Menu, X } from 'lucide-react';
import { AuthService } from '@/lib/api/auth';
import { loginPathFor } from '@/lib/auth/site';
import { useAuthStore } from '@/store/useAuthStore';

interface ConsoleFrameProps {
  /** 좁은 화면의 제목이 여는 첫 화면. */
  homeHref: string;
  /** 좁은 화면의 제목. */
  title: string;
  /** 왼쪽 메뉴. 좁은 화면에서는 서랍에 그리므로, 메뉴를 누르면 `onNavigate`를 불러 닫는다. */
  renderSidebar: (onNavigate?: () => void) => ReactNode;
  /** 머리글의 로그아웃 버튼 왼쪽에 보일 계정 정보. */
  account?: ReactNode;
  children: ReactNode;
}

/** 관리자 사이트로 로그인한 화면의 틀: 왼쪽 메뉴, 머리글(계정 정보·로그아웃), 본문. 관리자와 파트너가 함께 쓴다. */
export default function ConsoleFrame({ homeHref, title, renderSidebar, account, children }: ConsoleFrameProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  const onLogout = async () => {
    try {
      // 지금 로그인한 사이트만 정리한다(같은 브라우저의 다른 사이트 로그인은 유지).
      await AuthService.logoutCurrent();
    } catch {
      /* ignore */
    } finally {
      logout();
      router.replace(loginPathFor('admin'));
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-1px)] bg-brand-gray-50">
      <aside className="hidden md:block">{renderSidebar()}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-brand-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full">{renderSidebar(() => setMobileOpen(false))}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-brand-gray-200 bg-white px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-md p-1.5 text-brand-gray-600 hover:bg-brand-gray-100 md:hidden"
              aria-label="메뉴 열기"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href={homeHref} className="text-sm font-bold text-brand-black md:hidden">
              {title}
            </Link>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            {account}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-brand-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-gray-700 hover:bg-brand-gray-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              로그아웃
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto flex max-w-7xl flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
