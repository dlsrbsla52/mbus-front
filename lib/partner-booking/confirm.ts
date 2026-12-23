import type {
  BookingConfirmInput,
  BookingConfirmItem,
  BookingConfirmResponse,
  BookingConfirmUpdateInput,
  BookingConfirmUpdateItemInput,
  ConfirmNotesInput,
} from '../api/booking-confirm-model';
import type { AdminBookingConfirmation, AdminPartnerBooking, UnitPriceSource } from '../api/partner-model';
import { isValidLocalDate } from '../api/date-serializer';
import { RESULT_CODES, resultCodeOf } from '../api/result-codes';
import type { PaymentPlan } from '../api/sales-model';
import { bookingErrorMessage } from '../partner/messages';
import { parseWonAmount } from '../won-amount';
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
  if (!isValidLocalDate(startDate) || !Number.isInteger(contractMonths) || contractMonths < 1) return '';
  const [year, month, day] = startDate.split('-').map(Number);
  const monthIndex = month - 1 + contractMonths;
  const lastDayOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const end = new Date(Date.UTC(year, monthIndex, Math.min(day, lastDayOfMonth) - 1));
  return end.toISOString().slice(0, 10);
}

/**
 * 시작일 칸의 처음 값. 부킹의 희망 시작일이 모두 같으면 그 날(지난 날이어도 된다), 하나라도 다르거나 부킹이 없으면 `''`(관리자가 고른다).
 */
export function defaultConfirmStartDate(bookings: readonly Pick<AdminPartnerBooking, 'desiredStartDate'>[]): string {
  return onlyValue(bookings.map(({ desiredStartDate }) => desiredStartDate)) ?? '';
}

/**
 * 종료일 칸의 처음 값. 부킹의 계약 개월 수가 모두 같으면 `contractLastDay(startDate, 개월 수)`, 다르거나 개월 수가 없는 부킹이 있거나
 * 부킹이 없거나 시작일이 날짜가 아니면 `''`. 무료로 더 주는 달은 넣지 않는다(관리자가 고친다).
 */
export function defaultConfirmEndDate(
  startDate: string,
  bookings: readonly Pick<AdminPartnerBooking, 'contractMonths'>[],
): string {
  const months = onlyValue(bookings.map(({ contractMonths }) => contractMonths));
  return months === undefined ? '' : contractLastDay(startDate, months);
}

/**
 * 계약 대상 검색 칸의 처음 값. 신청한 병원명(`advertiserName`)을 앞뒤 공백을 빼고 견주어 모두 같으면 그 이름(공백을 뺀 값),
 * 하나라도 다르거나 부킹이 없으면 `''`.
 */
export function confirmTargetKeyword(bookings: readonly Pick<AdminPartnerBooking, 'advertiserName'>[]): string {
  return onlyValue(bookings.map(({ advertiserName }) => advertiserName.trim())) ?? '';
}

/**
 * 확정 드로어의 처음 값. 부킹일·납부 방식·계약 대상은 `''`, 시작일은 `defaultConfirmStartDate`, 종료일은 그 시작일로 `defaultConfirmEndDate`.
 * `items`는 부킹마다 받은 순서대로 하나이고, 단가·지역·글자 칸은 `''`, 고친 표시는 거짓이다(단가와 지역은 미리 확인으로 채운다).
 */
