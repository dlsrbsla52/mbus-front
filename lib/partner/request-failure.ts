import { bookingErrorMessage } from './messages';

export interface RequestFailureTexts {
  /** 서버가 거절했는데 문구가 없을 때. */
  fallback: string;
  /** 응답을 받지 못해 처리됐는지 모를 때. */
  unknownResult: string;
}

/**
 * 신청·취소 요청이 통째로 실패했을 때 보여 줄 문구. 서버가 결과 코드를 돌려줬으면 처리되지 않은 것이므로
 * 부킹용 문구(`bookingErrorMessage`)를 쓴다. 코드가 없으면(응답을 받지 못함) 처리됐을 수도 있으므로 `unknownResult`를 쓴다.
 */
export function requestFailureMessage(
  errorCode: string | undefined,
  serverMessage: string | undefined,
  texts: RequestFailureTexts,
): string {
  return errorCode ? bookingErrorMessage(errorCode, serverMessage, texts.fallback) : texts.unknownResult;
}
