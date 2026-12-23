import { formatKstDateTime } from '../api/date-serializer';
import type { MemberStatus } from '../api/member';
import type { PartnerAccount } from '../api/partner-model';
import type { SalesAgency } from '../api/sales-model';
import type { PageResult } from '../api/types';

/** 회원 관리의 파트너 회원 한 줄. 계정에 소속 회사를 붙인다. */
export interface PartnerMember extends PartnerAccount {
  agencyId: string;
  agencyName: string;
}

/** 파트너 회원 조건. 빈 문자열은 전체다. 가입일은 한국 날짜(`YYYY-MM-DD`)이고 양 끝을 포함한다. */
export interface PartnerMemberFilters {
  keyword: string;
  status: MemberStatus | '';
  agencyId: string;
  createdFrom: string;
  createdTo: string;
}

export const EMPTY_PARTNER_MEMBER_FILTERS: PartnerMemberFilters = {
  keyword: '',
  status: '',
  agencyId: '',
  createdFrom: '',
  createdTo: '',
};

/** 회사별 계정을 한 목록으로 모은다. 최근 가입한 순서다. */
export function partnerMembers(
  groups: readonly { agency: Pick<SalesAgency, 'id' | 'name'>; accounts: readonly PartnerAccount[] }[],
): PartnerMember[] {
  return groups
    .flatMap(({ agency, accounts }) => accounts.map((account) => ({ ...account, agencyId: agency.id, agencyName: agency.name })))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** 조건에 맞는 회원의 한 쪽. `page`는 0부터이고, 없는 쪽이면 마지막 쪽을 준다. */
export function partnerMemberPage(
  members: readonly PartnerMember[],
  filters: PartnerMemberFilters,
  page: number,
  size: number,
): PageResult<PartnerMember> {
  const keyword = filters.keyword.trim().toLowerCase();
  const matched = members.filter((member) => {
    const joinedOn = formatKstDateTime(member.createdAt).slice(0, 10);
    return (
      (!keyword || [member.memberName, member.loginId, member.email].some((text) => text.toLowerCase().includes(keyword))) &&
      (!filters.status || member.status === filters.status) &&
      (!filters.agencyId || member.agencyId === filters.agencyId) &&
      (!filters.createdFrom || joinedOn >= filters.createdFrom) &&
      (!filters.createdTo || joinedOn <= filters.createdTo)
    );
  });
  const totalPages = Math.ceil(matched.length / size);
  const current = Math.min(page, Math.max(totalPages - 1, 0));
  return {
    content: matched.slice(current * size, (current + 1) * size),
    page: current,
    size,
    totalElements: matched.length,
    totalPages,
  };
}
