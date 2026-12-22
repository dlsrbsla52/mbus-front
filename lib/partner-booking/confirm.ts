import type {
  BookingConfirmInput,
  BookingConfirmResponse,
  BookingConfirmUpdateInput,
  ConfirmNotesInput,
} from '../api/booking-confirm-model';
import type { AdminBookingConfirmation, AdminPartnerBooking } from '../api/partner-model';
import type { PaymentPlan } from '../api/sales-model';
import { notImplemented } from '../not-implemented';
import type { ApprovalFailureRow } from './approval';

// 설계 변경 2(확정 단계): 관리자가 계약 직전에 가부킹 완료를 확정한다. 확정 드로어와 확정 정보 수정, 글자 칸 수정의 규칙이다.
// 요청 전체가 거절된 오류(`R0018`·`R0019`)를 계약 대상 칸에 잇는 것은 `approvalFieldError`(`./approval.ts`)를 그대로 쓴다.

/** 확정(`CONFIRM`)과 확정 정보 수정(`UPDATE`). 수정은 글자 칸을 보내지 않는다(글자 칸은 `confirm-notes`로 따로 고친다). */
export type ConfirmMode = 'CONFIRM' | 'UPDATE';

export const CONFIRM_NOTE_MAX_LENGTH = 500;

/** 확정 줄의 글자 칸 넷: 시안, 관리보고일자, 교체, 비고. 비울 수 있고 나중에 채운다. */
export const CONFIRM_NOTE_FIELDS = ['creativeNote', 'reportNote', 'replacementNote', 'note'] as const;
export type ConfirmNoteField = (typeof CONFIRM_NOTE_FIELDS)[number];

/** 글자 칸 넷의 칸 값. */
export type ConfirmNotesValues = Record<ConfirmNoteField, string>;

/**
 * 확정 드로어의 부킹 한 건. 단가와 지역은 미리 확인 응답으로 채우고 사람이 고칠 수 있다.
 * `unitPriceEdited`·`regionEdited`는 사람이 그 칸을 고쳤는지다. 화면이 칸을 고칠 때 켠다. **사람이 바꾼 값만 보낸다.**
 */
export interface ConfirmItemValues extends ConfirmNotesValues {
  bookingId: string;
  /** 단가 칸의 글자(원). */
  unitPrice: string;
  unitPriceEdited: boolean;
  regionName: string;
  regionEdited: boolean;
}

/** 확정 드로어의 폼. 날짜는 `YYYY-MM-DD`이고 종료일도 포함한다. */
export interface ConfirmFormValues {
  bookingDate: string;
  contractStartDate: string;
  contractEndDate: string;
  /** 납부 방식. 고르지 않았으면 `''`. */
  paymentType: PaymentPlan | '';
  /** 고른 계약 대상. 고르지 않았으면 `''`. */
  contractTargetId: string;
  /** 부킹마다 하나. 순서가 요청의 `bookingIds` 순서다. */
  items: ConfirmItemValues[];
}

export type ConfirmField = Exclude<keyof ConfirmFormValues, 'items'>;
export type ConfirmItemField = 'unitPrice' | 'regionName' | ConfirmNoteField;

/** 칸별 오류. 문제가 없으면 `{}`. 건별 오류가 있을 때만 `items`가 있고, 그 안에는 오류가 있는 부킹만 `bookingId`로 들어간다. */
export type ConfirmFormErrors = Partial<Record<ConfirmField, string>> & {
  items?: Record<string, Partial<Record<ConfirmItemField, string>>>;
};

/**
 * 시작일과 계약 개월 수로 정한 기간의 마지막 날(`YYYY-MM-DD`, 그날 포함).
 * 기간의 끝은 `시작일.plusMonths(개월 수)`(달의 날이 없으면 그 달 말일)이고 그날은 들지 않으므로 그 전날이다.
 * 예: `2030-07-01`에 6개월이면 `2030-12-31`, `2030-01-31`에 1개월이면 끝이 `2030-02-28`이라 `2030-02-27`.
 * 시작일이 달력에 없는 날짜이거나 개월 수가 1 이상의 정수가 아니면 `''`.
 */
export function contractLastDay(startDate: string, contractMonths: number): string {
  return notImplemented(startDate, contractMonths);
}

/**
 * 시작일 칸의 처음 값. 부킹의 희망 시작일이 모두 같으면 그 날(지난 날이어도 된다), 하나라도 다르거나 부킹이 없으면 `''`(관리자가 고른다).
 */
export function defaultConfirmStartDate(bookings: readonly Pick<AdminPartnerBooking, 'desiredStartDate'>[]): string {
  return notImplemented(bookings);
}

