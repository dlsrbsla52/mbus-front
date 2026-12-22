import type {
  ApprovalConflict,
  BookingApprovalInput,
  BookingApprovalResponse,
  BookingApprovalUpdateInput,
} from '../api/booking-approval-model';
import type { AdminPartnerBooking } from '../api/partner-model';
import { notImplemented } from '../not-implemented';
import type { BookingSelection } from './actions';

/** 승인(`APPROVE`)과 승인 정보 수정(`UPDATE`). 수정에는 시작일의 "오늘부터" 조건과 사유가 없다. */
export type ApprovalMode = 'APPROVE' | 'UPDATE';

/** 승인 드로어의 폼. 날짜는 `YYYY-MM-DD`이고 종료일도 포함한다. */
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
 * 시작일 칸의 처음 값. 부킹마다 희망 시작일과 `today` 중 늦은 날을 구해, 모두 같으면 그 날을 준다.
 * 하나라도 다르거나 부킹이 없으면 `''`(관리자가 고른다). 희망 시작일이 모두 지났으면 모두 `today`가 되어 `today`를 준다.
 */
export function defaultContractStartDate(
  bookings: readonly Pick<AdminPartnerBooking, 'desiredStartDate'>[],
  today: string,
): string {
  return notImplemented(bookings, today);
}

/**
 * 칸별 오류. 문제가 없으면 `{}`.
 * - `contractStartDate`: 달력에 있는 날짜. 승인이면 `today` 이상이어야 한다(오늘은 된다). 수정이면 지난 날짜도 된다.
 * - `contractEndDate`: 달력에 있는 날짜이고 시작일 이상이어야 한다(같은 날은 된다). 시작일이 날짜가 아니면 종료일은 날짜인지만 본다.
 * - `contractTargetId`: 비었거나 공백뿐이면 오류.
 * - `reason`: 승인이면 앞뒤 공백을 뺀 길이로 500자까지(501자 오류, 비워도 된다). 수정이면 보지 않는다.
 * 희망 시작일과 달라도 된다.
 */
export function validateApprovalForm(mode: ApprovalMode, values: ApprovalFormValues, today: string): ApprovalFormErrors {
  return notImplemented(mode, values, today);
}

/**
 * 승인과 미리 확인의 요청 본문. 부킹은 받은 순서대로, 날짜와 계약 대상은 받은 그대로 넣는다(날짜는 서비스가 `toApiLocalDate`를 거친다).
 * 사유는 앞뒤 공백을 빼고, 비었거나 공백뿐이면 `reason` 칸을 만들지 않는다.
 */
export function toApprovalRequest(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId'>[],
  values: ApprovalFormValues,
): BookingApprovalInput {
  return notImplemented(bookings, values);
}

/** 승인 정보 수정의 요청 본문. 규칙은 `toApprovalRequest`와 같고 사유 칸은 늘 만들지 않는다. */
export function toApprovalUpdateRequest(
  bookings: readonly Pick<AdminPartnerBooking, 'bookingId'>[],
  values: ApprovalFormValues,
): BookingApprovalUpdateInput {
  return notImplemented(bookings, values);
}

/**
 * "걸린 정류장 모두 빼기". 미리 확인이나 승인에서 걸린 부킹을 모두 뺀 새 선택을 준다. 남은 것의 순서는 그대로다.
 * 드로어의 대상과 목록의 선택에 함께 쓴다. 선택에 없는 ID는 무시하고, 받은 선택은 바꾸지 않는다.
 */
export function selectionWithoutFailures(
  selection: BookingSelection,
  response: Pick<BookingApprovalResponse, 'failures'>,
): BookingSelection {
  return notImplemented(selection, response);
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
 * 걸린 부킹을 응답 순서대로 보여 줄 줄. 정류장 이름은 응답의 `stopName`, 없으면 보낸 부킹의 이름, 그것도 없으면 `bookingId`다.
 * 문구는 `bookingErrorMessage(errorCode, message, …)`라 `R0006` 같은 회원 예약용 문구는 부킹용으로 바뀌고, 나머지는 서버 메시지를 쓴다.
 */
export function approvalFailureRows(
  bookings: readonly AdminPartnerBooking[],
  response: BookingApprovalResponse,
): ApprovalFailureRow[] {
  return notImplemented(bookings, response);
}

export type ApprovalErrorField = 'contractTargetId';

/**
 * 요청 전체가 거절된 오류를 칸에 잇는다. `R0018`(대상 없음)·`R0019`(사용 중지)는 `contractTargetId`에 달고 서버 메시지를 쓴다.
 * 서버 메시지가 비었으면 기본 문구를 쓴다. 다른 코드(`R0021` 등)와 응답이 없는 오류, `null`은 `null`이다(폼 전체 오류로 보인다).
 */
export function approvalFieldError(error: unknown): { field: ApprovalErrorField; message: string } | null {
  return notImplemented(error);
}
