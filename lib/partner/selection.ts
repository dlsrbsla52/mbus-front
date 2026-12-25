import type { PartnerBookingCreateResponse, PartnerStop } from '../api/partner-model';
import { RESULT_CODES } from '../api/result-codes';

/** 한 번에 신청할 수 있는 정류장 수. */
export const MAX_BOOKING_STOPS = 100;

export type SelectedStop = Pick<PartnerStop, 'stopId' | 'stopName' | 'arsNo'>;

/** 고른 정류장. 키는 `stopId`(UUID)이고 고른 순서를 지킨다. */
export type StopSelection = ReadonlyMap<string, SelectedStop>;

const toSelectedStop = ({ stopId, stopName, arsNo }: PartnerStop): SelectedStop => ({
  stopId,
  stopName,
  ...(arsNo === undefined ? {} : { arsNo }),
});

/**
 * 고르는 칸을 누를 수 있는지. 이미 고른 정류장은 상태와 상관없이 참이다(풀 수 있어야 한다).
 * 아직 고르지 않았으면 `AVAILABLE`이고 고른 수가 100보다 적을 때만 참이다(99곳이면 참, 100곳이면 거짓).
 */
export function canSelectStop(selection: StopSelection, stop: PartnerStop): boolean {
  if (selection.has(stop.stopId)) return true;
  return stop.state === 'AVAILABLE' && selection.size < MAX_BOOKING_STOPS;
}

/** 고른 것이면 빼고, 아니면 더한다. 고를 수 없으면 받은 `selection`을 그대로(같은 객체) 돌려준다. */
export function toggleStop(selection: StopSelection, stop: PartnerStop): StopSelection {
  if (!canSelectStop(selection, stop)) return selection;
  const next = new Map(selection);
  if (next.has(stop.stopId)) next.delete(stop.stopId);
  else next.set(stop.stopId, toSelectedStop(stop));
  return next;
}

/** 희망 시작일이 바뀌면 빈 선택, 같으면 받은 선택을 그대로 돌려준다. */
export function selectionAfterDateChange(selection: StopSelection, prevDate: string, nextDate: string): StopSelection {
  return prevDate === nextDate ? selection : new Map();
}

/** 정류장 상태를 정하는 기간. 개월 수가 없으면(`undefined`) 지금 규칙(시작일 뒤에 끝나는 계약)으로 상태를 정한다. */
export interface StopPeriod {
  startDate: string;
  contractMonths?: number;
}

/**
 * 희망 시작일이나 계약 개월 수가 바뀌면 빈 선택, 둘 다 같으면 받은 선택을 그대로(같은 객체) 돌려준다(설계 변경 2).
 * 개월 수가 없다가 생기거나 있다가 없어져도 바뀐 것이다. 받은 선택은 바꾸지 않는다.
 */
export function selectionAfterPeriodChange(selection: StopSelection, prev: StopPeriod, next: StopPeriod): StopSelection {
  return prev.startDate === next.startDate && prev.contractMonths === next.contractMonths ? selection : new Map();
}

const RETRYABLE_BOOKING_ERRORS: ReadonlySet<string> = new Set([
  RESULT_CODES.RESERVATION_IN_PROGRESS,
  RESULT_CODES.SERVER_BUSY,
  RESULT_CODES.SERVER_ERROR,
]);

/**
 * 같은 신청서로 다시 신청해 볼 수 있는 실패인지. 다른 부킹을 처리 중(`R0014`), 동시 요청 초과(`00270`), 서버 오류(`00100`)만 참이다.
 * 정류장이나 신청 값이 문제가 아니라 서버가 그때 처리하지 못한 것이다. 이미 저장된 정류장이면 서버가 `R0003`으로 거절한다.
 */
export function isRetryableBookingError(errorCode: string | undefined): boolean {
  return errorCode !== undefined && RETRYABLE_BOOKING_ERRORS.has(errorCode);
}

/**
 * 신청 뒤 남길 선택. 다시 신청할 수 있는 이유(`isRetryableBookingError`)로 실패한 곳만 남긴다. 성공한 곳과 다른 이유로 실패한 곳은 뺀다. 순서는 그대로다.
 * 응답에 결과가 없는 정류장은 신청됐는지 알 수 없으므로 남겨 다시 신청할 수 있게 한다.
 */
export function selectionAfterBooking(selection: StopSelection, response: PartnerBookingCreateResponse): StopSelection {
  const settled = new Set(
    response.results
      .filter((result) => result.success || !isRetryableBookingError(result.errorCode))
      .map((result) => result.stopId),
  );
  return new Map([...selection].filter(([stopId]) => !settled.has(stopId)));
}
