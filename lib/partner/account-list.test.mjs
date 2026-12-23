import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EMPTY_PARTNER_MEMBER_FILTERS, partnerMemberPage, partnerMembers } from './account-list.ts';

const agency = (id, name) => ({ id, name, status: 'ACTIVE' });
const account = (loginId, over = {}) => ({
  memberId: `m-${loginId}`,
  loginId,
  memberName: '김직원',
  email: `${loginId}@example.invalid`,
  phoneNumber: '01000000000',
  status: 'ACTIVE',
  passwordChangeRequired: false,
  createdAt: '2026-12-01T00:00:00Z',
  ...over,
});
const ids = (page) => page.content.map((m) => m.loginId);
const find = (members, over = {}, page = 0, size = 20) =>
  partnerMemberPage(members, { ...EMPTY_PARTNER_MEMBER_FILTERS, ...over }, page, size);

describe('회원 관리의 파트너 회원 목록', () => {
  it('회사별 계정을 한 목록으로 모으고 회사를 붙여 최근 가입한 순서로 둔다', () => {
    const members = partnerMembers([
      { agency: agency('a', '가회사'), accounts: [account('old1'), account('new1', { createdAt: '2026-12-03T00:00:00Z' })] },
      { agency: agency('b', '나회사'), accounts: [account('mid1', { createdAt: '2026-12-02T00:00:00Z' })] },
    ]);
    assert.deepEqual(members.map((m) => [m.loginId, m.agencyId, m.agencyName]), [
      ['new1', 'a', '가회사'],
      ['mid1', 'b', '나회사'],
      ['old1', 'a', '가회사'],
    ]);
  });

  const members = partnerMembers([
    { agency: agency('a', '가회사'), accounts: [account('Alpha', { memberName: '이하나' }), account('beta', { status: 'SUSPENDED' })] },
    { agency: agency('b', '나회사'), accounts: [account('gamma', { createdAt: '2026-12-02T15:00:00Z' })] },
  ]);

  it('검색어는 이름·아이디·이메일 어디든 들어 있으면 찾고 대소문자와 앞뒤 공백을 가리지 않는다', () => {
    assert.deepEqual(ids(find(members, { keyword: ' alph ' })), ['Alpha']);
    assert.deepEqual(ids(find(members, { keyword: '하나' })), ['Alpha']);
    assert.deepEqual(ids(find(members, { keyword: 'gamma@example' })), ['gamma']);
    assert.deepEqual(ids(find(members, { keyword: '없는말' })), []);
  });

  it('상태와 파트너로 거르고 조건이 여럿이면 모두 맞는 것만 남긴다', () => {
    assert.deepEqual(ids(find(members, { status: 'SUSPENDED' })), ['beta']);
    assert.deepEqual(ids(find(members, { agencyId: 'b' })), ['gamma']);
    assert.deepEqual(ids(find(members, { agencyId: 'b', status: 'SUSPENDED' })), []);
  });

  it('가입일은 한국 날짜로 비교하고 양 끝 날을 포함한다', () => {
    assert.deepEqual(ids(find(members, { createdFrom: '2026-12-03', createdTo: '2026-12-03' })), ['gamma']);
    assert.deepEqual(ids(find(members, { createdTo: '2026-12-02' })).sort(), ['Alpha', 'beta']);
    assert.deepEqual(ids(find(members, { createdFrom: '2026-12-04' })), []);
  });

  it('쪽을 나누고 목록이 줄어 없는 쪽이면 마지막 쪽을 준다', () => {
    const first = find(members, {}, 0, 2);
    assert.deepEqual([first.content.length, first.page, first.totalElements, first.totalPages], [2, 0, 3, 2]);
    const over = find(members, {}, 9, 2);
    assert.deepEqual([over.content.length, over.page], [1, 1]);
    const empty = find([], {}, 3, 2);
    assert.deepEqual([empty.content.length, empty.page, empty.totalElements, empty.totalPages], [0, 0, 0, 0]);
  });
});
