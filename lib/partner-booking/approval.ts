import type { ApprovalConflict } from '../api/booking-approval-model';
import type { BookingConfirmResponse } from '../api/booking-confirm-model';
import { RESULT_CODES, resultCodeOf } from '../api/result-codes';
import type { BookingSelection } from './actions';

// 확정 드로어가 설계 변경 1의 승인 드로어에서 물려받은 것. 확정 규칙은 `./confirm.ts`에 있다.

/**
 * "걸린 정류장 모두 빼기". 미리 확인이나 확정에서 걸린 부킹을 모두 뺀 새 선택을 준다. 남은 것의 순서는 그대로다.
 * 드로어의 대상과 목록의 선택에 함께 쓴다. 선택에 없는 ID는 무시하고, 받은 선택은 바꾸지 않는다.
 */
export function selectionWithoutFailures(
  selection: BookingSelection,
  response: Pick<BookingConfirmResponse, 'failures'>,
): BookingSelection {
  const next = new Map(selection);
  for (const { bookingId } of response.failures) next.delete(bookingId);
  return next;
}

export interface ApprovalFailureRow {
  bookingId: string;
  stopName: string;
  /** 걸린 이유. `bookingErrorMessage`(`lib/partner/messages.ts`)로 만든다. */
  message: string;
  /** "계약자 / 시작일 ~ 종료일"로 보일 겹친 계약. 받은 순서대로다. */
  conflicts: ApprovalConflict[];
}

export type ApprovalErrorField = 'contractTargetId';

/**
 * 확정·미리 확인·확정 정보 수정에서 요청 전체가 거절된 오류를 칸에 잇는다. `R0018`(대상 없음)·`R0019`(사용 중지)는 `contractTargetId`에 달고 서버 메시지를 쓴다.
 * 서버 메시지가 비었으면 기본 문구를 쓴다. 다른 코드(`R0021` 등)와 응답이 없는 오류, `null`은 `null`이다(폼 전체 오류로 보인다).
 */
export function approvalFieldError(error: unknown): { field: ApprovalErrorField; message: string } | null {
  const fallback = TARGET_ERROR_FALLBACK[resultCodeOf(error) ?? ''];
  if (!fallback) return null;
  const message = (error as { response?: { data?: { message?: unknown } } }).response?.data?.message;
  return { field: 'contractTargetId', message: typeof message === 'string' && message.trim() ? message : fallback };
}

const TARGET_ERROR_FALLBACK: Record<string, string> = {
  [RESULT_CODES.CONTRACT_TARGET_NOT_FOUND]: '계약 대상을 찾을 수 없습니다. 다시 고르세요.',
  [RESULT_CODES.CONTRACT_TARGET_INACTIVE]: '사용 중지된 계약 대상입니다. 다른 대상을 고르세요.',
};
