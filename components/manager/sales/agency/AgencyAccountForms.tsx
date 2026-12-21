'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import FormField, { TextInput, Textarea } from '@/components/common/FormField';
import { AdminPartnerAccountService } from '@/lib/api/admin/partner-account';
import type { PartnerAccount, PartnerAccountCreateInput } from '@/lib/api/partner-model';
import { EMAIL_MAX_LENGTH } from '@/lib/auth/validation';
import {
  LOGIN_ID_MAX_LENGTH,
  MEMBER_NAME_MAX_LENGTH,
  SUSPEND_REASON_MAX_LENGTH,
  accountFieldError,
  createPartnerAccountSchema,
  createSuspendReasonSchema,
  createTemporaryPasswordSchema,
} from '@/lib/partner/account-form';
import { Notice } from '../version/VersionCompare';
import { FormError, errorText } from '../shared';

/** 대행사 상세 드로어에서 여는 계정 폼. 만들기 말고는 대상 계정이 있다. */
export type AccountTask =
  | { type: 'CREATE' }
  | { type: 'TEMPORARY_PASSWORD' | 'SUSPEND' | 'UNSUSPEND'; account: PartnerAccount };

export const ACCOUNT_TASK_TITLE: Record<AccountTask['type'], string> = {
  CREATE: '계정 만들기',
  TEMPORARY_PASSWORD: '임시 비밀번호 발급',
  SUSPEND: '계정 정지',
  UNSUSPEND: '계정 정지 해제',
};

/** 실행 줄의 저장 버튼 글자. */
export const ACCOUNT_TASK_SUBMIT: Record<AccountTask['type'], string> = {
  CREATE: '만들기',
  TEMPORARY_PASSWORD: '발급',
  SUSPEND: '정지',
  UNSUSPEND: '정지 해제',
};

interface FormProps {
  formId: string;
  agencyId: string;
  onSubmittingChange: (submitting: boolean) => void;
  /** 저장한 뒤 부른다. 비밀번호는 문구에 넣지 않는다. */
  onDone: (message: string) => void | Promise<void>;
}

/** 계정 폼. 실행 줄은 드로어가 `formId` 로 잇는다. 끝나면 폼이 사라져 입력한 비밀번호도 함께 없어진다. */
export default function AccountTaskForm({ task, ...props }: FormProps & { task: AccountTask }) {
  switch (task.type) {
    case 'CREATE':
      return <CreateForm {...props} />;
    case 'TEMPORARY_PASSWORD':
      return <TemporaryPasswordForm {...props} account={task.account} />;
    default:
      return <SuspendReasonForm {...props} account={task.account} type={task.type} />;
  }
}

/** 저장하고 결과 문구를 넘긴다. 실패하면 문구를 폼 위에 보여 준다. `onFieldError` 가 칸에 달았으면(`true`) 달지 않는다. */
function useAccountSubmit({ onSubmittingChange, onDone }: Pick<FormProps, 'onSubmittingChange' | 'onDone'>) {
  const [serverError, setServerError] = useState('');
  const submit = async (action: () => Promise<string>, fallback: string, onFieldError?: (error: unknown) => boolean) => {
    setServerError('');
    onSubmittingChange(true);
    try {
      await onDone(await action());
    } catch (e) {
      if (!onFieldError?.(e)) setServerError(errorText(e, fallback));
    } finally {
      onSubmittingChange(false);
    }
  };
  return { serverError, submit };
}

const PASSWORD_HINT = '8~72자, 영문·숫자·특수문자(@$!%*#?&)를 모두 넣습니다. 저장한 뒤에는 다시 볼 수 없으니 직원에게 직접 알려 주세요.';

