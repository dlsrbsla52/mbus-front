import assert from 'node:assert/strict';
import test from 'node:test';
import { useAuthStore } from '../../store/useAuthStore.ts';

const member = (passwordChangeRequired) => ({ id: 'm', loginId: 'user1', memberType: 'MEMBER', permissions: [], passwordChangeRequired });
const required = () => useAuthStore.getState().passwordChangeRequired;

test('로그인한 회원이 비밀번호를 바꿔야 하면 바로 표시한다', () => {
  useAuthStore.getState().startSession('user');
  useAuthStore.getState().setUser(member(true));
  assert.equal(required(), true);
});

test('바꿀 필요가 없거나 서버가 알려 주지 않으면 표시하지 않는다', () => {
  for (const value of [false, undefined]) {
    useAuthStore.getState().startSession('user');
    useAuthStore.getState().setUser(member(value));
    assert.equal(required(), false);
  }
});

test('이미 거절(A0034)로 표시된 것은 회원 정보를 읽어도 지우지 않는다', () => {
  useAuthStore.getState().startSession('user');
  useAuthStore.getState().setPasswordChangeRequired(true);
  useAuthStore.getState().setUser(member(undefined));
  assert.equal(required(), true);
});
