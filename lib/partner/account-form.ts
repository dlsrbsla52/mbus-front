import * as z from 'zod';
import type { MemberStatus } from '../api/member';
import type { PartnerAccountCreateInput } from '../api/partner-model';
import { notImplemented } from '../not-implemented';

/**
 * 계정 만들기 폼. 백엔드 `CreateAdminMemberRequest`와 같다.
 * - `loginId`: 4~50자, 영문·숫자·`_`만
 * - `password`: `lib/auth/validation.ts`의 `newPasswordSchema`를 그대로 쓴다(8~72자, 영문·숫자·특수문자)
 * - `email`: 이메일 형식, 100자까지
 * - `phoneNumber`: `01[016789]` 뒤에 숫자 7~8자리. 하이픈이 있으면 오류
 * - `memberName`: 앞뒤 공백을 뺀 1~10자. 결과에는 공백을 뺀 값이 들어간다
 */
export function createPartnerAccountSchema(): z.ZodType<PartnerAccountCreateInput, PartnerAccountCreateInput> {
  return notImplemented();
}

/** 임시 비밀번호 폼. 규칙은 계정 만들기의 `password`와 같다. */
export function createTemporaryPasswordSchema(): z.ZodType<{ password: string }, { password: string }> {
  return notImplemented();
}

/** 정지·해제 사유 폼. 앞뒤 공백을 뺀 1~500자. 공백뿐이면 오류, 501자면 오류. */
export function createSuspendReasonSchema(): z.ZodType<{ reason: string }, { reason: string }> {
  return notImplemented();
}

/**
 * 서버 오류를 폼 칸에 잇는다. `00250`은 `loginId`, `00251`은 `email`이고 "다른 것을 쓰라"는 안내를 준다.
 * 다른 코드, 응답이 없는 오류, `null`은 `null`을 돌려준다(화면이 폼 전체 오류로 보여 준다).
 */
export function accountFieldError(error: unknown): { field: 'loginId' | 'email'; message: string } | null {
  return notImplemented(error);
}

export type PartnerAccountAction = 'TEMPORARY_PASSWORD' | 'SUSPEND' | 'UNSUSPEND' | 'LOGOUT';

/**
 * 계정 상태별로 켤 동작. 순서는 적은 그대로다. 서버 규칙과 같다(정지는 `ACTIVE`·`INACTIVE`, 해제는 `SUSPENDED`만).
 * `ACTIVE`: 임시 비밀번호·정지·로그아웃, `SUSPENDED`: 임시 비밀번호·해제, `INACTIVE`: 정지, `WITHDRAWN`과 모르는 값: `[]`.
 */
export function availableAccountActions(status: MemberStatus): PartnerAccountAction[] {
  return notImplemented(status);
}

/** 회원 역할 설정 화면에 보일 역할. 이름이 `PARTNER`인 것만 빼고 순서는 그대로 둔다. */
export function assignableRoles<T extends { name: string }>(roles: readonly T[]): T[] {
  return notImplemented(roles);
}
