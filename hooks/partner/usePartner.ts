'use client';

import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { PartnerService } from '@/lib/api/partner';
import type {
  BookingBoardParams,
  PartnerBookingListParams,
  PartnerStop,
  PartnerStopListParams,
} from '@/lib/api/partner-model';
import type { PageResult } from '@/lib/api/types';
import { isPartnerKey, partnerKeys } from '@/lib/partner/keys';
import type { DatedStops } from '@/lib/partner/stop-list';

/**
 * 희망 시작일 기준 상태가 붙은 정류장 목록. 조건을 바꾸는 동안 앞 목록을 그대로 두므로 어느 날짜의 목록인지 함께 돌려준다.
 * 화면은 `stopsOfDate`로 지금 날짜의 목록만 쓴다.
 */
export const usePartnerStops = (params: PartnerStopListParams) =>
  useSWR(
    partnerKeys.stops(params),
    (): Promise<DatedStops<PageResult<PartnerStop>>> =>
      PartnerService.stops(params).then((page) => ({ startDate: params.startDate, page })),
    { keepPreviousData: true },
  );

/** 모든 회사의 부킹된 정류장(최신순). */
export const useBookingBoard = (params: BookingBoardParams) =>
  useSWR(partnerKeys.board(params), () => PartnerService.board(params), { keepPreviousData: true });

/** 우리 회사 부킹 목록. */
export const usePartnerBookings = (params: PartnerBookingListParams) =>
  useSWR(partnerKeys.bookings(params), () => PartnerService.bookings(params), { keepPreviousData: true });

/** 우리 회사 부킹 하나와 이력. */
export const usePartnerBooking = (bookingId: string) =>
  useSWR(partnerKeys.booking(bookingId), () => PartnerService.booking(bookingId));

/** 신청·취소 뒤 정류장 목록, 현황판, 내 부킹, 머리글의 사용 수를 모두 다시 읽는 함수. */
export function useRevalidatePartner() {
  const { mutate } = useSWRConfig();
  return useCallback(async (): Promise<void> => {
    await mutate(isPartnerKey);
  }, [mutate]);
}
