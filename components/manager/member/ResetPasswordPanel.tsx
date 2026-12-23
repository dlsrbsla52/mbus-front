'use client';

import { useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import FormField, { TextInput } from '@/components/common/FormField';
import { AdminMemberService } from '@/lib/api/member';
import { extractApiError } from '@/lib/api/result-codes';
import { createTemporaryPasswordSchema } from '@/lib/partner/account-form';

interface ResetPasswordPanelProps {
  memberId: string;
  loginId: string;
  suspended: boolean;
  onDone: () => void;
  onCancel: () => void;
}

/** 회원의 비밀번호를 임시 비밀번호로 바꾸는 패널. 끝나면 패널이 사라져 입력한 비밀번호도 함께 없어진다. */
export default function ResetPasswordPanel({ memberId, loginId, suspended, onDone, onCancel }: ResetPasswordPanelProps) {
  const inputId = useId();
  const schema = useMemo(() => createTemporaryPasswordSchema(), []);
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ password: string }>({ resolver: zodResolver(schema), defaultValues: { password: '' } });

  const onSubmit = async ({ password }: { password: string }) => {
    setServerError('');
    try {
      await AdminMemberService.resetPassword(memberId, password);
      onDone();
    } catch (e) {
      setServerError(extractApiError(e, '비밀번호를 초기화하지 못했습니다.'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="rounded-lg border border-red-200 bg-red-50 p-4" noValidate>
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-red-600">비밀번호 초기화</p>
      {serverError && (
        <p role="alert" className="mb-2 rounded-md border border-red-200 bg-white px-3 py-2 text-sm text-red-700">
          {serverError}
        </p>
      )}
      <p className="mb-3 text-sm text-brand-gray-700">
        <span className="font-semibold">{loginId}</span> 회원의 지금 비밀번호는 쓸 수 없게 됩니다. 초기화하면 모든 기기에서
        로그아웃되고, 다음 로그인 때 비밀번호를 바꿔야 합니다.
        {suspended && ' 정지된 계정은 정지를 해제해야 로그인할 수 있습니다.'}
      </p>
      <FormField
        label="임시 비밀번호"
        htmlFor={inputId}
        required
        error={errors.password?.message}
        hint="8~72자, 영문·숫자·특수문자(@$!%*#?&)를 모두 넣습니다. 저장한 뒤에는 다시 볼 수 없으니 회원에게 직접 알려 주세요."
      >
        <TextInput id={inputId} type="password" autoComplete="new-password" {...register('password')} />
      </FormField>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-brand-gray-300 px-3 py-1.5 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-100"
        >
          취소
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-md bg-red-500 px-3 py-1.5 text-sm font-semibold text-white hover:opacity-80 disabled:opacity-50"
        >
          {isSubmitting ? '처리 중…' : '초기화'}
        </button>
      </div>
    </form>
  );
}
