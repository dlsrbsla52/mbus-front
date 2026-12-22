import type { StopPeriod } from './selection';

/** 희망 시작일과 함께 둔 정류장 목록. 정류장 상태는 희망 시작일에 따라 다르다. */
export interface DatedStops<T> {
  startDate: string;
  page: T;
}

/**
 * 화면에 보일 정류장 목록. 다른 희망 시작일로 받은 목록이면 `undefined`다.
 * 날짜를 바꾼 뒤 새 목록을 받는 동안이나 받지 못했을 때 이전 날짜의 상태로 정류장을 고르지 않게 한다.
 */
export function stopsOfDate<T>(loaded: DatedStops<T> | undefined, startDate: string): T | undefined {
  return loaded?.startDate === startDate ? loaded.page : undefined;
}

/** 기간(희망 시작일과 계약 개월 수)과 함께 둔 정류장 목록. 설계 변경 2: 상태는 개월 수에 따라서도 다르다. */
export interface PeriodStops<T> extends StopPeriod {
  page: T;
}

/**
 * 화면에 보일 정류장 목록. 희망 시작일과 계약 개월 수가 모두 같은 기간으로 받은 목록이면 그 목록, 아니면 `undefined`다.
 * 개월 수가 없는 것과 있는 것은 다른 기간이다. 기간을 바꾼 뒤 새 목록을 받는 동안 이전 기간의 상태로 정류장을 고르지 않게 한다.
 */
export function stopsOfPeriod<T>(loaded: PeriodStops<T> | undefined, period: StopPeriod): T | undefined {
  return loaded?.startDate === period.startDate && loaded.contractMonths === period.contractMonths ? loaded.page : undefined;
}
