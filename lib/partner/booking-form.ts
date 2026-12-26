import type {
  BookingStatus,
  PartnerBookingCreateInput,
  PartnerBookingCreateResponse,
  PartnerContact,
} from '../api/partner-model';
import { isValidLocalDate } from '../api/date-serializer';
import { bookingErrorMessage } from './messages';
import { isRetryableBookingError, type StopSelection } from './selection';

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

/** 신청 팝업의 폼(설계 변경 2). 병원명(`advertiserName`), 계약 개월 수, 담당자 셋이 필수다. */
export interface BookingFormValues {
  /** 정류장을 찾은 희망 시작일(`YYYY-MM-DD`). 신청서에서는 고치지 못한다. */
  startDate: string;
  /** 병원명. */
  advertiserName: string;
  memo: string;
  /** 계약 개월 수 칸의 글자. */
  contractMonths: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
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
  const advertiserName = values.advertiserName.trim();
  if (!advertiserName) errors.advertiserName = '병원명을 입력하세요.';
  else if (advertiserName.length > ADVERTISER_NAME_MAX_LENGTH) {
    errors.advertiserName = `병원명은 ${ADVERTISER_NAME_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  if (parseContractMonths(values.contractMonths ?? '') === null) {
    errors.contractMonths = `계약 개월 수는 ${MIN_CONTRACT_MONTHS}~${MAX_CONTRACT_MONTHS}개월로 입력하세요.`;
  }
  const contactName = (values.contactName ?? '').trim();
  if (!contactName) errors.contactName = '담당자명을 입력하세요.';
  else if (contactName.length > CONTACT_NAME_MAX_LENGTH) errors.contactName = `담당자명은 ${CONTACT_NAME_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  if (!CONTACT_PHONE_PATTERN.test((values.contactPhone ?? '').trim())) {
    errors.contactPhone = `연락처는 숫자와 하이픈으로 ${CONTACT_PHONE_MIN_LENGTH}~${CONTACT_PHONE_MAX_LENGTH}자를 입력하세요.`;
  }
  const contactEmail = (values.contactEmail ?? '').trim();
  if (!EMAIL_PATTERN.test(contactEmail)) errors.contactEmail = '메일 주소를 형식에 맞게 입력하세요.';
  else if (contactEmail.length > CONTACT_EMAIL_MAX_LENGTH) errors.contactEmail = `메일은 ${CONTACT_EMAIL_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  if (values.memo.trim().length > BOOKING_MEMO_MAX_LENGTH) {
    errors.memo = `메모는 ${BOOKING_MEMO_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  return errors;
}

/** 숫자와 하이픈만, 숫자가 하나 이상. 서버의 `^(?=.*[0-9])[0-9-]{9,20}$`와 같다. */
const CONTACT_PHONE_PATTERN = new RegExp(`^(?=.*\\d)[\\d-]{${CONTACT_PHONE_MIN_LENGTH},${CONTACT_PHONE_MAX_LENGTH}}$`);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 요청 본문. 정류장은 고른 순서, 글자는 앞뒤 공백을 뺀다. 병원명·담당자 셋은 늘 넣고, 개월 수는 숫자로 넣는다.
 * `stopMonths`는 정류장마다 따로 적은 개월 수(글자)다. 공통 개월 수와 다른 정류장만 `stopContractMonths`에 담고, 없으면 칸을 만들지 않는다.
 * 비었거나 공백뿐인 메모는 칸을 만들지 않는다. 개월 수가 `parseContractMonths`를 통과하지 않으면 던진다. 받은 값은 바꾸지 않는다.
 */
export function toBookingRequest(
  selection: StopSelection,
  values: BookingFormValues,
  stopMonths: StopMonths = new Map(),
): PartnerBookingCreateInput {
  const contractMonths = parseContractMonths(values.contractMonths);
  if (contractMonths === null) throw new Error('계약 개월 수가 맞지 않습니다.');
  const stopContractMonths: Record<string, number> = {};
  for (const stopId of selection.keys()) {
    const months = parseContractMonths(stopMonths.get(stopId) ?? values.contractMonths);
    if (months === null) throw new Error('정류장의 계약 개월 수가 맞지 않습니다.');
    if (months !== contractMonths) stopContractMonths[stopId] = months;
  }
  const memo = values.memo.trim();
  return {
    stopIds: [...selection.keys()],
    desiredStartDate: values.startDate,
    advertiserName: values.advertiserName.trim(),
    contractMonths,
    ...(Object.keys(stopContractMonths).length > 0 ? { stopContractMonths } : {}),
    contactName: values.contactName.trim(),
    contactPhone: values.contactPhone.trim(),
    contactEmail: values.contactEmail.trim(),
    ...(memo ? { memo } : {}),
  };
}

/** 정류장마다 따로 적은 계약 개월 수 칸의 글자. 키는 `stopId`이고, 적지 않은 정류장은 없다(공통 개월 수를 쓴다). */
export type StopMonths = ReadonlyMap<string, string>;

/** 개월 수가 1~60이 아닌 고른 정류장(`stopId`). 따로 적지 않은 정류장은 공통 개월 수로 본다. 선택에서 뺀 정류장은 보지 않는다. */
export function stopsWithInvalidMonths(selection: StopSelection, commonMonths: string, stopMonths: StopMonths): string[] {
  return [...selection.keys()].filter((stopId) => parseContractMonths(stopMonths.get(stopId) ?? commonMonths) === null);
}

/** 요청에 넣을 공통 개월 수. 비워 두고 정류장마다 따로 적었으면 첫 정류장의 값을 쓴다. */
export function commonMonthsOf(selection: StopSelection, commonMonths: string, stopMonths: StopMonths): string {
  if (commonMonths.trim()) return commonMonths;
  const [first] = selection.keys();
  return (first === undefined ? undefined : stopMonths.get(first)) ?? commonMonths;
}

/**
 * 계약 개월 수 칸의 글자를 숫자로 읽는다. 앞뒤 공백을 뺀 값이 숫자로만 된 정수이고 1~60이면 그 수, 아니면 `null`.
 * 빈 값, 0, 61, 소수(`1.5`), 음수, 부호(`+6`), 글자는 `null`. 정류장 찾기의 개월 수 칸과 신청 폼이 함께 쓴다.
 */
export function parseContractMonths(text: string): number | null {
  const value = text.trim();
  if (!/^\d{1,2}$/.test(value)) return null;
  const months = Number(value);
  return months >= MIN_CONTRACT_MONTHS && months <= MAX_CONTRACT_MONTHS ? months : null;
}

/**
 * 신청 팝업의 정류장 확인 칸. 앞뒤 공백을 뺀 값이 숫자로만 된 9자리(정류장 ID)나 4·5자리(정류장 번호)면 그 값, 아니면 `null`.
 * 4자리 번호를 5자리로 채우는 것은 서버가 한다(받은 글자 그대로 보낸다). 하이픈, 공백이 낀 값, 그 밖의 자릿수는 `null`.
 */
export function normalizeStopCode(text: string): string | null {
  const value = text.trim();
  return /^(\d{9}|\d{4,5})$/.test(value) ? value : null;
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
  if (!lastContact) return values;
  const next = { ...values };
  for (const field of CONTACT_FIELDS) {
    if (!edited.has(field)) next[field] = lastContact[field] as T[ContactField];
  }
  return next;
}

const CONTACT_FIELDS: readonly ContactField[] = ['contactName', 'contactPhone', 'contactEmail'];

export interface BookingResultRow {
  stopId: string;
  stopName: string;
  success: boolean;
  /** 성공이면 `null`, 실패면 이유(`bookingErrorMessage`). */
  message: string | null;
  /** 다시 신청할 수 있는 이유(`isRetryableBookingError`)로 실패했을 때만 참. */
  retryable: boolean;
}

/** 정류장별 결과. 순서는 응답을 따른다. 선택에 없는 정류장이 오면 이름 자리에 `stopId`를 쓴다. */
export function bookingResultRows(selection: StopSelection, response: PartnerBookingCreateResponse): BookingResultRow[] {
  return response.results.map(({ stopId, success, errorCode, message }) => ({
    stopId,
    stopName: selection.get(stopId)?.stopName ?? stopId,
    success,
    message: success ? null : bookingErrorMessage(errorCode, message, BOOKING_FAILED_FALLBACK),
    retryable: !success && isRetryableBookingError(errorCode),
  }));
}

/** 파트너가 취소할 수 있는 상태. `PENDING`만 참이다. */
export function canCancelBooking(status: BookingStatus): boolean {
  return status === 'PENDING';
}
