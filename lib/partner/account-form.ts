import * as z from 'zod';
import type { MemberStatus } from '../api/member';
import type { PartnerAccountCreateInput } from '../api/partner-model';
import type { SalesAgency } from '../api/sales-model';
import { RESULT_CODES, resultCodeOf } from '../api/result-codes';
import { EMAIL_MAX_LENGTH, EMAIL_TOO_LONG, newPasswordSchema } from '../auth/validation';

export const LOGIN_ID_MAX_LENGTH = 50;
export const MEMBER_NAME_MAX_LENGTH = 10;
export const SUSPEND_REASON_MAX_LENGTH = 500;

/**
 * 계정 만들기 폼. 백엔드 `CreateAdminMemberRequest`와 같다.
 * - `loginId`: 4~50자, 영문·숫자·`_`만
 * - `password`: `lib/auth/validation.ts`의 `newPasswordSchema`를 그대로 쓴다(8~72자, 영문·숫자·특수문자)
 * - `email`: 이메일 형식, 100자까지
 * - `phoneNumber`: `01[016789]` 뒤에 숫자 7~8자리. 하이픈이 있으면 오류
 * - `memberName`: 앞뒤 공백을 뺀 1~10자. 결과에는 공백을 뺀 값이 들어간다
 */
export function createPartnerAccountSchema(): z.ZodType<PartnerAccountCreateInput, PartnerAccountCreateInput> {
  return z.object({
    loginId: z
      .string()
      .min(4, '아이디는 4자 이상 입력하세요.')
      .max(LOGIN_ID_MAX_LENGTH, `아이디는 ${LOGIN_ID_MAX_LENGTH}자 이하로 입력하세요.`)
      .regex(/^[a-zA-Z0-9_]+$/, '아이디는 영문, 숫자, 밑줄(_)만 쓸 수 있습니다.'),
    password: newPasswordSchema,
    email: z.string().email('올바른 이메일 형식이 아닙니다.').max(EMAIL_MAX_LENGTH, EMAIL_TOO_LONG),
    phoneNumber: z.string().regex(/^01[016789]\d{7,8}$/, '휴대전화 번호를 하이픈 없이 숫자만 입력하세요.'),
    memberName: z
      .string()
      .trim()
      .min(1, '이름을 입력하세요.')
      .max(MEMBER_NAME_MAX_LENGTH, `이름은 ${MEMBER_NAME_MAX_LENGTH}자 이하로 입력하세요.`),
  });
}

/** 임시 비밀번호 폼. 규칙은 계정 만들기의 `password`와 같다. */
export function createTemporaryPasswordSchema(): z.ZodType<{ password: string }, { password: string }> {
  return z.object({ password: newPasswordSchema });
}

/** 정지·해제 사유 폼. 앞뒤 공백을 뺀 1~500자. 공백뿐이면 오류, 501자면 오류. */
export function createSuspendReasonSchema(): z.ZodType<{ reason: string }, { reason: string }> {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(1, '사유를 입력하세요.')
      .max(SUSPEND_REASON_MAX_LENGTH, `사유는 ${SUSPEND_REASON_MAX_LENGTH}자 이하로 입력하세요.`),
  });
}

/**
 * 서버 오류를 폼 칸에 잇는다. `00250`은 `loginId`, `00251`은 `email`이고 "다른 것을 쓰라"는 안내를 준다.
 * 다른 코드, 응답이 없는 오류, `null`은 `null`을 돌려준다(화면이 폼 전체 오류로 보여 준다).
 */
export function accountFieldError(error: unknown): { field: 'loginId' | 'email'; message: string } | null {
  switch (resultCodeOf(error)) {
    case RESULT_CODES.LOGIN_ID_DUPLICATED:
      return { field: 'loginId', message: '이미 쓰고 있는 아이디입니다. 다른 아이디를 쓰세요.' };
    case RESULT_CODES.EMAIL_DUPLICATED:
      return { field: 'email', message: '이미 가입된 이메일입니다. 다른 이메일을 쓰세요.' };
    default:
      return null;
  }
}

export type PartnerAccountAction = 'TEMPORARY_PASSWORD' | 'SUSPEND' | 'UNSUSPEND' | 'LOGOUT';

/**
 * 계정 상태별로 켤 동작. 순서는 적은 그대로다. 서버 규칙과 같다(정지는 `ACTIVE`·`INACTIVE`, 해제는 `SUSPENDED`만).
 * `ACTIVE`: 임시 비밀번호·정지·로그아웃, `SUSPENDED`: 임시 비밀번호·해제, `INACTIVE`: 정지, `WITHDRAWN`과 모르는 값: `[]`.
 */
export function availableAccountActions(status: MemberStatus): PartnerAccountAction[] {
  switch (status) {
    case 'ACTIVE':
      return ['TEMPORARY_PASSWORD', 'SUSPEND', 'LOGOUT'];
    case 'SUSPENDED':
      return ['TEMPORARY_PASSWORD', 'UNSUSPEND'];
    case 'INACTIVE':
      return ['SUSPEND'];
    default:
      return [];
  }
}

/** 회원 역할 설정 화면에 보일 역할. 이름이 `PARTNER`인 것만 빼고 순서는 그대로 둔다. */
export function assignableRoles<T extends { name: string }>(roles: readonly T[]): T[] {
  return roles.filter((role) => role.name !== 'PARTNER');
}

/** 계정을 만들 때 고르는 파트너 한 줄. */
export interface AccountPartnerOption {
  id: string;
  label: string;
  inactive: boolean;
}

/** 계정을 연결할 파트너 선택지. 거래 중인 파트너가 먼저이고 각각 이름순이다. 거래 중지된 파트너도 고를 수 있고 이름 뒤에 표시한다. */
export function accountPartnerOptions(agencies: readonly Pick<SalesAgency, 'id' | 'name' | 'status'>[]): AccountPartnerOption[] {
  return agencies
    .map(({ id, name, status }) => ({ id, name, inactive: status === 'INACTIVE' }))
    .sort((a, b) => Number(a.inactive) - Number(b.inactive) || a.name.localeCompare(b.name, 'ko'))
    .map(({ id, name, inactive }) => ({ id, label: inactive ? `${name} (거래 중지)` : name, inactive }));
}
