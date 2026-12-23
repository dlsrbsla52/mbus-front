import type {
  BookingBoardParams,
  PartnerBookingListParams,
  PartnerStopCheckParams,
  PartnerStopListParams,
} from '../api/partner-model';

export const PARTNER_KEY_ROOT = 'partner';

const DEFAULT_PAGE_SIZE = 20;

/** 첫 값은 `PARTNER_KEY_ROOT`, 둘째 값은 종류다. */
export type PartnerKey = readonly [typeof PARTNER_KEY_ROOT, string, ...(string | number)[]];

/**
 * 조건이 같으면 같은 키, 하나라도 다르면 다른 키다. 검색어는 앞뒤 공백을 빼고, 없는 값은 `''`로 넣는다.
 * `page`를 생략하면 0, `size`를 생략하면 20과 같은 키다.
 * 정류장 찾기 키에 계약 개월 수가 들어간다(없으면 `''`). 정류장 확인(`stopCheck`)은 코드(앞뒤 공백을 뺀 값), 시작일, 개월 수가 들어간다.
 * 신청 뒤 `mutate(isPartnerKey)`로 정류장 확인과 내 정보(`lastContact`)도 다시 읽는다.
 */
export const partnerKeys = {
  me: (): PartnerKey => [PARTNER_KEY_ROOT, 'me'],
  stops: ({ startDate, contractMonths, keyword, page = 0, size = DEFAULT_PAGE_SIZE }: PartnerStopListParams): PartnerKey =>
    [PARTNER_KEY_ROOT, 'stops', startDate, contractMonths ?? '', keyword?.trim() ?? '', page, size],
  board: ({ keyword, page = 0, size = DEFAULT_PAGE_SIZE }: BookingBoardParams): PartnerKey =>
    [PARTNER_KEY_ROOT, 'board', keyword?.trim() ?? '', page, size],
  bookings: ({ keyword, status, page = 0, size = DEFAULT_PAGE_SIZE }: PartnerBookingListParams): PartnerKey =>
    [PARTNER_KEY_ROOT, 'bookings', keyword?.trim() ?? '', status ?? '', page, size],
  booking: (bookingId: string): PartnerKey => [PARTNER_KEY_ROOT, 'booking', bookingId],
  stopCheck: ({ code, startDate, contractMonths }: PartnerStopCheckParams): PartnerKey =>
    [PARTNER_KEY_ROOT, 'stop-check', code.trim(), startDate, contractMonths ?? ''],
};

/** 파트너 키면 참. 신청·취소 뒤 `mutate(isPartnerKey)`로 모두 다시 읽는다. 문자열, `null`, 빈 배열, 다른 화면의 키는 거짓이다. */
export function isPartnerKey(key: unknown): boolean {
  return Array.isArray(key) && key[0] === PARTNER_KEY_ROOT;
}
