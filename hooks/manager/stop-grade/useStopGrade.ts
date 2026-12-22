'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import { AdminStopGradeService } from '@/lib/api/admin/stop-grade';
import type { ManagedStopListParams } from '@/lib/api/grade-model';
import { isGradePriceKey, isStopGradeKey, stopGradeKeys } from '@/lib/stop-grade/keys';

/** 올린 등급표 목록(최신순). */
export const useGradeTables = () => useSWR(stopGradeKeys.tables(), () => AdminStopGradeService.tables());

/** 등급표 하나의 확인 결과. */
export const useGradeReport = (tableId: string) =>
  useSWR(stopGradeKeys.report(tableId), () => AdminStopGradeService.report(tableId));

/** 관리 대상 정류장 목록. 페이지를 넘기는 동안 앞 페이지를 그대로 보여 준다. */
export const useManagedStops = (params: ManagedStopListParams) =>
  useSWR(stopGradeKeys.managedStops(params), () => AdminStopGradeService.managedStops(params), { keepPreviousData: true });

/** 올리기·적용·삭제 뒤 등급표 화면의 데이터를 모두 다시 읽는다. */
export function useRevalidateStopGrade() {
  const { mutate } = useSWRConfig();
  return useCallback(async (): Promise<void> => {
    await mutate(isStopGradeKey);
  }, [mutate]);
}

/** 등급별 단가 전체와 오늘 기준 상태. */
export const useGradePrices = () => useSWR(stopGradeKeys.gradePrices(), () => AdminStopGradeService.gradePrices());

/** 단가를 등록하거나 지운 뒤 단가 목록만 다시 읽는다(확정한 단가는 따로 복사돼 있어 부킹은 다시 읽지 않는다). */
export function useRevalidateGradePrices() {
  const { mutate } = useSWRConfig();
  return useCallback(async (): Promise<void> => {
    await mutate(isGradePriceKey);
  }, [mutate]);
}
