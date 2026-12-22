import type { BookingApproveInput } from '../api/booking-confirm-model';
import type { AdminPartnerBooking, BookingProcessResponse, BookingStatus } from '../api/partner-model';
import { notImplemented } from '../not-implemented';
import { bookingErrorMessage } from '../partner/messages';

export const MAX_PROCESS_BOOKINGS = 100;
export const BOOKING_REASON_MAX_LENGTH = 500;

/**
 * 목록에서 고른 부킹에 하는 가부킹 단계의 동작. `CANCEL_APPROVAL`은 가부킹 취소, `EXTEND`는 기한 변경이다(값은 화면과 맞추려고 그대로 둔다).
 * 할 수 있는지는 `actionBlockedReason`이 정한다.
 */
export type BookingAdminAction = 'APPROVE' | 'REJECT' | 'CANCEL_APPROVAL' | 'EXTEND';

/**
 * 확정 단계의 동작(설계 변경 2). `CONFIRM`은 확정, `UPDATE_CONFIRM`은 확정 정보 수정, `REVERT_CONFIRM`은 확정 되돌리기다.
 * 할 수 있는지는 `confirmActionBlockedReason`이 정한다. 확정의 글자 칸 수정은 부킹 상세에서 한 건씩 한다.
 */
export type ConfirmAdminAction = 'CONFIRM' | 'UPDATE_CONFIRM' | 'REVERT_CONFIRM';

/** 목록에서 고른 부킹에 하는 모든 동작. */
export type AnyBookingAdminAction = BookingAdminAction | ConfirmAdminAction;

export const BOOKING_ADMIN_ACTION_LABEL: Record<BookingAdminAction, string> = {
  APPROVE: '승인',
  REJECT: '반려',
  CANCEL_APPROVAL: '가부킹 취소',
  EXTEND: '기한 변경',
};

export const CONFIRM_ADMIN_ACTION_LABEL: Record<ConfirmAdminAction, string> = {
  CONFIRM: '확정',
  UPDATE_CONFIRM: '확정 정보 수정',
  REVERT_CONFIRM: '확정 되돌리기',
};

/** 고른 부킹. 키는 `bookingId`. 페이지를 넘겨도 남도록 값을 함께 둔다. */
export type BookingSelection = ReadonlyMap<string, AdminPartnerBooking>;

const ACTIONS_BY_STATUS: Partial<Record<BookingStatus, readonly BookingAdminAction[]>> = {
  PENDING: ['APPROVE', 'REJECT', 'EXTEND'],
  APPROVED: ['CANCEL_APPROVAL', 'EXTEND'],
};

/** 상태가 맞지 않을 때의 안내. 같은 상태를 받는 두 동작은 문구가 같아 화면에서 한 번만 보인다. */
const STATUS_RULE: Record<BookingAdminAction, string> = {
  APPROVE: '승인과 반려는 가부킹 신청 상태에서만 할 수 있습니다.',
  REJECT: '승인과 반려는 가부킹 신청 상태에서만 할 수 있습니다.',
  CANCEL_APPROVAL: '가부킹 취소와 승인 정보 수정은 가부킹 완료 상태에서만 할 수 있습니다.',
  EXTEND: '기한 변경은 가부킹 신청이나 가부킹 완료 상태에서만 할 수 있습니다.',
};

/** 승인과 승인 정보 수정은 같은 회사의 부킹끼리만 한 그룹으로 묶는다. */
const AGENCY_MIXED_REASON = '같은 회사 부킹끼리만 함께 승인할 수 있습니다.';
const APPROVAL_UPDATE_AGENCY_MIXED_REASON = '같은 회사 부킹끼리만 함께 승인 정보를 수정할 수 있습니다.';
/** 가부킹 취소와 같은 상태를 받아 문구를 같게 둔다(화면에서 한 번만 보인다). */
const APPROVAL_UPDATE_STATUS_RULE = STATUS_RULE.CANCEL_APPROVAL;

const countReason = (bookings: readonly unknown[]): string | null => {
  if (bookings.length === 0) return '처리할 부킹을 고르세요.';
  if (bookings.length > MAX_PROCESS_BOOKINGS) return `한 번에 ${MAX_PROCESS_BOOKINGS}건까지 처리할 수 있습니다.`;
  return null;
};

const hasMixedAgencies = (bookings: readonly Pick<AdminPartnerBooking, 'agencyId'>[]): boolean =>
  bookings.some((booking) => booking.agencyId !== bookings[0].agencyId);

/**
 * 한 건에 할 수 있는 동작(상태마다 켜지는 버튼). 순서는 적은 그대로다.
 * - `PENDING`(가부킹 신청): 승인·반려·기한 변경 `['APPROVE', 'REJECT', 'EXTEND']`
 * - `APPROVED`(가부킹 완료): 확정·가부킹 취소·기한 변경 `['CONFIRM', 'CANCEL_APPROVAL', 'EXTEND']`
 * - `CONFIRMED`(확정): 확정 정보 수정·확정 되돌리기 `['UPDATE_CONFIRM', 'REVERT_CONFIRM']`. 기한 변경과 가부킹 취소는 없다.
 * - 나머지와 모르는 상태는 `[]`.
 */
export function availableActions(status: BookingStatus): AnyBookingAdminAction[] {
  return [...(ACTIONS_BY_STATUS[status] ?? [])];
}

/**
 * 고른 부킹에 가부킹 단계의 동작을 할 수 없는 이유. 할 수 있으면 `null`.
 * 하나도 안 골랐거나, 100건을 넘거나(100건은 된다), 동작에 맞지 않는 상태가 한 건이라도 섞였으면 이유를 준다.
 * 설계 변경 2: 승인은 건별이라 회사(`agencyId`)가 섞여도 된다. 반려·가부킹 취소·기한 변경도 회사가 섞여도 된다.
 */
