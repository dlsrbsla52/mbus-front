import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import type { ApiResponse } from '../types';
import {
  requireList,
  toCommissionRateTable,
  toPremiumDistrictVersion,
  toSalesAgencyRate,
  type CommissionRateTable,
  type CommissionRateTableInput,
  type CommissionRateTableRaw,
  type PremiumDistrictVersion,
  type PremiumDistrictVersionInput,
  type PremiumDistrictVersionRaw,
  type SalesAgencyRate,
  type SalesAgencyRateInput,
  type SalesAgencyRateRaw,
} from '../sales-model';

const RATE_TABLE_PATH = '/api/v1/admin/commission/rate-table';
const PREMIUM_DISTRICT_PATH = '/api/v1/admin/commission/premium-district';

const agencyRatePath = (agencyId: string) => `/api/v1/admin/commission/agency/${encodeURIComponent(agencyId)}/rate`;

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/**
 * 수수료 요율 관리. 판매자 유형별 요율표, 할증 자치구, 대행사별 요율을 적용 시작일을 가진 판으로 쌓는다.
 * 적용 시작일은 이번 달 1일(KST) 이후만 받는다(400 `A0040`). 요율은 판매월이 끝난 뒤 정산 때 고정되므로
 * 이번 달 안의 늦은 입력은 받고, 지난달 이전은 소급하지 않는다.
 * 같은 시작일로 다시 등록하면 `revision` 이 하나 오르고 그 시작일에서는 가장 큰 판만 적용된다.
 * 조회는 `ADMIN_MASTER`·`ADMIN_DEVELOPER`, 등록은 `ADMIN_MASTER` 만 할 수 있다(모두 `MANAGE`).
 */
export const AdminCommissionRateService = {
  /** `GET /api/v1/admin/commission/rate-table` — 두 유형의 요율표 판 전체. */
  listTables: (): Promise<CommissionRateTable[]> =>
    unwrap<CommissionRateTableRaw[]>(api.get(RATE_TABLE_PATH)).then((list) =>
      requireList(list, '요율표').map(toCommissionRateTable),
    ),

  /** `POST /api/v1/admin/commission/rate-table` — 요율표 새 판 등록. */
  createTable: (input: CommissionRateTableInput) =>
    unwrap<unknown>(
      api.post(RATE_TABLE_PATH, {
        sellerType: input.sellerType,
        effectiveFrom: toApiLocalDate(input.effectiveFrom),
        baseRate: input.baseRate,
        premiumRate: input.premiumRate,
        lowTierCount: input.lowTierCount,
        lowTierRate: input.lowTierRate,
        premiumCountsTowardTier: input.premiumCountsTowardTier,
        reason: input.reason,
      }),
    ),

  /** `GET /api/v1/admin/commission/premium-district` — 할증 자치구 판 목록. */
  listPremiumDistricts: (): Promise<PremiumDistrictVersion[]> =>
    unwrap<PremiumDistrictVersionRaw[]>(api.get(PREMIUM_DISTRICT_PATH)).then((list) =>
      requireList(list, '할증 자치구').map(toPremiumDistrictVersion),
    ),

  /** `POST /api/v1/admin/commission/premium-district` — 할증 자치구 새 판 등록. */
  createPremiumDistricts: (input: PremiumDistrictVersionInput) =>
    unwrap<unknown>(
      api.post(PREMIUM_DISTRICT_PATH, {
        effectiveFrom: toApiLocalDate(input.effectiveFrom),
        districts: input.districts,
        reason: input.reason,
      }),
    ),

  /** `GET /api/v1/admin/commission/agency/{agencyId}/rate` — 대행사 요율 판 목록. */
  listAgencyRates: (agencyId: string): Promise<SalesAgencyRate[]> =>
    unwrap<SalesAgencyRateRaw[]>(api.get(agencyRatePath(agencyId))).then((list) =>
      requireList(list, '대행사 요율').map(toSalesAgencyRate),
    ),

  /** `POST /api/v1/admin/commission/agency/{agencyId}/rate` — 대행사 요율 새 판 등록. */
  createAgencyRate: (agencyId: string, input: SalesAgencyRateInput) =>
    unwrap<unknown>(
      api.post(agencyRatePath(agencyId), {
        rate: input.rate,
        effectiveFrom: toApiLocalDate(input.effectiveFrom),
        reason: input.reason,
      }),
    ),
};
