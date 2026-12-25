import { isValidLocalDate } from '../api/date-serializer';

/**
 * 회원 예약의 계약 시작 희망일을 확인한다. 보낼 수 있으면 `null`, 아니면 칸에 달 문구다.
 * 서버는 한국 시각 기준 오늘보다 앞선 날짜를 이유 없이 거절한다. `today`에는 확인하는 때의 `kstToday()`를 넘긴다.
 */
export function desiredStartDateError(value: string | undefined, today: string): string | null {
  if (!value || !isValidLocalDate(value)) return '계약 시작 희망일을 날짜로 고르세요.';
  return value < today ? '계약 시작 희망일은 오늘부터 고를 수 있습니다.' : null;
}
