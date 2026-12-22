import type { PartnerBooking } from '../api/partner-model';
import { formatKstDateTime } from '../api/date-serializer';

/** 만료 일시가 없는 가부킹 신청·완료의 이름표. 기본 유지 기간을 "만료 없음"으로 둘 때도 쓴다. */
export const NO_EXPIRY_LABEL = '만료 없음';

/** 만료 일시가 없으면 만료 없음으로 보는 상태. 끝난 부킹에는 만료 일시가 원래 없다. */
const HELD_STATUSES: readonly string[] = ['PENDING', 'APPROVED'];

/**
 * 만료 일시 칸에 보일 글자. 파트너 화면과 부킹 관리 화면이 함께 쓴다.
 * - `holdExpiresAt`이 있으면 `formatKstDateTime`과 같다(한국 시간 `YYYY-MM-DD HH:mm`, 날짜가 아니면 `—`).
 * - 없을 때 가부킹 신청·완료(`PENDING`·`APPROVED`)면 `NO_EXPIRY_LABEL`, 다른 상태(끝난 부킹, 모르는 상태)면 `—`.
 */
export function holdExpiryText(booking: Pick<PartnerBooking, 'status' | 'holdExpiresAt'>): string {
  if (booking.holdExpiresAt) return formatKstDateTime(booking.holdExpiresAt);
  return HELD_STATUSES.includes(booking.status) ? NO_EXPIRY_LABEL : '—';
}