/**
 * 종료일 칸의 처음 값. 부킹의 계약 개월 수가 모두 같으면 `contractLastDay(startDate, 개월 수)`, 다르거나 개월 수가 없는 부킹이 있거나
 * 부킹이 없거나 시작일이 날짜가 아니면 `''`. 무료로 더 주는 달은 넣지 않는다(관리자가 고친다).
 */
export function defaultConfirmEndDate(
  startDate: string,
  bookings: readonly Pick<AdminPartnerBooking, 'contractMonths'>[],
): string {
  return notImplemented(startDate, bookings);
}

/**
 * 계약 대상 검색 칸의 처음 값. 신청한 병원명(`advertiserName`)을 앞뒤 공백을 빼고 견주어 모두 같으면 그 이름(공백을 뺀 값),
 * 하나라도 다르거나 부킹이 없으면 `''`.
 */
export function confirmTargetKeyword(bookings: readonly Pick<AdminPartnerBooking, 'advertiserName'>[]): string {
  return notImplemented(bookings);
}

/**
 * 확정 드로어의 처음 값. 부킹일·납부 방식·계약 대상은 `''`, 시작일은 `defaultConfirmStartDate`, 종료일은 그 시작일로 `defaultConfirmEndDate`.
 * `items`는 부킹마다 받은 순서대로 하나이고, 단가·지역·글자 칸은 `''`, 고친 표시는 거짓이다(단가와 지역은 미리 확인으로 채운다).
 */
export function initialConfirmForm(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId' | 'desiredStartDate' | 'contractMonths'>[],
): ConfirmFormValues {
  return notImplemented(bookings);
}

/**
 * 확정 정보 수정 드로어의 처음 값. 고른 확정 부킹의 `confirmation`에서 읽는다.
 * - 부킹일, 시작일, 종료일, 납부 방식, 계약 대상 ID는 모든 부킹의 값이 같으면 그 값, 다르거나 `confirmation`이 없는 부킹이 있으면 `''`.
 * - `items`는 부킹마다 받은 순서대로 하나이고, 단가는 그 부킹의 `confirmation.unitPrice`를 글자로(없으면 `''`), 지역은
 *   `confirmation.regionName`(없으면 `''`), 고친 표시는 거짓이다. 글자 칸은 보내지 않으므로 `''`이다.
 */
export function initialConfirmUpdateForm(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId' | 'confirmation'>[],
): ConfirmFormValues {
  return notImplemented(bookings);
}

/**
 * 미리 확인 응답의 건별 값으로 단가와 지역 칸을 채운다. 응답에 그 부킹이 있을 때만 채운다.
 * - 사람이 고친 칸(`unitPriceEdited`, `regionEdited`)은 덮지 않는다.
 * - 고치지 않은 단가 칸은 응답의 `unitPrice`를 글자로(`1000000`), 없으면 `''`. 지역 칸은 응답의 `regionName`, 없으면 `''`.
 * 글자 칸과 고친 표시, 순서는 그대로 둔다. 받은 목록과 그 안의 값은 바꾸지 않는다.
 */
export function fillConfirmItems(
  items: readonly ConfirmItemValues[],
  response: Pick<BookingConfirmResponse, 'items'>,
): ConfirmItemValues[] {
  return notImplemented(items, response);
}

/**
 * 칸별 오류. 문제가 없으면 `{}`.
 * - `bookingDate`: 달력에 있는 날짜. 아무 날짜나 된다.
 * - `contractStartDate`: 달력에 있는 날짜. 오늘보다 앞이어도 된다(이미 송출을 시작한 경우).
 * - `contractEndDate`: 달력에 있는 날짜이고 시작일과 같거나 뒤. 시작일이 날짜가 아니면 종료일은 날짜인지만 본다.
 * - `paymentType`: `MONTHLY`나 `LUMP_SUM`.
 * - `contractTargetId`: 비었거나 공백뿐이면 오류.
 * - 건별 `unitPrice`: 사람이 고쳤고 비어 있지 않을 때만 본다. `parseWonAmount`(`lib/won-amount.ts`)를 통과해야 한다(0보다 큰 정수 원).
 *   고치지 않은 칸과 고쳤지만 비운 칸(자동 값을 쓴다)은 보지 않는다.
 * - 건별 글자 칸: 확정(`CONFIRM`)이면 앞뒤 공백을 뺀 500자까지(501자 오류). 수정(`UPDATE`)이면 보지 않는다.
 * - 건별 지역은 보지 않는다.
 */
export function validateConfirmForm(mode: ConfirmMode, values: ConfirmFormValues): ConfirmFormErrors {
  return notImplemented(mode, values);
}

