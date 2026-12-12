import assert from 'node:assert/strict';
import test from 'node:test';
import { canAccessNavItem } from './nav-access.ts';

const MASTER_ONLY = { requirePermission: 'MANAGE', requireMemberType: ['ADMIN_MASTER'] };
const user = (memberType, permissions) => ({ memberType, permissions });

test('권한과 회원 유형을 모두 만족해야 들어간다', () => {
  assert.equal(canAccessNavItem(MASTER_ONLY, user('ADMIN_MASTER', ['READ', 'MANAGE'])), true);
  assert.equal(canAccessNavItem(MASTER_ONLY, user('ADMIN_MASTER', ['READ'])), false);
  assert.equal(canAccessNavItem(MASTER_ONLY, user('ADMIN_DEVELOPER', ['MANAGE'])), false);
});

test('조건 하나만 있으면 그 조건만 본다', () => {
  assert.equal(canAccessNavItem({ requirePermission: 'WRITE' }, user('ADMIN_USER', ['WRITE'])), true);
  assert.equal(canAccessNavItem({ requireMemberType: ['ADMIN_MASTER', 'ADMIN_DEVELOPER'] }, user('ADMIN_DEVELOPER', [])), true);
  assert.equal(canAccessNavItem({ requireMemberType: ['ADMIN_MASTER'] }, user('MEMBER', ['MANAGE'])), false);
});

test('조건이 없는 항목은 누구나, 조건이 있는 항목은 로그인 전이면 들어갈 수 없다', () => {
  assert.equal(canAccessNavItem({}, null), true);
  assert.equal(canAccessNavItem(MASTER_ONLY, null), false);
  assert.equal(canAccessNavItem({ requirePermission: 'MANAGE' }, user('ADMIN_MASTER', undefined)), false);
});
