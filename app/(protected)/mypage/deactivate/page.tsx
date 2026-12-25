'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { deactivateAccount, deactivateFailure } from '@/lib/auth/deactivate';
import { currentPasswordSchema } from '@/lib/auth/validation';
import { useAuthStore } from '@/store/useAuthStore';

const schema = z.object({
  confirm: z.string().refine((v): boolean => v === '비활성화', '"비활성화" 를 정확히 입력해주세요.'),
  password: currentPasswordSchema.min(1, '비밀번호를 입력하세요.'),
});

type FormValues = z.infer<typeof schema>;

export default function DeactivatePage() {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const [serverError, setServerError] = useState('');
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { confirm: '', password: '' } });

  // 비활성화하면 서버가 모든 세션을 끝낸다. 바로 비우면 라우트 가드가 홈 대신 로그인 화면으로 보내므로 이 화면을 떠날 때 비운다.
  useEffect(() => {
    if (!done) return;
    return () => logout();
  }, [done, logout]);

  const onSubmit = async (data: FormValues) => {
    setServerError('');
    try {
      await deactivateAccount(data.password);
      reset();
      setDone(true);
      router.replace('/');
    } catch (e) {
      const { field, message } = deactivateFailure(e);
      if (field) setError(field, { message }, { shouldFocus: true });
      else setServerError(message);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-6 py-12">
      <div className="mb-6">
        <Link href="/mypage" className="text-xs text-brand-gray-500 hover:underline">
          ← 마이페이지
        </Link>
      </div>
      <h1 className="text-2xl font-black text-brand-black tracking-tight">계정 비활성화</h1>
      <p className="mt-2 text-sm text-brand-gray-600">
        비활성화 후에도 진행 중인 계약과 예약은 유지되지만, 로그인은 불가합니다.
        다시 이용하려면 관리자에게 계정 복구를 요청해야 합니다. 완전한 탈퇴를 원하시면 고객센터로 문의해주세요.
      </p>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-8 rounded-lg border border-danger/30 bg-danger-soft p-4"
      >
        <p className="text-sm font-bold text-danger">정말로 비활성화 하시겠습니까?</p>
        <label htmlFor="confirm" className="mt-1 block text-xs text-danger/80">
          계속하려면 아래 입력란에 <span className="font-bold">비활성화</span> 라고 입력하세요.
        </label>
        <input
          id="confirm"
          type="text"
          autoComplete="off"
          {...register('confirm')}
          aria-invalid={!!errors.confirm}
          aria-describedby={errors.confirm ? 'confirm-error' : undefined}
          className="mt-3 block w-full rounded-md border border-danger/40 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-danger"
          placeholder="비활성화"
        />
        {errors.confirm && (
          <p id="confirm-error" className="mt-2 text-xs font-semibold text-danger">
            {errors.confirm.message}
          </p>
        )}
        <label htmlFor="password" className="mt-4 block text-xs text-danger/80">
          본인 확인을 위해 현재 비밀번호를 입력하세요.
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          {...register('password')}
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? 'password-error' : undefined}
          className="mt-3 block w-full rounded-md border border-danger/40 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-danger"
          placeholder="현재 비밀번호"
        />
        {errors.password && (
          <p id="password-error" className="mt-2 text-xs font-semibold text-danger">
            {errors.password.message}
          </p>
        )}
        {serverError && (
          <p role="alert" className="mt-3 whitespace-pre-line text-xs font-semibold text-danger">
            {serverError}
          </p>
        )}
        <button
          type="submit"
          disabled={isSubmitting || done}
          className="mt-4 w-full rounded-md bg-danger px-3 py-2 text-sm font-bold text-white hover:bg-danger/90 disabled:opacity-50"
        >
          {isSubmitting || done ? '처리 중…' : '계정 비활성화'}
        </button>
      </form>
    </div>
  );
}
