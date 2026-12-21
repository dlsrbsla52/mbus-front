import type { RouteFileImportResponse } from '../api/grade-model';
import { notImplemented } from '../not-implemented';

export const UPLOAD_CHUNK_SIZE = 1000;

/** 순서대로 나눈다. 2,500줄이면 1,000·1,000·500이고 1,000줄이면 하나, 빈 목록이면 `[]`. `size`가 1보다 작으면 던진다. */
export function chunkRows<T>(rows: readonly T[], size: number = UPLOAD_CHUNK_SIZE): T[][] {
  return notImplemented(rows, size);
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
export function sendChunks<T, R>(
  chunks: readonly T[][],
  send: (rows: T[]) => Promise<R>,
  options: SendChunksOptions = {},
): Promise<SendChunksResult<R>> {
  return notImplemented(chunks, send, options);
}

/** 노선정류소 응답을 합친다. 개수는 더하고 거절 목록은 순서대로 잇는다. 빈 목록이면 모두 0과 `[]`. */
export function mergeRouteImports(responses: readonly RouteFileImportResponse[]): RouteFileImportResponse {
  return notImplemented(responses);
}
