import {
  toBookingApprovalResponse,
  toBookingSetting,
  type BookingApprovalInput,
  type BookingApprovalResponse,
  type BookingApprovalUpdateInput,
  type BookingSetting,
  type BookingSettingInput,
  type HoldChangeInput,
} from '../booking-approval-model';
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

const postApproval = (action: string, body: object): Promise<BookingApprovalResponse> =>
  unwrap<unknown>(api.post(`${BASE_PATH}/${action}`, body)).then(toBookingApprovalResponse);

/** 승인 기간은 LocalDate다. */
const withApiDates = <T extends { contractStartDate: string; contractEndDate: string }>(input: T): T => ({
  ...input,
  contractStartDate: toApiLocalDate(input.contractStartDate),
  contractEndDate: toApiLocalDate(input.contractEndDate),
});

const approvalBody = ({ reason, ...input }: BookingApprovalInput): BookingApprovalInput => ({
  ...withApiDates(input),
  reason: reason?.trim() || undefined,
});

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
    endedOnly,
    ...params
  }: AdminPartnerBookingListParams = {}): Promise<PageResult<AdminPartnerBooking>> =>
    unwrap<BackendPage<unknown>>(
      api.get(BASE_PATH, {
        params: {
          ...params,
          endedOnly: endedOnly || undefined,
          keyword: keyword?.trim() || undefined,
          createdFrom: createdFrom ? toApiLocalDate(createdFrom) : undefined,
          createdTo: createdTo ? toApiLocalDate(createdTo) : undefined,
        },
      }),
    ).then((result) => requirePageOf(result, '부킹', toAdminPartnerBooking)),

  /** `GET /api/v1/admin/reservation/partner-bookings/{bookingId}` — 부킹 하나와 이력. */
  detail: (bookingId: string): Promise<AdminPartnerBookingDetail> =>
    unwrap<unknown>(api.get(`${BASE_PATH}/${encodeURIComponent(bookingId)}`)).then(toAdminPartnerBookingDetail),

  /** `POST .../approve` — 승인. 사유가 비었으면 `reason`을 보내지 않는다. FE-7에서 화면을 `approveAll`로 옮기면 지운다. */
  approve: ({ bookingIds, reason }: { bookingIds: string[]; reason?: string }): Promise<BookingProcessResponse> =>
    postAction('approve', { bookingIds, reason: reason?.trim() || undefined }),

  /** `POST .../reject` — 반려. */
  reject: ({ bookingIds, reason }: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> =>
    postAction('reject', { bookingIds, reason: reason.trim() }),

  /** `POST .../cancel-approval` — 확정 취소. */
  cancelApproval: ({ bookingIds, reason }: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> =>
    postAction('cancel-approval', { bookingIds, reason: reason.trim() }),

  /**
   * `POST .../extend` — 기한 연장. `holdExpiresAt`은 `lib/partner-booking/extend.ts`의 `holdExpiresAtFromInput`이 만든 값이다.
   * 서버에서 `hold`가 이 경로를 대신한다. FE-7에서 화면을 `changeHold`로 옮기면 지운다.
   */
  extend: ({ bookingIds, holdExpiresAt }: { bookingIds: string[]; holdExpiresAt: string }): Promise<BookingProcessResponse> =>
    postAction('extend', { bookingIds, holdExpiresAt }),

  // ── 가부킹 완료(승인 그룹)·기한 변경·설정. 날짜는 `toApiLocalDate`를 거쳐 보낸다.

  /**
   * `POST .../approve/check` — 저장하지 않고 승인할 수 있는지만 본다. 잠그지 않는다. 결과에 `approvalGroupId`가 없다.
   * 요청 전체가 틀리면(회사 섞임 `R0021`, 대상 없음 `R0018`, 사용 중지 `R0019`, 날짜 400) 던진다. 건별로 걸린 것은 200에 `approved: false`다.
   */
  checkApproval: (input: BookingApprovalInput): Promise<BookingApprovalResponse> =>
    postApproval('approve/check', approvalBody(input)),

  /** `POST .../approve` — 전부 승인하거나 하나도 승인하지 않는다. 거절 규칙은 `checkApproval`과 같다. 사유가 비었으면 `reason`을 보내지 않는다. */
  approveAll: (input: BookingApprovalInput): Promise<BookingApprovalResponse> => postApproval('approve', approvalBody(input)),

  /** `POST .../approval/update` — 가부킹 완료의 기간과 계약 대상을 고친다. 고른 부킹만 새 그룹으로 옮기고, 하나라도 걸리면 아무것도 바꾸지 않는다. */
  updateApproval: (input: BookingApprovalUpdateInput): Promise<BookingApprovalResponse> =>
    postApproval('approval/update', withApiDates(input)),

  /** `POST .../hold` — 기한 변경. 건별 결과다. `lib/partner-booking/hold.ts`의 `toHoldChangeRequest`가 만든 값을 보낸다. */
  changeHold: (input: HoldChangeInput): Promise<BookingProcessResponse> => postAction('hold', input),

  /** `GET .../setting` — 기본 유지 기간. */
  setting: (): Promise<BookingSetting> => unwrap<unknown>(api.get(`${BASE_PATH}/setting`)).then(toBookingSetting),

  /** `PUT .../setting` — `lib/partner-booking/setting.ts`의 `toSettingRequest`가 만든 값을 보낸다. */
  updateSetting: (input: BookingSettingInput): Promise<BookingSetting> =>
    unwrap<unknown>(api.put(`${BASE_PATH}/setting`, input)).then(toBookingSetting),
};
