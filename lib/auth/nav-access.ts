import type { ManagerNavItem } from '../../constants/navigation';
import type { Member } from '../api/member';

/** 메뉴 항목의 접근 조건. 화면 가드와 사이드바가 같은 조건(`*_NAV` 상수)을 쓴다. */
export type NavAccessRule = Pick<ManagerNavItem, 'requirePermission' | 'requireMemberType'>;

/** 접근을 판단할 로그인 사용자. 로그인 전이면 `null`. */
export type NavAccessUser = Pick<Member, 'permissions' | 'memberType'> | null | undefined;

/**
 * 메뉴 항목(또는 같은 조건을 쓰는 화면)에 들어갈 수 있는지. 권한(`requirePermission`)과 회원 유형
 * (`requireMemberType`)을 모두 만족해야 한다. 조건이 없는 항목은 누구나 볼 수 있다.
 * 화면 노출을 정할 뿐이고, 실제 권한은 백엔드가 다시 확인한다.
 */
export function canAccessNavItem(item: NavAccessRule, user: NavAccessUser): boolean {
  if (item.requirePermission && !(user?.permissions?.includes(item.requirePermission) ?? false)) return false;
  if (item.requireMemberType && !(user?.memberType != null && item.requireMemberType.includes(user.memberType))) {
    return false;
  }
  return true;
}
