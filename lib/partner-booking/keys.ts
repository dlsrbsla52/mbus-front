import type { AdminPartnerBookingListParams } from '../api/partner-model';

export const PARTNER_BOOKING_KEY_ROOT = 'admin-partner-booking';

export type PartnerBookingKey = readonly [typeof PARTNER_BOOKING_KEY_ROOT, string, ...(string | number)[]];

/** 규칙은 `partnerKeys`와 같다. 모든 조건(상태, 회사, 묶음, 검색어, 신청일 두 개, 페이지, 크기)이 키에 들어간다. */
export const partnerBookingKeys = {
  list: (params: AdminPartnerBookingListParams): PartnerBookingKey => [
    PARTNER_BOOKING_KEY_ROOT,
    'list',
    params.status ?? '',
    params.agencyId ?? '',
    params.bookingGroupId ?? '',
    params.keyword?.trim() ?? '',
    params.createdFrom ?? '',
    params.createdTo ?? '',
    params.page ?? 0,
    params.size ?? 20,
  ],
  detail: (bookingId: string): PartnerBookingKey => [PARTNER_BOOKING_KEY_ROOT, 'detail', bookingId],
};

/** 부킹 관리 키면 참. 처리한 뒤 목록과 상세를 모두 다시 읽는다. */
export function isPartnerBookingKey(key: unknown): boolean {
  return Array.isArray(key) && key[0] === PARTNER_BOOKING_KEY_ROOT;
}
