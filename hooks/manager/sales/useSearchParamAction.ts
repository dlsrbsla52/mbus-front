'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * 주소의 검색 값 하나(`?register=pricing`, `?agency=<id>`)와 그 값을 지우는 함수. 개요의 링크가 다른 화면의 드로어를
 * 바로 열 때 쓴다. 드로어를 닫으면 값을 지워 새로고침해도 다시 열리지 않게 한다.
 * `useSearchParams` 를 쓰므로 이 훅을 쓰는 화면은 `Suspense` 안에 둔다.
 */
export function useSearchParamAction(name: string): [string | null, () => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const value = params.get(name);
  const clear = useCallback(() => {
    if (!params.has(name)) return;
    const next = new URLSearchParams(params.toString());
    next.delete(name);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [name, params, pathname, router]);
  return [value, clear];
}
