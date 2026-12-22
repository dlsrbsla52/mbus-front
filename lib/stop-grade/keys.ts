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
  /** 등급별 단가 목록. 조건이 없어 늘 같은 키이고 종류가 다른 키와 다르다. */
  gradePrices: (): StopGradeKey => [STOP_GRADE_KEY_ROOT, 'grade-prices'],
};

/** 등급표 화면의 키면 참. 올리기·적용·삭제 뒤 모두 다시 읽는다. */
export function isStopGradeKey(key: unknown): boolean {
  return Array.isArray(key) && key[0] === STOP_GRADE_KEY_ROOT;
}

/**
 * 등급별 단가 키면 참. 단가를 등록하거나 지운 뒤 `mutate(isGradePriceKey)`로 단가 목록만 다시 읽는다
 * (등급표, 관리 대상 정류장, 부킹 관리의 키는 고르지 않는다. 확정한 단가는 따로 복사돼 있다).
 * 문자열, `null`, 빈 배열, 다른 화면의 키는 거짓이다.
 */
export function isGradePriceKey(key: unknown): boolean {
  return isStopGradeKey(key) && (key as StopGradeKey)[1] === 'grade-prices';
}
