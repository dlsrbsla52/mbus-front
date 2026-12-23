import type { MemberStatus, MemberType } from '../api/member';

export type MemberPasswordResetAccess = 'allowed' | 'self' | 'unavailable';

/**
 * 회원 상세에서 비밀번호를 초기화할 수 있는지. 서버 규칙과 같다.
 * - `self`: 본인은 초기화 대신 비밀번호 변경을 쓴다(버튼을 막고 이유를 보인다).
 * - `unavailable`: 탈퇴 회원, 내 정보를 모르는 상태, 파트너 계정(파트너 상세에서 임시 비밀번호를 발급한다).
 */
export function memberPasswordResetAccess(
  target: { id: string; memberType: MemberType; status: MemberStatus },
  myId: string | undefined,
): MemberPasswordResetAccess {
  if (!myId || target.status === 'WITHDRAWN' || target.memberType === 'PARTNER') return 'unavailable';
  return target.id === myId ? 'self' : 'allowed';
}
