import type { GradeReport, GradeTable } from '../api/grade-model';

/** 적용할 수 없는 이유. `canActivate`가 참이면 `null`. 막는 오류가 있으면 개수를, `RETIRED`면 지난 등급표라고 알린다. 둘 다 아니어도 `canActivate`가 거짓이면 이유를 준다. */
export function activateBlockedReason(report: GradeReport): string | null {
  if (report.canActivate) return null;
  if (report.blockingErrorCount > 0) {
    return `고쳐야 할 오류가 ${report.blockingErrorCount.toLocaleString('ko-KR')}건 있어 적용할 수 없습니다.`;
  }
  if (report.table.status === 'RETIRED') return '지난 등급표는 다시 적용할 수 없습니다. 새 등급표로 올려 주세요.';
  return '지금은 이 등급표를 적용할 수 없습니다. 화면을 새로고침한 뒤 다시 확인해 주세요.';
}

/** 적용해도 등록되지 않는 정류장 수. DB에 없는 곳(`missingCount`)과 코드가 다른 곳(`codeMismatchCount`)의 합이다. 목록 길이가 아니라 개수를 쓴다. */
export function unregisteredStopCount(report: Pick<GradeReport, 'missingCount' | 'codeMismatchCount'>): number {
  return report.missingCount + report.codeMismatchCount;
}

export type GradeTableAction = 'UPLOAD' | 'REPORT' | 'ACTIVATE' | 'REACTIVATE' | 'DELETE';

/** 등급표 상태별로 켤 동작. `DRAFT`: 올리기·확인·적용·삭제, `CURRENT`: 확인·다시 적용, `RETIRED`: 확인. 순서는 적은 그대로다. */
export function availableTableActions(status: GradeTable['status']): GradeTableAction[] {
  switch (status) {
    case 'DRAFT':
      return ['UPLOAD', 'REPORT', 'ACTIVATE', 'DELETE'];
    case 'CURRENT':
      return ['REPORT', 'REACTIVATE'];
    default:
      return ['REPORT'];
  }
}
