import { api } from '../client';
import { toApiLocalDate } from '../date-serializer';
import type { ApiResponse } from '../types';
import {
  requireList,
  toCommissionPolicyVersions,
  toCommissionPolicyVersionsBody,
  toCommissionRateTable,
  toEffectiveCommissionPolicy,
  toPremiumDistrictVersion,
  toSalesAgencyRate,
  type CommissionPolicyVersions,
  type CommissionPolicyVersionsInput,
  type CommissionPolicyVersionsRaw,
  type CommissionRateTable,
  type CommissionRateTableRaw,
  type EffectiveCommissionPolicy,
  type EffectiveCommissionPolicyRaw,
  type PremiumDistrictVersion,
  type PremiumDistrictVersionRaw,
  type SalesAgencyRate,
  type SalesAgencyRateBody,
  type SalesAgencyRateInput,
  type SalesAgencyRateRaw,
} from '../sales-model';

const RATE_TABLE_PATH = '/api/v1/admin/commission/rate-table';
const EFFECTIVE_PATH = '/api/v1/admin/commission/rate-table/effective';
const POLICY_VERSIONS_PATH = '/api/v1/admin/commission/policy-versions';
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
      requireList(list, '수수료율표').map(toCommissionRateTable),
    ),

  /**
   * `GET /api/v1/admin/commission/rate-table/effective?date=` — 기준일(LocalDate)에 적용되는 두 유형의 요율표와
   * 할증 자치구 판. 판이 없는 칸은 `null` 이다.
   */
  effective: (date: string): Promise<EffectiveCommissionPolicy> =>
    unwrap<EffectiveCommissionPolicyRaw>(api.get(EFFECTIVE_PATH, { params: { date: toApiLocalDate(date) } })).then(
      toEffectiveCommissionPolicy,
    ),

  /** `GET /api/v1/admin/commission/premium-district` — 할증 자치구 판 목록. */
  listPremiumDistricts: (): Promise<PremiumDistrictVersion[]> =>
    unwrap<PremiumDistrictVersionRaw[]>(api.get(PREMIUM_DISTRICT_PATH)).then((list) =>
      requireList(list, '우대 지역').map(toPremiumDistrictVersion),
    ),

  /**
   * `POST /api/v1/admin/commission/policy-versions` — 같은 시작일·사유로 인센티브형·급여형 요율표와 할증 자치구 판 중
   * 하나 이상을 한 번에 등록한다. 모두 저장되거나 하나도 저장되지 않는다. `ADMIN_MASTER` + `MANAGE` 전용.
   * 오류: 400 `A0047`(영역 없음)·`A0040`(시작일)·`A0041`·`A0042`(구간 칸)·`A0043`(자치구 중복)·`A0048`(지역 코드)·`00260`(칸 형식).
   */
  createPolicyVersions: (input: CommissionPolicyVersionsInput): Promise<CommissionPolicyVersions> =>
    unwrap<CommissionPolicyVersionsRaw>(api.post(POLICY_VERSIONS_PATH, toCommissionPolicyVersionsBody(input))).then(
      toCommissionPolicyVersions,
    ),

  /** `GET /api/v1/admin/commission/agency/{agencyId}/rate` — 대행사 요율 판 목록. */
  listAgencyRates: (agencyId: string): Promise<SalesAgencyRate[]> =>
    unwrap<SalesAgencyRateRaw[]>(api.get(agencyRatePath(agencyId))).then((list) =>
      requireList(list, '파트너 수수료율').map(toSalesAgencyRate),
    ),

  /** `POST /api/v1/admin/commission/agency/{agencyId}/rate` — 대행사 요율 새 판 등록. */
  createAgencyRate: (agencyId: string, input: SalesAgencyRateInput) => {
    const body: SalesAgencyRateBody = {
      rate: input.rate,
      effectiveFrom: toApiLocalDate(input.effectiveFrom),
      reason: input.reason,
    };
    return unwrap<unknown>(api.post(agencyRatePath(agencyId), body));
  },
};
