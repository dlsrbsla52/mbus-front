import type { AdminPartnerBooking } from '../api/partner-model';
import { notImplemented } from '../not-implemented';

type HasHold = Pick<AdminPartnerBooking, 'holdExpiresAt'>;

/** 가장 늦은 만료 일시를 받은 글자 그대로 돌려준다. 글자가 아니라 시각으로 비교한다(`+09:00`과 `Z`가 섞여도 된다). 하나도 없으면 `null`. */
export function latestHoldExpiresAt(bookings: readonly HasHold[]): string | null {
  return notImplemented(bookings);
}

/** `datetime-local` 칸의 값(`YYYY-MM-DDTHH:mm`)을 `YYYY-MM-DDTHH:mm:00+09:00`으로 바꾼다. 비었거나 없는 날짜면 `null`. */
export function holdExpiresAtFromInput(value: string): string | null {
  return notImplemented(value);
}

/** 칸의 `min`. 가장 늦은 만료 일시와 `now` 중 늦은 쪽의 다음 분을 한국 시간 `YYYY-MM-DDTHH:mm`으로 준다(14:05:00과 14:05:30 모두 14:06). */
export function minExtendInput(bookings: readonly HasHold[], now: Date): string {
  return notImplemented(bookings, now);
}

/** 연장 일시 오류. 문제가 없으면 `null`. 날짜가 아니거나, `now` 이하이거나, 고른 부킹의 가장 늦은 만료 일시와 같거나 앞이면 오류다. */
export function validateExtendAt(bookings: readonly HasHold[], holdExpiresAt: string, now: Date): string | null {
  return notImplemented(bookings, holdExpiresAt, now);
}
