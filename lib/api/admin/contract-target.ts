import type {
  ContractTarget,
  ContractTargetCreateInput,
  ContractTargetListParams,
  ContractTargetUpdateInput,
} from '../contract-target-model';
import type { PageResult } from '../types';
import { notImplemented } from '../../not-implemented';

/**
 * 계약 대상 관리. `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용이고 경로는 `/api/v1/admin/reservation/contract-targets`다.
 * 삭제 API는 없다. 사용 중지는 `update`로 `status: 'INACTIVE'`를 보낸다.
 */
export const AdminContractTargetService = {
  /** `GET .../contract-targets` — 검색어가 비었거나 공백뿐이면 보내지 않는다. `size`는 1~100. */
  list: (params: ContractTargetListParams = {}): Promise<PageResult<ContractTarget>> => notImplemented(params),
  /** `GET .../contract-targets/{id}` — 없으면 404 `R0018`. */
  detail: (id: string): Promise<ContractTarget> => notImplemented(id),
  /** `POST .../contract-targets` — 201. `lib/contract-target/form.ts`의 `toContractTargetInput`이 만든 값을 보낸다. */
  create: (input: ContractTargetCreateInput): Promise<ContractTarget> => notImplemented(input),
  /** `PUT .../contract-targets/{id}` */
  update: (id: string, input: ContractTargetUpdateInput): Promise<ContractTarget> => notImplemented(id, input),
};
