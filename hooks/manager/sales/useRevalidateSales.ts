'use client';

import { useCallback } from 'react';
import { useSWRConfig } from 'swr';
import { salesRevalidationFilter, type SalesChange } from '@/lib/sales/keys';

/**
 * 저장에 성공한 뒤 관련 판매 정책 데이터를 함께 다시 불러오는 함수를 돌려준다.
 * 예: 대행사 요율 등록 → 그 대행사의 요율 목록·상세와 대행사 목록. 무엇을 다시 부를지는
 * `lib/sales/keys.ts` 의 `salesRevalidationTargets` 가 정한다.
 *
 * 화면에 떠 있는 키는 바로 다시 읽고, 떠 있지 않은 키는 다음에 화면에 나올 때 다시 읽는다(SWR 기본 동작).
 */
export function useRevalidateSales() {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (change: SalesChange): Promise<void> => {
      await mutate(salesRevalidationFilter(change));
    },
    [mutate],
  );
}
