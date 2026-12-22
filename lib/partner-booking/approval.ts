import type {
  ApprovalConflict,
  BookingApprovalInput,
  BookingApprovalResponse,
  BookingApprovalUpdateInput,
} from '../api/booking-approval-model';
import { isValidLocalDate } from '../api/date-serializer';
import type { AdminPartnerBooking } from '../api/partner-model';
import { RESULT_CODES, resultCodeOf } from '../api/result-codes';
import { bookingErrorMessage } from '../partner/messages';
import { BOOKING_REASON_MAX_LENGTH, type BookingSelection } from './actions';

// 설계 변경 2: 승인은 건별이 되고 기간·계약 대상은 확정에 붙는다(`./confirm.ts`). 이 파일의 승인 드로어용 함수는 화면이 아직 써서 남겨 두었고
// `@deprecated`라 적은 것은 화면을 확정 단계로 바꾸면 지운다. `selectionWithoutFailures`와 `approvalFieldError`는 확정에서도 쓴다.

/** @deprecated 승인(`APPROVE`)과 승인 정보 수정(`UPDATE`). 수정에는 시작일의 "오늘부터" 조건과 사유가 없다. */
export type ApprovalMode = 'APPROVE' | 'UPDATE';

/** @deprecated 승인 드로어의 폼. 날짜는 `YYYY-MM-DD`이고 종료일도 포함한다. */
export interface ApprovalFormValues {
  contractStartDate: string;
  contractEndDate: string;
  /** 고른 계약 대상. 고르지 않았으면 `''`. */
  contractTargetId: string;
  /** 승인 사유(파트너에게 보인다). 수정에서는 보지 않는다. */
  reason: string;
}

export type ApprovalFormErrors = Partial<Record<keyof ApprovalFormValues, string>>;

/**
 * @deprecated `defaultConfirmStartDate`(희망 시작일, 지난 날도 그대로)로 바뀐다.
 * 시작일 칸의 처음 값. 부킹마다 희망 시작일과 `today` 중 늦은 날을 구해, 모두 같으면 그 날을 준다.
 * 하나라도 다르거나 부킹이 없으면 `''`(관리자가 고른다). 희망 시작일이 모두 지났으면 모두 `today`가 되어 `today`를 준다.
 */
export function defaultContractStartDate(
  bookings: readonly Pick<AdminPartnerBooking, 'desiredStartDate'>[],
  today: string,
): string {
  const starts = new Set(bookings.map(({ desiredStartDate }) => (desiredStartDate > today ? desiredStartDate : today)));
  return starts.size === 1 ? [...starts][0] : '';
}

/**
 * @deprecated `validateConfirmForm`으로 바뀐다.
 * 칸별 오류. 문제가 없으면 `{}`.
 * - `contractStartDate`: 달력에 있는 날짜. 승인이면 `today` 이상이어야 한다(오늘은 된다). 수정이면 지난 날짜도 된다.
 * - `contractEndDate`: 달력에 있는 날짜이고 시작일 이상이어야 한다(같은 날은 된다). 시작일이 날짜가 아니면 종료일은 날짜인지만 본다.
 * - `contractTargetId`: 비었거나 공백뿐이면 오류.
 * - `reason`: 승인이면 앞뒤 공백을 뺀 길이로 500자까지(501자 오류, 비워도 된다). 수정이면 보지 않는다.
 * 희망 시작일과 달라도 된다.
 */
