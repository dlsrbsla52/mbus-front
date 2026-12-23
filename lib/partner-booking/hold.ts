import type { HoldChangeInput } from '../api/booking-approval-model';
import type { AdminPartnerBooking } from '../api/partner-model';
import { holdExpiresAtFromInput, validateExtendAt } from './extend';

/** 기한 변경 폼. 가부킹 신청과 완료 모두 쓴다. */
export interface HoldChangeFormValues {
  /** 켜면 만료 없음. 일시 칸은 보지 않는다. */
  noExpiry: boolean;
  /** `datetime-local` 칸의 값(`YYYY-MM-DDTHH:mm`, 한국 시간). */
  holdExpiresAt: string;
}

/**
 * 기한 변경 폼의 오류. 문제가 없으면 `null`. 만료 없음이면 일시 칸이 비었거나 틀려도 `null`이다.
 * 아니면 일시 칸이 비었거나 달력에 없는 날짜이거나 `now` 이하이면 오류다. 지금 만료 일시보다 앞(앞당기기)도 된다.
 */
export function validateHoldChange(values: HoldChangeFormValues, now: Date): string | null {
  if (values.noExpiry) return null;
  return validateExtendAt([], holdExpiresAtFromInput(values.holdExpiresAt) ?? '', now);
}

/**
 * 요청 본문. 부킹은 받은 순서대로 넣는다.
 * 만료 없음이면 `{ bookingIds, noExpiry: true }`이고 `holdExpiresAt` 칸을 만들지 않는다.
 * 아니면 `{ bookingIds, noExpiry: false, holdExpiresAt }`이고 일시는 `holdExpiresAtFromInput`과 같이 `YYYY-MM-DDTHH:mm:00+09:00`이다.
 * 만료 없음이 아닌데 일시 칸이 비었거나 달력에 없는 날짜면 던진다(빈 값을 보내 기한이 지워지지 않게).
 */
export function toHoldChangeRequest(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId'>[],
  values: HoldChangeFormValues,
): HoldChangeInput {
  const bookingIds = bookings.map(({ bookingId }) => bookingId);
  if (values.noExpiry) return { bookingIds, noExpiry: true };
  const holdExpiresAt = holdExpiresAtFromInput(values.holdExpiresAt);
  if (!holdExpiresAt) throw new Error('새 만료 일시가 없거나 날짜가 아닙니다.');
  return { bookingIds, noExpiry: false, holdExpiresAt };
}
