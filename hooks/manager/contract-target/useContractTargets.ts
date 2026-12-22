'use client';

import { useCallback, useEffect, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { AdminContractTargetService } from '@/lib/api/admin/contract-target';
import type { ContractTargetListParams } from '@/lib/api/contract-target-model';
import { contractTargetKeys } from '@/lib/contract-target/keys';
import { partnerBookingRevalidationFilter } from '@/lib/partner-booking/keys';

/** 계약 대상 목록. 조건이 모두 키에 들어가고, 조건을 바꾸는 동안 앞 목록을 그대로 보여 준다. `null`이면 읽지 않는다. */
export const useContractTargets = (params: ContractTargetListParams | null) =>
  useSWR(params ? contractTargetKeys.list(params) : null, () => AdminContractTargetService.list(params ?? {}), {
    keepPreviousData: true,
  });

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
