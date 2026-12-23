'use client';

import useSWR, { useSWRConfig } from 'swr';
import { AdminPartnerAccountService } from '@/lib/api/admin/partner-account';
import { AdminSalesAgencyService } from '@/lib/api/admin/sales';
import { partnerMembers } from '@/lib/partner/account-list';

const PARTNER_MEMBERS_KEY = 'admin-partner-members';

/** 모든 파트너와 그 로그인 계정. 전체를 한 번에 주는 API가 없어 파트너마다 계정 목록을 읽는다. 하나라도 실패하면 오류다. */
export const usePartnerMembers = () =>
  useSWR(PARTNER_MEMBERS_KEY, async () => {
    const agencies = await AdminSalesAgencyService.list();
    const groups = await Promise.all(
      agencies.map(async (agency) => ({ agency, accounts: await AdminPartnerAccountService.list(agency.id) })),
    );
    return { agencies, members: partnerMembers(groups) };
  });

/** 계정을 만든 뒤 파트너 회원 목록을 다시 읽는다. */
export function usePartnerMembersRefresh() {
  const { mutate } = useSWRConfig();
  return () => mutate(PARTNER_MEMBERS_KEY);
}
