import type { BookingStatus, PartnerBookingCreateInput, PartnerBookingCreateResponse } from '../api/partner-model';
import type { StopSelection } from './selection';
import { notImplemented } from '../not-implemented';

export const ADVERTISER_NAME_MAX_LENGTH = 100;
export const BOOKING_MEMO_MAX_LENGTH = 500;

export interface BookingFormValues {
  /** 검색한 희망 시작일(`YYYY-MM-DD`). 신청서에서는 고치지 못한다. */
  startDate: string;
  advertiserName: string;
  memo: string;
}

export type BookingFormErrors = Partial<Record<keyof BookingFormValues, string>>;

/**
 * 칸별 오류. 문제가 없으면 `{}`. `startDate`는 달력에 있는 날짜이고 `today` 이상이어야 한다(오늘은 된다).
 * 광고주는 앞뒤 공백을 뺀 길이로 100자까지(101자 오류), 메모는 500자까지(501자 오류). 둘 다 비워도 된다.
 */
export function validateBookingForm(values: BookingFormValues, today: string): BookingFormErrors {
  return notImplemented(values, today);
}

/** 요청 본문. 정류장은 고른 순서, 글자는 앞뒤 공백을 뺀다. 비었거나 공백뿐인 광고주·메모는 칸을 만들지 않는다. */
export function toBookingRequest(selection: StopSelection, values: BookingFormValues): PartnerBookingCreateInput {
  return notImplemented(selection, values);
}

export interface BookingResultRow {
  stopId: string;
  stopName: string;
  success: boolean;
  /** 성공이면 `null`, 실패면 이유(`bookingErrorMessage`). */
  message: string | null;
  /** `R0014`일 때만 참. */
  retryable: boolean;
}

/** 정류장별 결과. 순서는 응답을 따른다. 선택에 없는 정류장이 오면 이름 자리에 `stopId`를 쓴다. */
export function bookingResultRows(selection: StopSelection, response: PartnerBookingCreateResponse): BookingResultRow[] {
  return notImplemented(selection, response);
}

/** 파트너가 취소할 수 있는 상태. `PENDING`만 참이다. */
export function canCancelBooking(status: BookingStatus): boolean {
  return notImplemented(status);
}
