import {
  EXISTING_SALE_OUTCOMES,
  type ExistingSaleOutcome,
  type ExistingSaleResponse,
  type ExistingSaleResult,
  type ExistingSaleRow,
} from '../api/grade-model';
import type { ChunkHalt } from './upload';

/**
 * 나눠 보낸 응답을 합친다. 개수는 더하고, `index`는 묶음마다 0부터 오므로 `묶음 순번 × chunkSize`를 더해 전체 순번으로 바꾼다.
 * 빈 목록이면 0과 `[]`. 보낼 때 쓴 `chunkSize`와 같은 값을 넣어야 한다.
 * 결과의 `index`가 그 묶음 안 자리(0부터)와 다르면 던진다. 줄과 결과가 어긋난 채 확인 표시가 다른 줄에 붙지 않게 한다.
 */
export function mergeSaleResponses(responses: readonly ExistingSaleResponse[], chunkSize: number = 1000): ExistingSaleResponse {
  return {
    readyCount: responses.reduce((sum, response) => sum + response.readyCount, 0),
    createdCount: responses.reduce((sum, response) => sum + response.createdCount, 0),
    results: responses.flatMap((response, chunk) =>
      response.results.map((result, position) => {
        if (result.index !== position) {
          throw new Error(`${chunk + 1}번째 묶음의 ${position + 1}번째 결과 순번(${result.index})이 보낸 자리와 다릅니다.`);
        }
        return { ...result, index: chunk * chunkSize + position };
      }),
    ),
  };
}

/**
 * 실제로 넣을 줄. 미리보기가 `READY`인 줄은 그대로, `NAME_DIFFERENT`는 `confirmedIndexes`에 있는 것만 `confirmed: true`를 달아 넣는다.
 * 나머지 결과의 줄은 확인했더라도 뺀다. 순서는 그대로다. `rows`와 `results`의 길이가 다르면 던진다.
 * `confirmedIndexes`는 결과의 `index`가 아니라 `results`의 배열 자리다.
 */
export function saleRowsToCreate(
  rows: readonly ExistingSaleRow[],
  results: readonly ExistingSaleResult[],
  confirmedIndexes: ReadonlySet<number>,
): ExistingSaleRow[] {
  if (rows.length !== results.length) {
    throw new Error(`보낸 줄(${rows.length})과 결과(${results.length})의 수가 다릅니다.`);
  }
  return rows.flatMap((row, i) => {
    const { outcome } = results[i];
    if (outcome === 'READY') return [row];
    if (outcome === 'NAME_DIFFERENT' && confirmedIndexes.has(i)) return [{ ...row, confirmed: true }];
    return [];
  });
}

/**
 * 넣기 응답을 보고 멈출지 정한다. 서버는 넣다가 예상 밖 오류가 나면 200으로 답하고 넣지 못한 줄을 `FAILED`로 준다(앞 줄은 저장돼 있다).
 * `FAILED`가 하나라도 있으면 멈춘다. `handledRows`는 `FAILED`가 아닌 줄 수다.
 */
export function saleCreateHalt({ results }: ExistingSaleResponse): ChunkHalt | null {
  const failedRows = results.filter(({ outcome }) => outcome === 'FAILED').length;
  if (failedRows === 0) return null;
  return {
    handledRows: results.length - failedRows,
    error: new Error(`서버에서 오류가 나 ${failedRows.toLocaleString('ko-KR')}줄을 넣지 못했습니다.`),
  };
}

/** 결과별 줄 수. 열한 가지가 항상 있고 없는 것은 0이다. */
export function countByOutcome(results: readonly ExistingSaleResult[]): Record<ExistingSaleOutcome, number> {
  const counts = Object.fromEntries(EXISTING_SALE_OUTCOMES.map((outcome) => [outcome, 0])) as Record<
    ExistingSaleOutcome,
    number
  >;
  for (const { outcome } of results) counts[outcome] += 1;
  return counts;
}

/** 부킹이 잡혀 있는 줄만. 화면이 따로 표시한다. */
export function salesWithActiveBooking(results: readonly ExistingSaleResult[]): ExistingSaleResult[] {
  return results.filter((result) => result.hasActiveBooking);
}

/** 확인 결과를 두고 판매분 넣기에서 할 수 있는 동작. `CREATE`는 넣기, `RECHECK`는 확인부터 다시 받기다. */
export type SaleCreateAction = 'CREATE' | 'RECHECK';

export interface SaleCreateState {
  /** 넣기 진행. `useChunkUpload`의 `status.phase`와 같다. */
  phase: 'idle' | 'sending' | 'stopped';
  /** 지금 확인 결과로 넣기가 한 번이라도 멈췄으면 `true`. 확인을 다시 받기 전까지 남는다. */
  interrupted: boolean;
}

/**
 * 확인 결과가 있을 때 판매분 넣기에서 다음에 할 수 있는 동작. 보내는 중이면 `[]`이다.
 * 넣기가 한 번이라도 멈췄으면(지금 멈춰 있거나 `interrupted`) 이어서 넣지 않고 확인부터 다시 받는다: `['RECHECK']`.
 * 그 밖에는 `['CREATE']`.
 */
export function saleCreateActions({ phase, interrupted }: SaleCreateState): SaleCreateAction[] {
  if (phase === 'sending') return [];
  if (phase === 'stopped' || interrupted) return ['RECHECK'];
  return ['CREATE'];
}
