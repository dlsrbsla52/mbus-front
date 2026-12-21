import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import {
  toAdminPartnerBooking,
  toAdminPartnerBookingDetail,
  toBookingProcessResponse,
  type AdminPartnerBooking,
  type AdminPartnerBookingDetail,
  type AdminPartnerBookingListParams,
  type BookingProcessResponse,
} from '../partner-model';
import { requirePageOf } from '../response-values';
import type { ApiResponse, BackendPage, PageResult } from '../types';

const BASE_PATH = '/api/v1/admin/reservation/partner-bookings';

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

const postAction = (action: string, body: object): Promise<BookingProcessResponse> =>
  unwrap<unknown>(api.post(`${BASE_PATH}/${action}`, body)).then(toBookingProcessResponse);

/**
 * 파트너 부킹 관리. 처리는 한 번에 1~100건이고, 일부가 실패해도 200이며 건별 결과가 온다.
 * 승인·반려·확정 취소의 사유는 파트너에게 보인다. `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminPartnerBookingService = {
  /** `GET /api/v1/admin/reservation/partner-bookings` — 신청일(`createdFrom`·`createdTo`)은 양 끝을 포함한다. */
  list: ({
    keyword,
    createdFrom,
    createdTo,
    ...params
  }: AdminPartnerBookingListParams = {}): Promise<PageResult<AdminPartnerBooking>> =>
    unwrap<BackendPage<unknown>>(
      api.get(BASE_PATH, {
        params: {
          ...params,
          keyword: keyword?.trim() || undefined,
          createdFrom: createdFrom ? toApiLocalDate(createdFrom) : undefined,
          createdTo: createdTo ? toApiLocalDate(createdTo) : undefined,
        },
      }),
    ).then((result) => requirePageOf(result, '부킹', toAdminPartnerBooking)),

  /** `GET /api/v1/admin/reservation/partner-bookings/{bookingId}` — 부킹 하나와 이력. */
  detail: (bookingId: string): Promise<AdminPartnerBookingDetail> =>
    unwrap<unknown>(api.get(`${BASE_PATH}/${encodeURIComponent(bookingId)}`)).then(toAdminPartnerBookingDetail),

  /** `POST .../approve` — 승인. 사유가 비었으면 `reason`을 보내지 않는다. */
  approve: ({ bookingIds, reason }: { bookingIds: string[]; reason?: string }): Promise<BookingProcessResponse> =>
    postAction('approve', { bookingIds, reason: reason?.trim() || undefined }),

  /** `POST .../reject` — 반려. */
  reject: ({ bookingIds, reason }: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> =>
    postAction('reject', { bookingIds, reason: reason.trim() }),

  /** `POST .../cancel-approval` — 확정 취소. */
  cancelApproval: ({ bookingIds, reason }: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> =>
    postAction('cancel-approval', { bookingIds, reason: reason.trim() }),

  /** `POST .../extend` — 기한 연장. `holdExpiresAt`은 `lib/partner-booking/extend.ts`의 `holdExpiresAtFromInput`이 만든 값이다. */
  extend: ({ bookingIds, holdExpiresAt }: { bookingIds: string[]; holdExpiresAt: string }): Promise<BookingProcessResponse> =>
    postAction('extend', { bookingIds, holdExpiresAt }),
};
