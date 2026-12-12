import Link from 'next/link';
import ChangePasswordForm from '@/components/auth/ChangePasswordForm';

export default function ChangePasswordPage() {
  return (
    <ChangePasswordForm>
      <div className="mb-6">
        <Link href="/mypage" className="text-xs text-brand-gray-500 hover:underline">
          ← 마이페이지
        </Link>
      </div>
      <h1 className="text-2xl font-black text-brand-black tracking-tight">비밀번호 변경</h1>
      <p className="mt-1 text-sm text-brand-gray-500">정기적으로 비밀번호를 변경하시면 보안이 강화됩니다.</p>
    </ChangePasswordForm>
  );
}
