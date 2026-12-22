import type { AdminPartnerBookingListParams } from '../api/partner-model';
import { isContractTargetKey } from '../contract-target/keys';

export const PARTNER_BOOKING_KEY_ROOT = 'admin-partner-booking';

export type PartnerBookingKey = readonly [typeof PARTNER_BOOKING_KEY_ROOT, string, ...(string | number)[]];

/**
 * 규칙은 `partnerKeys`와 같다. 모든 조건(상태, 회사, 묶음, 확정 그룹, 종료일 지남, 검색어, 신청일 두 개, 페이지, 크기)이 키에 들어간다.
 * `endedOnly`를 생략하면 `false`와 같은 키다. 설계 변경 2: 승인 그룹(`approvalGroupId`) 자리는 확정 그룹(`confirmGroupId`)이 쓴다.
 */
export const partnerBookingKeys = {
  list: (params: AdminPartnerBookingListParams): PartnerBookingKey => [
    PARTNER_BOOKING_KEY_ROOT,
    'list',
    params.status ?? '',
    params.agencyId ?? '',
    params.bookingGroupId ?? '',
    params.approvalGroupId ?? '',
    params.endedOnly ? 'ended' : '',
    params.keyword?.trim() ?? '',
    params.createdFrom ?? '',
    params.createdTo ?? '',
    params.page ?? 0,
    params.size ?? 20,
  ],
  detail: (bookingId: string): PartnerBookingKey => [PARTNER_BOOKING_KEY_ROOT, 'detail', bookingId],
  /** 기본 유지 기간. 종류가 목록·상세와 다르다. */
  setting: (): PartnerBookingKey => [PARTNER_BOOKING_KEY_ROOT, 'setting'],
};

/** 부킹 관리 키면 참. 처리한 뒤 목록과 상세를 모두 다시 읽는다. */
export function isPartnerBookingKey(key: unknown): boolean {
  return Array.isArray(key) && key[0] === PARTNER_BOOKING_KEY_ROOT;
}

/** 데이터를 바꾼 일. 저장에 성공한 뒤 이 값으로 다시 읽을 키를 고른다. */
export type PartnerBookingChange =
  /** 승인·반려·가부킹 취소·기한 변경·확정·확정 정보 수정·글자 칸 수정·확정 되돌리기. */
  | { type: 'BOOKINGS' }
  /** 기본 유지 기간 저장. */
  | { type: 'SETTING' }
  /** 계약 대상 등록·수정(확정 드로어의 등록 팝업 포함). */
  | { type: 'CONTRACT_TARGET' };

/**
 * 변경 하나 뒤에 다시 읽을 키를 고르는 함수. SWR `mutate(filter)`에 넘긴다.
 * - `BOOKINGS`: 부킹 목록과 상세. 설정과 계약 대상은 다시 읽지 않는다.
 * - `SETTING`: 설정만. 설정을 바꿔도 이미 있는 부킹은 그대로라 목록과 상세는 다시 읽지 않는다.
 * - `CONTRACT_TARGET`: 계약 대상 키 모두(`isContractTargetKey`)와 부킹 목록·상세(계약 대상 이름을 보여 준다). 설정은 다시 읽지 않는다.
 * 문자열, `null`, 빈 배열, 다른 화면의 키는 어느 변경에도 고르지 않는다.
 */
export function partnerBookingRevalidationFilter(change: PartnerBookingChange): (key: unknown) => boolean {
  const isSetting = (key: unknown) => isPartnerBookingKey(key) && (key as PartnerBookingKey)[1] === 'setting';
  const isBooking = (key: unknown) => isPartnerBookingKey(key) && !isSetting(key);
  switch (change.type) {
    case 'BOOKINGS':
      return isBooking;
    case 'SETTING':
      return isSetting;
    case 'CONTRACT_TARGET':
      return (key) => isBooking(key) || isContractTargetKey(key);
  }
}
