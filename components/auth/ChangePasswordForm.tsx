'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { AuthService } from '@/lib/api/auth';
import { extractApiError } from '@/lib/api/result-codes';
import { loginPathFor, siteOfSession } from '@/lib/auth/site';
import { currentPasswordSchema, newPasswordSchema } from '@/lib/auth/validation';
import { useAuthStore } from '@/store/useAuthStore';

const schema = z
  .object({
    currentPassword: currentPasswordSchema.min(1, '현재 비밀번호를 입력하세요.'),
    newPassword: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: '비밀번호가 일치하지 않습니다.',
  });

type FormValues = z.infer<typeof schema>;

/** 비밀번호 변경 폼. `children` 은 폼 위의 제목과 안내이고, 변경이 끝나면 숨긴다. */
export default function ChangePasswordForm({ children }: { children: React.ReactNode }) {
  const [serverError, setServerError] = useState('');
  const [done, setDone] = useState(false);
  const sessionSite = useAuthStore((s) => s.sessionSite);
  const logout = useAuthStore((s) => s.logout);
  const setPasswordChangeRequired = useAuthStore((s) => s.setPasswordChangeRequired);

  // 비밀번호를 바꾸면 서버가 모든 기기에서 로그아웃시킨다. 바로 비우면 라우트 가드가 완료 안내를 닫으므로
  // 이 화면을 떠날 때 비운다.
  useEffect(() => {
    if (!done) return;
    return () => logout();
  }, [done, logout]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormValues) => {
    try {
      setServerError('');
      await AuthService.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      setPasswordChangeRequired(false);
      setDone(true);
    } catch (e) {
      setServerError(extractApiError(e, '비밀번호 변경에 실패했습니다.'));
    }
  };

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-6 py-12">
        <div className="rounded-lg border border-success/30 bg-success-soft p-6 text-sm text-success">
          <p className="text-base font-bold">비밀번호가 변경되었습니다.</p>
          <p className="mt-2">안전을 위해 모든 기기에서 로그아웃했습니다. 새 비밀번호로 다시 로그인해 주세요.</p>
        </div>
        <Link
          href={loginPathFor(siteOfSession(sessionSite))}
          replace
          className="mt-6 block w-full rounded-lg bg-brand-black px-4 py-3 text-center text-sm font-bold text-white hover:bg-brand-gray-800"
        >
          로그인 화면으로
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-12">
      {children}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
        {serverError && (
          <div className="p-3 bg-danger-soft text-danger text-sm font-bold rounded-lg border border-danger/30">
            {serverError}
          </div>
        )}
        <div>
          <label htmlFor="currentPassword" className="block text-sm font-bold text-brand-gray-700">
            현재 비밀번호
          </label>
          <input
            id="currentPassword"
            type="password"
            {...register('currentPassword')}
            className="mt-2 block w-full rounded-lg border border-brand-gray-300 px-4 py-3 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
          {errors.currentPassword && (
            <p className="mt-1 text-sm text-danger">{errors.currentPassword.message}</p>
          )}
        </div>
        <div>
          <label htmlFor="newPassword" className="block text-sm font-bold text-brand-gray-700">
            새 비밀번호
          </label>
          <input
            id="newPassword"
            type="password"
            {...register('newPassword')}
            className="mt-2 block w-full rounded-lg border border-brand-gray-300 px-4 py-3 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
          {errors.newPassword && (
            <p className="mt-1 text-sm text-danger">{errors.newPassword.message}</p>
          )}
        </div>
        <div>
          <label htmlFor="confirmPassword" className="block text-sm font-bold text-brand-gray-700">
            비밀번호 확인
          </label>
          <input
            id="confirmPassword"
            type="password"
            {...register('confirmPassword')}
            className="mt-2 block w-full rounded-lg border border-brand-gray-300 px-4 py-3 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-sm text-danger">{errors.confirmPassword.message}</p>
          )}
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-brand-black px-4 py-3 text-sm font-bold text-white hover:bg-brand-gray-800 disabled:opacity-50"
        >
          {isSubmitting ? '변경 중…' : '비밀번호 변경'}
        </button>
      </form>
    </div>
  );
}
