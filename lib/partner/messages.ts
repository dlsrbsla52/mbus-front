import { RESULT_CODES } from '../api/result-codes';

const BOOKING_ERROR_MESSAGES: Record<string, string> = {
  [RESULT_CODES.BOOKING_ALREADY_OURS]: '우리 회사가 이미 부킹한 정류장입니다.',
  [RESULT_CODES.BOOKING_NOT_CANCELLABLE]: '지금 상태에서는 취소할 수 없는 부킹입니다.',
  [RESULT_CODES.BOOKING_INVALID_STATE]: '지금 상태에서는 처리할 수 없는 부킹입니다.',
  [RESULT_CODES.RESERVATION_LIMIT_EXCEEDED]: '회사의 부킹 한도를 넘었습니다.',
  [RESULT_CODES.RESERVATION_IN_PROGRESS]: '다른 부킹을 처리하고 있습니다. 잠시 후 다시 시도해 주세요.',
};

/**
 * 부킹 건별 실패 문구. 파트너 화면과 부킹 관리 화면이 함께 쓴다.
 * `R0003`·`R0004`·`R0006`·`R0009`·`R0014`는 서버 문구가 회원 예약용이라 부킹용 문구로 바꾼다.
 * 그 밖의 코드는 서버 메시지를 그대로 쓰고, 메시지가 없거나 공백뿐이면 `fallback`을 쓴다. 빈 문자열은 돌려주지 않는다.
 */
export function bookingErrorMessage(errorCode: string | undefined, message: string | undefined, fallback: string): string {
  const bookingMessage = BOOKING_ERROR_MESSAGES[errorCode ?? ''];
  if (bookingMessage) return bookingMessage;
  return message?.trim() ? message : fallback;
}
