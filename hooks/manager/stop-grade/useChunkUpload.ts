'use client';

import { useState } from 'react';
import { UPLOAD_CHUNK_SIZE, chunkRows, sendChunks } from '@/lib/stop-grade/upload';

interface UploadJob<T, R> {
  chunks: T[][];
  totalRows: number;
  send: (rows: T[]) => Promise<R>;
  /** 지금까지 성공한 묶음의 응답. */
  results: R[];
  nextIndex: number;
}

export interface UploadStatus {
  phase: 'idle' | 'sending' | 'stopped';
  sentRows: number;
  totalRows: number;
  /** 멈춘 이유. `stopped`일 때만 있다. */
  error: unknown;
}

/** `start`·`resume`의 결과. `done`이 아니면 중간에 멈춘 것이고, `results`는 그때까지 성공한 묶음의 응답이다(앞서 보낸 것 포함). */
export interface UploadOutcome<R> {
  done: boolean;
  results: R[];
}

const IDLE: UploadStatus = { phase: 'idle', sentRows: 0, totalRows: 0, error: null };

/**
 * 줄을 1,000줄씩 나눠 보낸다. `start`와 `resume`은 보낸 결과(`UploadOutcome`)를 돌려준다.
 * 멈추면 `resume`으로 실패한 묶음부터 이어서 보낸다. 앞서 보낸 줄은 다시 보내지 않는다.
 */
export function useChunkUpload<T, R>() {
  const [job, setJob] = useState<UploadJob<T, R> | null>(null);
  const [status, setStatus] = useState<UploadStatus>(IDLE);

  const reset = () => {
    setJob(null);
    setStatus(IDLE);
  };

  const run = async (current: UploadJob<T, R>): Promise<UploadOutcome<R>> => {
    const { chunks, totalRows, send } = current;
    const progress = (phase: UploadStatus['phase'], sentChunks: number, error: unknown = null) =>
      setStatus({ phase, sentRows: Math.min(sentChunks * UPLOAD_CHUNK_SIZE, totalRows), totalRows, error });

    progress('sending', current.nextIndex);
    const { results, nextIndex, error } = await sendChunks(chunks, send, {
      startAt: current.nextIndex,
      onProgress: (done) => progress('sending', done),
    });
    const next = { ...current, results: [...current.results, ...results], nextIndex };
    if (nextIndex < chunks.length) {
      setJob(next);
      progress('stopped', nextIndex, error);
      return { done: false, results: next.results };
    }
    reset();
    return { done: true, results: next.results };
  };

  const start = (rows: readonly T[], send: (rows: T[]) => Promise<R>) =>
    run({ chunks: chunkRows(rows), totalRows: rows.length, send, results: [], nextIndex: 0 });
  const resume = (): Promise<UploadOutcome<R>> => (job ? run(job) : Promise.resolve({ done: false, results: [] }));

  return { status, start, resume, reset };
}
