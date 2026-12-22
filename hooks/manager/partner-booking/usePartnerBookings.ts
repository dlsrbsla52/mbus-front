'use client';

import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import type { AdminPartnerBookingListParams } from '@/lib/api/partner-model';
import { partnerBookingKeys, partnerBookingRevalidationFilter, type PartnerBookingChange } from '@/lib/partner-booking/keys';

/** 부킹 관리 목록. 조건이 모두 키에 들어가고, 조건을 바꾸는 동안 앞 목록을 그대로 보여 준다. */
export const usePartnerBookings = (params: AdminPartnerBookingListParams) =>
  useSWR(partnerBookingKeys.list(params), () => AdminPartnerBookingService.list(params), { keepPreviousData: true });

/** 부킹 하나의 전체 값과 이력. */
export const usePartnerBooking = (bookingId: string) =>
  useSWR(partnerBookingKeys.detail(bookingId), () => AdminPartnerBookingService.detail(bookingId));

/** 기본 유지 기간. 신청과 승인 때 만료 일시를 정한다. */
export const useBookingSetting = () => useSWR(partnerBookingKeys.setting(), () => AdminPartnerBookingService.setting());

/** 저장에 성공한 뒤 바꾼 일(`PartnerBookingChange`)에 맞는 키를 다시 읽는 함수. 부킹을 처리했으면 목록과 상세를 다시 읽는다. */
export function useRevalidatePartnerBookings() {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (change: PartnerBookingChange = { type: 'BOOKINGS' }): Promise<void> => {
      await mutate(partnerBookingRevalidationFilter(change));
    },
    [mutate],
  );
}
