import type { ManagedStopListParams } from '../api/grade-model';
import { notImplemented } from '../not-implemented';

export const STOP_GRADE_KEY_ROOT = 'admin-stop-grade';

export type StopGradeKey = readonly [typeof STOP_GRADE_KEY_ROOT, string, ...(string | number)[]];

/** 규칙은 `partnerKeys`와 같다. */
export const stopGradeKeys = {
  tables: (): StopGradeKey => notImplemented(),
  report: (tableId: string): StopGradeKey => notImplemented(tableId),
  managedStops: (params: ManagedStopListParams): StopGradeKey => notImplemented(params),
};

/** 등급표 화면의 키면 참. 올리기·적용·삭제 뒤 모두 다시 읽는다. */
export function isStopGradeKey(key: unknown): boolean {
  return notImplemented(key);
}
