import type { ExistingSaleOutcome, ExistingSaleResponse, ExistingSaleResult, ExistingSaleRow } from '../api/grade-model';
import { notImplemented } from '../not-implemented';

/**
 * 나눠 보낸 응답을 합친다. 개수는 더하고, `index`는 묶음마다 0부터 오므로 `묶음 순번 × chunkSize`를 더해 전체 순번으로 바꾼다.
 * 빈 목록이면 0과 `[]`. 보낼 때 쓴 `chunkSize`와 같은 값을 넣어야 한다.
 */
export function mergeSaleResponses(responses: readonly ExistingSaleResponse[], chunkSize: number = 1000): ExistingSaleResponse {
  return notImplemented(responses, chunkSize);
}

/**
 * 실제로 넣을 줄. 미리보기가 `READY`인 줄은 그대로, `NAME_DIFFERENT`는 `confirmedIndexes`에 있는 것만 `confirmed: true`를 달아 넣는다.
 * 나머지 결과의 줄은 확인했더라도 뺀다. 순서는 그대로다. `rows`와 `results`의 길이가 다르면 던진다.
 */
export function saleRowsToCreate(
  rows: readonly ExistingSaleRow[],
  results: readonly ExistingSaleResult[],
  confirmedIndexes: ReadonlySet<number>,
): ExistingSaleRow[] {
  return notImplemented(rows, results, confirmedIndexes);
}

/** 결과별 줄 수. 열 가지가 항상 있고 없는 것은 0이다. */
export function countByOutcome(results: readonly ExistingSaleResult[]): Record<ExistingSaleOutcome, number> {
  return notImplemented(results);
}

/** 부킹이 잡혀 있는 줄만. 화면이 따로 표시한다. */
export function salesWithActiveBooking(results: readonly ExistingSaleResult[]): ExistingSaleResult[] {
  return notImplemented(results);
}
