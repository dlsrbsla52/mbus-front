import { api } from '../client';
import {
  toContractTarget,
  type ContractTarget,
  type ContractTargetCreateInput,
  type ContractTargetListParams,
  type ContractTargetUpdateInput,
} from '../contract-target-model';
import { requirePageOf } from '../response-values';
import type { ApiResponse, BackendPage, PageResult } from '../types';

const BASE_PATH = '/api/v1/admin/reservation/contract-targets';

const targetPath = (id: string) => `${BASE_PATH}/${encodeURIComponent(id)}`;

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/**
 * 계약 대상 관리. `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용이고 경로는 `/api/v1/admin/reservation/contract-targets`다.
 * 삭제 API는 없다. 사용 중지는 `update`로 `status: 'INACTIVE'`를 보낸다.
 */
export const AdminContractTargetService = {
  /** `GET .../contract-targets` — 검색어가 비었거나 공백뿐이면 보내지 않는다. `size`는 1~100. */
  list: ({ keyword, ...params }: ContractTargetListParams = {}): Promise<PageResult<ContractTarget>> =>
    unwrap<BackendPage<unknown>>(api.get(BASE_PATH, { params: { ...params, keyword: keyword?.trim() || undefined } })).then(
      (page) => requirePageOf(page, '계약 대상', toContractTarget),
    ),
  /** `GET .../contract-targets/{id}` — 없으면 404 `R0018`. */
  detail: (id: string): Promise<ContractTarget> => unwrap<unknown>(api.get(targetPath(id))).then(toContractTarget),
  /** `POST .../contract-targets` — 201. `lib/contract-target/form.ts`의 `toContractTargetInput`이 만든 값을 보낸다. */
  create: (input: ContractTargetCreateInput): Promise<ContractTarget> =>
    unwrap<unknown>(api.post(BASE_PATH, input)).then(toContractTarget),
  /** `PUT .../contract-targets/{id}` */
  update: (id: string, input: ContractTargetUpdateInput): Promise<ContractTarget> =>
    unwrap<unknown>(api.put(targetPath(id), input)).then(toContractTarget),
};
