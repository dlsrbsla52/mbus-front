import type { RouteFileImportResponse } from '../api/grade-model';

export const UPLOAD_CHUNK_SIZE = 1000;

/** 순서대로 나눈다. 2,500줄이면 1,000·1,000·500이고 1,000줄이면 하나, 빈 목록이면 `[]`. `size`가 1보다 작으면 던진다. */
export function chunkRows<T>(rows: readonly T[], size: number = UPLOAD_CHUNK_SIZE): T[][] {
  if (size < 1) throw new Error(`묶음 크기는 1 이상이어야 합니다: ${size}`);
  const chunks: T[][] = [];
  for (let start = 0; start < rows.length; start += size) chunks.push(rows.slice(start, start + size));
  return chunks;
}

export interface SendChunksOptions {
  /** 몇 번째 묶음부터 보낼지(0부터). 이어서 보낼 때 앞 결과의 `nextIndex`를 넣는다. */
  startAt?: number;
  /** 묶음 하나를 보낼 때마다 끝난 묶음 수(앞서 보낸 것 포함)와 전체 묶음 수를 준다. */
  onProgress?: (done: number, total: number) => void;
}

export interface SendChunksResult<R> {
  /** 이번에 성공한 묶음의 응답. 순서는 보낸 순서다. */
  results: R[];
  /** 다음에 보낼 묶음. 모두 끝났으면 묶음 수와 같다. */
  nextIndex: number;
  /** 멈춘 이유. 모두 끝났으면 `null`. */
  error: unknown;
}

/** 묶음을 하나씩 차례로 보낸다(동시에 보내지 않는다). 하나가 실패하면 멈추고 그 묶음을 `nextIndex`로 준다. 이 함수는 던지지 않는다. */
export async function sendChunks<T, R>(
  chunks: readonly T[][],
  send: (rows: T[]) => Promise<R>,
  { startAt = 0, onProgress }: SendChunksOptions = {},
): Promise<SendChunksResult<R>> {
  const results: R[] = [];
  for (let index = startAt; index < chunks.length; index += 1) {
    try {
      results.push(await send(chunks[index]));
    } catch (error) {
      return { results, nextIndex: index, error };
    }
    onProgress?.(index + 1, chunks.length);
  }
  return { results, nextIndex: chunks.length, error: null };
}

/** 노선정류소 응답을 합친다. 개수는 더하고 거절 목록은 순서대로 잇는다. 빈 목록이면 모두 0과 `[]`. */
export function mergeRouteImports(responses: readonly RouteFileImportResponse[]): RouteFileImportResponse {
  return {
    insertedCount: responses.reduce((sum, response) => sum + response.insertedCount, 0),
    existingCount: responses.reduce((sum, response) => sum + response.existingCount, 0),
    rejectedCount: responses.reduce((sum, response) => sum + response.rejectedCount, 0),
    rejected: responses.flatMap((response) => response.rejected),
  };
}
