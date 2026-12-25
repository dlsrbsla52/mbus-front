import { AuthService } from '../api/auth';
import { MemberService } from '../api/member';
import { RESULT_CODES, extractApiError, resultCodeOf } from '../api/result-codes';

/**
 * 비밀번호로 본인을 확인한 뒤 계정을 비활성화한다. 서버는 본인 확인을 마치고 5분 안에 온 요청만 받는다.
 * 실패하면 그 오류를 그대로 던진다. 성공하면 서버가 모든 세션을 끝내므로 부른 쪽에서 로그아웃 상태로 바꾼다.
 */
export async function deactivateAccount(password: string): Promise<void> {
  await AuthService.verifyIdentity(password);
  await MemberService.deactivate();
}

export interface DeactivateFailure {
  /** 문구를 달 칸. 칸과 관계없는 실패면 `null`. */
  field: 'password' | null;
  message: string;
}

/** `deactivateAccount`가 던진 오류를 화면에 보여 줄 문구로 바꾼다. */
export function deactivateFailure(e: unknown): DeactivateFailure {
  if (resultCodeOf(e) === RESULT_CODES.AUTHENTICATION_FAILED) {
    return { field: 'password', message: '비밀번호가 일치하지 않습니다.' };
  }
  return { field: null, message: extractApiError(e, '비활성화에 실패했습니다.') };
}
