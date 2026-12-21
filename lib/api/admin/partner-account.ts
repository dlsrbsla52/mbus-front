import { api } from '../client';
import { toPartnerAccount, type PartnerAccount, type PartnerAccountCreateInput } from '../partner-model';
import { requireListOf } from '../response-values';
import type { ApiResponse } from '../types';

const accountsPath = (agencyId: string) => `/api/v1/admin/sales/agency/${encodeURIComponent(agencyId)}/accounts`;

const accountPath = (agencyId: string, memberId: string) => `${accountsPath(agencyId)}/${encodeURIComponent(memberId)}`;

const unwrap = <T>(p: Promise<{ data: ApiResponse<T> }>): Promise<T> =>
  p.then((res) => res.data.data);

/** 파트너 회사의 직원 계정 관리. 다른 회사의 계정이면 404 `A0051`이다. `ADMIN_MASTER`·`ADMIN_DEVELOPER` + `MANAGE` 전용. */
export const AdminPartnerAccountService = {
  /** `GET /api/v1/admin/sales/agency/{agencyId}/accounts` — 계정 목록. */
  list: (agencyId: string): Promise<PartnerAccount[]> =>
    unwrap<unknown>(api.get(accountsPath(agencyId))).then((list) => requireListOf(list, '파트너 계정', toPartnerAccount)),

  /** `POST .../accounts` — 계정 만들기. 아이디(`00250`)와 이메일(`00251`)이 이미 있으면 거절된다. */
  create: (agencyId: string, input: PartnerAccountCreateInput): Promise<PartnerAccount> =>
    unwrap<unknown>(api.post(accountsPath(agencyId), input)).then(toPartnerAccount),

  /** `POST .../accounts/{memberId}/temporary-password` — 임시 비밀번호. 다음 로그인에서 바꿔야 한다. */
  issueTemporaryPassword: (agencyId: string, memberId: string, password: string): Promise<void> =>
    unwrap<unknown>(api.post(`${accountPath(agencyId, memberId)}/temporary-password`, { password })).then(() => undefined),

  /** `PUT .../accounts/{memberId}/suspend` — 정지. */
  suspend: (agencyId: string, memberId: string, reason: string): Promise<void> =>
    unwrap<unknown>(api.put(`${accountPath(agencyId, memberId)}/suspend`, { reason })).then(() => undefined),

  /** `PUT .../accounts/{memberId}/unsuspend` — 정지 해제. */
  unsuspend: (agencyId: string, memberId: string, reason: string): Promise<void> =>
    unwrap<unknown>(api.put(`${accountPath(agencyId, memberId)}/unsuspend`, { reason })).then(() => undefined),

  /** `POST .../accounts/{memberId}/logout` — 모든 기기에서 로그아웃. */
  logout: (agencyId: string, memberId: string): Promise<void> =>
    unwrap<unknown>(api.post(`${accountPath(agencyId, memberId)}/logout`)).then(() => undefined),
};
