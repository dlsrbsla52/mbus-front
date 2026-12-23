import assert from 'node:assert/strict';
import test from 'node:test';
import { MEMBER_TYPE_LABEL, derivePermissions } from './member.ts';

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
