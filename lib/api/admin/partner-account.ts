import type { PartnerAccount, PartnerAccountCreateInput } from '../partner-model';
import { notImplemented } from '../../not-implemented';

export const AdminPartnerAccountService = {
  list: (agencyId: string): Promise<PartnerAccount[]> => notImplemented(agencyId),
  create: (agencyId: string, input: PartnerAccountCreateInput): Promise<PartnerAccount> => notImplemented(agencyId, input),
  issueTemporaryPassword: (agencyId: string, memberId: string, password: string): Promise<void> =>
    notImplemented(agencyId, memberId, password),
  suspend: (agencyId: string, memberId: string, reason: string): Promise<void> => notImplemented(agencyId, memberId, reason),
  unsuspend: (agencyId: string, memberId: string, reason: string): Promise<void> => notImplemented(agencyId, memberId, reason),
  logout: (agencyId: string, memberId: string): Promise<void> => notImplemented(agencyId, memberId),
};
