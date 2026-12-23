import type { Member, MemberType, Permission } from '../api/member';
import { isSamePath, passwordPathFor } from './site';

const PARTNER_ROOT = '/manager/partner';
const ADMIN_HOME = '/manager';

export const PARTNER_HOME = '/manager/partner/stops';

const ADMIN_TYPES: readonly MemberType[] = ['ADMIN_USER', 'ADMIN_MASTER', 'ADMIN_DEVELOPER'];

/** 화면이 요구하는 조건. */
export interface AccessRule {
  requirePermission?: Permission;
  requireMemberType?: MemberType | readonly MemberType[];
  requireEmailVerified?: boolean;
}

export type AccessUser = Pick<Member, 'memberType' | 'permissions' | 'emailVerified'>;

export type AccessDecision = { kind: 'allow' } | { kind: 'redirect'; to: string };

const ALLOW: AccessDecision = { kind: 'allow' };
const redirectTo = (to: string): AccessDecision => ({ kind: 'redirect', to });

/** `/manager/partner`와 그 아래면 참. `/manager/partner-booking`, `/manager/partnerx`는 거짓이다. 끝의 `/`는 무시한다. */
export function isPartnerPath(pathname: string): boolean {
  return isSamePath(pathname, PARTNER_ROOT) || pathname.startsWith(`${PARTNER_ROOT}/`);
}

/**
 * 로그인한 사용자가 이 화면에 들어올 수 있는지. 위에서부터 먼저 맞는 것을 쓴다. 끝의 `/`는 무시한다.
 * 1. `PARTNER`가 파트너 경로나 `/manager/password`가 아닌 곳에 있으면(회원 화면 포함) `PARTNER_HOME`으로 보낸다. 조건이 없는 화면도 같다.
 * 2. 파트너가 아닌데 파트너 경로에 있으면 관리자는 `/manager`, 그 밖에는 `/403`.
 * 3. 이메일 인증이 필요한데 안 됐으면 `/verify-email`.
 * 4. 권한이 없거나 회원 유형이 맞지 않으면 `/403`. `requireMemberType`은 하나 또는 목록이고, 목록이면 하나만 맞으면 된다.
 * 5. 나머지는 `allow`.
 */
export function decideAccess(pathname: string, rule: AccessRule, user: AccessUser): AccessDecision {
  if (user.memberType === 'PARTNER') {
    if (!isPartnerPath(pathname) && !isSamePath(pathname, passwordPathFor('admin'))) return redirectTo(PARTNER_HOME);
  } else if (isPartnerPath(pathname)) {
    return redirectTo(ADMIN_TYPES.includes(user.memberType) ? ADMIN_HOME : '/403');
  }

  if (rule.requireEmailVerified && !user.emailVerified) return redirectTo('/verify-email');
  if (rule.requirePermission && !user.permissions.includes(rule.requirePermission)) return redirectTo('/403');
  if (rule.requireMemberType && ![rule.requireMemberType].flat().includes(user.memberType)) return redirectTo('/403');
  return ALLOW;
}
