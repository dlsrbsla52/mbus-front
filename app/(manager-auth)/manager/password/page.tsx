'use client';

import { useRouter } from 'next/navigation';
import ChangePasswordForm from '@/components/auth/ChangePasswordForm';
import ProtectedShell from '@/components/auth/ProtectedShell';
import { AuthService } from '@/lib/api/auth';
import { loginPathFor } from '@/lib/auth/site';
import { useAuthStore } from '@/store/useAuthStore';

/**
 * 새 관리자와 파트너의 비밀번호 변경.
 *
 * 최고 관리자가 만든 계정과 임시 비밀번호를 받은 계정은 비밀번호를 바꾸기 전까지 다른 API가 모두 거절된다(A0034).
 * 메뉴가 있는 `ManagerShell` 안에서는 누를 수 있는 것이 없으므로 로그인 화면처럼 별도 route group 에 둔다.
 */
export default function AdminPasswordPage() {
  return (
    <ProtectedShell>
      <ChangePasswordForm>
        <Header />
      </ChangePasswordForm>
    </ProtectedShell>
  );
}

function Header() {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  const onLogout = async () => {
    try {
      await AuthService.logoutCurrent();
    } catch {
      /* 서버 로그아웃에 실패해도 화면의 로그인 상태는 정리한다 */
    } finally {
      logout();
      router.replace(loginPathFor('admin'));
    }
  };

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-black text-brand-black tracking-tight">비밀번호 변경</h1>
        <button
          type="button"
          onClick={onLogout}
          className="shrink-0 rounded-md border border-brand-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-gray-700 hover:bg-brand-gray-100"
        >
          로그아웃
        </button>
      </div>
      <div className="mt-4 rounded-lg border border-warning/40 bg-warning-soft p-4 text-sm text-brand-gray-800">
        <p className="font-bold">관리자에게 받은 비밀번호는 바꿔야 합니다.</p>
        <p className="mt-1">
          바꾸기 전에는 다른 기능을 쓸 수 없습니다. 바꾸면 로그아웃되니 새 비밀번호로 다시 로그인해 주세요.
        </p>
      </div>
    </>
  );
}