export function initialConfirmForm(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId' | 'desiredStartDate' | 'contractMonths'>[],
): ConfirmFormValues {
  const contractStartDate = defaultConfirmStartDate(bookings);
  return {
    bookingDate: '',
    contractStartDate,
    contractEndDate: defaultConfirmEndDate(contractStartDate, bookings),
    paymentType: '',
    contractTargetId: '',
    items: bookings.map(({ bookingId }) => emptyItem(bookingId)),
  };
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
  const common = <K extends 'bookingDate' | 'contractStartDate' | 'contractEndDate' | 'paymentType' | 'contractTargetId'>(key: K) =>
    onlyValue(bookings.map(({ confirmation }) => confirmation?.[key])) ?? '';
  return {
    bookingDate: common('bookingDate'),
    contractStartDate: common('contractStartDate'),
    contractEndDate: common('contractEndDate'),
    paymentType: common('paymentType'),
    contractTargetId: common('contractTargetId'),
    items: bookings.map(({ bookingId, confirmation }) => ({
      ...emptyItem(bookingId),
      unitPrice: confirmation ? String(confirmation.unitPrice) : '',
      regionName: confirmation?.regionName ?? '',
    })),
  };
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
  const checked = new Map(response.items.map((item) => [item.bookingId, item]));
  return items.map((item) => {
    const found = checked.get(item.bookingId);
    if (!found) return { ...item };
    return {
      ...item,
      unitPrice: item.unitPriceEdited ? item.unitPrice : found.unitPrice === undefined ? '' : String(found.unitPrice),
      regionName: item.regionEdited ? item.regionName : (found.regionName ?? ''),
    };
  });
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
  const errors: ConfirmFormErrors = {};
  if (!isValidLocalDate(values.bookingDate)) errors.bookingDate = '부킹일을 고르세요.';
  const startValid = isValidLocalDate(values.contractStartDate);
  if (!startValid) errors.contractStartDate = '광고 시작일을 고르세요.';
  if (!isValidLocalDate(values.contractEndDate)) errors.contractEndDate = '광고 종료일을 고르세요.';
  else if (startValid && values.contractEndDate < values.contractStartDate) {
    errors.contractEndDate = '광고 종료일은 시작일과 같거나 뒤여야 합니다.';
  }
  if (!isPaymentPlan(values.paymentType)) errors.paymentType = '납부 방식을 고르세요.';
  if (!values.contractTargetId.trim()) errors.contractTargetId = '계약 대상을 고르세요.';
  const items: NonNullable<ConfirmFormErrors['items']> = {};
  for (const item of values.items) {
    const itemErrors: Partial<Record<ConfirmItemField, string>> = {};
    if (item.unitPriceEdited && item.unitPrice.trim() && parseWonAmount(item.unitPrice) === null) {
      itemErrors.unitPrice = '단가는 0보다 큰 원 단위 숫자로 입력하세요.';
    }
    if (mode === 'CONFIRM') Object.assign(itemErrors, validateConfirmNotes(item));
    if (Object.keys(itemErrors).length > 0) items[item.bookingId] = itemErrors;
  }
  if (Object.keys(items).length > 0) errors.items = items;
  return errors;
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
  return { ...requestBase(values), items: values.items.map((item) => ({ ...itemOverrides(item), ...toConfirmNotesRequest(item) })) };
}

