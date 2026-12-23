'use client';

import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { PartnerService } from '@/lib/api/partner';
import type {
  BookingBoardParams,
  PartnerBookingListParams,
  PartnerStop,
  PartnerStopCheckParams,
  PartnerStopListParams,
} from '@/lib/api/partner-model';
import type { PageResult } from '@/lib/api/types';
import { isPartnerKey, partnerKeys } from '@/lib/partner/keys';
import type { PeriodStops } from '@/lib/partner/stop-list';

/** 내 정보(회사, 한도와 사용 수, 내가 마지막 신청에 쓴 담당자). 머리글과 신청 팝업이 함께 쓴다. */
export const usePartnerMe = () => useSWR(partnerKeys.me(), PartnerService.me);

/**
 * 기간(희망 시작일과 계약 개월 수) 기준 상태가 붙은 정류장 목록. 조건을 바꾸는 동안 앞 목록을 그대로 두므로 어느 기간의 목록인지
 * 함께 돌려준다. 화면은 `stopsOfPeriod`로 지금 기간의 목록만 쓴다.
 */
export const usePartnerStops = (params: PartnerStopListParams) =>
  useSWR(
    partnerKeys.stops(params),
    (): Promise<PeriodStops<PageResult<PartnerStop>>> =>
      PartnerService.stops(params).then((page) => ({
        startDate: params.startDate,
        ...(params.contractMonths === undefined ? {} : { contractMonths: params.contractMonths }),
        page,
      })),
    { keepPreviousData: true },
  );

/** 정류장 번호나 ID로 한 곳 확인. `null`이면 묻지 않는다(코드 형식이 틀렸다). 앞 코드의 결과를 새 코드 아래 보이지 않게 쥐지 않는다. */
export const usePartnerStopCheck = (params: PartnerStopCheckParams | null) =>
  useSWR(params ? partnerKeys.stopCheck(params) : null, () => (params ? PartnerService.checkStop(params) : []));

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
