import * as z from 'zod';

/** 백엔드 iam 의 입력 한도와 같게 맞춘다(아이디 50자, 비밀번호 72자, 이메일 100자). */
export const EMAIL_MAX_LENGTH = 100;
export const EMAIL_TOO_LONG = '이메일은 100자 이하로 입력해주세요.';

export const loginIdSchema = z
  .string()
  .min(4, '아이디는 최소 4자 이상이어야 합니다.')
  .max(50, '아이디는 최대 50자까지 입력할 수 있습니다.');

/** 이미 쓰고 있는 비밀번호. 예전 규칙으로 만든 것도 있으므로 길이 상한만 본다. */
export const currentPasswordSchema = z.string().max(72, '비밀번호는 72자 이하로 입력해주세요.');

/** 새로 정하는 비밀번호. */
export const newPasswordSchema = z
  .string()
  .min(8, '비밀번호는 최소 8자 이상이어야 합니다.')
  .max(72, '비밀번호는 72자 이하로 입력해주세요.')
  .regex(
    /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&])[A-Za-z\d@$!%*#?&]+$/,
    '비밀번호는 영문, 숫자, 특수문자(@$!%*#?&)를 각각 1개 이상 포함해야 합니다.',
  );

export const loginSchema = z.object({
  loginId: loginIdSchema,
  password: currentPasswordSchema.min(6, '비밀번호는 최소 6자 이상이어야 합니다.'),
});

export type LoginForm = z.infer<typeof loginSchema>;
