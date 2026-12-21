import type {
  BookingBoardParams, BookingBoardStop, PartnerBooking, PartnerBookingCreateInput, PartnerBookingCreateResponse,
  PartnerBookingDetail, PartnerBookingListParams, PartnerMe, PartnerStop, PartnerStopListParams,
} from './partner-model';
import type { PageResult } from './types';
import { notImplemented } from '../not-implemented';

export const PartnerService = {
  /** `GET /api/v1/partner/me` */
  me: (): Promise<PartnerMe> => notImplemented(),
  /** `GET /api/v1/partner/stops` */
  stops: (params: PartnerStopListParams): Promise<PageResult<PartnerStop>> => notImplemented(params),
  /** `GET /api/v1/partner/booking-board` */
  board: (params: BookingBoardParams = {}): Promise<PageResult<BookingBoardStop>> => notImplemented(params),
  /** `POST /api/v1/partner/bookings`. 일부가 실패해도 200이다. */
  book: (input: PartnerBookingCreateInput): Promise<PartnerBookingCreateResponse> => notImplemented(input),
  /** `GET /api/v1/partner/bookings` */
  bookings: (params: PartnerBookingListParams = {}): Promise<PageResult<PartnerBooking>> => notImplemented(params),
  /** `GET /api/v1/partner/bookings/{bookingId}` */
  booking: (bookingId: string): Promise<PartnerBookingDetail> => notImplemented(bookingId),
  /** `DELETE /api/v1/partner/bookings/{bookingId}` */
  cancel: (bookingId: string): Promise<void> => notImplemented(bookingId),
};
