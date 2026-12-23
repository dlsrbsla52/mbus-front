import type { PartnerMe } from '../api/partner-model';

export interface BookingUsage {
  count: number;
  limit: number;
  /** 더 신청할 수 있는 수. 사용 수가 한도를 넘어도 0보다 작아지지 않는다. */
  remaining: number;
  /** `remaining`이 0이면 참. */
  full: boolean;
}

/** 한도와 사용 수로 남은 수를 구한다. 한도가 0이면 `full`이다. */
export function bookingUsage(me: Pick<PartnerMe, 'bookingLimit' | 'bookingCount'>): BookingUsage {
  const remaining = Math.max(me.bookingLimit - me.bookingCount, 0);
  return { count: me.bookingCount, limit: me.bookingLimit, remaining, full: remaining === 0 };
}
