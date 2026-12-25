import assert from 'node:assert/strict';
import test from 'node:test';
import { api } from './client.ts';
import { AdminMemberService, MEMBER_TYPE_LABEL, derivePermissions } from './member.ts';

test('파트너는 조회와 등록·수정만 할 수 있다', () => {
  assert.deepEqual(derivePermissions('PARTNER'), ['READ', 'WRITE']);
  assert.equal(derivePermissions('PARTNER').includes('MANAGE'), false);
});

test('다른 회원 유형의 권한은 그대로다', () => {
  assert.deepEqual(derivePermissions('MEMBER'), ['READ']);
  assert.deepEqual(derivePermissions('BUSINESS'), ['READ', 'WRITE']);
  for (const memberType of ['ADMIN_USER', 'ADMIN_MASTER', 'ADMIN_DEVELOPER']) {
    assert.deepEqual(derivePermissions(memberType), ['READ', 'WRITE', 'MANAGE'], memberType);
  }
});

test('파트너 이름표', () => {
  assert.equal(MEMBER_TYPE_LABEL.PARTNER, '파트너');
});

// ── 회원 검색 요청. 실제 서버 대신 가짜 어댑터가 받는다. 회원 정보는 지어낸 값이다.

/** 보낸 요청을 적고 `data`를 성공 응답으로 준다. 테스트가 끝나면 어댑터를 되돌린다. */
function fakeServer(t, data) {
  const original = api.defaults.adapter;
  t.after(() => {
    api.defaults.adapter = original;
  });
  const requests = [];
  api.defaults.adapter = async (config) => {
    requests.push({ method: config.method, url: config.url, params: config.params });
    return { status: 200, statusText: 'OK', headers: {}, config, data: { code: '00000', message: '성공', data } };
  };
  return requests;
}

const memberId = (n) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const found = (n) => ({
  memberId: memberId(n),
  loginId: `testmember${n}`,
  email: `member${n}@example.com`,
  memberName: `테스트회원${n}`,
  memberType: 'MEMBER',
  status: 'ACTIVE',
  createdAt: '2030-06-15T10:00:00+09:00',
});

test('회원 검색은 검색어를 keyword로 보낸다', async (t) => {
  const requests = fakeServer(t, []);
  assert.deepEqual(await AdminMemberService.search('테스트 회원&1'), []);
  assert.deepEqual(requests, [
    { method: 'get', url: '/api/v1/admin/members/search', params: { keyword: '테스트 회원&1' } },
  ]);
});

test('회원 검색 결과는 memberId를 id로 바꾸고 받은 순서를 지킨다', async (t) => {
  fakeServer(t, [found(2), found(1)]);
  const members = await AdminMemberService.search('test');
  assert.deepEqual(members.map((member) => member.id), [memberId(2), memberId(1)]);
  assert.deepEqual(members.map((member) => member.loginId), ['testmember2', 'testmember1']);
});
