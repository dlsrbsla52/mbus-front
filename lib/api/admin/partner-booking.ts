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
import type {
  BookingApproveInput,
  BookingConfirmInput,
  BookingConfirmResponse,
  BookingConfirmUpdateInput,
  BookingRevertInput,
  ConfirmNotesInput,
} from '../booking-confirm-model';
import { api } from '../client';
import { notImplemented } from '../../not-implemented';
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
 * 파트너 부킹 관리. 처리는 한 번에 1~100건이다. 승인·반려·가부킹 취소·기한 변경·확정 되돌리기는 일부가 실패해도 200이며 건별 결과가 오고,
 * 확정과 확정 정보 수정은 전부 되거나 하나도 되지 않는다(설계 변경 2). 승인·반려·가부킹 취소·되돌리기의 사유는 파트너에게 보인다.
 * `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminPartnerBookingService = {
  /**
   * `GET /api/v1/admin/reservation/partner-bookings` — 신청일(`createdFrom`·`createdTo`)은 양 끝을 포함한다.
   * 설계 변경 2: 같은 그룹 고르기는 `confirmGroupId`로 보낸다(`approvalGroupId`는 보내지 않는다).
   */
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

  /** `POST .../reject` — 반려. */
  reject: ({ bookingIds, reason }: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> =>
    postAction('reject', { bookingIds, reason: reason.trim() }),

  /** `POST .../cancel-approval` — 가부킹 취소. */
  cancelApproval: ({ bookingIds, reason }: { bookingIds: string[]; reason: string }): Promise<BookingProcessResponse> =>
    postAction('cancel-approval', { bookingIds, reason: reason.trim() }),

  // ── 승인·확정(설계 변경 2). 날짜는 `toApiLocalDate`를 거쳐 보낸다.

  /** `POST .../approve` — 건별 승인. 회사가 섞여도 된다. 사유가 비었거나 공백뿐이면 `reason`을 보내지 않는다. */
  approve: (input: BookingApproveInput): Promise<BookingProcessResponse> => notImplemented(input),

  /**
   * `POST .../confirm/check` — 저장하지 않고 확정할 수 있는지와 건마다 채울 값(등급, 단가, 지역)을 준다. 잠그지 않는다. `confirmGroupId`가 없다.
   * 요청 전체가 틀리면(회사 섞임 `R0021`, 대상 없음 `R0018`, 사용 중지 `R0019`, 400) 던진다. 건별로 걸린 것은 200에 `confirmed: false`다.
   */
  checkConfirm: (input: BookingConfirmInput): Promise<BookingConfirmResponse> => notImplemented(input),

  /** `POST .../confirm` — 전부 확정하거나 하나도 확정하지 않는다. 거절 규칙은 `checkConfirm`과 같다. */
  confirm: (input: BookingConfirmInput): Promise<BookingConfirmResponse> => notImplemented(input),

  /** `POST .../confirm/update` — 확정의 기간, 계약 대상, 부킹일, 납부 방식과 건마다 단가·지역을 고친다. 고른 부킹만 새 그룹으로 옮긴다. */
  updateConfirm: (input: BookingConfirmUpdateInput): Promise<BookingConfirmResponse> => notImplemented(input),

  /** `PUT .../{bookingId}/confirm-notes` — 확정 줄의 글자 칸 넷을 모두 보내 바꾼다(빠진 칸은 비운다). 확정이 아니면 409 `R0006`. */
  updateConfirmNotes: (bookingId: string, input: ConfirmNotesInput): Promise<void> => notImplemented(bookingId, input),

  /** `POST .../confirm/revert` — 건별로 확정을 가부킹 완료로 되돌린다. 정류장은 계속 잡혀 있다. 사유는 필수다. */
  revertConfirm: (input: BookingRevertInput): Promise<BookingProcessResponse> => notImplemented(input),

  // ── 아래 셋은 설계 변경 1(승인에 기간·계약 대상)의 것이다. 백엔드에서 없어지므로 화면을 확정 단계로 바꾸면 지운다.

  /**
   * @deprecated 백엔드에서 `approve/check`가 없어진다. 화면과 함께 지운다.
   * `POST .../approve/check` — 저장하지 않고 승인할 수 있는지만 본다. 잠그지 않는다. 결과에 `approvalGroupId`가 없다.
   * 요청 전체가 틀리면(회사 섞임 `R0021`, 대상 없음 `R0018`, 사용 중지 `R0019`, 날짜 400) 던진다. 건별로 걸린 것은 200에 `approved: false`다.
   */
  checkApproval: (input: BookingApprovalInput): Promise<BookingApprovalResponse> =>
    postApproval('approve/check', approvalBody(input)),

  /** @deprecated `approve`(건별)로 바뀐다. `POST .../approve` — 전부 승인하거나 하나도 승인하지 않는다. 거절 규칙은 `checkApproval`과 같다. 사유가 비었으면 `reason`을 보내지 않는다. */
  approveAll: (input: BookingApprovalInput): Promise<BookingApprovalResponse> => postApproval('approve', approvalBody(input)),

  /** @deprecated `updateConfirm`으로 바뀐다. `POST .../approval/update` — 가부킹 완료의 기간과 계약 대상을 고친다. 고른 부킹만 새 그룹으로 옮기고, 하나라도 걸리면 아무것도 바꾸지 않는다. */
  updateApproval: (input: BookingApprovalUpdateInput): Promise<BookingApprovalResponse> =>
    postApproval('approval/update', withApiDates(input)),

  // ── 기한 변경·설정

  /** `POST .../hold` — 기한 변경. 가부킹 신청과 완료만 된다(확정은 `R0006`). 건별 결과다. `lib/partner-booking/hold.ts`의 `toHoldChangeRequest`가 만든 값을 보낸다. */
  changeHold: (input: HoldChangeInput): Promise<BookingProcessResponse> => postAction('hold', input),

  /** `GET .../setting` — 기본 유지 기간. */
  setting: (): Promise<BookingSetting> => unwrap<unknown>(api.get(`${BASE_PATH}/setting`)).then(toBookingSetting),

  /** `PUT .../setting` — `lib/partner-booking/setting.ts`의 `toSettingRequest`가 만든 값을 보낸다. */
  updateSetting: (input: BookingSettingInput): Promise<BookingSetting> =>
    unwrap<unknown>(api.put(`${BASE_PATH}/setting`, input)).then(toBookingSetting),
};
