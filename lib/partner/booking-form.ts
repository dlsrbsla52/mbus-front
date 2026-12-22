import type {
  BookingStatus,
  PartnerBookingCreateInput,
  PartnerBookingCreateResponse,
  PartnerContact,
} from '../api/partner-model';
import { isValidLocalDate } from '../api/date-serializer';
import { RESULT_CODES } from '../api/result-codes';
import { notImplemented } from '../not-implemented';
import { bookingErrorMessage } from './messages';
import type { StopSelection } from './selection';

export const ADVERTISER_NAME_MAX_LENGTH = 100;
export const BOOKING_MEMO_MAX_LENGTH = 500;

/** 계약 개월 수. 서버도 1~60만 받는다. */
export const MIN_CONTRACT_MONTHS = 1;
export const MAX_CONTRACT_MONTHS = 60;

/** 담당자. 연락처는 숫자와 하이픈 9~20자, 메일은 100자까지다. */
export const CONTACT_NAME_MAX_LENGTH = 50;
export const CONTACT_PHONE_MIN_LENGTH = 9;
export const CONTACT_PHONE_MAX_LENGTH = 20;
export const CONTACT_EMAIL_MAX_LENGTH = 100;

/** 실패했는데 서버 문구가 없을 때 이유 칸에 쓰는 문구. */
const BOOKING_FAILED_FALLBACK = '부킹하지 못했습니다.';

/**
 * 신청 팝업의 폼(설계 변경 2). 병원명(`advertiserName`), 계약 개월 수, 담당자 셋이 필수다.
 * 개월 수와 담당자 칸은 화면이 아직 넘기지 않아 선택으로 두었다. 없으면 `''`로 보고 검사한다. 화면을 바꾸면 필수로 바꾼다.
 */
export interface BookingFormValues {
  /** 검색한 희망 시작일(`YYYY-MM-DD`). 신청서에서는 고치지 못한다. */
  startDate: string;
  /** 병원명. */
  advertiserName: string;
  memo: string;
  /** 계약 개월 수 칸의 글자. */
  contractMonths?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
}

export type BookingFormErrors = Partial<Record<keyof BookingFormValues, string>>;

/**
 * 칸별 오류. 문제가 없으면 `{}`. 글자 칸은 앞뒤 공백을 빼고 본다.
 * - `startDate`: 달력에 있는 날짜이고 `today` 이상(오늘은 된다).
 * - `advertiserName`(병원명): 1~100자. 비었거나 공백뿐이면 오류(설계 변경 2부터 필수).
 * - `contractMonths`: `parseContractMonths`를 통과해야 한다(1~60의 정수).
 * - `contactName`: 1~50자.
 * - `contactPhone`: 숫자와 하이픈만으로 9~20자이고 숫자가 하나 이상 있어야 한다(하이픈만이면 오류). 공백, 괄호, `+`는 오류다.
 * - `contactEmail`: 메일 형식(`이름@도메인.최상위`)이고 100자까지.
 * - `memo`: 비워도 되고 500자까지(501자 오류).
 */
export function validateBookingForm(values: BookingFormValues, today: string): BookingFormErrors {
  const errors: BookingFormErrors = {};
  if (!isValidLocalDate(values.startDate)) errors.startDate = '희망 시작일을 날짜로 고르세요.';
  else if (values.startDate < today) errors.startDate = '희망 시작일은 오늘부터 고를 수 있습니다.';
  if (values.advertiserName.trim().length > ADVERTISER_NAME_MAX_LENGTH) {
    errors.advertiserName = `광고주는 ${ADVERTISER_NAME_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  if (values.memo.trim().length > BOOKING_MEMO_MAX_LENGTH) {
    errors.memo = `메모는 ${BOOKING_MEMO_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  return errors;
}

/**
 * 요청 본문. 정류장은 고른 순서, 글자는 앞뒤 공백을 뺀다. 병원명·담당자 셋은 늘 넣고, 개월 수는 숫자로 넣는다.
 * 비었거나 공백뿐인 메모는 칸을 만들지 않는다. 개월 수가 `parseContractMonths`를 통과하지 않으면 던진다. 받은 값은 바꾸지 않는다.
 * (설계 변경 2에서 요청 모양이 바뀌어 기존 본문을 비웠다.)
 */
export function toBookingRequest(selection: StopSelection, values: BookingFormValues): PartnerBookingCreateInput {
  return notImplemented(selection, values);
}

/**
 * 계약 개월 수 칸의 글자를 숫자로 읽는다. 앞뒤 공백을 뺀 값이 숫자로만 된 정수이고 1~60이면 그 수, 아니면 `null`.
 * 빈 값, 0, 61, 소수(`1.5`), 음수, 부호(`+6`), 글자는 `null`. 정류장 찾기의 개월 수 칸과 신청 폼이 함께 쓴다.
 */
export function parseContractMonths(text: string): number | null {
  return notImplemented(text);
}

/**
 * 신청 팝업의 정류장 확인 칸. 앞뒤 공백을 뺀 값이 숫자로만 된 9자리(정류장 ID)나 4·5자리(정류장 번호)면 그 값, 아니면 `null`.
 * 4자리 번호를 5자리로 채우는 것은 서버가 한다(받은 글자 그대로 보낸다). 하이픈, 공백이 낀 값, 그 밖의 자릿수는 `null`.
 */
export function normalizeStopCode(text: string): string | null {
  return notImplemented(text);
}

export type ContactField = keyof PartnerContact;

/**
 * 내 정보의 `lastContact`(내가 마지막 신청에 쓴 담당자)로 담당자 칸을 채운다. 사람이 고친 칸(`edited`)은 덮지 않는다.
 * 고치지 않은 칸은 `lastContact`의 값으로 바꾼다. `lastContact`가 없으면 받은 값을 그대로(같은 객체) 돌려준다.
 * 다른 칸(병원명, 메모 등)은 그대로 둔다. 받은 값은 바꾸지 않는다.
 */
export function fillLastContact<T extends Partial<Record<ContactField, string>>>(
  values: T,
  lastContact: PartnerContact | undefined,
  edited: ReadonlySet<ContactField>,
): T {
  return notImplemented(values, lastContact, edited);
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
  return response.results.map(({ stopId, success, errorCode, message }) => ({
    stopId,
    stopName: selection.get(stopId)?.stopName ?? stopId,
    success,
    message: success ? null : bookingErrorMessage(errorCode, message, BOOKING_FAILED_FALLBACK),
    retryable: !success && errorCode === RESULT_CODES.RESERVATION_IN_PROGRESS,
  }));
}

/** 파트너가 취소할 수 있는 상태. `PENDING`만 참이다. */
export function canCancelBooking(status: BookingStatus): boolean {
  return status === 'PENDING';
}
