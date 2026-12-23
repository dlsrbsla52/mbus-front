import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import { toPageResult, type ApiResponse, type BackendPage, type PageResult } from '../types';
import {
  requireList,
  toSeller,
  toSalesAgency,
  toSellerTypePeriod,
  toSellerTypePeriodCancelResult,
  type SalesAgency,
  type SalesAgencyCreateBody,
  type SalesAgencyCreateInput,
  type SalesAgencyRaw,
  type SalesAgencyUpdateBody,
  type SalesAgencyUpdateInput,
  type Seller,
  type SellerListParams,
  type SellerRaw,
  type SellerTypePeriod,
  type SellerTypePeriodBody,
  type SellerTypePeriodCancelRaw,
  type SellerTypePeriodCancelResult,
  type SellerTypePeriodInput,
  type SellerTypePeriodRaw,
} from '../sales-model';

const AGENCY_PATH = '/api/v1/admin/sales/agency';

const agencyPath = (agencyId: string) => `${AGENCY_PATH}/${encodeURIComponent(agencyId)}`;

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/**
 * 대행사(파트너사) 관리. 직원의 로그인 계정은 `partner-account.ts` 의 `AdminPartnerAccountService` 로 관리한다.
 * `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminSalesAgencyService = {
  /** `GET /api/v1/admin/sales/agency` — 대행사 목록(거래 중지 포함). */
  list: (): Promise<SalesAgency[]> =>
    unwrap<SalesAgencyRaw[]>(api.get(AGENCY_PATH)).then((list) => requireList(list, '파트너').map(toSalesAgency)),

  /** `GET /api/v1/admin/sales/agency/{agencyId}` — 대행사 하나. */
  detail: (agencyId: string): Promise<SalesAgency> =>
    unwrap<SalesAgencyRaw>(api.get(agencyPath(agencyId))).then(toSalesAgency),

  /** `POST /api/v1/admin/sales/agency` — 대행사 등록. 등록한 대행사를 돌려준다(바로 상세를 열 때 쓴다). */
  create: (input: SalesAgencyCreateInput): Promise<SalesAgency> => {
    const body: SalesAgencyCreateBody = { name: input.name.trim() };
    return unwrap<SalesAgencyRaw>(api.post(AGENCY_PATH, body)).then(toSalesAgency);
  },

  /** `PUT /api/v1/admin/sales/agency/{agencyId}` — 이름·상태 수정. */
  update: (agencyId: string, input: SalesAgencyUpdateInput): Promise<SalesAgency> => {
    const body: SalesAgencyUpdateBody = { name: input.name.trim(), status: input.status };
    return unwrap<SalesAgencyRaw>(api.put(agencyPath(agencyId), body)).then(toSalesAgency);
  },
};

const sellerTypePath = (memberId: string) => `/api/v1/admin/sales/seller/${encodeURIComponent(memberId)}/type`;

/**
 * 관리자 회원의 판매자 유형(급여형·인센티브형) 기간. 권한(회원 유형)과 따로 관리한다.
 * 시작일은 이번 달 1일(KST) 이후이고(400 `A0040`), 새 기간을 등록하면 백엔드가 열려 있던 이전 기간의 종료일을
 * 채운다. 등록은 활성 관리자 회원만 받고, 취소는 회원 상태를 보지 않는다.
 * `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminSellerTypeService = {
  /** `GET /api/v1/admin/sales/seller/{memberId}/type` — 기간 목록. */
  list: (memberId: string): Promise<SellerTypePeriod[]> =>
    unwrap<SellerTypePeriodRaw[]>(api.get(sellerTypePath(memberId))).then((list) =>
      requireList(list, '판매자 유형 기간').map(toSellerTypePeriod),
    ),

  /** `POST /api/v1/admin/sales/seller/{memberId}/type` — 새 기간 등록. */
  create: (memberId: string, input: SellerTypePeriodInput) => {
    const body: SellerTypePeriodBody = {
      sellerType: input.sellerType,
      effectiveFrom: toApiLocalDate(input.effectiveFrom),
      reason: input.reason,
    };
    return unwrap<unknown>(api.post(sellerTypePath(memberId), body));
  },

  /**
   * `DELETE /api/v1/admin/sales/seller/{memberId}/type/{periodId}` — 마지막 기간 취소.
   * 시작일이 이번 달 1일(KST) 이후인 마지막 기간만 취소된다(409 `A0045` 마지막 기간 아님, 409 `A0046` 지난달 이전 시작,
   * 404 `A0044` 그 회원의 기간 아님). 그 기간을 넣을 때 자동으로 끝났던 이전 기간은 종료일이 다시 비워져 `reopened` 로 온다.
   */
  cancel: (memberId: string, periodId: string): Promise<SellerTypePeriodCancelResult> =>
    unwrap<SellerTypePeriodCancelRaw>(
      api.delete(`${sellerTypePath(memberId)}/${encodeURIComponent(periodId)}`),
    ).then(toSellerTypePeriodCancelResult),
};

/**
 * 판매자 목록. 판매자 유형 기간을 넣을 수 있는 활성 관리자를 기준일 유형·다음 기간·지금 취소할 수 있는 기간과 함께
 * 페이지로 준다(가입일 최신순). 유형 조건은 페이지 전에 거른다. `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminSellerService = {
  /** `GET /api/v1/admin/sales/sellers` */
  list: (params: SellerListParams): Promise<PageResult<Seller>> =>
    unwrap<BackendPage<SellerRaw>>(
      api.get('/api/v1/admin/sales/sellers', {
        params: {
          date: toApiLocalDate(params.date),
          sellerType: params.sellerType,
          keyword: params.keyword?.trim() || undefined,
          page: params.page,
          size: params.size,
        },
      }),
    ).then((page) => {
      if (!page || !Array.isArray(page.items)) throw new Error('서버 응답 형식이 맞지 않습니다: 판매자 목록이 없습니다.');
      return toPageResult(page, toSeller);
    }),
};