/**
 * 확정과 미리 확인의 요청 본문. `bookingIds`는 `items`의 순서, 날짜·납부 방식·계약 대상은 받은 그대로다(날짜는 서비스가 `toApiLocalDate`를 거친다).
 * `items`는 부킹마다 하나이고 같은 순서다. 건마다:
 * - `unitPrice`: 사람이 고쳤고(`unitPriceEdited`) 비어 있지 않을 때만 숫자로 넣는다. 아니면 칸이 없다(서버가 자동 값을 쓴다).
 * - `regionName`: 사람이 고쳤고 앞뒤 공백을 뺀 값이 비어 있지 않을 때만 그 값을 넣는다.
 * - 글자 칸 넷: 앞뒤 공백을 빼고, 비었거나 공백뿐이면 칸을 만들지 않는다.
 * 납부 방식이 비었거나, 고친 단가가 `parseWonAmount`를 통과하지 않으면 던진다(검사를 거치지 않은 값을 보내지 않게). 받은 값은 바꾸지 않는다.
 */
export function toConfirmRequest(values: ConfirmFormValues): BookingConfirmInput {
  return notImplemented(values);
}

/** 확정 정보 수정의 요청 본문. 규칙은 `toConfirmRequest`와 같고 건마다 글자 칸은 늘 만들지 않는다. */
export function toConfirmUpdateRequest(values: ConfirmFormValues): BookingConfirmUpdateInput {
  return notImplemented(values);
}

/**
 * 확인에 쓴 요청과 지금 입력으로 만든 요청이 같은지. 확인한 입력과 지금 입력이 다르면 다시 확인받는다.
 * 부킹(`bookingIds`)은 순서와 상관없이 같은 것들이어야 하고, 계약 대상·부킹일·시작일·종료일·납부 방식이 모두 같아야 한다.
 * 건별 값은 `bookingId`로 짝지어(순서 무관) 단가, 지역, 글자 칸 넷이 모두 같아야 한다. 칸이 없는 것과 있는 것은 다르다.
 * 확정 요청끼리, 수정 요청끼리 견준다. 받은 값은 바꾸지 않는다.
 */
export function sameConfirmRequest(
  checked: BookingConfirmInput | BookingConfirmUpdateInput,
  current: BookingConfirmInput | BookingConfirmUpdateInput,
): boolean {
  return notImplemented(checked, current);
}

/**
 * "확정 정보 수정"으로 함께 열 부킹. 같은 확정 그룹의 확정을 다시 읽은 목록에 이 부킹이 있으면 그 목록을 그대로(새 배열로),
 * 없으면 `null`을 준다. 없으면 그사이 이 부킹의 확정 정보나 상태가 바뀐 것이라 상세를 다시 읽고 안내한다.
 */
export function confirmUpdateGroup(bookingId: string, group: readonly AdminPartnerBooking[]): AdminPartnerBooking[] | null {
  return notImplemented(bookingId, group);
}

/**
 * 걸린 부킹을 응답 순서대로 보여 줄 줄. 규칙은 설계 변경 1의 `approvalFailureRows`와 같다: 정류장 이름은 응답의 `stopName`,
 * 없으면 보낸 부킹의 이름, 그것도 없으면 `bookingId`. 문구는 `bookingErrorMessage`라 회원 예약용 문구(`R0006` 등)는 부킹용으로 바뀌고
 * 나머지는 서버 메시지를 쓰며, 서버 메시지가 비었어도 이유 자리는 비지 않는다. 겹친 계약은 받은 순서대로 둔다.
 */
export function confirmFailureRows(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId' | 'stopName'>[],
  response: Pick<BookingConfirmResponse, 'failures'>,
): ApprovalFailureRow[] {
  return notImplemented(bookings, response);
}

// ── 글자 칸 수정(`PUT .../{bookingId}/confirm-notes`)

/** 글자 칸 수정 폼의 처음 값. 확정 정보의 값을 그대로, 없는 칸은 `''`. `confirmation`이 없으면 모두 `''`. */
export function confirmNotesFormValues(
  confirmation: Pick<AdminBookingConfirmation, ConfirmNoteField> | undefined,
): ConfirmNotesValues {
  return notImplemented(confirmation);
}

/** 글자 칸 넷의 오류. 문제가 없으면 `{}`. 앞뒤 공백을 뺀 길이로 500자까지(501자 오류), 비워도 된다. */
export function validateConfirmNotes(values: ConfirmNotesValues): Partial<Record<ConfirmNoteField, string>> {
  return notImplemented(values);
}

/**
 * 글자 칸 수정의 요청 본문. 네 칸을 모두 보내 바꾸는 API라 빠진 칸은 서버가 비운다.
 * 앞뒤 공백을 빼고, 비었거나 공백뿐인 칸은 만들지 않는다(그 칸을 비운다). 받은 값은 바꾸지 않는다.
 */
export function toConfirmNotesRequest(values: ConfirmNotesValues): ConfirmNotesInput {
  return notImplemented(values);
}
