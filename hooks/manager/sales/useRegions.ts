'use client';

import useSWR, { type SWRConfiguration } from 'swr';
import { useMemo } from 'react';
import { AdminRegionService } from '@/lib/api/admin/region';
import { buildRegionLookup, districtLabel, isSidoCode, type RegionLookup } from '@/lib/api/region-model';
import { salesKeys } from '@/lib/sales/keys';

/** 기준 데이터라 포커스·재연결로 다시 읽지 않고, 한 번 읽으면 페이지에 있는 동안 그대로 쓴다. */
const REFERENCE_DATA: SWRConfiguration = {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  revalidateIfStale: false,
  dedupingInterval: 60 * 60 * 1000,
};

/** 시도 목록(코드순). */
export const useSidoRegions = () => useSWR(salesKeys.regions('SIDO'), () => AdminRegionService.sidos(), REFERENCE_DATA);

/** 시도 하나의 시군구 목록. 시도 코드가 2자리 숫자가 아니면(예전 자유 문자열 값) 읽지 않는다. */
export const useSigunguRegions = (sidoCode: string | null | undefined) =>
  useSWR(
    sidoCode && isSidoCode(sidoCode) ? salesKeys.regions('SIGUNGU', sidoCode) : null,
    ([, , , parentCode]) => AdminRegionService.sigungus(parentCode),
    REFERENCE_DATA,
  );

/**
 * 코드 → 지역 이름(할증 자치구 칩·타임라인·개요). 시도 목록과 모든 시군구를 한 번씩 읽는다.
 * 아직 못 읽었거나 실패하면 `lookup` 이 `null` 이고, 표시는 원문 코드로 한다(코드 확인 필요로 단정하지 않는다).
 */
export function useRegionLookup() {
  const sidos = useSidoRegions();
  const sigungus = useSWR(salesKeys.regions('SIGUNGU'), () => AdminRegionService.allSigungus(), REFERENCE_DATA);
  const lookup: RegionLookup | null = useMemo(
    () => (sidos.data && sigungus.data ? buildRegionLookup(sidos.data, sigungus.data) : null),
    [sidos.data, sigungus.data],
  );
  const labelOf = useMemo(
    () => (district: { sidoCode: string; sigunguCode: string }) => districtLabel(district, lookup).text,
    [lookup],
  );
  return { lookup, labelOf, error: sidos.error ?? sigungus.error };
}