function CreateForm({ formId, agencyId, onSubmittingChange, onDone }: FormProps) {
  const schema = useMemo(() => createPartnerAccountSchema(), []);
  const { serverError, submit } = useAccountSubmit({ onSubmittingChange, onDone });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PartnerAccountCreateInput>({
    resolver: zodResolver(schema),
    defaultValues: { loginId: '', password: '', email: '', phoneNumber: '', memberName: '' },
  });

  const onSubmit = (input: PartnerAccountCreateInput) =>
    submit(
      async () => {
        const account = await AdminPartnerAccountService.create(agencyId, input);
        return `계정을 만들었습니다: ${account.loginId}. 처음 로그인하면 비밀번호를 바꿔야 합니다.`;
      },
      '계정을 만들지 못했습니다.',
      (error) => {
        const fieldError = accountFieldError(error);
        if (fieldError) setError(fieldError.field, { message: fieldError.message }, { shouldFocus: true });
        return fieldError != null;
      },
    );

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <FormField label="이름" htmlFor={`${formId}-name`} required error={errors.memberName?.message}>
        <TextInput id={`${formId}-name`} maxLength={MEMBER_NAME_MAX_LENGTH} autoComplete="off" {...register('memberName')} />
      </FormField>
      <FormField
        label="아이디"
        htmlFor={`${formId}-login-id`}
        required
        error={errors.loginId?.message}
        hint={`4~${LOGIN_ID_MAX_LENGTH}자, 영문·숫자·밑줄(_)만 쓸 수 있습니다.`}
      >
        <TextInput id={`${formId}-login-id`} maxLength={LOGIN_ID_MAX_LENGTH} autoComplete="off" {...register('loginId')} />
      </FormField>
      <FormField label="첫 비밀번호" htmlFor={`${formId}-password`} required error={errors.password?.message} hint={PASSWORD_HINT}>
        <TextInput id={`${formId}-password`} type="password" autoComplete="new-password" {...register('password')} />
      </FormField>
      <FormField
        label="이메일"
        htmlFor={`${formId}-email`}
        required
        error={errors.email?.message}
        hint="이미 가입된 이메일은 쓸 수 없습니다. 일반 회원으로 가입한 직원은 다른 이메일을 쓰세요."
      >
        <TextInput id={`${formId}-email`} type="email" maxLength={EMAIL_MAX_LENGTH} autoComplete="off" {...register('email')} />
      </FormField>
      <FormField
        label="휴대전화 번호"
        htmlFor={`${formId}-phone`}
        required
        error={errors.phoneNumber?.message}
        hint="하이픈 없이 숫자만 입력하세요."
      >
        <TextInput
          id={`${formId}-phone`}
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          className="tabular-nums"
          {...register('phoneNumber')}
        />
      </FormField>
    </form>
  );
}

function TemporaryPasswordForm({ formId, agencyId, account, onSubmittingChange, onDone }: FormProps & { account: PartnerAccount }) {
  const schema = useMemo(() => createTemporaryPasswordSchema(), []);
  const { serverError, submit } = useAccountSubmit({ onSubmittingChange, onDone });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ password: string }>({ resolver: zodResolver(schema), defaultValues: { password: '' } });

  const onSubmit = ({ password }: { password: string }) =>
    submit(async () => {
      await AdminPartnerAccountService.issueTemporaryPassword(agencyId, account.memberId, password);
      return `임시 비밀번호를 발급했습니다: ${account.loginId}. 다음에 로그인하면 비밀번호를 바꿔야 합니다.`;
    }, '임시 비밀번호를 발급하지 못했습니다.');

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <AccountName account={account} />
      <Notice tone="warning">
        지금 비밀번호는 쓸 수 없게 되고 모든 기기에서 로그아웃됩니다.
        {account.status === 'SUSPENDED' && ' 정지된 계정은 정지를 해제해야 로그인할 수 있습니다.'}
      </Notice>
      <FormField label="임시 비밀번호" htmlFor={`${formId}-password`} required error={errors.password?.message} hint={PASSWORD_HINT}>
        <TextInput id={`${formId}-password`} type="password" autoComplete="new-password" {...register('password')} />
      </FormField>
    </form>
  );
}

function SuspendReasonForm({
  formId,
  agencyId,
  account,
  type,
  onSubmittingChange,
  onDone,
}: FormProps & { account: PartnerAccount; type: 'SUSPEND' | 'UNSUSPEND' }) {
  const suspending = type === 'SUSPEND';
  const schema = useMemo(() => createSuspendReasonSchema(), []);
  const { serverError, submit } = useAccountSubmit({ onSubmittingChange, onDone });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ reason: string }>({ resolver: zodResolver(schema), defaultValues: { reason: '' } });

  const onSubmit = ({ reason }: { reason: string }) =>
    submit(
      async () => {
        if (suspending) await AdminPartnerAccountService.suspend(agencyId, account.memberId, reason);
        else await AdminPartnerAccountService.unsuspend(agencyId, account.memberId, reason);
        return `${suspending ? '계정을 정지했습니다' : '계정 정지를 해제했습니다'}: ${account.loginId}`;
      },
      suspending ? '계정을 정지하지 못했습니다.' : '계정 정지를 해제하지 못했습니다.',
    );

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <AccountName account={account} />
      {suspending && <Notice tone="warning">모든 기기에서 로그아웃되고, 정지를 해제할 때까지 로그인할 수 없습니다.</Notice>}
      <FormField
        label={suspending ? '정지 사유' : '해제 사유'}
        htmlFor={`${formId}-reason`}
        required
        error={errors.reason?.message}
        hint={`${SUSPEND_REASON_MAX_LENGTH}자까지 남길 수 있습니다.`}
      >
        <Textarea id={`${formId}-reason`} rows={3} maxLength={SUSPEND_REASON_MAX_LENGTH} {...register('reason')} />
      </FormField>
    </form>
  );
}

function AccountName({ account }: { account: PartnerAccount }) {
  return (
    <p className="text-sm font-semibold text-brand-black">
      {account.memberName} <span className="font-normal text-brand-gray-500">{account.loginId}</span>
    </p>
  );
}
