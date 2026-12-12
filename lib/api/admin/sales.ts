import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import type { ApiResponse } from '../types';
import {
  requireList,
  toSalesAgency,
  toSellerTypePeriod,
  toSellerTypePeriodCancelResult,
  type SalesAgency,
  type SalesAgencyCreateInput,
  type SalesAgencyRaw,
  type SalesAgencyUpdateInput,
  type SellerTypePeriod,
  type SellerTypePeriodCancelRaw,
  type SellerTypePeriodCancelResult,
  type SellerTypePeriodInput,
  type SellerTypePeriodRaw,
} from '../sales-model';

const AGENCY_PATH = '/api/v1/admin/sales/agency';

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/**
 * 대행사(파트너사) 관리. 대행사는 로그인 계정이 없는 조직 데이터다.
 * `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용.
 */
export const AdminSalesAgencyService = {
  /** `GET /api/v1/admin/sales/agency` — 대행사 목록(거래 중지 포함). */
  list: (): Promise<SalesAgency[]> =>
    unwrap<SalesAgencyRaw[]>(api.get(AGENCY_PATH)).then((list) => requireList(list, '대행사').map(toSalesAgency)),

  /** `POST /api/v1/admin/sales/agency` — 대행사 등록. */
  create: (input: SalesAgencyCreateInput) =>
    unwrap<unknown>(api.post(AGENCY_PATH, { name: input.name.trim() })),

  /** `PUT /api/v1/admin/sales/agency/{agencyId}` — 이름·상태 수정. */
  update: (agencyId: string, input: SalesAgencyUpdateInput) =>
    unwrap<unknown>(
      api.put(`${AGENCY_PATH}/${encodeURIComponent(agencyId)}`, { name: input.name.trim(), status: input.status }),
    ),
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
  create: (memberId: string, input: SellerTypePeriodInput) =>
    unwrap<unknown>(
      api.post(sellerTypePath(memberId), {
        sellerType: input.sellerType,
        effectiveFrom: toApiLocalDate(input.effectiveFrom),
        reason: input.reason,
      }),
    ),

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
