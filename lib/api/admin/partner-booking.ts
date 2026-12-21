import type {
  AdminPartnerBooking, AdminPartnerBookingDetail, AdminPartnerBookingListParams, BookingProcessResponse,
} from '../partner-model';
import type { PageResult } from '../types';
import { notImplemented } from '../../not-implemented';

export const AdminPartnerBookingService = {
  list: (params: AdminPartnerBookingListParams = {}): Promise<PageResult<AdminPartnerBooking>> => notImplemented(params),
  detail: (bookingId: string): Promise<AdminPartnerBookingDetail> => notImplemented(bookingId),
  /** 사유가 비었으면 `reason`을 보내지 않는다. */
  approve: (input: { bookingIds: string[]; reason?: string }): Promise<BookingProcessResponse> => notImplemented(input),
  reject: (input: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> => notImplemented(input),
  cancelApproval: (input: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> => notImplemented(input),
  extend: (input: { bookingIds: string[]; holdExpiresAt: string }): Promise<BookingProcessResponse> => notImplemented(input),
};
