import type { AdminPartnerBooking } from '../api/partner-model';
import { availableActions, type BookingSelection } from './actions';

/** 응답 변환이 만든 값끼리 견준다(칸 순서가 같다). */
const sameBooking = (a: AdminPartnerBooking, b: AdminPartnerBooking) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * 다시 읽은 부킹으로 고른 부킹의 값을 바꾼다. 고른 때의 값(상태·만료·승인 정보)을 계속 쥐고 있으면 이미 처리된 부킹에도
 * 버튼이 켜지므로, 목록·상세·묶음을 다시 읽을 때마다 덮는다.
 * - `fresh`에 있는 고른 부킹은 새 값으로 덮는다. 자리는 그대로다. 고르지 않은 부킹은 더하지 않는다.
 * - `goneIds`의 부킹은 뺀다(다시 읽었더니 없다).
 * 바뀐 값이 없으면(값이 같으면) 받은 선택을 그대로(같은 객체로) 돌려준다. 받은 선택은 바꾸지 않는다.
 */
export function refreshSelection(
  selection: BookingSelection,
  fresh: readonly AdminPartnerBooking[],
  goneIds: readonly string[] = [],
): BookingSelection {
  const latest = new Map(fresh.map((booking) => [booking.bookingId, booking]));
  const gone = new Set(goneIds);
  let changed = false;
  const next = new Map<string, AdminPartnerBooking>();
  for (const [bookingId, booking] of selection) {
    if (gone.has(bookingId)) {
      changed = true;
      continue;
    }
    const value = latest.get(bookingId);
    if (value && !sameBooking(value, booking)) {
      changed = true;
      next.set(bookingId, value);
    } else {
      next.set(bookingId, booking);
    }
  }
  return changed ? next : selection;
}

/**
 * 같은 조건으로 다시 읽은 목록 한 쪽에서 빠진 고른 부킹. 앞서 읽은 그 쪽(`previousPageIds`)에 있었는데 다시 읽은 쪽에 없는
 * 고른 부킹의 ID를 고른 순서대로 준다. 처리됐거나 상태가 바뀌어 조건에서 빠졌을 수 있어, 따로 다시 읽어 값을 확인한다.
 */
export function vanishedFromPage(
  selection: BookingSelection,
  previousPageIds: readonly string[],
  currentPage: readonly Pick<AdminPartnerBooking, 'bookingId'>[],
): string[] {
  const before = new Set(previousPageIds);
  const now = new Set(currentPage.map(({ bookingId }) => bookingId));
  return [...selection.keys()].filter((bookingId) => before.has(bookingId) && !now.has(bookingId));
}

/** 할 수 있는 동작이 없는 부킹(끝난 상태, 모르는 상태)을 뺀 선택. 확정(`CONFIRMED`)은 동작이 있어 남는다. 남은 것의 순서는 그대로이고, 받은 선택은 바꾸지 않는다. */
export function withoutUnavailable(selection: BookingSelection): BookingSelection {
  return new Map([...selection].filter(([, booking]) => availableActions(booking.status).length > 0));
}
