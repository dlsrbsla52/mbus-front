'use client';

import { useCallback, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/components/common/PageSizeSelect';
import { kstToday } from '@/lib/api/date-serializer';
import type { SellerListParams } from '@/lib/api/sales-model';
import { parseSellerListQuery, sellerListQueryValues } from '@/lib/sales/seller-list';

/**
 * 판매자 목록 조건(기준일·유형·검색어·페이지·행 수)을 주소 검색 값으로 둔다. 뒤로가기·새로고침·링크 공유에서 조건이 유지된다.
 * `useSearchParams` 를 쓰므로 이 훅을 쓰는 화면은 `Suspense` 안에 둔다.
 */
export function useSellerListQuery() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const today = kstToday();
  const query = useMemo(
    () => parseSellerListQuery(searchParams, today, PAGE_SIZE_OPTIONS, DEFAULT_PAGE_SIZE),
    [searchParams, today],
  );

  /** 조건을 바꾼다. 기본값은 주소에서 빼고, 다른 검색 값은 그대로 둔다. 화면을 맨 위로 옮기지 않는다. */
  const update = useCallback(
    (next: SellerListParams) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [name, value] of Object.entries(sellerListQueryValues(next, today, DEFAULT_PAGE_SIZE))) {
        if (value === undefined) params.delete(name);
        else params.set(name, value);
      }
      const search = params.toString();
      router.push(search ? `${pathname}?${search}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams, today],
  );

  return { query, today, update };
}
