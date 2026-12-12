'use client';

import useSWR from 'swr';
import { useMemo } from 'react';
import { kstToday } from '@/lib/api/date-serializer';
import {
  resolveVersionStatuses,
  toVersionListView,
  type Versioned,
  type VersionListView,
  type VersionStatus,
  type VersionStatusesOf,
} from '@/lib/api/sales-model';
import type { SalesKey } from '@/lib/sales/keys';

/**
 * 판(적용 시작일을 가진 버전) 목록 하나를 읽어 정렬하고 오늘(KST) 상태를 붙인다.
 * 네 판매 정책 화면이 쓰던 "조회 → 정렬 → 상태 계산" 흐름이다. 등록·삭제 뒤에는 `useRevalidateSales` 로 관련 키를 함께
 * 다시 불러온다.
 *
 * @param key `salesKeys` 로 만든 키. `null` 이면 읽지 않는다(고른 대상이 없을 때).
 * @param fetcher 키를 받아 도메인 서비스로 목록을 읽는다.
 * @param statusesOf 상태를 정하는 함수. 기본은 서버 상태 우선({@link resolveVersionStatuses}).
 */
export function useVersionList<T extends Versioned & { state?: VersionStatus | null }, K extends SalesKey>(
  key: K | null,
  fetcher: (key: K) => Promise<T[]>,
  statusesOf: VersionStatusesOf<T> = resolveVersionStatuses,
) {
  const { data, error, isLoading, mutate } = useSWR(key, fetcher);
  const today = kstToday();
  const view: VersionListView<T> = useMemo(
    () => toVersionListView(data ?? [], today, statusesOf),
    [data, today, statusesOf],
  );
  return { data, error, isLoading, mutate, today, ...view };
}
