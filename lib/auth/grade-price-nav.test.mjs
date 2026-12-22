import assert from 'node:assert/strict';
import test from 'node:test';
import { GRADE_PRICE_NAV, MANAGER_NAV, STOP_GRADE_NAV } from '../../constants/navigation.ts';
import { PARTNER_HOME, decideAccess } from './access.ts';
import { canAccessNavItem, visibleNavGroups } from './nav-access.ts';

// 설계 변경 2 11장 14: 등급별 단가 화면(새 메뉴)은 최고 관리자와 개발자 관리자 + MANAGE 전용이다.
const ADMIN_PERMISSIONS = ['READ', 'WRITE', 'MANAGE'];
const admin = (memberType, permissions = ADMIN_PERMISSIONS) => ({ memberType, permissions, emailVerified: true });
const PARTNER = { memberType: 'PARTNER', permissions: ['READ', 'WRITE'], emailVerified: true };
const MEMBER = { memberType: 'MEMBER', permissions: ['READ'], emailVerified: true };
const TOP_ADMINS = [admin('ADMIN_MASTER'), admin('ADMIN_DEVELOPER')];

const ruleOf = ({ requirePermission, requireMemberType }) => ({ requirePermission, requireMemberType });
/** 관리자 틀(`ManagerShell`)이 기본으로 요구하는 조건. */
const MANAGER_RULE = { requirePermission: 'MANAGE' };
const hrefs = (groups) => groups.flatMap((group) => group.items.map((item) => item.href));

test('등급별 단가 메뉴 이름, 주소, 조건', () => {
  assert.equal(GRADE_PRICE_NAV.label, '등급별 단가');
  assert.equal(GRADE_PRICE_NAV.href, '/manager/grade-price');
  assert.equal(GRADE_PRICE_NAV.requirePermission, 'MANAGE');
  assert.deepEqual([...GRADE_PRICE_NAV.requireMemberType].sort(), ['ADMIN_DEVELOPER', 'ADMIN_MASTER']);
});

test('등급별 단가 메뉴는 최고 관리자와 개발자 관리자만 들어간다', () => {
  for (const user of TOP_ADMINS) assert.equal(canAccessNavItem(GRADE_PRICE_NAV, user), true, user.memberType);
  for (const user of [admin('ADMIN_USER'), admin('ADMIN_MASTER', ['READ', 'WRITE']), PARTNER, MEMBER, null]) {
    assert.equal(canAccessNavItem(GRADE_PRICE_NAV, user), false, JSON.stringify(user));
  }
});

test('사이드바: 등급별 단가는 정류장 등급 바로 뒤에 있고 최고 관리자와 개발자 관리자에게만 보인다', () => {
  const group = MANAGER_NAV.find((item) => item.items.includes(GRADE_PRICE_NAV));
  assert.ok(group, '관리자 메뉴에 등급별 단가가 없다');
  const index = group.items.indexOf(STOP_GRADE_NAV);
  assert.ok(index >= 0, '정류장 등급과 다른 묶음이다');
  assert.equal(group.items[index + 1], GRADE_PRICE_NAV);
  for (const user of TOP_ADMINS) {
    assert.ok(hrefs(visibleNavGroups(MANAGER_NAV, user)).includes(GRADE_PRICE_NAV.href), user.memberType);
  }
  for (const user of [admin('ADMIN_USER'), PARTNER, null]) {
    assert.equal(hrefs(visibleNavGroups(MANAGER_NAV, user)).includes(GRADE_PRICE_NAV.href), false, JSON.stringify(user));
  }
});

test('등급별 단가 화면: 일반 관리자는 403, 최고 관리자와 개발자 관리자는 들어가고, 파트너는 파트너 첫 화면으로 간다', () => {
  const rule = { ...MANAGER_RULE, ...ruleOf(GRADE_PRICE_NAV) };
  for (const path of [GRADE_PRICE_NAV.href, `${GRADE_PRICE_NAV.href}/`]) {
    assert.deepEqual(decideAccess(path, rule, admin('ADMIN_USER')), { kind: 'redirect', to: '/403' }, path);
    for (const user of TOP_ADMINS) assert.deepEqual(decideAccess(path, rule, user), { kind: 'allow' }, `${user.memberType} ${path}`);
    assert.deepEqual(decideAccess(path, rule, PARTNER), { kind: 'redirect', to: PARTNER_HOME }, path);
  }
});
