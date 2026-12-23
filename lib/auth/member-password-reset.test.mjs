import assert from 'node:assert/strict';
import test from 'node:test';
import { memberPasswordResetAccess } from './member-password-reset.ts';

const target = (overrides = {}) => ({ id: 'member-1', memberType: 'MEMBER', status: 'ACTIVE', ...overrides });

test('탈퇴하지 않은 다른 관리자와 일반 회원은 초기화할 수 있다', () => {
  for (const memberType of ['MEMBER', 'BUSINESS', 'ADMIN_USER', 'ADMIN_MASTER', 'ADMIN_DEVELOPER']) {
    for (const status of ['ACTIVE', 'INACTIVE', 'SUSPENDED']) {
      assert.equal(memberPasswordResetAccess(target({ memberType, status }), 'me'), 'allowed', `${memberType} ${status}`);
    }
  }
});

test('본인 계정은 막고 이유를 보일 수 있게 구분한다', () => {
  assert.equal(memberPasswordResetAccess(target({ id: 'me', memberType: 'ADMIN_MASTER' }), 'me'), 'self');
});

test('내 정보를 모르면 본인일 수 있으므로 쓸 수 없다', () => {
  assert.equal(memberPasswordResetAccess(target(), undefined), 'unavailable');
});

test('탈퇴 회원과 파트너 계정에는 보이지 않는다', () => {
  assert.equal(memberPasswordResetAccess(target({ status: 'WITHDRAWN' }), 'me'), 'unavailable');
  assert.equal(memberPasswordResetAccess(target({ memberType: 'PARTNER' }), 'me'), 'unavailable');
});
