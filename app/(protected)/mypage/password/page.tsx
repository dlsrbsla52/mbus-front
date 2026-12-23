'use client';

import Link from 'next/link';
import ChangePasswordForm from '@/components/auth/ChangePasswordForm';
import { useAuthStore } from '@/store/useAuthStore';

export default function ChangePasswordPage() {
  const passwordChangeRequired = useAuthStore((s) => s.passwordChangeRequired);

  return (
    <ChangePasswordForm>
      {!passwordChangeRequired && (
        <div className="mb-6">
          <Link href="/mypage" className="text-xs text-brand-gray-500 hover:underline">
            ← 마이페이지
          </Link>
        </div>
      )}
      <h1 className="text-2xl font-black text-brand-black tracking-tight">비밀번호 변경</h1>
      {passwordChangeRequired ? (
        <div className="mt-4 rounded-lg border border-warning/40 bg-warning-soft p-4 text-sm text-brand-gray-800">
          <p className="font-bold">관리자에게 받은 임시 비밀번호는 바꿔야 합니다.</p>
          <p className="mt-1">
            바꾸기 전에는 다른 기능을 쓸 수 없습니다. 바꾸면 로그아웃되니 새 비밀번호로 다시 로그인해 주세요.
          </p>
        </div>
      ) : (
        <p className="mt-1 text-sm text-brand-gray-500">정기적으로 비밀번호를 변경하시면 보안이 강화됩니다.</p>
      )}
    </ChangePasswordForm>
  );
}