export function actionBlockedReason(action: BookingAdminAction, bookings: readonly AdminPartnerBooking[]): string | null {
  const count = countReason(bookings);
  if (count) return count;
  if (!bookings.every((booking) => availableActions(booking.status).includes(action))) return STATUS_RULE[action];
  return action === 'APPROVE' && hasMixedAgencies(bookings) ? AGENCY_MIXED_REASON : null;
}

/**
 * 고른 부킹에 확정 단계의 동작을 할 수 없는 이유. 할 수 있으면 `null`.
 * - 하나도 안 골랐거나 100건을 넘으면(100건은 된다) 이유를 준다.
 * - 확정은 가부킹 완료(`APPROVED`)만, 확정 정보 수정과 확정 되돌리기는 확정(`CONFIRMED`)만 받는다. 다른 상태가 한 건이라도 섞이면 이유를 준다.
 * - 확정과 확정 정보 수정은 같은 회사(`agencyId`)의 부킹끼리만 한다. 회사가 둘 이상 섞이면 이유를 준다. 확정 되돌리기는 회사가 섞여도 된다.
 * - 같은 확정 그룹일 필요는 없다.
 */
export function confirmActionBlockedReason(action: ConfirmAdminAction, bookings: readonly AdminPartnerBooking[]): string | null {
  return notImplemented(action, bookings);
}

/**
 * @deprecated 설계 변경 2에서 승인 정보 수정이 확정 정보 수정(`confirmActionBlockedReason('UPDATE_CONFIRM', …)`)으로 바뀐다. 화면과 함께 지운다.
 * 고른 가부킹 완료의 기간과 계약 대상을 고칠 수 없는 이유. 할 수 있으면 `null`.
 * 하나도 안 골랐거나, 100건을 넘거나(100건은 된다), `APPROVED`가 아닌 부킹이 한 건이라도 섞였거나, 회사가 둘 이상 섞였으면 이유를 준다.
 * 같은 승인 그룹일 필요는 없다.
 */
export function approvalUpdateBlockedReason(bookings: readonly AdminPartnerBooking[]): string | null {
  const count = countReason(bookings);
  if (count) return count;
  if (!bookings.every((booking) => booking.status === 'APPROVED')) return APPROVAL_UPDATE_STATUS_RULE;
  return hasMixedAgencies(bookings) ? APPROVAL_UPDATE_AGENCY_MIXED_REASON : null;
}

/** 고른 것이면 빼고, 아니면 더한다. */
export function toggleBooking(selection: BookingSelection, booking: AdminPartnerBooking): BookingSelection {
  const next = new Map(selection);
  if (!next.delete(booking.bookingId)) next.set(booking.bookingId, booking);
  return next;
}

/** 묶음 번호로 다시 조회한 부킹 가운데 `status`가 같은 것만 더한다. 이미 고른 것은 새 값으로 바꾸고 자리는 그대로 둔다. */
export function addGroupToSelection(
  selection: BookingSelection,
  group: readonly AdminPartnerBooking[],
  status: BookingStatus,
): BookingSelection {
  const next = new Map(selection);
  for (const booking of group) {
    if (booking.status === status || next.has(booking.bookingId)) next.set(booking.bookingId, booking);
  }
  return next;
}

/**
 * 사유 오류. 문제가 없으면 `null`. 글자 수는 앞뒤 공백을 빼고 센다.
 * - 반려, 가부킹 취소, 확정 되돌리기(`REVERT_CONFIRM`): 1~500자(비었거나 공백뿐이면 오류).
 * - 승인: 비워도 되고 500자까지.
 * - 기한 변경, 확정, 확정 정보 수정: 사유가 없어 항상 `null`.
 */
export function validateReason(action: AnyBookingAdminAction, reason: string): string | null {
  if (action === 'EXTEND') return null;
  const length = reason.trim().length;
  if (length === 0 && action !== 'APPROVE') return '사유를 입력하세요.';
  if (length > BOOKING_REASON_MAX_LENGTH) return `사유는 ${BOOKING_REASON_MAX_LENGTH}자까지 쓸 수 있습니다.`;
  return null;
}

/**
 * 승인 요청 본문(건별 승인). 부킹은 받은 순서대로 넣는다. 사유는 앞뒤 공백을 빼고, 비었거나 공백뿐이면 `reason` 칸을 만들지 않는다.
 * 받은 값은 바꾸지 않는다.
 */
export function toApproveRequest(bookings: readonly Pick<AdminPartnerBooking, 'bookingId'>[], reason: string): BookingApproveInput {
  return notImplemented(bookings, reason);
}

export interface FailedBooking {
  bookingId: string;
  stopName: string;
  message: string;
}

/** 실패한 건만, 응답 순서대로. 문구는 `bookingErrorMessage`. 보낸 목록에 없는 ID면 이름 자리에 `bookingId`를 쓴다. */
export function failedBookings(bookings: readonly AdminPartnerBooking[], response: BookingProcessResponse): FailedBooking[] {
  const stopNames = new Map(bookings.map((booking) => [booking.bookingId, booking.stopName]));
  return response.results
    .filter((result) => !result.success)
    .map(({ bookingId, errorCode, message }) => ({
      bookingId,
      stopName: stopNames.get(bookingId) ?? bookingId,
      message: bookingErrorMessage(errorCode, message, '처리하지 못했습니다.'),
    }));
}
