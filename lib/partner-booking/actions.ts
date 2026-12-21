import type { AdminPartnerBooking, BookingProcessResponse, BookingStatus } from '../api/partner-model';
import { notImplemented } from '../not-implemented';

export const MAX_PROCESS_BOOKINGS = 100;
export const BOOKING_REASON_MAX_LENGTH = 500;

export type BookingAdminAction = 'APPROVE' | 'REJECT' | 'CANCEL_APPROVAL' | 'EXTEND';

export const BOOKING_ADMIN_ACTION_LABEL: Record<BookingAdminAction, string> = {
  APPROVE: '승인',
  REJECT: '반려',
  CANCEL_APPROVAL: '확정 취소',
  EXTEND: '기한 연장',
};

/** 고른 부킹. 키는 `bookingId`. 페이지를 넘겨도 남도록 값을 함께 둔다. */
export type BookingSelection = ReadonlyMap<string, AdminPartnerBooking>;

/** 한 건에 할 수 있는 동작. `PENDING`은 승인·반려, `APPROVED`는 확정 취소·연장, 나머지와 모르는 상태는 `[]`. 순서는 적은 그대로다. */
export function availableActions(status: BookingStatus): BookingAdminAction[] {
  return notImplemented(status);
}

/**
 * 고른 부킹에 이 동작을 할 수 없는 이유. 할 수 있으면 `null`.
 * 하나도 안 골랐거나, 100건을 넘거나(100건은 된다), 동작에 맞지 않는 상태가 한 건이라도 섞였으면 이유를 준다.
 */
export function actionBlockedReason(action: BookingAdminAction, bookings: readonly AdminPartnerBooking[]): string | null {
  return notImplemented(action, bookings);
}

/** 고른 것이면 빼고, 아니면 더한다. */
export function toggleBooking(selection: BookingSelection, booking: AdminPartnerBooking): BookingSelection {
  return notImplemented(selection, booking);
}

/** 묶음 번호로 다시 조회한 부킹 가운데 `status`가 같은 것만 더한다. 이미 고른 것은 새 값으로 바꾸고 자리는 그대로 둔다. */
export function addGroupToSelection(
  selection: BookingSelection,
  group: readonly AdminPartnerBooking[],
  status: BookingStatus,
): BookingSelection {
  return notImplemented(selection, group, status);
}

/** 사유 오류. 문제가 없으면 `null`. 반려와 확정 취소는 공백을 뺀 1~500자, 승인은 비워도 되고 500자까지, 연장은 항상 `null`. */
export function validateReason(action: BookingAdminAction, reason: string): string | null {
  return notImplemented(action, reason);
}

export interface FailedBooking {
  bookingId: string;
  stopName: string;
  message: string;
}

/** 실패한 건만, 응답 순서대로. 문구는 `bookingErrorMessage`. 보낸 목록에 없는 ID면 이름 자리에 `bookingId`를 쓴다. */
export function failedBookings(bookings: readonly AdminPartnerBooking[], response: BookingProcessResponse): FailedBooking[] {
  return notImplemented(bookings, response);
}
