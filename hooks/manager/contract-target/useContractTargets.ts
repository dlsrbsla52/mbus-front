'use client';

import { useCallback, useEffect, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { AdminContractTargetService } from '@/lib/api/admin/contract-target';
import type { ContractTarget, ContractTargetListParams } from '@/lib/api/contract-target-model';
import { similarContractTargets, similarSearchKeywords } from '@/lib/contract-target/form';
import { contractTargetKeys } from '@/lib/contract-target/keys';
import { partnerBookingRevalidationFilter } from '@/lib/partner-booking/keys';

/**
 * 계약 대상 목록. 조건이 모두 키에 들어가고, 조건을 바꾸는 동안 앞 목록을 그대로 보여 준다.
 * 결과를 검색어와 함께 보이는 곳은 `keepPreviousData: false`로 앞 검색어의 결과를 새 검색어 아래 보이지 않게 한다.
 */
export const useContractTargets = (params: ContractTargetListParams, { keepPreviousData = true } = {}) =>
  useSWR(contractTargetKeys.list(params), () => AdminContractTargetService.list(params), { keepPreviousData });

/** 검색어 하나로 받을 비슷한 이름 후보 수. */
const SIMILAR_PAGE_SIZE = 20;

/**
 * 적은 이름과 비슷한 사용 중인 계약 대상. 검색어 몇 개(`similarSearchKeywords`)로 찾아 합친 뒤 `similarContractTargets`로
 * 거른다. 이름이 비었으면 읽지 않는다.
 */
export const useSimilarContractTargets = (name: string) => {
  const keywords = similarSearchKeywords(name);
  return useSWR(keywords.length > 0 ? contractTargetKeys.similar(name) : null, async (): Promise<ContractTarget[]> => {
    const pages = await Promise.all(
      keywords.map((keyword) => AdminContractTargetService.list({ keyword, status: 'ACTIVE', size: SIMILAR_PAGE_SIZE })),
    );
    const candidates = new Map(pages.flatMap((page) => page.content).map((target) => [target.id, target]));
    return similarContractTargets(name, [...candidates.values()]);
  });
};

/** 계약 대상 하나. */
export const useContractTarget = (id: string) =>
  useSWR(contractTargetKeys.detail(id), () => AdminContractTargetService.detail(id));

/** 계약 대상을 등록하거나 고친 뒤 계약 대상과, 대상 이름을 보여 주는 부킹 목록·상세를 다시 읽는다. */
export function useRevalidateContractTargets() {
  const { mutate } = useSWRConfig();
  return useCallback(async (): Promise<void> => {
    await mutate(partnerBookingRevalidationFilter({ type: 'CONTRACT_TARGET' }));
  }, [mutate]);
}

/** 입력이 멈추고 `delay`가 지난 뒤의 값. 적을 때마다 검색하지 않게 한다. */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