export function validateApprovalForm(mode: ApprovalMode, values: ApprovalFormValues, today: string): ApprovalFormErrors {
  const errors: ApprovalFormErrors = {};
  const { contractStartDate: start, contractEndDate: end } = values;
  const startValid = isValidLocalDate(start);
  if (!startValid) errors.contractStartDate = '시작일을 고르세요.';
  else if (mode === 'APPROVE' && start < today) errors.contractStartDate = '시작일은 오늘부터 고를 수 있습니다.';
  if (!isValidLocalDate(end)) errors.contractEndDate = '종료일을 고르세요.';
  else if (startValid && end < start) errors.contractEndDate = '종료일은 시작일과 같거나 뒤여야 합니다.';
  if (!values.contractTargetId.trim()) errors.contractTargetId = '계약 대상을 고르세요.';
  if (mode === 'APPROVE' && values.reason.trim().length > BOOKING_REASON_MAX_LENGTH) {
    errors.reason = `사유는 ${BOOKING_REASON_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  }
  return errors;
}

/**
 * @deprecated 승인은 `toApproveRequest`(`./actions.ts`, 건별), 확정은 `toConfirmRequest`로 바뀐다.
 * 승인과 미리 확인의 요청 본문. 부킹은 받은 순서대로, 날짜와 계약 대상은 받은 그대로 넣는다(날짜는 서비스가 `toApiLocalDate`를 거친다).
 * 사유는 앞뒤 공백을 빼고, 비었거나 공백뿐이면 `reason` 칸을 만들지 않는다.
 */
export function toApprovalRequest(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId'>[],
  values: ApprovalFormValues,
): BookingApprovalInput {
  const reason = values.reason.trim();
  return { ...toApprovalUpdateRequest(bookings, values), ...(reason ? { reason } : {}) };
}

/** @deprecated `toConfirmUpdateRequest`로 바뀐다. 승인 정보 수정의 요청 본문. 규칙은 `toApprovalRequest`와 같고 사유 칸은 늘 만들지 않는다. */
export function toApprovalUpdateRequest(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId'>[],
  values: ApprovalFormValues,
): BookingApprovalUpdateInput {
  return {
    bookingIds: bookings.map(({ bookingId }) => bookingId),
    contractStartDate: values.contractStartDate,
    contractEndDate: values.contractEndDate,
    contractTargetId: values.contractTargetId,
  };
}

/**
 * @deprecated `sameConfirmRequest`로 바뀐다.
 * 확인에 쓴 요청과 지금 입력으로 만든 요청이 같은지. 확인 단계와 승인·저장은 확인에 쓴 요청만 보내고,
 * 지금 입력이 그와 다르면(확인을 기다리는 동안이나 그 뒤에 바뀌었으면) 다시 확인받는다.
 * 부킹은 순서와 상관없이 같은 것들이어야 하고, 시작일·종료일·계약 대상·사유가 모두 같아야 한다.
 * 사유는 요청 본문의 값(앞뒤 공백을 뺀 값, 비었으면 칸 없음)으로 견준다. 받은 값은 바꾸지 않는다.
 */
export function sameApprovalRequest(
  checked: BookingApprovalInput | BookingApprovalUpdateInput,
  current: BookingApprovalInput | BookingApprovalUpdateInput,
): boolean {
  const ids = (request: BookingApprovalUpdateInput) => [...request.bookingIds].sort().join('\n');
  const reasonOf = (request: BookingApprovalInput | BookingApprovalUpdateInput) =>
    'reason' in request ? (request.reason ?? '') : '';
  return (
    ids(checked) === ids(current) &&
    checked.contractStartDate === current.contractStartDate &&
    checked.contractEndDate === current.contractEndDate &&
    checked.contractTargetId === current.contractTargetId &&
    reasonOf(checked) === reasonOf(current)
  );
}

/**
 * @deprecated `confirmUpdateGroup`으로 바뀐다.
 * "승인 정보 수정"으로 함께 열 부킹. 같은 승인 그룹의 가부킹 완료를 다시 읽은 목록에 이 부킹이 있으면 그 목록을 그대로,
 * 없으면 `null`을 준다. 없으면 그사이 이 부킹의 승인 정보나 상태가 바뀐 것이라 상세를 다시 읽고 안내한다.
 */
export function approvalUpdateGroup(
  bookingId: string,
  group: readonly AdminPartnerBooking[],
): AdminPartnerBooking[] | null {
  return group.some((booking) => booking.bookingId === bookingId) ? [...group] : null;
}

/**
 * "걸린 정류장 모두 빼기". 미리 확인이나 확정에서 걸린 부킹을 모두 뺀 새 선택을 준다(확정 응답의 `failures`도 받는다). 남은 것의 순서는 그대로다.
 * 드로어의 대상과 목록의 선택에 함께 쓴다. 선택에 없는 ID는 무시하고, 받은 선택은 바꾸지 않는다.
 */
export function selectionWithoutFailures(
  selection: BookingSelection,
  response: Pick<BookingApprovalResponse, 'failures'>,
): BookingSelection {
  const next = new Map(selection);
  for (const { bookingId } of response.failures) next.delete(bookingId);
  return next;
}

export interface ApprovalFailureRow {
  bookingId: string;
  stopName: string;
  /** 걸린 이유. `bookingErrorMessage`(`lib/partner/messages.ts`)로 만든다. */
  message: string;
  /** "계약자 / 시작일 ~ 종료일"로 보일 겹친 계약. 받은 순서대로다. */
  conflicts: ApprovalConflict[];
}

/**
 * @deprecated `confirmFailureRows`로 바뀐다.
 * 걸린 부킹을 응답 순서대로 보여 줄 줄. 정류장 이름은 응답의 `stopName`, 없으면 보낸 부킹의 이름, 그것도 없으면 `bookingId`다.
 * 문구는 `bookingErrorMessage(errorCode, message, …)`라 `R0006` 같은 회원 예약용 문구는 부킹용으로 바뀌고, 나머지는 서버 메시지를 쓴다.
 */
export function approvalFailureRows(
  bookings: readonly AdminPartnerBooking[],
  response: BookingApprovalResponse,
): ApprovalFailureRow[] {
  const stopNames = new Map(bookings.map((booking) => [booking.bookingId, booking.stopName]));
  return response.failures.map(({ bookingId, stopName, errorCode, message, conflicts }) => ({
    bookingId,
    stopName: stopName ?? stopNames.get(bookingId) ?? bookingId,
    message: bookingErrorMessage(errorCode, message, FAILURE_FALLBACK[errorCode] ?? '처리할 수 없는 부킹입니다.'),
    conflicts,
  }));
}

/** 서버 문구가 비었을 때의 문구. */
const FAILURE_FALLBACK: Record<string, string> = {
  [RESULT_CODES.STOP_UNDER_CONTRACT]: '넣은 기간에 이미 계약이 있습니다.',
  [RESULT_CODES.BOOKING_NOT_FOUND]: '부킹을 찾을 수 없습니다.',
};

export type ApprovalErrorField = 'contractTargetId';

/**
 * 확정·미리 확인·확정 정보 수정에서 요청 전체가 거절된 오류를 칸에 잇는다. `R0018`(대상 없음)·`R0019`(사용 중지)는 `contractTargetId`에 달고 서버 메시지를 쓴다.
 * 서버 메시지가 비었으면 기본 문구를 쓴다. 다른 코드(`R0021` 등)와 응답이 없는 오류, `null`은 `null`이다(폼 전체 오류로 보인다).
 */
export function approvalFieldError(error: unknown): { field: ApprovalErrorField; message: string } | null {
  const fallback = TARGET_ERROR_FALLBACK[resultCodeOf(error) ?? ''];
  if (!fallback) return null;
  const message = (error as { response?: { data?: { message?: unknown } } }).response?.data?.message;
  return { field: 'contractTargetId', message: typeof message === 'string' && message.trim() ? message : fallback };
}

const TARGET_ERROR_FALLBACK: Record<string, string> = {
  [RESULT_CODES.CONTRACT_TARGET_NOT_FOUND]: '계약 대상을 찾을 수 없습니다. 다시 고르세요.',
  [RESULT_CODES.CONTRACT_TARGET_INACTIVE]: '사용 중지된 계약 대상입니다. 다른 대상을 고르세요.',
};