/** 확정 정보 수정의 요청 본문. 규칙은 `toConfirmRequest`와 같고 건마다 글자 칸은 늘 만들지 않는다. */
export function toConfirmUpdateRequest(values: ConfirmFormValues): BookingConfirmUpdateInput {
  return { ...requestBase(values), items: values.items.map(itemOverrides) };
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
  const ids = (request: BookingConfirmInput | BookingConfirmUpdateInput) => [...request.bookingIds].sort().join('\n');
  const itemsOf = (request: BookingConfirmInput | BookingConfirmUpdateInput) =>
    JSON.stringify(
      request.items
        .map((item): [string, unknown[]] => [item.bookingId, COMPARED_ITEM_FIELDS.map((field) => (item as Partial<Record<string, unknown>>)[field] ?? null)])
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  return (
    ids(checked) === ids(current) &&
    checked.contractTargetId === current.contractTargetId &&
    checked.bookingDate === current.bookingDate &&
    checked.contractStartDate === current.contractStartDate &&
    checked.contractEndDate === current.contractEndDate &&
    checked.paymentType === current.paymentType &&
    itemsOf(checked) === itemsOf(current)
  );
}

/**
 * "확정 정보 수정"으로 함께 열 부킹. 같은 확정 그룹의 확정을 다시 읽은 목록에 이 부킹이 있으면 그 목록을 그대로(새 배열로),
 * 없으면 `null`을 준다. 없으면 그사이 이 부킹의 확정 정보나 상태가 바뀐 것이라 상세를 다시 읽고 안내한다.
 */
export function confirmUpdateGroup(bookingId: string, group: readonly AdminPartnerBooking[]): AdminPartnerBooking[] | null {
  return group.some((booking) => booking.bookingId === bookingId) ? [...group] : null;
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
  const stopNames = new Map(bookings.map((booking) => [booking.bookingId, booking.stopName]));
  return response.failures.map(({ bookingId, stopName, errorCode, message, conflicts }) => ({
    bookingId,
    stopName: stopName ?? stopNames.get(bookingId) ?? bookingId,
    message: bookingErrorMessage(errorCode, message, FAILURE_FALLBACK[errorCode] ?? '확정할 수 없는 부킹입니다.'),
    conflicts,
  }));
}

// ── 글자 칸 수정(`PUT .../{bookingId}/confirm-notes`)

/** 글자 칸 수정 폼의 처음 값. 확정 정보의 값을 그대로, 없는 칸은 `''`. `confirmation`이 없으면 모두 `''`. */
export function confirmNotesFormValues(
  confirmation: Pick<AdminBookingConfirmation, ConfirmNoteField> | undefined,
): ConfirmNotesValues {
  return {
    creativeNote: confirmation?.creativeNote ?? '',
    reportNote: confirmation?.reportNote ?? '',
    replacementNote: confirmation?.replacementNote ?? '',
    note: confirmation?.note ?? '',
  };
}

/** 글자 칸 넷의 오류. 문제가 없으면 `{}`. 앞뒤 공백을 뺀 길이로 500자까지(501자 오류), 비워도 된다. */
export function validateConfirmNotes(values: ConfirmNotesValues): Partial<Record<ConfirmNoteField, string>> {
  const errors: Partial<Record<ConfirmNoteField, string>> = {};
  for (const field of CONFIRM_NOTE_FIELDS) {
    if (values[field].trim().length > CONFIRM_NOTE_MAX_LENGTH) errors[field] = `${CONFIRM_NOTE_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  return errors;
}

/**
 * 글자 칸 수정의 요청 본문. 네 칸을 모두 보내 바꾸는 API라 빠진 칸은 서버가 비운다.
 * 앞뒤 공백을 빼고, 비었거나 공백뿐인 칸은 만들지 않는다(그 칸을 비운다). 받은 값은 바꾸지 않는다.
 */
export function toConfirmNotesRequest(values: ConfirmNotesValues): ConfirmNotesInput {
  const request: ConfirmNotesInput = {};
  for (const field of CONFIRM_NOTE_FIELDS) {
    const value = values[field].trim();
    if (value) request[field] = value;
  }
  return request;
}

// ── 시작일을 바꿀 때의 종료일

/**
 * 확정 드로어에서 시작일을 바꿀 때의 종료일. 지금 종료일이 비었거나 앞 시작일과 계약 개월 수로 계산한 값(`defaultConfirmEndDate`)이면
 * 사람이 고치지 않은 것으로 보고 새 시작일로 다시 계산한다(개월 수가 서로 다르거나 없거나 새 시작일이 날짜가 아니면 `''`).
 * 그 밖의 값(사람이 고친 종료일)은 그대로 둔다.
 */
export function confirmEndDateAfterStartChange(
  previous: Pick<ConfirmFormValues, 'contractStartDate' | 'contractEndDate'>,
  nextStartDate: string,
  bookings: readonly Pick<AdminPartnerBooking, 'contractMonths'>[],
): string {
  const computed = defaultConfirmEndDate(previous.contractStartDate, bookings);
  const untouched = previous.contractEndDate === '' || previous.contractEndDate === computed;
  return untouched ? defaultConfirmEndDate(nextStartDate, bookings) : previous.contractEndDate;
}

/**
 * 종료일이 지금 시작일과 계약 개월 수로 계산한 값인지. 종료일 칸의 "계약 개월 수로 계산해 채웠습니다"는 이때만 보인다.
 * 종료일이 비었거나 계산할 수 없으면(개월 수가 서로 다르거나 없거나 시작일이 날짜가 아님) 거짓이다.
 */
export function isComputedConfirmEndDate(
  values: Pick<ConfirmFormValues, 'contractStartDate' | 'contractEndDate'>,
  bookings: readonly Pick<AdminPartnerBooking, 'contractMonths'>[],
): boolean {
  return values.contractEndDate !== '' && values.contractEndDate === defaultConfirmEndDate(values.contractStartDate, bookings);
}

// ── 지역

/**
 * 지역 칸의 안내. 사람이 넣었을 때만 있다. 확정은 정류장에 지역이 있으면 정류장 지역이 먼저라 그렇게 알리고,
 * 수정은 넣은 지역이 지금 지역을 덮으므로 "넣은 지역으로 바꿉니다"라고 알린다. 넣지 않았으면 `undefined`.
 */
export function confirmRegionHint(mode: ConfirmMode, regionEdited: boolean): string | undefined {
  if (!regionEdited) return undefined;
  return mode === 'CONFIRM' ? '정류장에 지역이 있으면 정류장의 지역을 씁니다.' : '넣은 지역으로 바꿉니다.';
}

/** 확인 단계에 보일 지역과 안내. 보일 지역이 없으면 `regionName` 칸이, 안내가 없으면 `notice` 칸이 없다. */
export interface ConfirmRegionView {
  regionName?: string;
  notice?: string;
}

/**
 * 확인 단계에 보일 지역.
 * - 확정: 미리 확인이 준 지역(`checkedRegion`, 실제로 저장될 값)을 보인다. 사람이 넣은 지역(앞뒤 공백을 뺀 값)이 있고 그와 다르면
 *   `notice`로 "정류장 지역을 씁니다"를 알린다(정류장에 지역이 있으면 그 지역이 먼저다). `checkedRegion`이 없으면 알리지 않는다.
 * - 수정: 사람이 넣은 지역이 지금 지역을 덮으므로 넣은 값(앞뒤 공백을 뺀 값), 넣지 않았으면 `checkedRegion`(지금 지역)을 보인다. 안내는 없다.
 */
export function confirmRegionView(
  mode: ConfirmMode,
  item: Pick<ConfirmItemValues, 'regionName' | 'regionEdited'>,
  checkedRegion: string | undefined,
): ConfirmRegionView {
  const typed = item.regionEdited ? item.regionName.trim() : '';
  if (mode === 'UPDATE') {
    const regionName = typed || checkedRegion;
    return regionName ? { regionName } : {};
  }
  if (!checkedRegion) return {};
  return typed && typed !== checkedRegion
    ? { regionName: checkedRegion, notice: `정류장 지역을 씁니다(넣은 지역: ${typed}).` }
    : { regionName: checkedRegion };
}

// ── 단가: 기준과 같은 값은 보내지 않는다

/** 수정의 단가 기준(부킹 ID → 원): 확정 정보가 있는 부킹의 지금 단가(`confirmation.unitPrice`). */
export function currentUnitPrices(bookings: readonly Pick<AdminPartnerBooking, 'bookingId' | 'confirmation'>[]): Map<string, number> {
  return new Map(
    bookings.flatMap(({ bookingId, confirmation }) => (confirmation ? [[bookingId, confirmation.unitPrice] as const] : [])),
  );
}

/**
 * 미리 확인 응답으로 확정의 단가 기준(자동 단가)을 고친다. 출처가 `MANUAL`이 아닌 건은 응답의 단가로 바꾸고(단가가 없으면 기준을 지운다),
 * `MANUAL`인 건은 자동 단가를 알 수 없어 앞 기준을 그대로 둔다. 응답에 없는 부킹도 그대로 둔다. 받은 기준은 바꾸지 않는다(새 Map).
 */
export function nextAutoUnitPrices(
  base: ReadonlyMap<string, number>,
  response: Pick<BookingConfirmResponse, 'items'>,
): Map<string, number> {
  const next = new Map(base);
  for (const { bookingId, unitPrice, unitPriceSource } of response.items) {
    if (unitPriceSource === 'MANUAL') continue;
    if (unitPrice === undefined) next.delete(bookingId);
    else next.set(bookingId, unitPrice);
  }
  return next;
}

/** 단가 칸의 글자가 기준 단가와 같은 값인지(`parseWonAmount`로 읽어 견준다). 기준이 없거나 글자를 읽을 수 없으면 거짓. */
export function isBaseUnitPrice(text: string, base: number | undefined): boolean {
  return base !== undefined && parseWonAmount(text) === base;
}

/**
 * 요청에서 기준 단가와 같은 단가를 뺀다. 건마다 `unitPrice`가 기준(확정은 자동 단가, 수정은 지금 단가)과 같으면 그 칸을 지우고
 * (서버가 자동 값이나 지금 값을 쓴다), 다르거나 기준이 없으면 그대로 둔다. 다른 칸과 순서는 그대로다. 받은 요청은 바꾸지 않는다.
 */
export function withoutBaseUnitPrices<T extends BookingConfirmInput | BookingConfirmUpdateInput>(
  request: T,
  base: ReadonlyMap<string, number>,
): T {
  return {
    ...request,
    items: request.items.map((item) => {
      if (item.unitPrice === undefined || base.get(item.bookingId) !== item.unitPrice) return item;
      const next = { ...item };
      delete next.unitPrice;
      return next;
    }),
  };
}

// ── 확인 단계의 단가와 저장된 단가

/** 확인 단계에 보인 단가와 출처. */
export interface ShownUnitPrice {
  unitPrice: number;
  source?: UnitPriceSource;
}

/**
 * 확인 단계에 보일 건별 단가. 요청에 단가가 있으면 그 값(출처 `MANUAL`), 없으면 `checked`(확정은 미리 확인 응답, 수정은 지금 확정 정보)의
 * 단가와 출처. 둘 다 없으면 그 부킹은 결과에 없다. 요청의 부킹만, 요청 순서대로 담는다.
 */
export function shownUnitPrices(
  request: BookingConfirmInput | BookingConfirmUpdateInput,
  checked: ReadonlyMap<string, Pick<BookingConfirmItem, 'unitPrice' | 'unitPriceSource'>>,
): Map<string, ShownUnitPrice> {
  const shown = new Map<string, ShownUnitPrice>();
  for (const { bookingId, unitPrice } of request.items) {
    if (unitPrice !== undefined) {
      shown.set(bookingId, { unitPrice, source: 'MANUAL' });
      continue;
    }
    const fact = checked.get(bookingId);
    if (fact?.unitPrice !== undefined) {
      shown.set(bookingId, { unitPrice: fact.unitPrice, ...(fact.unitPriceSource ? { source: fact.unitPriceSource } : {}) });
    }
  }
  return shown;
}

/** 확인 단계와 다른 단가로 저장된 부킹 하나. */
export interface UnitPriceMismatch {
  bookingId: string;
  stopName: string;
  shown: number;
  saved: number;
}

/**
 * 확정 응답에 저장된 단가가 확인 단계에서 보인 단가와 다른 건. 응답 `items` 순서대로, 정류장 이름은 응답의 `stopName`.
 * 응답에 단가가 없거나 보인 단가가 없는 건은 견주지 않는다. 같으면 빈 목록이다.
 */
export function unitPriceMismatches(
  shown: ReadonlyMap<string, Pick<ShownUnitPrice, 'unitPrice'>>,
  response: Pick<BookingConfirmResponse, 'items'>,
): UnitPriceMismatch[] {
  return response.items.flatMap(({ bookingId, stopName, unitPrice }) => {
    const before = shown.get(bookingId)?.unitPrice;
    return unitPrice !== undefined && before !== undefined && unitPrice !== before
      ? [{ bookingId, stopName, shown: before, saved: unitPrice }]
      : [];
  });
}

// ── 글자 칸 수정의 오류

/**
 * 글자 칸 수정이 거절된 오류의 문구. `R0006`(확정이 아님)이면 "확정 상태가 아니라 고칠 수 없습니다."(서버 문구는 회원 예약용이다).
 * 다른 오류와 `null`은 `null`이다(화면이 서버 문구나 기본 문구를 쓴다).
 */
export function confirmNotesErrorMessage(error: unknown): string | null {
  return resultCodeOf(error) === RESULT_CODES.BOOKING_INVALID_STATE ? '확정 상태가 아니라 고칠 수 없습니다.' : null;
}

// ── 목록에서 확정 정보 수정을 열 때

/** 고른 확정들의 확정 그룹 ID. 처음 나온 순서대로, 겹치지 않게. 확정 정보가 없는 부킹은 건너뛴다. */
export function confirmGroupIdsOf(bookings: readonly Pick<AdminPartnerBooking, 'confirmation'>[]): string[] {
  return [...new Set(bookings.flatMap(({ confirmation }) => (confirmation ? [confirmation.groupId] : [])))];
}

/**
 * 목록에서 "확정 정보 수정"으로 열 부킹. 고른 확정의 확정 그룹들을 다시 읽은 목록(`reread`)에서 고른 부킹을 고른 순서대로 새 값으로 준다.
 * 하나라도 다시 읽은 목록에 없거나 확정(`CONFIRMED`)이 아니면 `null`이다(그사이 확정 정보나 상태가 바뀌었다). 고른 것이 없어도 `null`.
 * 받은 값은 바꾸지 않는다.
 */
export function confirmUpdateTargets(
  selected: readonly Pick<AdminPartnerBooking, 'bookingId'>[],
  reread: readonly AdminPartnerBooking[],
): AdminPartnerBooking[] | null {
  if (selected.length === 0) return null;
  const fresh = new Map(reread.filter((booking) => booking.status === 'CONFIRMED').map((booking) => [booking.bookingId, booking]));
  const targets = selected.map(({ bookingId }) => fresh.get(bookingId));
  return targets.every((booking) => booking !== undefined) ? (targets as AdminPartnerBooking[]) : null;
}

/** 값이 모두 같으면 그 값, 다르거나 없는(`undefined`) 값이 있거나 목록이 비었으면 `undefined`. */
function onlyValue<T>(values: readonly (T | undefined)[]): T | undefined {
  const [first] = values;
  return values.length > 0 && values.every((value) => value !== undefined && value === first) ? first : undefined;
}

const isPaymentPlan = (value: string): value is PaymentPlan => value === 'MONTHLY' || value === 'LUMP_SUM';

const emptyItem = (bookingId: string): ConfirmItemValues => ({
  bookingId,
  unitPrice: '',
  unitPriceEdited: false,
  regionName: '',
  regionEdited: false,
  creativeNote: '',
  reportNote: '',
  replacementNote: '',
  note: '',
});

function requestBase(values: ConfirmFormValues): Omit<BookingConfirmUpdateInput, 'items'> {
  if (!isPaymentPlan(values.paymentType)) throw new Error('납부 방식을 고르지 않았습니다.');
  return {
    bookingIds: values.items.map(({ bookingId }) => bookingId),
    contractTargetId: values.contractTargetId,
    bookingDate: values.bookingDate,
    contractStartDate: values.contractStartDate,
    contractEndDate: values.contractEndDate,
    paymentType: values.paymentType,
  };
}

/** 사람이 바꾼 단가와 지역만 담는다. */
function itemOverrides(item: ConfirmItemValues): BookingConfirmUpdateItemInput {
  const request: BookingConfirmUpdateItemInput = { bookingId: item.bookingId };
  if (item.unitPriceEdited && item.unitPrice.trim()) {
    const unitPrice = parseWonAmount(item.unitPrice);
    if (unitPrice === null) throw new Error('단가가 맞지 않습니다.');
    request.unitPrice = unitPrice;
  }
  const regionName = item.regionName.trim();
  if (item.regionEdited && regionName) request.regionName = regionName;
  return request;
}

const COMPARED_ITEM_FIELDS = ['unitPrice', 'regionName', ...CONFIRM_NOTE_FIELDS] as const;

/** 서버 문구가 비었을 때의 문구. */
const FAILURE_FALLBACK: Record<string, string> = {
  [RESULT_CODES.STOP_UNDER_CONTRACT]: '넣은 기간에 이미 계약이 있습니다.',
  [RESULT_CODES.BOOKING_NOT_FOUND]: '부킹을 찾을 수 없습니다.',
  [RESULT_CODES.STOP_NOT_BOOKABLE]: '등급이 없는 정류장입니다.',
  [RESULT_CODES.BOOKING_UNIT_PRICE_MISSING]: '단가가 없습니다. 단가를 넣어 주세요.',
};
