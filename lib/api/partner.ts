import { api } from './client';
import { toApiLocalDate } from './date-serializer';
import {
  toBookingBoardStop,
  toPartnerBooking,
  toPartnerBookingCreateResponse,
  toPartnerBookingDetail,
  toPartnerMe,
  toPartnerStop,
  type BookingBoardParams,
  type BookingBoardStop,
  type PartnerBooking,
  type PartnerBookingCreateInput,
  type PartnerBookingCreateResponse,
  type PartnerBookingDetail,
  type PartnerBookingListParams,
  type PartnerMe,
  type PartnerStop,
  type PartnerStopCheckParams,
  type PartnerStopListParams,
} from './partner-model';
import { requireListOf, requirePageOf } from './response-values';
import type { ApiResponse, BackendPage, PageResult } from './types';

const BOOKINGS_PATH = '/api/v1/partner/bookings';

const bookingPath = (bookingId: string) => `${BOOKINGS_PATH}/${encodeURIComponent(bookingId)}`;

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/** 파트너 화면의 API. 관리자 사이트로 로그인한 `PARTNER` 전용이고, 서버가 로그인한 직원의 회사로 범위를 정한다. */
export const PartnerService = {
  /** `GET /api/v1/partner/me` — 회사 이름, 한도와 사용 수, 내가 마지막 신청에 쓴 담당자(`lastContact`). */
  me: (): Promise<PartnerMe> => unwrap<unknown>(api.get('/api/v1/partner/me')).then(toPartnerMe),

  /**
   * `GET /api/v1/partner/stops` — 부킹할 수 있는 정류장과 희망 시작일 기준 상태.
   * 설계 변경 2: `contractMonths`가 있으면 함께 보낸다(그 기간으로 상태를 정한다). 없으면 보내지 않는다.
   */
  stops: ({ keyword, startDate, contractMonths, page, size }: PartnerStopListParams): Promise<PageResult<PartnerStop>> =>
    unwrap<BackendPage<unknown>>(
      api.get('/api/v1/partner/stops', {
        params: { keyword: keyword?.trim() || undefined, startDate: toApiLocalDate(startDate), contractMonths, page, size },
      }),
    ).then((result) => requirePageOf(result, '정류장', toPartnerStop)),

  /**
   * `GET /api/v1/partner/stops/check` — 9자리 정류장 ID나 4·5자리 번호로 정류장을 정확히 찾아 상태와 함께 준다.
   * 번호가 같은 정류장이 여럿이면 모두, 없거나 등급이 없으면 빈 목록이다. 형식이 틀리면 400이다. 날짜는 `toApiLocalDate`를 거친다.
   */
  checkStop: ({ code, startDate, contractMonths }: PartnerStopCheckParams): Promise<PartnerStop[]> =>
    unwrap<unknown>(
      api.get('/api/v1/partner/stops/check', {
        params: { code: code.trim(), startDate: toApiLocalDate(startDate), contractMonths },
      }),
    ).then((list) => requireListOf(list, '정류장', toPartnerStop)),

  /** `GET /api/v1/partner/booking-board` — 모든 회사의 부킹과 판매된 계약. 회사와 병원 이름은 오지 않는다. */
  board: ({ keyword, page, size }: BookingBoardParams = {}): Promise<PageResult<BookingBoardStop>> =>
    unwrap<BackendPage<unknown>>(
      api.get('/api/v1/partner/booking-board', { params: { keyword: keyword?.trim() || undefined, page, size } }),
    ).then((result) => requirePageOf(result, '부킹 현황', toBookingBoardStop)),

  /** `POST /api/v1/partner/bookings` — 신청. 일부가 실패해도 200이고 정류장별 결과가 온다. 병원명, 개월 수, 담당자 셋은 필수다. */
  book: (input: PartnerBookingCreateInput): Promise<PartnerBookingCreateResponse> =>
    unwrap<unknown>(
      api.post(BOOKINGS_PATH, { ...input, desiredStartDate: toApiLocalDate(input.desiredStartDate) }),
    ).then(toPartnerBookingCreateResponse),

  /** `GET /api/v1/partner/bookings` — 우리 회사 부킹. */
  bookings: ({ keyword, status, page, size }: PartnerBookingListParams = {}): Promise<PageResult<PartnerBooking>> =>
    unwrap<BackendPage<unknown>>(
      api.get(BOOKINGS_PATH, { params: { keyword: keyword?.trim() || undefined, status, page, size } }),
    ).then((result) => requirePageOf(result, '부킹', toPartnerBooking)),

  /** `GET /api/v1/partner/bookings/{bookingId}` — 부킹 하나와 이력. */
  booking: (bookingId: string): Promise<PartnerBookingDetail> =>
    unwrap<unknown>(api.get(bookingPath(bookingId))).then(toPartnerBookingDetail),

  /** `DELETE /api/v1/partner/bookings/{bookingId}` — 신청 취소. 승인 대기만 된다(409 `R0004`). */
  cancel: (bookingId: string): Promise<void> => unwrap<unknown>(api.delete(bookingPath(bookingId))).then(() => undefined),
};
