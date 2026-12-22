import type { AdminPartnerBooking } from '../api/partner-model';
import { isValidLocalDate, toApiOffsetDateTime } from '../api/date-serializer';

type HasHold = Pick<AdminPartnerBooking, 'holdExpiresAt'>;

const MINUTE_MS = 60_000;
const INPUT_PATTERN = /^(\d{4}-\d{2}-\d{2})T((?:[01]\d|2[0-3]):[0-5]\d)$/;

/** 시각을 한국 시간의 `datetime-local` 칸 값(`YYYY-MM-DDTHH:mm`)으로 바꾼다. */
const toKstInput = (time: number): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' })
    .format(time)
    .replace(' ', 'T');

/** 가장 늦은 만료 일시를 받은 글자 그대로 돌려준다. 글자가 아니라 시각으로 비교한다(`+09:00`과 `Z`가 섞여도 된다). 하나도 없으면 `null`. */
export function latestHoldExpiresAt(bookings: readonly HasHold[]): string | null {
  let latest: string | null = null;
  for (const { holdExpiresAt } of bookings) {
    if (holdExpiresAt && (latest === null || Date.parse(holdExpiresAt) > Date.parse(latest))) latest = holdExpiresAt;
  }
  return latest;
}

/** `datetime-local` 칸의 값(`YYYY-MM-DDTHH:mm`)을 `YYYY-MM-DDTHH:mm:00+09:00`으로 바꾼다. 비었거나 없는 날짜면 `null`. */
export function holdExpiresAtFromInput(value: string): string | null {
  const match = INPUT_PATTERN.exec(value);
  if (!match || !isValidLocalDate(match[1])) return null;
  return toApiOffsetDateTime(match[1], `${match[2]}:00`);
}

/**
 * 기한 변경 칸의 `min`. `now`의 다음 분을 한국 시간 `YYYY-MM-DDTHH:mm`으로 준다(14:05:00과 14:05:30 모두 14:06).
 * 지금 만료 일시보다 앞도 고를 수 있으므로(앞당기기) 고른 부킹의 만료 일시는 보지 않는다.
 */
export function minExtendInput(bookings: readonly HasHold[], now: Date): string {
  const latest = latestHoldExpiresAt(bookings);
  const from = Math.max(now.getTime(), latest ? Date.parse(latest) : 0);
  return toKstInput((Math.floor(from / MINUTE_MS) + 1) * MINUTE_MS);
}

/**
 * 기한 변경 일시 오류. 문제가 없으면 `null`. 날짜가 아니거나 `now` 이하이면 오류다.
 * 고른 부킹의 만료 일시보다 앞(앞당기기), 같음, 뒤(미루기) 모두 된다. 만료 일시가 없어도(만료 없음) 같다.
 */
export function validateExtendAt(bookings: readonly HasHold[], holdExpiresAt: string, now: Date): string | null {
  const time = Date.parse(holdExpiresAt);
  if (Number.isNaN(time)) return '연장할 일시를 고르세요.';
  if (time <= now.getTime()) return '지금보다 뒤의 일시를 고르세요.';
  const latest = latestHoldExpiresAt(bookings);
  if (latest && time <= Date.parse(latest)) return '지금 만료 일시보다 뒤의 일시를 고르세요.';
  return null;
}
