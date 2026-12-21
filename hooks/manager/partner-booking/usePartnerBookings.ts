'use client';

import { useCallback } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { AdminPartnerBookingService } from '@/lib/api/admin/partner-booking';
import type { AdminPartnerBookingListParams } from '@/lib/api/partner-model';
import { isPartnerBookingKey, partnerBookingKeys } from '@/lib/partner-booking/keys';

/** 부킹 관리 목록. 조건이 모두 키에 들어가고, 조건을 바꾸는 동안 앞 목록을 그대로 보여 준다. */
export const usePartnerBookings = (params: AdminPartnerBookingListParams) =>
  useSWR(partnerBookingKeys.list(params), () => AdminPartnerBookingService.list(params), { keepPreviousData: true });

/** 부킹 하나의 전체 값과 이력. */
export const usePartnerBooking = (bookingId: string) =>
  useSWR(partnerBookingKeys.detail(bookingId), () => AdminPartnerBookingService.detail(bookingId));

/** 부킹을 처리한 뒤 목록과 상세를 모두 다시 읽는 함수. */
export function useRevalidatePartnerBookings() {
  const { mutate } = useSWRConfig();
  return useCallback(async (): Promise<void> => {
    await mutate(isPartnerBookingKey);
  }, [mutate]);
}
