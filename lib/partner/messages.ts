import { notImplemented } from '../not-implemented';

/**
 * 부킹 건별 실패 문구. 파트너 화면과 부킹 관리 화면이 함께 쓴다.
 * `R0003`·`R0004`·`R0006`·`R0009`·`R0014`는 서버 문구가 회원 예약용이라 부킹용 문구로 바꾼다.
 * 그 밖의 코드는 서버 메시지를 그대로 쓰고, 메시지가 없거나 공백뿐이면 `fallback`을 쓴다. 빈 문자열은 돌려주지 않는다.
 */
export function bookingErrorMessage(errorCode: string | undefined, message: string | undefined, fallback: string): string {
  return notImplemented(errorCode, message, fallback);
}
