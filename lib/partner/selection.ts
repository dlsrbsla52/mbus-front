import type { PartnerBookingCreateResponse, PartnerStop } from '../api/partner-model';
import { notImplemented } from '../not-implemented';

/** 한 번에 신청할 수 있는 정류장 수. */
export const MAX_BOOKING_STOPS = 100;

export type SelectedStop = Pick<PartnerStop, 'stopId' | 'stopName' | 'arsNo'>;

/** 고른 정류장. 키는 `stopId`(UUID)이고 고른 순서를 지킨다. */
export type StopSelection = ReadonlyMap<string, SelectedStop>;

/**
 * 고르는 칸을 누를 수 있는지. 이미 고른 정류장은 상태와 상관없이 참이다(풀 수 있어야 한다).
 * 아직 고르지 않았으면 `AVAILABLE`이고 고른 수가 100보다 적을 때만 참이다(99곳이면 참, 100곳이면 거짓).
 */
export function canSelectStop(selection: StopSelection, stop: PartnerStop): boolean {
  return notImplemented(selection, stop);
}

/** 고른 것이면 빼고, 아니면 더한다. 고를 수 없으면 받은 `selection`을 그대로(같은 객체) 돌려준다. */
export function toggleStop(selection: StopSelection, stop: PartnerStop): StopSelection {
  return notImplemented(selection, stop);
}

/** 희망 시작일이 바뀌면 빈 선택, 같으면 받은 선택을 그대로 돌려준다. */
export function selectionAfterDateChange(selection: StopSelection, prevDate: string, nextDate: string): StopSelection {
  return notImplemented(selection, prevDate, nextDate);
}

/** 신청 뒤 남길 선택. `R0014`로 실패한 곳만 남긴다(다시 신청). 성공한 곳과 다른 이유로 실패한 곳은 뺀다. 순서는 그대로다. */
export function selectionAfterBooking(selection: StopSelection, response: PartnerBookingCreateResponse): StopSelection {
  return notImplemented(selection, response);
}
