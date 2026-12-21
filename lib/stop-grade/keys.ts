import type { ManagedStopListParams } from '../api/grade-model';

export const STOP_GRADE_KEY_ROOT = 'admin-stop-grade';

export type StopGradeKey = readonly [typeof STOP_GRADE_KEY_ROOT, string, ...(string | number)[]];

/** 규칙은 `partnerKeys`와 같다. */
export const stopGradeKeys = {
  tables: (): StopGradeKey => [STOP_GRADE_KEY_ROOT, 'tables'],
  report: (tableId: string): StopGradeKey => [STOP_GRADE_KEY_ROOT, 'report', tableId],
  managedStops: ({ keyword, grade, page, size }: ManagedStopListParams): StopGradeKey => [
    STOP_GRADE_KEY_ROOT,
    'managed-stops',
    keyword?.trim() ?? '',
    grade ?? '',
    page ?? 0,
    size ?? 20,
  ],
};

/** 등급표 화면의 키면 참. 올리기·적용·삭제 뒤 모두 다시 읽는다. */
export function isStopGradeKey(key: unknown): boolean {
  return Array.isArray(key) && key[0] === STOP_GRADE_KEY_ROOT;
}
