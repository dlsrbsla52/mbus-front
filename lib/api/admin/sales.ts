import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import type { ApiResponse } from '../types';
import {
  toSalesAgency,
  toSellerTypePeriod,
  type SalesAgency,
  type SalesAgencyCreateInput,
  type SalesAgencyRaw,
  type SalesAgencyUpdateInput,
  type SellerTypePeriod,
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
    api.get<ApiResponse<SalesAgencyRaw[]>>(AGENCY_PATH).then((res) => (res.data.data ?? []).map(toSalesAgency)),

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
 * 시작일은 오늘(KST) 이후이고, 새 기간을 등록하면 백엔드가 열려 있던 이전 기간의 종료일을 채운다.
 * 활성 관리자 회원만 받는다.
 */
export const AdminSellerTypeService = {
  /** `GET /api/v1/admin/sales/seller/{memberId}/type` — 기간 목록. */
  list: (memberId: string): Promise<SellerTypePeriod[]> =>
    api
      .get<ApiResponse<SellerTypePeriodRaw[]>>(sellerTypePath(memberId))
      .then((res) => (res.data.data ?? []).map(toSellerTypePeriod)),

  /** `POST /api/v1/admin/sales/seller/{memberId}/type` — 새 기간 등록. */
  create: (memberId: string, input: SellerTypePeriodInput) =>
    unwrap<unknown>(
      api.post(sellerTypePath(memberId), {
        sellerType: input.sellerType,
        effectiveFrom: toApiLocalDate(input.effectiveFrom),
        reason: input.reason,
      }),
    ),
};
